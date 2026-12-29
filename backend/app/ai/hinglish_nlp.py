"""Local, privacy-first English / Hindi / Hinglish NLP extraction engine."""

from __future__ import annotations

import re
from datetime import datetime, time, timedelta
from typing import Any

from app.utils.datetime_parser import combine_to_utc, local_now, parse_date, parse_time

KNOWN_ROLES = {
    "teacher": "Teacher",
    "sir": "Teacher",
    "madam": "Teacher",
    "mam": "Teacher",
    "ma'am": "Teacher",
    "professor": "Teacher",
    "prof": "Teacher",
    "अध्यापक": "Teacher",
    "टीचर": "Teacher",
    "सर": "Teacher",
    "doctor": "Doctor",
    "dr": "Doctor",
    "डॉक्टर": "Doctor",
    "agent": "Agent",
    "एजेंट": "Agent",
    "manager": "Manager",
    "boss": "Manager",
    "मैनेजर": "Manager",
    "client": "Client",
    "mother": "Mother",
    "mom": "Mother",
    "mummy": "Mother",
    "maa": "Mother",
    "माँ": "Mother",
    "father": "Father",
    "dad": "Father",
    "papa": "Father",
    "पापा": "Father",
    "brother": "Brother",
    "bhai": "Brother",
    "sister": "Sister",
    "behen": "Sister",
    "didi": "Sister",
    "friend": "Friend",
    "dost": "Friend",
}

ROLE_PRIORITY_IGNORE = {
    "user", "me", "i", "shiv", "speaker", "okay", "ok", "haan", "han", "yes", "no", "kal", "aaj",
    "today", "tomorrow", "friday", "monday", "tuesday", "wednesday", "thursday", "saturday",
    "sunday", "next", "this", "the", "a", "an", "my", "mera", "meri", "mere", "sir", "mam",
    "ko", "ka", "ki", "ke", "se", "hai", "hain", "tha", "thi", "mujhe", "hum", "please",
    "note", "remember", "remind", "birthday", "meeting", "appointment", "project", "class",
    "december", "january", "february", "march", "april", "may", "june", "july", "august",
    "september", "october", "november", "wedding", "shaadi", "report", "documents", "pdf",
    "call", "phone", "send", "submit", "show", "check", "bhejne", "dikhana", "karna", "important",
}

ACTION_PATTERNS = [
    ("call", re.compile(r"\b(call|phone|ring|baat\s+karni|call\s+karna|phone\s+karna|baat\s+karo)\b|कॉल|फोन", re.I)),
    ("send_docs", re.compile(r"\b(send|bhej|bhejna|bhejne|share|email|mail|whatsapp|deliver)\b|भेज", re.I)),
    ("show_project", re.compile(r"\b(show|dikha|dikhana|dikha\s+dena|present|demo)\b|दिखा", re.I)),
    ("submit", re.compile(r"\b(submit|jama|turn\s+in|upload|hand\s+in)\b|जमा", re.I)),
    ("check", re.compile(r"\b(check|review|verify|dekh|dekhna|inspect)\b|चेक|देख", re.I)),
    ("buy", re.compile(r"\b(buy|purchase|le\s+aana|kharid|kharidna|pick\s+up|bring)\b|खरीद|लाना", re.I)),
    ("pay", re.compile(r"\b(pay|payment|bill|fee|fees|rent|transfer|paisa|paise)\b|भुगतान|पैसे", re.I)),
    ("meet", re.compile(r"\b(meet|meeting|milna|appointment|visit)\b|मिलना|मीटिंग", re.I)),
    ("prepare", re.compile(r"\b(prepare|ready|banwana|banana|complete|finish|khatam)\b|तैयार", re.I)),
]

URGENT_WORDS = re.compile(
    r"\b(urgent|asap|immediately|critical|zaruri|zaroori|abhi|must|payment|bill|fee|fees|money|paisa|paise|doctor|hospital|medicine|exam|deadline|last\s+date)\b|जरूरी|अर्जेंट|तुरंत",
    re.I,
)
HIGH_WORDS = re.compile(
    r"\b(important|project|report|submit|submission|presentation|teacher|sir|manager|boss|client|agent|meeting|appointment|interview|documents|doc|pdf|contract|dikha|dikhana|call)\b|महत्वपूर्ण|प्रोजेक्ट",
    re.I,
)
PREFERENCE_WORDS = re.compile(
    r"\b(prefer|prefers|likes|always|usually|password|code|pin|address|lives|number|phone\s+no|favorite|favourite|allergic|pasand|rehta|rehti|chahte|chahiye)\b",
    re.I,
)
BIRTHDAY_WORDS = re.compile(r"\b(birthday|bday|janamdin|janmdin|born)\b|जन्मदिन", re.I)
WEDDING_WORDS = re.compile(r"\b(wedding|marriage|shaadi|shadi|anniversary)\b|शादी", re.I)
MEETING_WORDS = re.compile(r"\b(meeting|sync|appointment|call\s+with|interview)\b|मीटिंग", re.I)


def _split_lines(transcript: str) -> list[dict[str, str]]:
    """Parse speaker-labeled lines or plain sentences."""
    lines: list[dict[str, str]] = []
    for raw in transcript.splitlines():
        line = raw.strip()
        if not line:
            continue
        m = re.match(r"^([A-Za-z\u0900-\u097F][A-Za-z0-9\u0900-\u097F .'-]{0,28})\s*:\s*(.+)$", line)
        if m:
            speaker = m.group(1).strip()
            text = m.group(2).strip().strip('"\u201c\u201d')
            lines.append({"speaker": speaker, "text": text})
        else:
            # Split multi-sentence chunks safely
            for sent in re.split(r"(?<=[.!?।])\s+", line):
                s = sent.strip().strip('"\u201c\u201d')
                if s:
                    lines.append({"speaker": "", "text": s})
    return lines


def _extract_people(lines: list[dict[str, str]], user_name: str = "User") -> dict[str, dict[str, Any]]:
    people: dict[str, dict[str, Any]] = {}
    user_lower = user_name.lower().strip()

    def register(name: str, role: str | None = None, fact: str | None = None):
        clean = re.sub(r"\s+", " ", name.strip(" ,.!?:;\"'")).strip()
        if not clean or len(clean) < 2:
            return
        key = clean.lower()
        if key in {user_lower, "user", "me", "speaker", "self", "assistant", "ai"}:
            return
        if key in {"sir", "madam", "mam", "ma'am"}:
            clean = "Teacher"
            key = "teacher"
            role = role or "Teacher"
        display = clean.title() if clean.islower() else clean
        if key not in people:
            people[key] = {
                "name": display,
                "role": role or KNOWN_ROLES.get(key, "Contact"),
                "facts": [],
            }
        elif role and people[key]["role"] == "Contact":
            people[key]["role"] = role
        if fact and fact not in people[key]["facts"]:
            people[key]["facts"].append(fact)

    for item in lines:
        spk = item["speaker"]
        text = item["text"]
        if spk:
            register(spk, KNOWN_ROLES.get(spk.lower()))

        lower = text.lower()
        # Check known role mentions
        for kw, role_name in KNOWN_ROLES.items():
            if kw.isascii():
                if re.search(rf"\b{re.escape(kw)}\b", lower):
                    register(role_name, role_name)
            elif kw in text:
                register(role_name, role_name)

        # Hinglish possessive / target patterns: "Rahul ka birthday", "Rahul ko documents"
        for m in re.finditer(r"\b([A-Z][a-z]{2,20})\s+(?:ka|ki|ke|ko|se|ne)\b", text):
            cand = m.group(1)
            if cand.lower() not in ROLE_PRIORITY_IGNORE:
                register(cand, "Friend" if "birthday" in lower or "dost" in lower else None)

        # Lowercase name before "ka birthday" / "ko call" / "ko documents"
        for m in re.finditer(r"\b([a-z]{3,18})\s+(?:ka\s+birthday|ko\s+(?:call|phone|documents|doc|bhej|send|message|msg|paisa|paise))\b", lower):
            cand = m.group(1)
            if cand not in ROLE_PRIORITY_IGNORE:
                register(cand.title(), "Friend" if "birthday" in lower else None)

        # English possessive: "Rahul's birthday"
        for m in re.finditer(r"\b([A-Za-z]{3,20})'s\b", text):
            cand = m.group(1)
            if cand.lower() not in ROLE_PRIORITY_IGNORE:
                register(cand.title())

        # "from/to/with Name"
        for m in re.finditer(r"\b(?:to|with|from|tell|ask|call|meet)\s+([A-Z][a-z]{2,20})\b", text):
            cand = m.group(1)
            if cand.lower() not in ROLE_PRIORITY_IGNORE:
                register(cand)

        # Quoted direct speech: "Sir said ..." or "Teacher ne bola ..."
        if re.search(r"\b(teacher|sir|madam)\b", lower):
            register("Teacher", "Teacher")

    return people


def _pick_primary_person(text: str, speaker: str, people: dict[str, dict[str, Any]], user_name: str = "User") -> str | None:
    lower = text.lower()
    # Prefer an explicit name mentioned in the sentence
    for key, info in people.items():
        if key in {"teacher"} and re.search(r"\b(teacher|sir|madam|mam)\b", lower):
            return info["name"]
        if key.isascii() and re.search(rf"\b{re.escape(key)}\b", lower):
            return info["name"]
        if not key.isascii() and info["name"] in text:
            return info["name"]
    if speaker and speaker.lower() not in {user_name.lower(), "user", "me", "speaker"}:
        if speaker.lower() in {"sir", "madam", "mam"}:
            return "Teacher"
        if speaker.lower() in people:
            return people[speaker.lower()]["name"]
    return None


def _detect_priority(text: str, action: str | None) -> str:
    if URGENT_WORDS.search(text):
        return "critical"
    if HIGH_WORDS.search(text) or action in {"call", "submit", "show_project", "pay"}:
        return "high"
    if action in {"buy", "check", "send_docs", "prepare", "meet"}:
        return "medium"
    return "low"


def _detect_action(text: str) -> str | None:
    for action_name, pattern in ACTION_PATTERNS:
        if pattern.search(text):
            return action_name
    return None


def _clean_object(text: str, person: str | None) -> str:
    cleaned = text.strip().strip('"\u201c\u201d.')
    # Remove leading filler like "Shiv," / "Mujhe" / "Sir said"
    cleaned = re.sub(r"^(?:hey|hi|hello|okay|ok|acha|sun|suno|please|mujhe|humko|hume)\b[,\s]*", "", cleaned, flags=re.I)
    cleaned = re.sub(r"^(?:sir|teacher|madam|mam)\s+(?:said|told\s+me|asked\s+me|ne\s+bola|ne\s+kaha)\s*(?:to|that|ki)?\s*", "", cleaned, flags=re.I)
    cleaned = re.sub(r"\b(?:okay|ok)\s+(?:sir|madam|mam|bro|bhai)\b", "", cleaned, flags=re.I)
    return re.sub(r"\s+", " ", cleaned).strip(" ,.-")


def _build_task_title(text: str, action: str | None, person: str | None) -> tuple[str, str]:
    """Generate a clean, natural English title and action_type from English/Hindi/Hinglish text."""
    lower = text.lower()
    action_type = "general"

    # Extract Class X project specifically (handles "Class 6 ka project" -> "Class 6 Project")
    m_class_proj = re.search(r"\b(class\s+\d+)(?:\s+(?:ka|ki|ke))?\s+(project)\b", lower)
    if m_class_proj:
        proj_label = f"{m_class_proj.group(1)} {m_class_proj.group(2)}".title()
        if action == "check":
            return f"Check {proj_label}s", "general"
        if action == "submit":
            return f"Submit {proj_label}" + (f" to {person}" if person else ""), "general"
        return f"Show {proj_label}" + (f" to {person}" if person else ""), "general"

    if action == "call":
        action_type = "call"
        if person:
            return f"Call {person}", action_type
        return "Make a phone call", action_type

    if action == "send_docs":
        action_type = "message"
        item_label = "documents"
        for word, label in [
            ("pdf", "PDF"),
            ("report", "report"),
            ("project", "project files"),
            ("photo", "photos"),
            ("file", "files"),
            ("invoice", "invoice"),
            ("document", "documents"),
            ("doc", "documents"),
        ]:
            if word in lower:
                item_label = label
                break
        if person:
            return f"Send {item_label} to {person}", action_type
        return f"Send {item_label}", action_type

    if action == "submit":
        for word, label in [("report", "report"), ("project", "project"), ("assignment", "assignment"), ("form", "form"), ("homework", "homework")]:
            if word in lower:
                return f"Submit {label}" + (f" to {person}" if person else ""), "general"
        return f"Submit work" + (f" to {person}" if person else ""), "general"

    if action == "show_project":
        for word, label in [("project", "project"), ("report", "report"), ("notes", "notes"), ("homework", "homework"), ("file", "file")]:
            if word in lower:
                return f"Show {label}" + (f" to {person}" if person else ""), "general"
        return f"Show work to {person}" if person else "Show work", "general"

    if action == "pay":
        for word, label in [("rent", "rent"), ("fee", "fees"), ("fees", "fees"), ("bill", "bill"), ("electricity", "electricity bill"), ("wifi", "WiFi bill")]:
            if word in lower:
                return f"Pay {label}", "general"
        return f"Pay {person}" if person else "Complete payment", "general"

    if action == "check":
        if "project" in lower:
            return "Check projects", "general"
        return _clean_object(text, person)[:80] or "Check item", "general"

    if action == "buy":
        m_buy = re.search(r"\b(?:buy|purchase|bring|pick up|kharidna|le aana)\s+([a-zA-Z0-9\s]+)", lower)
        if m_buy:
            item = m_buy.group(1).strip()[:50]
            return f"Buy {item}", "general"
        return "Buy items", "general"

    cleaned = _clean_object(text, person)
    if len(cleaned) > 72:
        cleaned = cleaned[:69].rstrip() + "..."
    return cleaned or "Follow up", action_type


def _build_reminder_message(user_name: str, title: str, person: str | None, text: str, action: str | None, speaker: str) -> str:
    first_name = (user_name or "there").split()[0]
    lower = text.lower()
    if action == "call" and person:
        # Look for purpose/context clues
        if "project" in lower:
            return f"{first_name}, you planned to call {person} regarding the project discussion."
        if "appointment" in lower:
            return f"{first_name}, you planned to call {person} to confirm the appointment."
        return f"{first_name}, you planned to call {person}."
    if person and action in {"show_project", "submit"}:
        what = title.replace(f" to {person}", "").replace("Show ", "show ").replace("Submit ", "submit ")
        return f"{first_name}, your {person.lower()} asked you to {what} today."
    if person and action == "send_docs":
        return f"{first_name}, don't forget to {title[0].lower() + title[1:]}."
    return f"{first_name}, you have a reminder: {title}."


def _is_acknowledgement_only(text: str) -> bool:
    norm = re.sub(r"[^a-zA-Z\u0900-\u097F\s]", "", text.lower()).strip()
    ack_phrases = {
        "ok", "okay", "ok sir", "okay sir", "ok mam", "okay mam", "yes", "yes sir",
        "haan", "han", "haan sir", "hanji", "ji", "ji sir", "theek hai", "thik hai",
        "acha", "accha", "got it", "sure", "alright", "fine", "thanks", "thank you",
        "bye", "good morning", "hello", "hi", "hey", "shukriya", "dhanyawad",
    }
    return norm in ack_phrases or len(norm) < 4


def _is_question_only(text: str) -> bool:
    t = text.strip().lower()
    if t.endswith("?"):
        return True
    return bool(re.match(r"^(what|when|where|why|who|how|kya|kab|kahan|kyun|kaise|mujhe yaad nahi)\b", t))


def analyze_locally(
    transcript: str,
    user_name: str = "User",
    reference: datetime | None = None,
    tz_name: str = "Asia/Kolkata",
) -> dict[str, Any]:
    """Run real local NLP extraction over English, Hindi, or Hinglish text."""
    ref = reference or local_now(tz_name)
    lines = _split_lines(transcript)
    people_map = _extract_people(lines, user_name=user_name)

    memories: list[dict[str, Any]] = []
    tasks: list[dict[str, Any]] = []
    reminders: list[dict[str, Any]] = []
    events: list[dict[str, Any]] = []
    important_info: list[str] = []
    commitments: list[str] = []
    follow_ups: list[str] = []
    tags: list[str] = []

    seen_task_keys: set[str] = set()
    seen_memory_keys: set[str] = set()
    seen_event_keys: set[str] = set()

    for idx, item in enumerate(lines):
        speaker = item["speaker"]
        text = item["text"]
        if not text or _is_acknowledgement_only(text):
            continue
        if _is_question_only(text):
            continue

        lower = text.lower()
        person = _pick_primary_person(text, speaker, people_map, user_name=user_name)
        parsed_date, date_phrase = parse_date(text, reference=ref, tz_name=tz_name)
        parsed_time, time_phrase = parse_time(text)
        action = _detect_action(text)
        priority = _detect_priority(text, action)

        # Build human-readable source context
        source_ctx = f'{speaker}: "{text}"' if speaker else f'"{text}"'

        # 1. Birthday rule -> MEMORY + EVENT with suggest_reminder=True (NO immediate alarm!)
        if BIRTHDAY_WORDS.search(text):
            bday_title = f"{person}'s birthday" if person else "Birthday"
            if parsed_date:
                bday_str = parsed_date.strftime("%B %d")
                mem_content = f"{person}'s birthday is {bday_str}." if person else f"Birthday on {bday_str}: {text}"
                ev_key = f"bday:{(person or '').lower()}:{parsed_date.isoformat()}"
                if ev_key not in seen_event_keys:
                    seen_event_keys.add(ev_key)
                    events.append({
                        "title": bday_title,
                        "description": mem_content,
                        "event_type": "birthday",
                        "event_date": parsed_date.isoformat(),
                        "event_time": None,
                        "person_name": person,
                        "suggest_reminder": True,
                        "source_context": source_ctx,
                    })
                    if person and person.lower() in people_map:
                        fact = f"Birthday: {bday_str}"
                        if fact not in people_map[person.lower()]["facts"]:
                            people_map[person.lower()]["facts"].append(fact)
            else:
                mem_content = text
            mem_key = bday_title.lower()
            if mem_key not in seen_memory_keys:
                seen_memory_keys.add(mem_key)
                memories.append({
                    "type": "MEMORY",
                    "title": bday_title,
                    "content": mem_content,
                    "person_name": person,
                    "importance": "memory",
                    "source_context": source_ctx,
                    "metadata": {"kind": "birthday", "suggest_reminder": True},
                })
                tags.append("Birthday memory")
            continue

        # 2. Wedding / Appointment / Meeting Event
        is_wedding = bool(WEDDING_WORDS.search(text))
        is_meeting = bool(MEETING_WORDS.search(text))
        if (is_wedding or is_meeting) and parsed_date:
            ev_type = "wedding" if is_wedding else ("appointment" if "appointment" in lower else "meeting")
            if ev_type == "appointment" and person:
                ev_title = f"{person} appointment"
            elif ev_type == "wedding" and person:
                ev_title = f"{person}'s wedding"
            elif ev_type == "meeting" and person:
                ev_title = f"Meeting with {person}"
            else:
                ev_title = _clean_object(text, person)[:70] or ev_type.title()

            ev_key = f"{ev_type}:{ev_title.lower()}:{parsed_date.isoformat()}"
            if ev_key not in seen_event_keys:
                seen_event_keys.add(ev_key)
                events.append({
                    "title": ev_title,
                    "description": text,
                    "event_type": ev_type,
                    "event_date": parsed_date.isoformat(),
                    "event_time": parsed_time.strftime("%H:%M") if parsed_time else None,
                    "person_name": person,
                    "suggest_reminder": is_wedding,
                    "source_context": source_ctx,
                })
                tags.append(ev_type.title())

                if ev_type in {"meeting", "appointment"}:
                    sched_dt = combine_to_utc(parsed_date, parsed_time or time(9, 0), tz_name)
                    reminders.append({
                        "title": ev_title,
                        "message": f"{user_name.split()[0]}, you have {ev_title.lower()} scheduled.",
                        "person_name": person,
                        "due_date": parsed_date.isoformat(),
                        "due_time": (parsed_time or time(9, 0)).strftime("%H:%M"),
                        "scheduled_at_iso": sched_dt.isoformat(),
                        "priority": "high" if ev_type == "appointment" else "medium",
                        "notification_type": "voice+notification" if ev_type == "appointment" else "notification",
                        "repeat_rule": "none",
                        "action_type": "general",
                        "source_context": source_ctx,
                    })
                else:
                    memories.append({
                        "type": "EVENT",
                        "title": ev_title,
                        "content": text,
                        "person_name": person,
                        "importance": "medium",
                        "source_context": source_ctx,
                        "metadata": {"event_type": ev_type},
                    })
            if not action or action == "meet":
                continue

        # 3. Fact / Preference / Note memory (no imperative future action)
        if PREFERENCE_WORDS.search(text) and not parsed_date and action not in {"call", "submit", "pay", "send_docs"}:
            note_title = f"{person} preference" if person else _clean_object(text, person)[:60]
            if "pdf" in lower:
                note_title = f"{person or 'Project'} PDF preference"
            mem_key = note_title.lower()
            if mem_key not in seen_memory_keys:
                seen_memory_keys.add(mem_key)
                memories.append({
                    "type": "NOTE",
                    "title": note_title,
                    "content": text,
                    "person_name": person,
                    "importance": "memory",
                    "source_context": source_ctx,
                })
                important_info.append(text)
                if person and person.lower() in people_map:
                    people_map[person.lower()]["facts"].append(text)
                tags.append("Important note")
            continue

        # 4. Task & Commitment & Automatic Reminder Detection
        is_commitment = bool(
            action
            or re.search(
                r"\b(karna\s+hai|karni\s+hai|karne\s+hain|bhejna\s+hai|bhejne\s+hain|dikha\s+dena|dikhana\s+hai|need\s+to|have\s+to|must|should|don'?t\s+forget|yaad\s+dila|remind|deadline|submit|promise|promised)\b|करना|दिखा|भेजना|भूलना",
                lower,
            )
            or (parsed_date is not None and parsed_date >= ref.date())
        )

        if is_commitment:
            title, action_type = _build_task_title(text, action, person)
            t_key = f"{title.lower()}:{parsed_date.isoformat() if parsed_date else ''}"
            if t_key in seen_task_keys:
                continue
            seen_task_keys.add(t_key)

            effective_date = parsed_date or ref.date()
            effective_time = parsed_time

            desc = text
            if person and person.lower() not in desc.lower():
                desc = f"{person}: {text}"

            task_obj = {
                "title": title,
                "description": desc,
                "person_name": person,
                "due_date": effective_date.isoformat() if (parsed_date or parsed_time) else None,
                "due_time": effective_time.strftime("%H:%M") if effective_time else None,
                "priority": priority,
                "source_context": source_ctx,
                "action_type": action_type,
            }
            tasks.append(task_obj)
            tags.append("Task")

            # Check if next line is an acknowledgement ("Okay sir") -> explicit commitment
            if idx + 1 < len(lines) and _is_acknowledgement_only(lines[idx + 1]["text"]):
                commitments.append(f"{title} ({lines[idx + 1]['speaker'] or user_name} agreed)")
            elif re.search(r"\b(i will|i'll|karunga|karungi|karna hai|promise)\b", lower):
                commitments.append(title)

            if person:
                follow_ups.append(f"Follow up with {person}: {title}")

            # Automatically create context-aware reminder when future action/deadline/time exists
            if parsed_date or parsed_time or action in {"call", "show_project", "submit", "send_docs", "pay"}:
                rem_date = effective_date
                rem_time = effective_time or (time(10, 0) if rem_date > ref.date() else time(min(23, (ref.hour + 1) % 24), 0))
                if rem_date == ref.date() and not parsed_time and ref.hour >= 23:
                    rem_date = ref.date() + timedelta(days=1)
                    rem_time = time(9, 0)
                sched_dt = combine_to_utc(rem_date, rem_time, tz_name)
                notif_mode = "alarm" if priority == "critical" else ("voice+notification" if priority == "high" or action == "call" else "notification")
                rem_msg = _build_reminder_message(user_name, title, person, text, action, speaker)
                reminders.append({
                    "title": title,
                    "message": rem_msg,
                    "person_name": person,
                    "due_date": rem_date.isoformat(),
                    "due_time": rem_time.strftime("%H:%M"),
                    "scheduled_at_iso": sched_dt.isoformat(),
                    "priority": priority,
                    "notification_type": notif_mode,
                    "repeat_rule": "none",
                    "action_type": action_type,
                    "source_context": source_ctx,
                })
                if date_phrase:
                    tags.append(f"{date_phrase.title()} deadline")
                elif time_phrase:
                    tags.append(f"Time: {time_phrase}")
                if "project" in lower:
                    m_cp = re.search(r"(class\s+\d+\s+project)", lower)
                    tags.append(m_cp.group(1).title() if m_cp else "Project")
            continue

        # 5. Otherwise store substantive statements as general MEMORY
        if len(text.split()) >= 4:
            mem_title = _clean_object(text, person)[:65]
            if mem_title.lower() not in seen_memory_keys:
                seen_memory_keys.add(mem_title.lower())
                memories.append({
                    "type": "MEMORY",
                    "title": mem_title,
                    "content": text,
                    "person_name": person,
                    "importance": "memory",
                    "source_context": source_ctx,
                })
                important_info.append(text)

    # Add detected people names into tags
    for p_info in people_map.values():
        tags.append(p_info["name"])

    # Deduplicate tags preserving order
    unique_tags = list(dict.fromkeys(tags))

    # Build concise summary
    parts = []
    if people_map:
        names = ", ".join(p["name"] for p in list(people_map.values())[:3])
        parts.append(f"Involved {names}.")
    if tasks:
        parts.append(f"Detected {len(tasks)} task(s): " + "; ".join(t["title"] for t in tasks[:3]) + ".")
    if events:
        parts.append(f"Noted {len(events)} event(s): " + "; ".join(e["title"] for e in events[:2]) + ".")
    if memories and not tasks and not events:
        parts.append(f"Saved {len(memories)} memory item(s).")
    if reminders:
        parts.append(f"Scheduled {len(reminders)} context-aware reminder(s).")
    summary = " ".join(parts) if parts else "Conversation saved locally."

    return {
        "summary": summary,
        "detected_tags": unique_tags,
        "memories": memories,
        "tasks": tasks,
        "reminders": reminders,
        "events": events,
        "people": list(people_map.values()),
        "important_information": important_info,
        "commitments": commitments,
        "follow_ups": follow_ups,
        "provider_used": "local",
    }
