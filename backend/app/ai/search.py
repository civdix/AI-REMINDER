"""Semantic search (concept-expanded TF scoring) and Ask My Memory / I Forgot engine."""

from __future__ import annotations

import math
import re
from collections import Counter
from datetime import date, timedelta
from typing import Any

from sqlalchemy.orm import Session

from app.models.entities import (
    Conversation,
    Event,
    Memory,
    Person,
    Reminder,
    Task,
    Transcript,
)
from app.utils.crypto import decrypt_text
from app.utils.datetime_parser import format_human_date, local_now

# Concept synonym groups for real offline semantic matching (English + Hindi + Hinglish)
CONCEPT_GROUPS: list[set[str]] = [
    {"school", "class", "project", "assignment", "homework", "presentation", "submission", "submit", "report", "pdf", "vidyalaya", "kaksha"},
    {"teacher", "sir", "madam", "mam", "professor", "guru", "adhyapak"},
    {"call", "phone", "ring", "baat", "talk", "contact", "dial", "speak", "kyun"},
    {"document", "documents", "doc", "docs", "file", "files", "pdf", "paper", "papers", "kagaz"},
    {"send", "share", "bhej", "bhejna", "bhejne", "email", "mail", "forward", "whatsapp"},
    {"birthday", "bday", "janamdin", "janmdin", "wish", "gift", "party"},
    {"doctor", "clinic", "hospital", "appointment", "health", "medicine", "checkup", "dawai"},
    {"meeting", "meet", "sync", "discussion", "schedule", "appointment", "milna"},
    {"money", "pay", "payment", "bill", "fee", "fees", "rent", "paisa", "paise", "transfer"},
    {"forget", "forgot", "yaad", "remember", "pending", "remaining", "baki", "baaki", "left"},
    {"tomorrow", "kal", "next"},
    {"today", "aaj", "aj"},
    {"yesterday", "beeta", "pichle"},
    {"friend", "dost", "buddy", "rahul"},
    {"agent", "broker", "representative", "advisor"},
    {"wedding", "marriage", "shaadi", "shadi", "anniversary"},
    {"buy", "purchase", "shop", "kharid", "market", "bring"},
]

STOPWORDS = {
    "the", "a", "an", "is", "are", "was", "were", "to", "of", "in", "on", "for", "and", "or",
    "what", "did", "do", "does", "my", "me", "i", "you", "we", "have", "has", "had", "be",
    "need", "that", "this", "it", "at", "by", "from", "with", "about", "there", "please",
    "kya", "hai", "hain", "tha", "thi", "the", "maine", "mere", "mera", "meri", "mujhe",
    "ko", "ka", "ki", "ke", "se", "mein", "me", "ne", "bola", "boli", "baat", "karna",
    "karni", "karne", "hu", "hoon", "yaad", "nahi", "aa", "raha", "rahi", "tell", "say", "said",
}


def _tokenize(text: str) -> list[str]:
    words = re.findall(r"[a-zA-Z0-9\u0900-\u097F]+", (text or "").lower())
    return [w for w in words if len(w) >= 2 and w not in STOPWORDS]


def _expand_concepts(tokens: list[str]) -> set[str]:
    expanded = set(tokens)
    for tok in tokens:
        for group in CONCEPT_GROUPS:
            if tok in group:
                expanded.update(group)
    return expanded


def _semantic_score(query_tokens: list[str], query_expanded: set[str], doc_text: str) -> float:
    if not doc_text:
        return 0.0
    doc_tokens = _tokenize(doc_text)
    if not doc_tokens:
        return 0.0
    doc_set = set(doc_tokens)
    tf = Counter(doc_tokens)
    score = 0.0
    # Exact token matches (strongest)
    for qt in query_tokens:
        if qt in doc_set:
            score += 3.0 + math.log1p(tf[qt])
        elif any(dt.startswith(qt) or qt.startswith(dt) for dt in doc_set if len(dt) >= 4 and len(qt) >= 4):
            score += 2.0
    # Concept/synonym expansion matches
    for eq in query_expanded:
        if eq in doc_set and eq not in query_tokens:
            score += 1.4
    # Substring phrase bonus
    if len(query_tokens) >= 2:
        phrase = " ".join(query_tokens)
        if phrase in doc_text.lower():
            score += 4.0
    # Normalize mildly so short exact hits rank above long noisy docs
    return score / math.sqrt(max(1.0, len(doc_tokens) / 8.0))


class SemanticSearchService:
    """Searches all of a user's owned memories, tasks, reminders, events, people, and conversations."""

    @staticmethod
    def search(db: Session, user_id: str, query: str, limit: int = 20) -> list[dict[str, Any]]:
        q_tokens = _tokenize(query)
        q_expanded = _expand_concepts(q_tokens)
        if not q_tokens:
            return []

        people = {
            p.id: p.name
            for p in db.query(Person).filter(Person.user_id == user_id).all()
        }
        conv_dates = {
            c.id: c.recorded_at
            for c in db.query(Conversation).filter(Conversation.user_id == user_id).all()
        }

        results: list[dict[str, Any]] = []

        # Memories
        for m in db.query(Memory).filter(Memory.user_id == user_id).all():
            content = decrypt_text(m.content)
            p_name = people.get(m.person_id, "")
            haystack = f"{m.title} {content} {m.type} {p_name} {m.source_context or ''}"
            sc = _semantic_score(q_tokens, q_expanded, haystack)
            if sc > 0.5:
                results.append({
                    "kind": "memory",
                    "subtype": m.type,
                    "id": m.id,
                    "title": m.title,
                    "content": content,
                    "person_name": p_name or None,
                    "importance": m.importance,
                    "source_context": m.source_context,
                    "source_conversation_id": m.source_conversation_id,
                    "timestamp": m.created_at.isoformat(),
                    "score": round(sc, 3),
                })

        # Tasks
        for t in db.query(Task).filter(Task.user_id == user_id).all():
            p_name = people.get(t.person_id, "")
            haystack = f"{t.title} {t.description or ''} {p_name} {t.priority} {t.source_context or ''}"
            sc = _semantic_score(q_tokens, q_expanded, haystack)
            if sc > 0.5:
                results.append({
                    "kind": "task",
                    "subtype": t.status,
                    "id": t.id,
                    "title": t.title,
                    "content": t.description or t.title,
                    "person_name": p_name or None,
                    "due_date": t.due_date,
                    "due_time": t.due_time,
                    "priority": t.priority,
                    "status": t.status,
                    "source_context": t.source_context,
                    "source_conversation_id": t.source_conversation_id,
                    "timestamp": t.created_at.isoformat(),
                    "score": round(sc + (0.4 if t.status == "pending" else 0.0), 3),
                })

        # Reminders
        for r in db.query(Reminder).filter(Reminder.user_id == user_id).all():
            p_name = people.get(r.person_id, "")
            haystack = f"{r.title} {r.message} {p_name} {r.source_context or ''}"
            sc = _semantic_score(q_tokens, q_expanded, haystack)
            if sc > 0.5:
                results.append({
                    "kind": "reminder",
                    "subtype": r.status,
                    "id": r.id,
                    "title": r.title,
                    "content": r.message,
                    "person_name": p_name or None,
                    "scheduled_at": r.scheduled_at.isoformat(),
                    "priority": r.priority,
                    "status": r.status,
                    "source_context": r.source_context,
                    "source_conversation_id": r.source_conversation_id,
                    "timestamp": r.scheduled_at.isoformat(),
                    "score": round(sc, 3),
                })

        # Events
        for e in db.query(Event).filter(Event.user_id == user_id).all():
            p_name = people.get(e.person_id, "")
            haystack = f"{e.title} {e.description or ''} {e.event_type} {p_name} {e.source_context or ''}"
            sc = _semantic_score(q_tokens, q_expanded, haystack)
            if sc > 0.5:
                results.append({
                    "kind": "event",
                    "subtype": e.event_type,
                    "id": e.id,
                    "title": e.title,
                    "content": e.description or f"{e.event_type.title()} on {e.event_date}",
                    "person_name": p_name or None,
                    "event_date": e.event_date,
                    "event_time": e.event_time,
                    "source_context": e.source_context,
                    "source_conversation_id": e.source_conversation_id,
                    "timestamp": e.created_at.isoformat(),
                    "score": round(sc, 3),
                })

        # Conversations & transcripts
        for c in db.query(Conversation).filter(Conversation.user_id == user_id).all():
            lines = db.query(Transcript).filter(
                Transcript.conversation_id == c.id,
                Transcript.user_id == user_id,
            ).order_by(Transcript.sequence_no).all()
            full_text = " ".join(f"{l.speaker}: {decrypt_text(l.text)}" for l in lines)
            haystack = f"{c.title} {c.summary or ''} {full_text}"
            sc = _semantic_score(q_tokens, q_expanded, haystack)
            if sc > 0.6:
                rec_dt = conv_dates.get(c.id, c.created_at)
                results.append({
                    "kind": "conversation",
                    "subtype": c.source_type,
                    "id": c.id,
                    "title": c.title,
                    "content": c.summary or full_text[:200],
                    "source_context": full_text[:240],
                    "source_conversation_id": c.id,
                    "timestamp": rec_dt.isoformat() if rec_dt else c.created_at.isoformat(),
                    "score": round(sc, 3),
                })

        results.sort(key=lambda x: x["score"], reverse=True)
        return results[:limit]

    @staticmethod
    def ask_my_memory(
        db: Session,
        user_id: str,
        query: str,
        tz_name: str = "Asia/Kolkata",
    ) -> dict[str, Any]:
        """Answer natural language English/Hindi/Hinglish memory queries directly from DB."""
        now = local_now(tz_name)
        today = now.date()
        tomorrow = today + timedelta(days=1)
        yesterday = today - timedelta(days=1)
        lower = query.lower()

        # Intent 1: Today / Tomorrow / Yesterday / This week schedule
        wants_tomorrow = bool(re.search(r"\b(tomorrow|tmrw|kal)\b", lower)) and not bool(
            re.search(r"\b(yesterday|beeta|tha\b.*kya\s+baat|bola\s+tha)\b", lower)
        )
        wants_today = bool(re.search(r"\b(today|aaj|aj)\b", lower))
        wants_yesterday = bool(re.search(r"\b(yesterday|kal\s+kya\s+discuss)\b", lower))
        wants_week = bool(re.search(r"\b(this\s+week|is\s+week|is\s+hafte|pending\s+tasks?)\b", lower))
        wants_month = re.search(r"\b(january|february|march|april|may|june|july|august|september|october|november|december)\b", lower)
        wants_why_call = bool(re.search(r"\b(kyun|why)\b", lower) and re.search(r"\b(call|phone)\b", lower))

        # Check if query asks about a specific date bucket
        if wants_tomorrow and not wants_why_call:
            items = SemanticSearchService._collect_date_items(db, user_id, tomorrow)
            if not items:
                return {
                    "query": query,
                    "answer": f"You don't have any tasks, reminders, or events scheduled for tomorrow ({tomorrow.strftime('%B %d')}).",
                    "items": [],
                    "sources": [],
                }
            lines = [f"Tomorrow ({tomorrow.strftime('%A, %B %d')}) you have {len(items)} important item(s):"]
            for it in items:
                prefix = f"{it['time']}: " if it.get("time") else ""
                lines.append(f"• {prefix}{it['title']}")
            return {"query": query, "answer": "\n".join(lines), "items": items, "sources": items}

        if wants_today and not wants_why_call:
            items = SemanticSearchService._collect_date_items(db, user_id, today)
            pending = db.query(Task).filter(
                Task.user_id == user_id,
                Task.status == "pending",
            ).all()
            if not items and not pending:
                return {
                    "query": query,
                    "answer": "Your day is clear! No reminders or pending tasks for today.",
                    "items": [],
                    "sources": [],
                }
            lines = [f"Today ({today.strftime('%A, %B %d')}), you have {len(items)} scheduled item(s):"]
            for it in items:
                prefix = f"{it['time']}: " if it.get("time") else ""
                lines.append(f"• {prefix}{it['title']}")
            extra_pending = [t for t in pending if t.due_date != today.isoformat()]
            if extra_pending:
                lines.append(f"\nAlso {len(extra_pending)} pending task(s):")
                for t in extra_pending[:5]:
                    lines.append(f"• {t.title}")
            return {"query": query, "answer": "\n".join(lines), "items": items, "sources": items}

        if wants_yesterday:
            convs = db.query(Conversation).filter(Conversation.user_id == user_id).order_by(Conversation.recorded_at.desc()).all()
            y_convs = [c for c in convs if c.recorded_at.astimezone(now.tzinfo).date() == yesterday]
            if y_convs:
                lines = [f"Yesterday ({yesterday.strftime('%B %d')}), you had {len(y_convs)} conversation(s):"]
                sources = []
                for c in y_convs:
                    lines.append(f"• {c.title}: {c.summary or 'Saved conversation.'}")
                    sources.append({
                        "kind": "conversation",
                        "id": c.id,
                        "title": c.title,
                        "content": c.summary or "",
                        "timestamp": c.recorded_at.isoformat(),
                    })
                return {"query": query, "answer": "\n".join(lines), "items": sources, "sources": sources}

        if wants_week and not wants_month:
            tasks = db.query(Task).filter(Task.user_id == user_id, Task.status == "pending").order_by(Task.due_date.asc().nullslast()).all()
            if not tasks:
                return {"query": query, "answer": "You have no pending tasks this week!", "items": [], "sources": []}
            lines = [f"You have {len(tasks)} pending task(s):"]
            sources = []
            for t in tasks[:10]:
                due = format_human_date(t.due_date, today)
                lines.append(f"• {t.title} ({due}{f' at {t.due_time}' if t.due_time else ''})")
                sources.append({
                    "kind": "task",
                    "id": t.id,
                    "title": t.title,
                    "content": t.description or t.title,
                    "due_date": t.due_date,
                    "due_time": t.due_time,
                    "priority": t.priority,
                    "source_context": t.source_context,
                })
            return {"query": query, "answer": "\n".join(lines), "items": sources, "sources": sources}

        # Intent 2: Specific month query (e.g. "December mein maine kya important decide kiya?")
        if wants_month:
            month_name = wants_month.group(1)
            month_map = {
                "january": 1, "february": 2, "march": 3, "april": 4, "may": 5, "june": 6,
                "july": 7, "august": 8, "september": 9, "october": 10, "november": 11, "december": 12,
            }
            m_num = month_map[month_name]
            mems = [
                m for m in db.query(Memory).filter(Memory.user_id == user_id).all()
                if m.created_at.month == m_num
            ]
            evs = [
                e for e in db.query(Event).filter(Event.user_id == user_id).all()
                if e.event_date and len(e.event_date) >= 7 and int(e.event_date[5:7]) == m_num
            ]
            if mems or evs:
                lines = [f"Here is what I found for {month_name.title()}:"]
                sources = []
                for e in evs[:5]:
                    lines.append(f"• Event: {e.title} ({e.event_date})")
                    sources.append({"kind": "event", "id": e.id, "title": e.title, "content": e.description or e.title, "source_context": e.source_context})
                for m in mems[:6]:
                    c = decrypt_text(m.content)
                    lines.append(f"• Memory: {m.title} — {c[:120]}")
                    sources.append({"kind": "memory", "id": m.id, "title": m.title, "content": c, "source_context": m.source_context})
                return {"query": query, "answer": "\n".join(lines), "items": sources, "sources": sources}

        # Intent 3: Person-centric query or general semantic search
        matched_person = None
        for p in db.query(Person).filter(Person.user_id == user_id).all():
            if p.name.lower() in lower or (p.role and p.role.lower() in lower and p.role.lower() != "contact"):
                matched_person = p
                break

        search_hits = SemanticSearchService.search(db, user_id, query, limit=8)

        if wants_why_call and search_hits:
            top = next((h for h in search_hits if h["kind"] in {"reminder", "task", "conversation"}), search_hits[0])
            ctx = top.get("source_context") or top.get("content") or ""
            ts_note = ""
            if top.get("source_conversation_id"):
                conv = db.query(Conversation).filter(Conversation.id == top["source_conversation_id"], Conversation.user_id == user_id).first()
                if conv:
                    ts_note = f" (from your conversation on {conv.recorded_at.astimezone(now.tzinfo).strftime('%B %d at %I:%M %p')})"
            answer = f"{top['content']}{ts_note}"
            if ctx and ctx != top["content"]:
                answer += f'\nContext: {ctx}'
            return {"query": query, "answer": answer, "items": search_hits, "sources": search_hits[:5]}

        if matched_person:
            p_tasks = db.query(Task).filter(Task.user_id == user_id, Task.person_id == matched_person.id, Task.status == "pending").all()
            p_mems = db.query(Memory).filter(Memory.user_id == user_id, Memory.person_id == matched_person.id).all()
            p_evs = db.query(Event).filter(Event.user_id == user_id, Event.person_id == matched_person.id).all()
            lines = [f"Here's what I remember about {matched_person.name} ({matched_person.role}):"]
            sources = []
            for t in p_tasks:
                due = format_human_date(t.due_date, today)
                lines.append(f"• Pending task: {t.title} ({due})")
                sources.append({"kind": "task", "id": t.id, "title": t.title, "content": t.description or t.title, "source_context": t.source_context})
            for m in p_mems:
                c = decrypt_text(m.content)
                lines.append(f"• Memory: {c}")
                sources.append({"kind": "memory", "id": m.id, "title": m.title, "content": c, "source_context": m.source_context})
            for e in p_evs:
                lines.append(f"• Event: {e.title} ({e.event_date})")
                sources.append({"kind": "event", "id": e.id, "title": e.title, "content": e.description or e.title, "source_context": e.source_context})
            if len(lines) > 1:
                return {"query": query, "answer": "\n".join(lines), "items": sources, "sources": sources}

        if not search_hits:
            return {
                "query": query,
                "answer": "I searched your memories, conversations, tasks, reminders, and events, but couldn't find a match yet. Try talking to AI or recording a conversation first.",
                "items": [],
                "sources": [],
            }

        lines = [f"I found {len(search_hits)} relevant memory item(s):"]
        for hit in search_hits[:5]:
            label = hit["kind"].title()
            lines.append(f"• [{label}] {hit['title']}: {hit['content'][:140]}")
        return {"query": query, "answer": "\n".join(lines), "items": search_hits, "sources": search_hits[:5]}

    @staticmethod
    def _collect_date_items(db: Session, user_id: str, target_date: date) -> list[dict[str, Any]]:
        date_str = target_date.isoformat()
        items: list[dict[str, Any]] = []
        tasks = db.query(Task).filter(Task.user_id == user_id, Task.due_date == date_str, Task.status == "pending").all()
        for t in tasks:
            items.append({
                "kind": "task",
                "id": t.id,
                "title": t.title,
                "time": t.due_time or "",
                "priority": t.priority,
                "source_context": t.source_context,
            })
        rems = db.query(Reminder).filter(
            Reminder.user_id == user_id,
            Reminder.status.in_(["scheduled", "snoozed", "triggered"]),
        ).all()
        seen_titles = {x["title"].lower() for x in items}
        for r in rems:
            if r.scheduled_at.date() == target_date and r.title.lower() not in seen_titles:
                items.append({
                    "kind": "reminder",
                    "id": r.id,
                    "title": r.title,
                    "time": r.scheduled_at.strftime("%H:%M"),
                    "priority": r.priority,
                    "source_context": r.source_context,
                })
        evs = db.query(Event).filter(Event.user_id == user_id, Event.event_date == date_str).all()
        for e in evs:
            if e.title.lower() not in seen_titles:
                items.append({
                    "kind": "event",
                    "id": e.id,
                    "title": e.title,
                    "time": e.event_time or "",
                    "priority": "medium",
                    "source_context": e.source_context,
                })
        items.sort(key=lambda x: x["time"] or "99:99")
        return items
