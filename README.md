# AI REMINDER

**“You Talk. We Remember.”**

A privacy-first, local-first personal AI memory and reminder assistant. Talk normally in **English, Hindi, or Hinglish** — AI REMINDER listens during consented conversations, understands what matters, stores structured memories, tracks people, creates context-aware reminders, and reminds you at the right time via notification, alarm, or voice.

---

## Key Features

- **Privacy-First / Local-First Default**: All data stays local by default (`SQLite` out of the box, `PostgreSQL` ready). Fernet encryption at rest protects stored transcripts and memories. Raw audio is **not** stored permanently by default.
- **Visible Recording Consent**: Persistent pulsing `🔴 RECORDING` banner and explicit consent notice. Zero stealth recording.
- **Hinglish / Hindi / English AI Extraction**: Automatically detects People, Tasks, Deadlines, Times, Events, Commitments, Follow-ups, Important Information, and Smart Priorities — returning Pydantic-validated structured JSON.
- **Context-Aware Memory Intelligence**:
  - Actionable commitments (e.g., *"Teacher: Shiv, Friday ko Class 6 ka project mujhe dikha dena."*) automatically create a task + context-aware voice/notification reminder.
  - Pure memories (e.g., *"Rahul ka birthday 25 December hai."*) are saved as a `MEMORY` + `EVENT` with `suggest_reminder=true` instead of spamming immediate alarms.
  - Follow-ups support **Done**, **Snooze** (10m / 30m / 1h / Tomorrow / Custom), **Cancel**, **View Context**, **Call Now**, and automatic priority escalation after 3 snoozes.
- **Ask My Memory & “I FORGOT”**: Natural-language search with offline concept expansion (*"school project"* matches *"Class 6 project"*) and source citations.
- **People Memory**: Profiles for Teacher, Rahul, Agent, etc., with pending tasks, facts, events, conversations, and **Forget this person**.
- **Privacy Center**: App Lock PIN, encryption toggle, audio/transcript/memory retention limits, explicit Cloud AI consent opt-in, JSON data export, audit log, and **Delete All Data**.
- **Replaceable Provider Abstractions**:
  - `SpeechToTextProvider` (Browser Web Speech API, optional `faster-whisper`, optional Cloud STT)
  - `TextToSpeechProvider` (Browser SpeechSynthesis, optional `pyttsx3`)
  - `CloudLLMExtractor` (optional OpenAI-compatible JSON endpoint behind explicit user consent)
  - `NotificationProvider` (In-app, Browser Notification, Alarm, Voice, Push stub)
  - Future AI agent interfaces (`CallingAgent`, `WhatsAppAgent`, `EmailAgent`, `CalendarAgent`)

---

## Quick Start (Local MVP — Windows / macOS / Linux)

No Docker, Redis, or PostgreSQL installation is required to run locally.

### Windows (One-Click)
Double-click `start.bat` or run:
```powershell
cd "E:\ai reminder\backend"
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

### Manual Setup (Any OS)
```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp ../.env.example ../.env
alembic upgrade head
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

Open **http://127.0.0.1:8000** in your browser.
- Interactive REST API docs (Swagger UI): **http://127.0.0.1:8000/docs**
- Click **“Try Demo Mode (Teacher, Rahul, Agent)”** on the login page to explore immediately.
  - Demo credentials: `demo@aireminder.local` / `demo1234`

---

## Production Stack (PostgreSQL + Redis + Celery)

A complete `docker-compose.yml` is included for running with PostgreSQL, Redis, Celery worker, and Celery beat:

```bash
docker compose up --build
```

Environment variables are documented in `.env.example`.

---

## Running Tests

```powershell
cd "E:\ai reminder\backend"
.\.venv\Scripts\pytest.exe -v
```

---

## Architecture Overview

```
backend/
├── alembic/                 # Database migrations (all 13 relational tables)
├── app/
│   ├── api/                 # FastAPI REST routers (auth, assistant, conversations, memories, tasks, reminders, events, people, notifications, privacy, settings, agents)
│   ├── ai/                  # Providers (STT/TTS/LLM), Hinglish NLP extractor, ConversationAnalyzer, SemanticSearchService
│   ├── auth/                # scrypt password hashing, HS256 JWT, ownership deps, rate limiter
│   ├── database/            # SQLAlchemy engine & session (SQLite MVP / PostgreSQL ready)
│   ├── memory/              # Encrypted memory & people persistence service
│   ├── models/              # All 13 relational ORM tables
│   ├── notifications/       # Extensible multi-channel notification provider
│   ├── reminders/           # Lifecycle, snooze escalation & due trigger engine
│   ├── scheduler/           # Celery + Redis tasks AND in-process fallback scheduler
│   ├── schemas/             # Pydantic validation schemas
│   ├── services/            # Conversation pipeline, briefing, privacy center, demo seed, future agents
│   └── utils/               # Fernet encryption, privacy-safe logging, Hindi/English/Hinglish date/time parser
└── tests/                   # End-to-end pytest suite
frontend/
├── index.html               # Single-page shell with all 15 views, recording banner & reminder trigger overlay
├── manifest.json            # PWA manifest
├── css/styles.css           # Modern minimal responsive design (desktop, tablet, mobile)
└── js/                      # Pure JS (no React): api.js, speech.js, notifications.js, views.js, app.js
```

---

## Security & Privacy Rules

- Every database query strictly filters by `user_id == current_user.id`.
- Passwords and PINs use salted `scrypt` memory-hard hashing.
- Privacy-safe logging redacts tokens, API keys, passwords, and PINs automatically.
- No raw conversation transcripts are sent to external APIs unless **both** a server key is configured **and** the user explicitly enables **AI Cloud Processing** in the Privacy Center.
- Deleted memories, conversations, and forgotten people are permanently removed from database and search results.
