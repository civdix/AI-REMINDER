"""End-to-end test suite for AI REMINDER."""

from __future__ import annotations


def _register_and_headers(client, email: str, name: str = "Shiv", password: str = "secure123"):
    resp = client.post(
        "/api/auth/register",
        json={"name": name, "email": email, "password": password, "consent_accepted": True},
    )
    assert resp.status_code == 201, resp.text
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_health_and_frontend_served(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["tagline"] == "You Talk. We Remember."
    home = client.get("/")
    assert home.status_code == 200
    assert "AI REMINDER" in home.text


def test_teacher_hinglish_conversation_extraction(client):
    headers = _register_and_headers(client, "teacher_flow@test.local", name="Shiv")
    resp = client.post(
        "/api/conversations",
        headers=headers,
        json={
            "language": "hinglish",
            "consent_acknowledged": True,
            "transcript_text": (
                'Teacher: "Shiv, Friday ko Class 6 ka project mujhe dikha dena."\n'
                'Shiv: "Okay sir."'
            ),
            "auto_analyze": True,
        },
    )
    assert resp.status_code == 201, resp.text
    data = resp.json()
    assert data["counts"]["tasks"] >= 1
    assert data["counts"]["reminders"] >= 1
    assert any(p["name"] == "Teacher" for p in data["analysis"]["people"])
    assert any("class 6 project" in t["title"].lower() for t in data["analysis"]["tasks"])

    # Verify semantic search matches "school project" even though phrase wasn't literal
    search = client.get("/api/assistant/search?q=school+project", headers=headers)
    assert search.status_code == 200
    titles = " ".join(i["title"].lower() for i in search.json()["items"])
    assert "class 6 project" in titles


def test_birthday_memory_without_immediate_alarm(client):
    headers = _register_and_headers(client, "bday_flow@test.local", name="Shiv")
    resp = client.post(
        "/api/assistant/quick-capture",
        headers=headers,
        json={"text": "Rahul ka birthday 25 December hai."},
    )
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["counts"]["memories"] >= 1
    assert data["counts"]["events"] >= 1
    assert data["counts"]["reminders"] == 0, "Birthday must NOT auto-create an immediate alarm reminder"

    events = client.get("/api/events", headers=headers).json()["items"]
    bday = next(e for e in events if e["event_type"] == "birthday")
    assert bday["suggest_reminder"] is True


def test_call_agent_tomorrow_and_ask_memory(client):
    headers = _register_and_headers(client, "agent_flow@test.local", name="Shiv")
    resp = client.post(
        "/api/assistant/quick-capture",
        headers=headers,
        json={"text": "Kal 11 baje agent ko call karna hai regarding the project discussion."},
    )
    assert resp.status_code == 200, resp.text
    rems = client.get("/api/reminders", headers=headers).json()["items"]
    assert len(rems) >= 1
    assert rems[0]["action_type"] == "call"

    ask = client.post("/api/assistant/ask", headers=headers, json={"query": "Agent ko call kyun karna tha?"})
    assert ask.status_code == 200
    assert "agent" in ask.json()["answer"].lower()


def test_snooze_escalation_after_three_postpones(client):
    headers = _register_and_headers(client, "snooze_flow@test.local", name="Shiv")
    r_create = client.post(
        "/api/reminders",
        headers=headers,
        json={
            "title": "Water plants",
            "message": "Remember to water the plants.",
            "scheduled_at": "2027-01-01T10:00:00+00:00",
            "notification_type": "notification",
            "priority": "medium",
        },
    )
    assert r_create.status_code == 201
    rid = r_create.json()["id"]

    last = None
    for _ in range(3):
        s_resp = client.post(f"/api/reminders/{rid}/snooze", headers=headers, json={"minutes": 10})
        assert s_resp.status_code == 200
        last = s_resp.json()

    assert last["snooze_count"] == 3
    assert last["escalation_prompt"] is not None
    assert "3 times" in last["escalation_prompt"]


def test_strict_user_isolation(client):
    h_a = _register_and_headers(client, "alice@test.local", name="Alice")
    h_b = _register_and_headers(client, "bob@test.local", name="Bob")

    client.post(
        "/api/memories",
        headers=h_a,
        json={"type": "MEMORY", "title": "Alice secret", "content": "Private locker code 9999"},
    )

    b_mems = client.get("/api/memories", headers=h_b).json()["items"]
    assert len(b_mems) == 0

    b_search = client.get("/api/assistant/search?q=locker", headers=h_b).json()["items"]
    assert len(b_search) == 0


def test_privacy_pin_export_and_forget_all(client):
    headers = _register_and_headers(client, "privacy@test.local", name="Shiv")
    client.post(
        "/api/memories",
        headers=headers,
        json={"type": "NOTE", "title": "PDF format", "content": "Always submit reports in PDF."},
    )

    # Set PIN & verify
    client.patch("/api/settings", headers=headers, json={"new_pin": "4321"})
    assert client.post("/api/auth/verify-pin", headers=headers, json={"pin": "4321"}).status_code == 200
    assert client.post("/api/auth/verify-pin", headers=headers, json={"pin": "0000"}).status_code == 403

    # Export data
    exp = client.get("/api/privacy/export", headers=headers)
    assert exp.status_code == 200
    assert len(exp.json()["memories"]) == 1

    # Confirm phrase required
    bad = client.post("/api/privacy/delete-all", headers=headers, json={"confirm_phrase": "NOPE"})
    assert bad.status_code == 400

    # Delete all & verify removed from search too
    ok = client.post("/api/privacy/delete-all", headers=headers, json={"confirm_phrase": "DELETE"})
    assert ok.status_code == 200
    assert client.get("/api/memories", headers=headers).json()["items"] == []
    assert client.get("/api/assistant/search?q=PDF", headers=headers).json()["items"] == []


def test_demo_mode_and_dashboard(client):
    demo = client.post("/api/auth/demo")
    assert demo.status_code == 200, demo.text
    headers = {"Authorization": f"Bearer {demo.json()['access_token']}"}
    dash = client.get("/api/assistant/dashboard", headers=headers)
    assert dash.status_code == 200
    body = dash.json()
    assert body["stats"]["memories_count"] >= 1
    assert body["stats"]["pending_count"] >= 1
    assert body["stats"]["people_count"] >= 3
