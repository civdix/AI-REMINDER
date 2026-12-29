"""End-to-end conversation ingestion, analysis, and persistence pipeline."""

from __future__ import annotations

from datetime import datetime, time, timedelta, timezone
from sqlalchemy.orm import Session

from app.ai.analyzer import ConversationAnalyzer
from app.memory.service import create_memory_record, get_or_create_person
from app.models.entities import (
    AuditLog,
    Conversation,
    ConversationParticipant,
    Event,
    Reminder,
    Task,
    Transcript,
    User,
    UserSetting,
)
from app.schemas.ai import ConversationAnalysisResult
from app.utils.crypto import decrypt_text, encrypt_text
from app.utils.datetime_parser import combine_to_utc, local_now


def _parse_lines_from_text(raw_text: str, default_speaker: str = "User") -> list[dict]:
    lines = []
    seq = 0
    for raw in (raw_text or "").splitlines():
        s = raw.strip()
        if not s:
            continue
        if ":" in s and len(s.split(":", 1)[0].strip()) <= 28:
            spk, txt = s.split(":", 1)
            spk = spk.strip()
            txt = txt.strip().strip('"\u201c\u201d')
        else:
            spk, txt = default_speaker, s.strip('"\u201c\u201d')
        if txt:
            lines.append({"sequence_no": seq, "speaker": spk, "text": txt, "timestamp_offset_seconds": float(seq * 5)})
            seq += 1
    return lines


def process_and_save_conversation(
    db: Session,
    user: User,
    transcript_text: str,
    transcript_lines: list[dict] | None = None,
    title: str | None = None,
    language: str = "hinglish",
    source_type: str = "recording",
    duration_seconds: int = 0,
    consent_acknowledged: bool = True,
    auto_analyze: bool = True,
    recorded_at: datetime | None = None,
    default_speaker: str = "User",
) -> dict:
    user_settings = db.query(UserSetting).filter(UserSetting.user_id == user.id).first()
    encrypt_flag = bool(user_settings.encrypt_local_data) if user_settings else True
    allow_cloud = bool(user_settings.ai_cloud_processing) if user_settings else False
    tz_name = user_settings.timezone if user_settings else "Asia/Kolkata"
    default_mode = user_settings.default_reminder_mode if user_settings else "voice+notification"
    audio_hours = user_settings.audio_retention_hours if user_settings else 0

    now_utc = recorded_at or datetime.now(timezone.utc)
    if not transcript_lines:
        transcript_lines = _parse_lines_from_text(transcript_text, default_speaker=default_speaker)

    combined_plain = "\n".join(f"{l['speaker']}: {l['text']}" for l in transcript_lines) if transcript_lines else transcript_text.strip()
    if not title:
        snippet = combined_plain.replace("\n", " ").strip()[:55]
        title = snippet if snippet else "Recorded Conversation"

    audio_retain_until = (now_utc + timedelta(hours=audio_hours)) if audio_hours > 0 else None

    conv = Conversation(
        user_id=user.id,
        title=title[:200],
        language=language,
        source_type=source_type,
        duration_seconds=max(0, duration_seconds),
        consent_acknowledged=consent_acknowledged,
        audio_path=None,  # Raw audio is never kept permanently by default
        audio_retained_until=audio_retain_until,
        processing_provider="local",
        analysis_status="pending" if auto_analyze else "skipped",
        recorded_at=now_utc,
    )
    db.add(conv)
    db.flush()

    for idx, line in enumerate(transcript_lines):
        enc_txt, is_enc = encrypt_text(line["text"], enabled=encrypt_flag)
        db.add(
            Transcript(
                user_id=user.id,
                conversation_id=conv.id,
                sequence_no=line.get("sequence_no", idx),
                speaker=line.get("speaker", default_speaker)[:120],
                text=enc_txt,
                is_encrypted=is_enc,
                timestamp_offset_seconds=float(line.get("timestamp_offset_seconds", idx * 5)),
            )
        )
    db.flush()

    created_people = []
    created_memories = []
    created_tasks = []
    created_reminders = []
    created_events = []
    analysis: ConversationAnalysisResult | None = None

    if auto_analyze and combined_plain:
        ref_local = now_utc.astimezone(local_now(tz_name).tzinfo)
        analysis = ConversationAnalyzer.analyze(
            transcript=combined_plain,
            user_name=user.name,
            allow_cloud_ai=allow_cloud,
            reference=ref_local,
            tz_name=tz_name,
        )
        conv.summary = analysis.summary
        conv.processing_provider = analysis.provider_used
        conv.analysis_status = "completed"
        conv.analysis_metadata = {
            "detected_tags": analysis.detected_tags,
            "commitments": analysis.commitments,
            "follow_ups": analysis.follow_ups,
            "important_information": analysis.important_information,
        }

        people_by_name: dict[str, str] = {}
        for p_in in analysis.people:
            person = get_or_create_person(db, user.id, p_in.name, role=p_in.role, facts=p_in.facts)
            people_by_name[person.name.lower()] = person.id
            created_people.append(person)
            db.add(
                ConversationParticipant(
                    conversation_id=conv.id,
                    person_id=person.id,
                    speaker_label=person.name,
                    role=person.role,
                )
            )

        def resolve_pid(p_name: str | None) -> str | None:
            if not p_name:
                return None
            key = p_name.strip().lower()
            if key in people_by_name:
                return people_by_name[key]
            p = get_or_create_person(db, user.id, p_name)
            people_by_name[p.name.lower()] = p.id
            created_people.append(p)
            return p.id

        for m_in in analysis.memories:
            mem = create_memory_record(
                db=db,
                user_id=user.id,
                title=m_in.title,
                content=m_in.content,
                mem_type=m_in.type,
                person_id=resolve_pid(m_in.person_name),
                source_conversation_id=conv.id,
                importance=m_in.importance,
                source_context=m_in.source_context or f"Conversation on {now_utc.strftime('%B %d, %Y')}",
                metadata=m_in.metadata,
            )
            created_memories.append(mem)

        tasks_by_title: dict[str, Task] = {}
        for t_in in analysis.tasks:
            task = Task(
                user_id=user.id,
                title=t_in.title[:220],
                description=t_in.description,
                person_id=resolve_pid(t_in.person_name),
                due_date=t_in.due_date,
                due_time=t_in.due_time,
                priority=t_in.priority,
                status="pending",
                source_conversation_id=conv.id,
                source_context=t_in.source_context or f"Conversation on {now_utc.strftime('%B %d, %Y')}",
            )
            db.add(task)
            db.flush()
            created_tasks.append(task)
            tasks_by_title[task.title.lower()] = task

        for e_in in analysis.events:
            ev = Event(
                user_id=user.id,
                title=e_in.title[:220],
                description=e_in.description,
                event_type=e_in.event_type,
                event_date=e_in.event_date,
                event_time=e_in.event_time,
                location=e_in.location,
                person_id=resolve_pid(e_in.person_name),
                source_conversation_id=conv.id,
                source_context=e_in.source_context or f"Conversation on {now_utc.strftime('%B %d, %Y')}",
                suggest_reminder=e_in.suggest_reminder,
            )
            db.add(ev)
            db.flush()
            created_events.append(ev)

        for r_in in analysis.reminders:
            if r_in.scheduled_at_iso:
                try:
                    sched_dt = datetime.fromisoformat(r_in.scheduled_at_iso)
                    if sched_dt.tzinfo is None:
                        sched_dt = sched_dt.replace(tzinfo=timezone.utc)
                except ValueError:
                    sched_dt = now_utc + timedelta(hours=1)
            elif r_in.due_date:
                from datetime import date as _date
                d_obj = _date.fromisoformat(r_in.due_date)
                t_obj = time(10, 0)
                if r_in.due_time and ":" in r_in.due_time:
                    h_s, m_s = r_in.due_time.split(":", 1)
                    t_obj = time(int(h_s), int(m_s))
                sched_dt = combine_to_utc(d_obj, t_obj, tz_name)
            else:
                sched_dt = now_utc + timedelta(hours=1)

            linked_task = tasks_by_title.get(r_in.title.lower())
            notif_type = r_in.notification_type or default_mode
            rem = Reminder(
                user_id=user.id,
                task_id=linked_task.id if linked_task else None,
                person_id=resolve_pid(r_in.person_name),
                source_conversation_id=conv.id,
                title=r_in.title[:220],
                message=r_in.message,
                source_context=r_in.source_context or f"Conversation on {now_utc.strftime('%B %d, %Y')}",
                scheduled_at=sched_dt,
                notification_type=notif_type,
                priority=r_in.priority,
                status="scheduled",
                repeat_rule=r_in.repeat_rule or "none",
                action_type=r_in.action_type or "general",
                action_target=r_in.person_name,
            )
            db.add(rem)
            db.flush()
            created_reminders.append(rem)

        # Improve conversation title if auto-generated
        if title == combined_plain.replace("\n", " ").strip()[:55]:
            if created_tasks:
                conv.title = created_tasks[0].title
            elif created_events:
                conv.title = created_events[0].title
            elif created_people:
                conv.title = f"Conversation with {created_people[0].name}"

    db.add(
        AuditLog(
            user_id=user.id,
            action="conversation_processed",
            entity_type="conversation",
            entity_id=conv.id,
            details={
                "source_type": source_type,
                "provider": conv.processing_provider,
                "tasks_created": len(created_tasks),
                "reminders_created": len(created_reminders),
                "memories_created": len(created_memories),
                "events_created": len(created_events),
            },
        )
    )
    db.commit()

    return {
        "conversation": serialize_conversation(db, conv, include_transcript=True),
        "analysis": analysis.model_dump() if analysis else None,
        "counts": {
            "people": len(created_people),
            "memories": len(created_memories),
            "tasks": len(created_tasks),
            "reminders": len(created_reminders),
            "events": len(created_events),
        },
    }


def serialize_conversation(db: Session, conv: Conversation, include_transcript: bool = False) -> dict:
    data = {
        "id": conv.id,
        "title": conv.title,
        "summary": conv.summary,
        "language": conv.language,
        "source_type": conv.source_type,
        "duration_seconds": conv.duration_seconds,
        "consent_acknowledged": conv.consent_acknowledged,
        "processing_provider": conv.processing_provider,
        "analysis_status": conv.analysis_status,
        "analysis_metadata": conv.analysis_metadata or {},
        "audio_retained": bool(conv.audio_path),
        "recorded_at": conv.recorded_at.isoformat(),
        "created_at": conv.created_at.isoformat(),
        "participants": [
            {"id": p.id, "person_id": p.person_id, "speaker_label": p.speaker_label, "role": p.role}
            for p in conv.participants
        ],
    }
    if include_transcript:
        data["transcripts"] = [
            {
                "id": t.id,
                "sequence_no": t.sequence_no,
                "speaker": t.speaker,
                "text": decrypt_text(t.text),
                "is_encrypted": t.is_encrypted,
                "timestamp_offset_seconds": t.timestamp_offset_seconds,
            }
            for t in conv.transcripts
        ]
    return data
