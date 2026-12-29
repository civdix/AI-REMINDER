"""Demo Mode seed data: Teacher, Rahul, Agent, conversations, tasks, reminders, memories."""

from __future__ import annotations

from datetime import datetime, time, timedelta, timezone
from sqlalchemy.orm import Session

from app.auth.security import hash_password
from app.memory.service import create_memory_record, ensure_default_categories, get_or_create_person
from app.models.entities import (
    Conversation,
    ConversationParticipant,
    Event,
    Reminder,
    Task,
    Transcript,
    User,
    UserSetting,
)
from app.utils.crypto import encrypt_text
from app.utils.datetime_parser import combine_to_utc, local_now

DEMO_EMAIL = "demo@aireminder.local"
DEMO_PASSWORD = "demo1234"


def seed_demo_data_for_user(db: Session, user: User, force: bool = False) -> dict:
    """Populate rich sample data showcasing every AI REMINDER workflow."""
    existing_convs = db.query(Conversation).filter(Conversation.user_id == user.id).count()
    if existing_convs > 0 and not force:
        return {"seeded": False, "message": "User already has data."}

    ensure_default_categories(db, user.id)
    user_settings = db.query(UserSetting).filter(UserSetting.user_id == user.id).first()
    if not user_settings:
        user_settings = UserSetting(user_id=user.id, consent_policy_accepted_at=datetime.now(timezone.utc))
        db.add(user_settings)
        db.flush()

    enc_on = bool(user_settings.encrypt_local_data)
    tz_name = user_settings.timezone or "Asia/Kolkata"
    now_local = local_now(tz_name)
    today = now_local.date()
    tomorrow = today + timedelta(days=1)
    # Next Friday (at least 1 day out)
    days_to_fri = (4 - today.weekday()) % 7
    if days_to_fri == 0:
        days_to_fri = 4
    friday = today + timedelta(days=days_to_fri)
    yesterday_utc = datetime.now(timezone.utc) - timedelta(days=1, hours=2)

    teacher = get_or_create_person(
        db, user.id, "Teacher", role="Teacher",
        facts=["Prefers project submissions in PDF format."],
    )
    rahul = get_or_create_person(
        db, user.id, "Rahul", role="Friend",
        facts=["Birthday: December 25"],
    )
    agent = get_or_create_person(
        db, user.id, "Agent", role="Agent",
        facts=["Handling project discussion follow-up call."],
    )

    # Conversation 1: Teacher - Class 6 project
    conv1 = Conversation(
        user_id=user.id,
        title="Show Class 6 project to Teacher",
        summary="Teacher asked Shiv to show the Class 6 project on Friday and prefers submissions in PDF format.",
        language="hinglish",
        source_type="recording",
        duration_seconds=151,
        consent_acknowledged=True,
        processing_provider="local",
        analysis_status="completed",
        analysis_metadata={
            "detected_tags": ["Task", "Friday deadline", "Teacher", "Class 6 project"],
            "commitments": ["Show Class 6 project to Teacher (Shiv agreed)"],
            "follow_ups": ["Follow up with Teacher: Show Class 6 project"],
        },
        recorded_at=datetime.now(timezone.utc) - timedelta(hours=3),
    )
    db.add(conv1)
    db.flush()
    db.add(ConversationParticipant(conversation_id=conv1.id, person_id=teacher.id, speaker_label="Teacher", role="Teacher"))
    for idx, (spk, txt) in enumerate([
        ("Teacher", "Shiv, Friday ko Class 6 ka project mujhe dikha dena."),
        ("Shiv", "Okay sir."),
        ("Teacher", "Project submission PDF format mein rakhna."),
    ]):
        e_txt, is_e = encrypt_text(txt, enabled=enc_on)
        db.add(Transcript(user_id=user.id, conversation_id=conv1.id, sequence_no=idx, speaker=spk, text=e_txt, is_encrypted=is_e, timestamp_offset_seconds=idx * 8.0))

    # Conversation 2: Yesterday discussion with Agent
    conv2 = Conversation(
        user_id=user.id,
        title="Project discussion with Agent",
        summary="Planned to call Agent today at 11:00 AM regarding the project discussion.",
        language="hinglish",
        source_type="recording",
        duration_seconds=95,
        consent_acknowledged=True,
        processing_provider="local",
        analysis_status="completed",
        analysis_metadata={"detected_tags": ["Call", "Agent", "Project"]},
        recorded_at=yesterday_utc,
    )
    db.add(conv2)
    db.flush()
    db.add(ConversationParticipant(conversation_id=conv2.id, person_id=agent.id, speaker_label="Agent", role="Agent"))
    for idx, (spk, txt) in enumerate([
        ("Shiv", "Kal 11 baje agent ko call karna hai regarding the project discussion."),
    ]):
        e_txt, is_e = encrypt_text(txt, enabled=enc_on)
        db.add(Transcript(user_id=user.id, conversation_id=conv2.id, sequence_no=idx, speaker=spk, text=e_txt, is_encrypted=is_e, timestamp_offset_seconds=0.0))

    # Conversation 3: Note about Rahul
    conv3 = Conversation(
        user_id=user.id,
        title="Rahul birthday & documents",
        summary="Remembered Rahul's birthday is December 25 (memory only, no alarm). Pending task to send documents to Rahul.",
        language="hinglish",
        source_type="note",
        duration_seconds=22,
        consent_acknowledged=True,
        processing_provider="local",
        analysis_status="completed",
        analysis_metadata={"detected_tags": ["Birthday memory", "Rahul", "Task"]},
        recorded_at=datetime.now(timezone.utc) - timedelta(days=1),
    )
    db.add(conv3)
    db.flush()
    db.add(ConversationParticipant(conversation_id=conv3.id, person_id=rahul.id, speaker_label="Rahul", role="Friend"))
    for idx, (spk, txt) in enumerate([
        ("Shiv", "Rahul ka birthday 25 December hai."),
        ("Shiv", "Rahul ko shaam ko documents bhejne hain."),
    ]):
        e_txt, is_e = encrypt_text(txt, enabled=enc_on)
        db.add(Transcript(user_id=user.id, conversation_id=conv3.id, sequence_no=idx, speaker=spk, text=e_txt, is_encrypted=is_e, timestamp_offset_seconds=idx * 6.0))

    # Memories
    create_memory_record(
        db, user.id, "Rahul's birthday", "Rahul's birthday is December 25.",
        mem_type="MEMORY", person_id=rahul.id, source_conversation_id=conv3.id,
        importance="memory", source_context='Shiv: "Rahul ka birthday 25 December hai."',
        metadata={"kind": "birthday", "suggest_reminder": True},
    )
    create_memory_record(
        db, user.id, "Teacher PDF preference", "Teacher prefers project submissions in PDF format.",
        mem_type="NOTE", person_id=teacher.id, source_conversation_id=conv1.id,
        importance="memory", source_context='Teacher: "Project submission PDF format mein rakhna."',
    )
    create_memory_record(
        db, user.id, "Project submission deadline", "Your teacher mentioned the Class 6 project submission deadline during your conversation.",
        mem_type="MEMORY", person_id=teacher.id, source_conversation_id=conv1.id,
        importance="high", source_context='Teacher: "Friday ko Class 6 ka project mujhe dikha dena."',
    )

    # Tasks
    t_call = Task(
        user_id=user.id, title="Call Agent",
        description="Call Agent regarding the project discussion.",
        person_id=agent.id, due_date=today.isoformat(), due_time="11:00",
        priority="critical", status="pending", source_conversation_id=conv2.id,
        source_context='Yesterday 6:20 PM: "Kal 11 baje agent ko call karna hai regarding the project discussion."',
    )
    t_school = Task(
        user_id=user.id, title="School Project",
        description="Prepare slides and PDF for the school project.",
        person_id=teacher.id, due_date=today.isoformat(), due_time="14:00",
        priority="high", status="pending", source_conversation_id=conv1.id,
        source_context='Teacher: "Project submission PDF format mein rakhna."',
    )
    t_check = Task(
        user_id=user.id, title="Check Class 6 Projects",
        description="Review Class 6 projects before presenting to Teacher.",
        person_id=teacher.id, due_date=today.isoformat(), due_time="17:00",
        priority="medium", status="pending", source_conversation_id=conv1.id,
        source_context='Teacher: "Shiv, Friday ko Class 6 ka project mujhe dikha dena."',
    )
    t_rahul = Task(
        user_id=user.id, title="Send documents to Rahul",
        description="Send the requested project documents to Rahul.",
        person_id=rahul.id, due_date=today.isoformat(), due_time="18:30",
        priority="high", status="pending", source_conversation_id=conv3.id,
        source_context='Shiv: "Rahul ko shaam ko documents bhejne hain."',
    )
    t_fri = Task(
        user_id=user.id, title="Show Class 6 project to Teacher",
        description="Teacher asked Shiv to show the Class 6 project on Friday.",
        person_id=teacher.id, due_date=friday.isoformat(), due_time="10:00",
        priority="high", status="pending", source_conversation_id=conv1.id,
        source_context='Teacher: "Friday ko Class 6 ka project mujhe dikha dena."',
    )
    t_report = Task(
        user_id=user.id, title="Submit school report",
        description="Submit the formatted school report tomorrow morning.",
        person_id=teacher.id, due_date=tomorrow.isoformat(), due_time="10:00",
        priority="high", status="pending", source_conversation_id=conv1.id,
        source_context='Conversation note: "Submit school report tomorrow at 10 AM."',
    )
    db.add_all([t_call, t_school, t_check, t_rahul, t_fri, t_report])
    db.flush()

    # Reminders
    db.add_all([
        Reminder(
            user_id=user.id, task_id=t_call.id, person_id=agent.id, source_conversation_id=conv2.id,
            title="Call Agent",
            message=f"{user.name.split()[0]}, you planned to call Agent at 11 AM regarding the project discussion.",
            source_context=t_call.source_context,
            scheduled_at=combine_to_utc(today, time(11, 0), tz_name),
            notification_type="voice+notification", priority="critical", status="scheduled",
            action_type="call", action_target="Agent",
        ),
        Reminder(
            user_id=user.id, task_id=t_school.id, person_id=teacher.id, source_conversation_id=conv1.id,
            title="School Project",
            message=f"{user.name.split()[0]}, time to work on your School Project (remember PDF format).",
            source_context=t_school.source_context,
            scheduled_at=combine_to_utc(today, time(14, 0), tz_name),
            notification_type="alarm", priority="high", status="scheduled",
            action_type="general",
        ),
        Reminder(
            user_id=user.id, task_id=t_check.id, person_id=teacher.id, source_conversation_id=conv1.id,
            title="Check Class 6 Projects",
            message=f"{user.name.split()[0]}, remember to check the Class 6 projects at 5 PM.",
            source_context=t_check.source_context,
            scheduled_at=combine_to_utc(today, time(17, 0), tz_name),
            notification_type="notification", priority="medium", status="scheduled",
            action_type="general",
        ),
        Reminder(
            user_id=user.id, task_id=t_fri.id, person_id=teacher.id, source_conversation_id=conv1.id,
            title="Show Class 6 project to Teacher",
            message=f"{user.name.split()[0]}, your teacher asked you to show the Class 6 project today.",
            source_context=t_fri.source_context,
            scheduled_at=combine_to_utc(friday, time(10, 0), tz_name),
            notification_type="voice+notification", priority="high", status="scheduled",
            action_type="general",
        ),
        Reminder(
            user_id=user.id, task_id=t_report.id, person_id=teacher.id, source_conversation_id=conv1.id,
            title="Submit school report",
            message=f"{user.name.split()[0]}, remember to submit the school report at 10 AM tomorrow.",
            source_context=t_report.source_context,
            scheduled_at=combine_to_utc(tomorrow, time(10, 0), tz_name),
            notification_type="notification", priority="high", status="scheduled",
            action_type="general",
        ),
    ])

    # Events (Rahul's birthday Dec 25 -> suggest_reminder=True, NO automatic alarm)
    bday_year = today.year if (12, 25) >= (today.month, today.day) else today.year + 1
    db.add_all([
        Event(
            user_id=user.id, title="Rahul's birthday",
            description="Rahul's birthday is December 25.",
            event_type="birthday", event_date=f"{bday_year}-12-25",
            person_id=rahul.id, source_conversation_id=conv3.id,
            source_context='Shiv: "Rahul ka birthday 25 December hai."',
            suggest_reminder=True,
        ),
        Event(
            user_id=user.id, title="Class 6 Project Review",
            description="Show Class 6 project to Teacher (PDF format).",
            event_type="deadline", event_date=friday.isoformat(), event_time="10:00",
            person_id=teacher.id, source_conversation_id=conv1.id,
            source_context='Teacher: "Friday ko Class 6 ka project mujhe dikha dena."',
            suggest_reminder=False,
        ),
    ])
    db.commit()
    return {"seeded": True, "message": "Demo data created successfully."}


def ensure_demo_account(db: Session) -> User:
    user = db.query(User).filter(User.email == DEMO_EMAIL).first()
    if not user:
        user = User(
            name="Shiv",
            email=DEMO_EMAIL,
            password_hash=hash_password(DEMO_PASSWORD),
            is_demo=True,
            is_active=True,
        )
        db.add(user)
        db.flush()
        db.add(UserSetting(user_id=user.id, consent_policy_accepted_at=datetime.now(timezone.utc)))
        db.commit()
    seed_demo_data_for_user(db, user, force=False)
    return user
