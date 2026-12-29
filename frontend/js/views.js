/* HTML template helpers for all 15 AI REMINDER pages (XSS-safe escaping) */

function esc(val) {
  return String(val ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function priorityChip(p) {
  const key = (p || "medium").toLowerCase();
  const icons = { critical: "🔴", high: "🟠", medium: "🟡", low: "🟢", memory: "🔵" };
  return `<span class="chip chip-${esc(key)}">${icons[key] || "🔵"} ${esc(key)}</span>`;
}

function typeChip(t) {
  const key = (t || "MEMORY").toUpperCase();
  const cls = key.toLowerCase();
  return `<span class="chip chip-${esc(cls)}">${esc(key)}</span>`;
}

function fmtTime(iso) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  } catch { return iso; }
}

function fmtClock(sec) {
  const h = String(Math.floor(sec / 3600)).padStart(2, "0");
  const m = String(Math.floor((sec % 3600) / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  return `${h}:${m}:${s}`;
}

const views = {
  dashboard(data) {
    const nowItem = data.now_item;
    const todayItems = data.today_reminders || [];
    const pending = data.pending_tasks || [];
    const mems = data.important_memories || [];
    const suggested = data.suggested_events || [];

    return `
      <div class="stack">
        <section class="hero-panel">
          <div>
            <h1>${esc(data.greeting)}</h1>
            <p>${esc(data.today_display)} — Talk normally. AI handles the remembering.</p>
          </div>
          <div class="hero-actions">
            <button class="btn-talk-hero" onclick="app.navigate('record')">🎙️ TALK TO AI</button>
            <button class="btn-ask-hero" onclick="app.navigate('ask')">🧠 Ask My Memory</button>
          </div>
        </section>

        <form class="quick-capture-bar" onsubmit="app.handleQuickCapture(event)">
          <span>💬</span>
          <input id="quick-input" placeholder='Try: "Kal 11 baje agent ko call karna hai" or "Rahul ka birthday 25 December hai"' />
          <button type="submit" class="btn btn-primary btn-sm">Remember</button>
        </form>

        ${suggested.length ? `
          <div class="card">
            <h3>💡 Smart Memory Suggestion</h3>
            ${suggested.map((s) => `
              <div class="row-between mb-1">
                <span>${esc(s.prompt)}</span>
                <button class="btn btn-sm btn-soft" onclick="app.promoteEvent('${esc(s.id)}')">Create Reminder</button>
              </div>
            `).join("")}
          </div>
        ` : ""}

        <div class="grid-3">
          <div class="card">
            <div class="muted small">Today's Reminders</div>
            <div style="font-size:1.8rem;font-weight:800;">${data.stats.today_count}</div>
          </div>
          <div class="card">
            <div class="muted small">Pending Tasks</div>
            <div style="font-size:1.8rem;font-weight:800;">${data.stats.pending_count}</div>
          </div>
          <div class="card">
            <div class="muted small">Saved Memories</div>
            <div style="font-size:1.8rem;font-weight:800;">${data.stats.memories_count}</div>
          </div>
        </div>

        <div class="grid-2">
          <div class="stack">
            <div class="card now-card">
              <div class="row-between mb-1">
                <h3>🔴 NOW</h3>
                ${nowItem ? priorityChip(nowItem.priority) : ""}
              </div>
              ${nowItem ? `
                <div class="item-title" style="font-size:1.12rem;">${esc(nowItem.title)}</div>
                <div class="item-sub">${esc(nowItem.message)}</div>
                <div class="row mt-2">
                  <span class="time-pill">⏰ ${esc(nowItem.display_date)} • ${esc(nowItem.display_time)}</span>
                  <button class="btn btn-xs btn-primary" onclick="app.previewTrigger('${esc(nowItem.id)}')">Trigger Preview</button>
                  <button class="btn btn-xs btn-soft" onclick="app.markReminderDone('${esc(nowItem.id)}')">✓ Done</button>
                </div>
                ${nowItem.source_context ? `<div class="context-box">Source: ${esc(nowItem.source_context)}</div>` : ""}
              ` : `<p class="muted">Nothing urgent right now. Press 🎙️ TALK TO AI to capture something new.</p>`}
            </div>

            <div class="card">
              <div class="row-between mb-1">
                <h3>📅 TODAY</h3>
                <button class="btn btn-xs btn-soft" onclick="app.navigate('reminders')">See all</button>
              </div>
              <div class="stack">
                ${todayItems.length ? todayItems.map((r) => `
                  <div class="item-row">
                    <div>
                      <div class="row mb-1">
                        <span class="time-pill">${esc(r.display_time)}</span>
                        ${priorityChip(r.priority)}
                      </div>
                      <div class="item-title">${esc(r.title)}</div>
                      <div class="item-sub">${esc(r.message)}</div>
                    </div>
                    <button class="btn btn-sm btn-soft" onclick="app.markReminderDone('${esc(r.id)}')">✓</button>
                  </div>
                `).join("") : `<p class="muted">Your schedule for today is clear.</p>`}
              </div>
            </div>
          </div>

          <div class="stack">
            <div class="card">
              <div class="row-between mb-1">
                <h3>⚠ Pending Tasks</h3>
                <button class="btn btn-xs btn-soft" onclick="app.navigate('tasks')">Manage</button>
              </div>
              <div class="stack">
                ${pending.length ? pending.slice(0, 5).map((t) => `
                  <div class="item-row">
                    <div>
                      <div class="item-title">${esc(t.title)}</div>
                      <div class="item-sub">
                        ${t.due_date_human ? esc(t.due_date_human) : "No deadline"}
                        ${t.person_name ? ` • ${esc(t.person_name)}` : ""}
                      </div>
                    </div>
                    <div class="row">
                      ${priorityChip(t.priority)}
                      <button class="btn btn-sm btn-outline" onclick="app.completeTask('${esc(t.id)}')">✓</button>
                    </div>
                  </div>
                `).join("") : `<p class="muted">All caught up!</p>`}
              </div>
            </div>

            <div class="card">
              <h3>🧠 Important Memory &amp; Night Review</h3>
              ${mems.slice(0, 3).map((m) => `
                <div class="item-row mb-1">
                  <div>
                    <div class="item-title">${esc(m.title)}</div>
                    <div class="item-sub">${esc(m.content)}</div>
                  </div>
                  ${typeChip(m.type)}
                </div>
              `).join("") || `<p class="muted">No memories yet.</p>`}
              <div class="row mt-2">
                <button class="btn btn-soft btn-sm" onclick="app.openIForgot()">🧠 I FORGOT</button>
                <button class="btn btn-outline btn-sm" onclick="app.openNightReview()">🌙 Night Review</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  },

  record(state) {
    const lines = state.recLines || [];
    const tags = state.recTags || [];
    const statusText = state.recActive ? (state.recPaused ? "PAUSED" : "RECORDING") : "READY";
    return `
      <div class="stack">
        <div class="alert alert-info">
          <strong>Recording Consent Notice:</strong> AI REMINDER never records secretly. A visible
          <strong>🔴 RECORDING</strong> indicator is always shown. Please follow applicable laws and obtain consent
          from participants where required.
        </div>

        <section class="recorder-hero">
          <div class="recorder-status ${state.recActive && !state.recPaused ? "live" : ""}">
            <span class="rec-dot"></span> ${statusText}
          </div>
          <div class="recorder-timer" id="rec-timer-display">${fmtClock(state.recSeconds || 0)}</div>
          <div class="row" style="justify-content:center;">
            ${!state.recActive ? `
              <button class="btn-talk-hero" onclick="app.startRecording()">🎙️ Start Recording</button>
            ` : `
              <button class="btn btn-outline" onclick="app.togglePauseRecording()">${state.recPaused ? "▶ Resume" : "⏸ Pause"}</button>
              <button class="btn btn-danger" onclick="app.stopAndProcessRecording()">⏹ Stop &amp; Process</button>
            `}
          </div>
          <div class="row mt-2" style="justify-content:center;">
            <select id="rec-lang" style="max-width:220px;" onchange="app.setRecLang(this.value)">
              <option value="en-IN" ${state.recLang === "en-IN" ? "selected" : ""}>English / Hinglish (IN)</option>
              <option value="hi-IN" ${state.recLang === "hi-IN" ? "selected" : ""}>Hindi (हिन्दी)</option>
              <option value="en-US" ${state.recLang === "en-US" ? "selected" : ""}>English (US)</option>
            </select>
          </div>
        </section>

        <div class="grid-2">
          <div class="card">
            <h3>Live Transcription</h3>
            <div class="transcript-box" id="live-transcript-box">
              ${lines.length ? lines.map((l) => `
                <div class="transcript-line">
                  <div class="transcript-speaker">${esc(l.speaker)}</div>
                  <div>${esc(l.text)}</div>
                </div>
              `).join("") : `<div class="muted">Live speech lines will appear here as you talk, or add a conversation transcript below.</div>`}
              ${state.recInterim ? `<div class="muted small">Listening: ${esc(state.recInterim)}...</div>` : ""}
            </div>

            <form class="row mt-2" onsubmit="app.addManualLine(event)">
              <input id="manual-speaker" placeholder="Speaker (e.g. Teacher)" style="max-width:160px;" />
              <input id="manual-text" placeholder="Type what was said..." style="flex:1;min-width:180px;" />
              <button type="submit" class="btn btn-soft btn-sm">Add Line</button>
            </form>

            <div class="mt-2">
              <label>Or paste a full conversation (Hinglish / Hindi / English)
                <textarea id="paste-transcript" rows="4" placeholder='Teacher: "Shiv, Friday ko Class 6 ka project mujhe dikha dena."&#10;Shiv: "Okay sir."'></textarea>
              </label>
              <div class="row mt-1">
                <button class="btn btn-outline btn-xs" onclick="app.fillExampleConversation()">Fill Example</button>
                <button class="btn btn-primary btn-sm" onclick="app.processPastedTranscript()">Process Conversation</button>
              </div>
            </div>
          </div>

          <div class="stack">
            <div class="card">
              <h3>Detected in Real Time</h3>
              <div id="live-detected-area" class="row">
                ${tags.length ? tags.map((t) => `<span class="chip chip-tag">✓ ${esc(t)}</span>`).join("") : `<span class="muted">Waiting for speech...</span>`}
              </div>
            </div>
            <div class="card">
              <h3>Privacy Guarantee</h3>
              <ul class="muted small" style="padding-left:18px;margin:0;line-height:1.8;">
                <li>Local-first Hinglish/Hindi/English AI extraction by default</li>
                <li>Raw audio is NOT permanently retained by default</li>
                <li>Transcripts can be auto-encrypted at rest</li>
                <li>Cloud AI is only used if you explicitly opt in via Privacy Center</li>
              </ul>
            </div>
            ${state.lastProcessedResult ? `
              <div class="card" style="border-color:var(--success);">
                <h3>✅ Automatically Processed</h3>
                <p class="small">${esc(state.lastProcessedResult.conversation.summary)}</p>
                <div class="row">
                  <span class="chip chip-task">Tasks: ${state.lastProcessedResult.counts.tasks}</span>
                  <span class="chip chip-reminder">Reminders: ${state.lastProcessedResult.counts.reminders}</span>
                  <span class="chip chip-memory">Memories: ${state.lastProcessedResult.counts.memories}</span>
                  <span class="chip chip-event">Events: ${state.lastProcessedResult.counts.events}</span>
                </div>
                <button class="btn btn-sm btn-soft mt-2" onclick="app.openConversation('${esc(state.lastProcessedResult.conversation.id)}')">View Conversation Details</button>
              </div>
            ` : ""}
          </div>
        </div>
      </div>
    `;
  },

  conversations(items) {
    return `
      <div class="stack">
        <div class="row-between">
          <h3>Conversation History (${items.length})</h3>
          <button class="btn btn-primary btn-sm" onclick="app.navigate('record')">🎙️ New Conversation</button>
        </div>
        ${items.length ? items.map((c) => `
          <div class="card">
            <div class="row-between">
              <div>
                <div class="item-title" style="cursor:pointer;" onclick="app.openConversation('${esc(c.id)}')">${esc(c.title)}</div>
                <div class="item-sub">${esc(fmtTime(c.recorded_at))} • ${esc(c.source_type)} • Provider: ${esc(c.processing_provider)}</div>
                <p class="small mt-1" style="margin-bottom:0;">${esc(c.summary || "No summary")}</p>
                <div class="row mt-1">
                  ${(c.analysis_metadata?.detected_tags || []).map((t) => `<span class="chip chip-tag">${esc(t)}</span>`).join("")}
                </div>
              </div>
              <div class="row">
                <button class="btn btn-sm btn-soft" onclick="app.openConversation('${esc(c.id)}')">Details</button>
                <button class="btn btn-sm btn-danger-soft" onclick="app.deleteConversation('${esc(c.id)}')">Delete</button>
              </div>
            </div>
          </div>
        `).join("") : `<div class="card"><p class="muted">No conversations yet. Start recording with 🎙️ TALK TO AI.</p></div>`}
      </div>
    `;
  },

  conversationDetail(c) {
    return `
      <div class="stack">
        <div class="row-between">
          <button class="btn btn-outline btn-sm" onclick="app.navigate('conversations')">← Back to History</button>
          <div class="row">
            <button class="btn btn-soft btn-sm" onclick="app.openEditConversation('${esc(c.id)}')">Edit</button>
            <button class="btn btn-danger-soft btn-sm" onclick="app.deleteConversation('${esc(c.id)}')">Delete</button>
          </div>
        </div>
        <div class="card">
          <h3>${esc(c.title)}</h3>
          <div class="item-sub">${esc(fmtTime(c.recorded_at))} • Language: ${esc(c.language)} • AI: ${esc(c.processing_provider)} • Audio retained: ${c.audio_retained ? "Yes" : "No (auto-deleted)"}</div>
          <p class="mt-2">${esc(c.summary || "")}</p>
          <div class="row">
            ${(c.analysis_metadata?.detected_tags || []).map((t) => `<span class="chip chip-tag">✓ ${esc(t)}</span>`).join("")}
          </div>
        </div>
        <div class="card">
          <h3>Transcript</h3>
          <div class="stack">
            ${(c.transcripts || []).map((t) => `
              <div class="transcript-line">
                <div class="row-between">
                  <span class="transcript-speaker">${esc(t.speaker)}</span>
                  ${t.is_encrypted ? `<span class="chip chip-enc">🔒 Encrypted at rest</span>` : ""}
                </div>
                <div>${esc(t.text)}</div>
              </div>
            `).join("")}
          </div>
        </div>
      </div>
    `;
  },

  memories(items, filterType) {
    const types = ["ALL", "MEMORY", "NOTE", "TASK", "REMINDER", "EVENT"];
    return `
      <div class="stack">
        <div class="row-between">
          <div class="filter-bar">
            ${types.map((t) => `<button class="filter-pill ${filterType === t ? "active" : ""}" onclick="app.setMemoryFilter('${t}')">${t}</button>`).join("")}
          </div>
          <button class="btn btn-primary btn-sm" onclick="app.openAddMemory()">+ Add Memory</button>
        </div>
        ${items.length ? items.map((m) => `
          <div class="card">
            <div class="row-between">
              <div style="flex:1;min-width:0;">
                <div class="row mb-1">
                  ${typeChip(m.type)}
                  ${priorityChip(m.importance)}
                  ${m.is_encrypted ? `<span class="chip chip-enc">🔒 Encrypted</span>` : ""}
                  ${m.person_name ? `<span class="chip chip-tag">👤 ${esc(m.person_name)}</span>` : ""}
                </div>
                <div class="item-title">${esc(m.title)}</div>
                <div class="mt-1">${esc(m.content)}</div>
                ${m.source_context ? `<div class="context-box">Source: ${esc(m.source_context)}</div>` : ""}
              </div>
              <div class="row">
                <button class="btn btn-sm btn-outline" onclick="app.openEditMemory('${esc(m.id)}')">Edit</button>
                <button class="btn btn-sm btn-danger-soft" onclick="app.deleteMemory('${esc(m.id)}')">Forget</button>
              </div>
            </div>
          </div>
        `).join("") : `<div class="card"><p class="muted">No memories in this category yet.</p></div>`}
      </div>
    `;
  },

  tasks(items, filterStatus) {
    return `
      <div class="stack">
        <div class="row-between">
          <div class="filter-bar">
            ${["pending", "completed", "all"].map((s) => `<button class="filter-pill ${filterStatus === s ? "active" : ""}" onclick="app.setTaskFilter('${s}')">${s.toUpperCase()}</button>`).join("")}
          </div>
          <button class="btn btn-primary btn-sm" onclick="app.openAddTask()">+ Add Task</button>
        </div>
        ${items.length ? items.map((t) => `
          <div class="card">
            <div class="row-between">
              <div>
                <div class="row mb-1">
                  ${priorityChip(t.priority)}
                  <span class="chip chip-tag">${esc(t.status)}</span>
                  ${t.person_name ? `<span class="chip chip-tag">👤 ${esc(t.person_name)}</span>` : ""}
                </div>
                <div class="item-title" style="${t.status === "completed" ? "text-decoration:line-through;opacity:0.65;" : ""}">${esc(t.title)}</div>
                ${t.description ? `<div class="item-sub">${esc(t.description)}</div>` : ""}
                <div class="item-sub mt-1">Due: ${esc(t.due_date || "Unscheduled")} ${esc(t.due_time || "")}</div>
                ${t.source_context ? `<div class="context-box">Source: ${esc(t.source_context)}</div>` : ""}
              </div>
              <div class="row">
                ${t.status === "pending" ? `<button class="btn btn-sm btn-success" onclick="app.completeTask('${esc(t.id)}')">✓ Done</button>` : ""}
                <button class="btn btn-sm btn-outline" onclick="app.openEditTask('${esc(t.id)}')">Edit</button>
                <button class="btn btn-sm btn-danger-soft" onclick="app.deleteTask('${esc(t.id)}')">Delete</button>
              </div>
            </div>
          </div>
        `).join("") : `<div class="card"><p class="muted">No tasks found.</p></div>`}
      </div>
    `;
  },

  reminders(items) {
    return `
      <div class="stack">
        <div class="row-between">
          <h3>Smart Context-Aware Reminders (${items.length})</h3>
          <button class="btn btn-primary btn-sm" onclick="app.openAddReminder()">+ New Reminder</button>
        </div>
        ${items.length ? items.map((r) => `
          <div class="card">
            <div class="row-between">
              <div style="flex:1;min-width:0;">
                <div class="row mb-1">
                  ${priorityChip(r.priority)}
                  <span class="chip chip-tag">${esc(r.notification_type)}</span>
                  <span class="chip chip-tag">${esc(r.status)}</span>
                  ${r.snooze_count ? `<span class="chip chip-medium">Snoozed ${r.snooze_count}x</span>` : ""}
                </div>
                <div class="item-title">${esc(r.title)}</div>
                <div class="item-sub">${esc(r.message)}</div>
                <div class="item-sub mt-1">⏰ ${esc(fmtTime(r.scheduled_at))}${r.person_name ? ` • 👤 ${esc(r.person_name)}` : ""}</div>
                ${r.escalation_prompt ? `<div class="alert alert-warn mt-1">${esc(r.escalation_prompt)} <button class="btn btn-xs btn-primary" onclick="app.escalateReminder('${esc(r.id)}')">Mark High Priority</button></div>` : ""}
                ${r.source_context ? `<div class="context-box">Source: ${esc(r.source_context)}</div>` : ""}
              </div>
              <div class="row">
                <button class="btn btn-sm btn-soft" onclick="app.previewTrigger('${esc(r.id)}')">🔊 Trigger</button>
                ${r.status !== "completed" && r.status !== "cancelled" ? `<button class="btn btn-sm btn-success" onclick="app.markReminderDone('${esc(r.id)}')">✓</button>` : ""}
                <button class="btn btn-sm btn-outline" onclick="app.openEditReminder('${esc(r.id)}')">Edit</button>
                <button class="btn btn-sm btn-danger-soft" onclick="app.deleteReminder('${esc(r.id)}')">Delete</button>
              </div>
            </div>
          </div>
        `).join("") : `<div class="card"><p class="muted">No reminders yet.</p></div>`}
      </div>
    `;
  },

  calendar(state) {
    const year = state.calYear;
    const month = state.calMonth;
    const first = new Date(year, month, 1);
    const startDay = first.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const monthLabel = first.toLocaleString([], { month: "long", year: "numeric" });
    const todayIso = new Date().toISOString().slice(0, 10);

    const byDate = {};
    (state.events || []).forEach((e) => {
      (byDate[e.event_date] = byDate[e.event_date] || []).push({ kind: "event", label: e.title, raw: e });
    });
    (state.tasks || []).forEach((t) => {
      if (t.due_date) (byDate[t.due_date] = byDate[t.due_date] || []).push({ kind: "task", label: t.title, raw: t });
    });

    const cells = [];
    for (let i = 0; i < startDay; i++) cells.push(`<div class="cal-cell empty"></div>`);
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const list = byDate[iso] || [];
      cells.push(`
        <div class="cal-cell ${iso === todayIso ? "today" : ""}" onclick="app.selectCalendarDate('${iso}')">
          <div class="cal-day">${d}</div>
          ${list.slice(0, 2).map((x) => `<div class="cal-pill">${esc(x.label)}</div>`).join("")}
          ${list.length > 2 ? `<div class="small muted">+${list.length - 2}</div>` : ""}
        </div>
      `);
    }

    return `
      <div class="stack">
        <div class="card">
          <div class="row-between mb-2">
            <button class="btn btn-outline btn-sm" onclick="app.shiftCalendar(-1)">← Prev</button>
            <h3 style="margin:0;">${esc(monthLabel)}</h3>
            <div class="row">
              <button class="btn btn-primary btn-sm" onclick="app.openAddEvent()">+ Add Event</button>
              <button class="btn btn-outline btn-sm" onclick="app.shiftCalendar(1)">Next →</button>
            </div>
          </div>
          <div class="calendar-grid">
            ${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((h) => `<div class="cal-head">${h}</div>`).join("")}
            ${cells.join("")}
          </div>
        </div>
        <div class="card">
          <h3>Upcoming Events &amp; Birthdays</h3>
          <div class="stack">
            ${(state.events || []).map((e) => `
              <div class="item-row">
                <div>
                  <div class="item-title">${e.event_type === "birthday" ? "🎂 " : "📅 "}${esc(e.title)}</div>
                  <div class="item-sub">${esc(e.event_date)} ${esc(e.event_time || "")} • ${esc(e.event_type)}</div>
                  <div class="small muted">${esc(e.description || "")}</div>
                </div>
                <div class="row">
                  ${e.suggest_reminder ? `<button class="btn btn-sm btn-soft" onclick="app.promoteEvent('${esc(e.id)}')">Add Reminder</button>` : ""}
                  <button class="btn btn-sm btn-danger-soft" onclick="app.deleteEvent('${esc(e.id)}')">Delete</button>
                </div>
              </div>
            `).join("") || `<p class="muted">No events scheduled yet.</p>`}
          </div>
        </div>
      </div>
    `;
  },

  people(items) {
    return `
      <div class="stack">
        <div class="row-between">
          <h3>People Memory (${items.length})</h3>
          <button class="btn btn-primary btn-sm" onclick="app.openAddPerson()">+ Add Person</button>
        </div>
        <div class="grid-2">
          ${items.length ? items.map((p) => `
            <div class="card">
              <div class="row-between mb-1">
                <div>
                  <div class="item-title" style="font-size:1.1rem;">${esc(p.name)}</div>
                  <div class="item-sub">Role: ${esc(p.role)}</div>
                </div>
                <button class="btn btn-xs btn-danger-soft" onclick="app.forgetPerson('${esc(p.id)}', '${esc(p.name)}')">Forget Person</button>
              </div>
              ${p.important_facts?.length ? `
                <div class="mt-2">
                  <strong class="small">Memory</strong>
                  <ul class="small" style="margin:4px 0;padding-left:18px;">
                    ${p.important_facts.map((f) => `<li>${esc(f)}</li>`).join("")}
                  </ul>
                </div>
              ` : ""}
              ${p.pending_tasks?.length ? `
                <div class="mt-2">
                  <strong class="small">Pending</strong>
                  <ul class="small" style="margin:4px 0;padding-left:18px;">
                    ${p.pending_tasks.map((t) => `<li>${esc(t.title)} ${t.due_date ? `(${esc(t.due_date)})` : ""}</li>`).join("")}
                  </ul>
                </div>
              ` : ""}
              ${p.upcoming_events?.length ? `
                <div class="mt-2">
                  <strong class="small">Events</strong>
                  <ul class="small" style="margin:4px 0;padding-left:18px;">
                    ${p.upcoming_events.map((e) => `<li>${esc(e.title)} — ${esc(e.event_date)}</li>`).join("")}
                  </ul>
                </div>
              ` : ""}
              ${p.recent_conversations?.length ? `
                <div class="mt-2 small muted">Recent conversation: ${esc(fmtTime(p.recent_conversations[0].recorded_at))}</div>
              ` : ""}
            </div>
          `).join("") : `<div class="card"><p class="muted">People mentioned in your conversations appear here automatically.</p></div>`}
        </div>
      </div>
    `;
  },

  ask(state) {
    const prompts = [
      "What do I need to do today?",
      "Agent ko call kyun karna tha?",
      "Mere teacher ne kya bola tha?",
      "Rahul se kya pending hai?",
      "Mujhe yaad nahi aa raha kal kya karna tha",
      "school project",
    ];
    return `
      <div class="stack">
        <div class="card">
          <h3>🧠 Ask My Memory (English • Hindi • Hinglish)</h3>
          <div class="row mb-2">
            ${prompts.map((p) => `<button class="btn btn-xs btn-soft" onclick="app.askPreset('${esc(p)}')">${esc(p)}</button>`).join("")}
          </div>
          <div class="chat-log" id="ask-chat-log">
            ${(state.askMessages || []).map((m) => `
              <div class="bubble ${m.role === "user" ? "bubble-user" : "bubble-ai"}">
                ${esc(m.text)}
                ${m.sources?.length ? `
                  <div class="mt-2 stack">
                    ${m.sources.slice(0, 3).map((s) => `
                      <div class="context-box" style="margin-top:4px;">
                        <strong>${esc((s.kind || "item").toUpperCase())}: ${esc(s.title)}</strong>
                        ${s.source_context ? `<div>${esc(s.source_context)}</div>` : ""}
                      </div>
                    `).join("")}
                  </div>
                ` : ""}
              </div>
            `).join("") || `<p class="muted">Ask anything about your conversations, tasks, reminders, people, or past decisions.</p>`}
          </div>
          <form class="row mt-2" onsubmit="app.handleAskSubmit(event)">
            <input id="ask-input" placeholder="Ask your memory anything..." style="flex:1;" />
            <button type="submit" class="btn btn-primary">Ask AI</button>
          </form>
        </div>

        <div class="card">
          <h3>🔎 Semantic Memory Search</h3>
          <form class="row mb-2" onsubmit="app.handleSemanticSearch(event)">
            <input id="semantic-input" placeholder='Search by meaning, e.g. "school project"' style="flex:1;" />
            <button type="submit" class="btn btn-soft">Search</button>
          </form>
          <div class="stack">
            ${(state.searchResults || []).map((r) => `
              <div class="item-row">
                <div>
                  <div class="row mb-1">${typeChip(r.kind)}<span class="chip chip-tag">Match ${esc(r.score)}</span></div>
                  <div class="item-title">${esc(r.title)}</div>
                  <div class="item-sub">${esc(r.content)}</div>
                </div>
              </div>
            `).join("")}
          </div>
        </div>
      </div>
    `;
  },

  notifications(data) {
    const items = data.items || [];
    return `
      <div class="stack">
        <div class="row-between">
          <h3>Notifications (${items.length})</h3>
          <div class="row">
            <button class="btn btn-outline btn-sm" onclick="app.enableBrowserNotifications()">Enable Browser Alerts</button>
            <button class="btn btn-soft btn-sm" onclick="app.sendTestNotification()">Test Voice Alert</button>
            <button class="btn btn-outline btn-sm" onclick="app.markAllNotifsRead()">Mark All Read</button>
          </div>
        </div>
        ${items.length ? items.map((n) => `
          <div class="card" style="${n.status === "unread" ? "border-left:4px solid var(--primary);" : ""}">
            <div class="row-between">
              <div>
                <div class="row mb-1">
                  <span class="chip chip-tag">${esc(n.channel)}</span>
                  ${priorityChip(n.priority)}
                  <span class="small muted">${esc(fmtTime(n.created_at))}</span>
                </div>
                <div class="item-title">${esc(n.title)}</div>
                <div class="item-sub">${esc(n.message)}</div>
              </div>
              ${n.status === "unread" ? `<button class="btn btn-xs btn-soft" onclick="app.markNotifRead('${esc(n.id)}')">Mark read</button>` : ""}
            </div>
          </div>
        `).join("") : `<div class="card"><p class="muted">No notifications yet. Reminders will appear here when triggered.</p></div>`}
      </div>
    `;
  },

  privacy(status, s) {
    return `
      <div class="stack">
        <div class="card">
          <h3>🛡️ Privacy Center (Local-First Default)</h3>
          <div class="grid-3 mb-2">
            <div class="item-row"><div><div class="small muted">Raw Audio Kept</div><strong>${status.stored_counts.raw_audio_files}</strong></div></div>
            <div class="item-row"><div><div class="small muted">Encryption at Rest</div><strong>${status.local_encryption_enabled ? "ON" : "OFF"}</strong></div></div>
            <div class="item-row"><div><div class="small muted">AI Provider</div><strong>${s.ai_cloud_processing ? "Cloud (Consented)" : "Local Only"}</strong></div></div>
          </div>

          <div class="switch-row">
            <div><strong>Encrypt Local Data</strong><div class="small muted">Encrypt stored transcripts and memories with Fernet at rest.</div></div>
            <input type="checkbox" ${s.encrypt_local_data ? "checked" : ""} onchange="app.updateSetting({encrypt_local_data: this.checked})" />
          </div>
          <div class="switch-row">
            <div><strong>Audio Auto-Delete</strong><div class="small muted">Never keep raw audio files permanently after transcription.</div></div>
            <input type="checkbox" ${s.audio_auto_delete ? "checked" : ""} onchange="app.updateSetting({audio_auto_delete: this.checked})" />
          </div>
          <div class="switch-row">
            <div><strong>Cloud Sync</strong><div class="small muted">Keep disabled for strict local-only storage.</div></div>
            <input type="checkbox" ${s.cloud_sync_enabled ? "checked" : ""} onchange="app.updateSetting({cloud_sync_enabled: this.checked})" />
          </div>
          <div class="switch-row">
            <div><strong>AI Cloud Processing (Explicit Consent)</strong><div class="small muted">Server configured: ${status.cloud_llm_server_configured ? "Yes" : "No (local NLP active)"}</div></div>
            <input type="checkbox" ${s.ai_cloud_processing ? "checked" : ""} onchange="app.updateSetting({ai_cloud_processing: this.checked})" />
          </div>
          <div class="switch-row">
            <div><strong>App Lock (PIN)</strong><div class="small muted">${s.has_pin ? "PIN is configured" : "Set a PIN to enable app lock"}</div></div>
            <button class="btn btn-sm btn-soft" onclick="app.openSetPinModal()">${s.has_pin ? "Change / Disable PIN" : "Set PIN"}</button>
          </div>

          <div class="grid-3 mt-2">
            <label>Audio Retention (hours, 0=immediate delete)
              <input type="number" min="0" max="720" value="${s.audio_retention_hours}" onchange="app.updateSetting({audio_retention_hours: Number(this.value)})" />
            </label>
            <label>Transcript Auto-Delete (days)
              <input type="number" min="0" max="3650" value="${s.transcript_auto_delete_days}" onchange="app.updateSetting({transcript_auto_delete_days: Number(this.value)})" />
            </label>
            <label>Memory Retention (days)
              <input type="number" min="0" max="3650" value="${s.memory_retention_days}" onchange="app.updateSetting({memory_retention_days: Number(this.value)})" />
            </label>
          </div>
        </div>

        <div class="card">
          <h3>Your Data Rights</h3>
          <div class="row">
            <button class="btn btn-soft" onclick="app.exportMyData()">⬇ Export My Data (JSON)</button>
            <button class="btn btn-outline" onclick="app.runRetentionCleanup()">🧹 Run Retention Cleanup</button>
            <button class="btn btn-danger" onclick="app.openForgetEverything()">⚠ Delete All Data (Forget Everything)</button>
          </div>
        </div>

        <div class="card">
          <h3>Privacy-Safe Audit Log</h3>
          <p class="small muted">Only action metadata is recorded — never transcripts, passwords, or tokens.</p>
          <div class="stack">
            ${(status.recent_audit_logs || []).map((l) => `
              <div class="row-between small" style="padding:6px 0;border-bottom:1px solid var(--border);">
                <span><strong>${esc(l.action)}</strong> (${esc(l.entity_type || "-")})</span>
                <span class="muted">${esc(fmtTime(l.created_at))}</span>
              </div>
            `).join("") || `<p class="muted small">No recent events.</p>`}
          </div>
        </div>
      </div>
    `;
  },

  settings(s, agents) {
    return `
      <div class="stack">
        <div class="card">
          <h3>Assistant &amp; Delivery Preferences</h3>
          <div class="grid-2">
            <label>Preferred Language
              <select onchange="app.updateSetting({preferred_language: this.value})">
                <option value="hinglish" ${s.preferred_language === "hinglish" ? "selected" : ""}>Hinglish (Hindi + English)</option>
                <option value="en" ${s.preferred_language === "en" ? "selected" : ""}>English</option>
                <option value="hi" ${s.preferred_language === "hi" ? "selected" : ""}>Hindi</option>
              </select>
            </label>
            <label>Default Reminder Mode
              <select onchange="app.updateSetting({default_reminder_mode: this.value})">
                <option value="voice+notification" ${s.default_reminder_mode === "voice+notification" ? "selected" : ""}>Voice + Notification</option>
                <option value="notification" ${s.default_reminder_mode === "notification" ? "selected" : ""}>Notification Only</option>
                <option value="alarm" ${s.default_reminder_mode === "alarm" ? "selected" : ""}>Alarm</option>
                <option value="voice" ${s.default_reminder_mode === "voice" ? "selected" : ""}>Voice Only</option>
              </select>
            </label>
            <label>Voice Language (TTS)
              <select onchange="app.updateSetting({voice_lang: this.value})">
                <option value="en-IN" ${s.voice_lang === "en-IN" ? "selected" : ""}>English (India)</option>
                <option value="hi-IN" ${s.voice_lang === "hi-IN" ? "selected" : ""}>Hindi (India)</option>
                <option value="en-US" ${s.voice_lang === "en-US" ? "selected" : ""}>English (US)</option>
              </select>
            </label>
            <label>Voice Speed (${s.voice_rate}x)
              <input type="range" min="0.6" max="1.6" step="0.1" value="${s.voice_rate}" onchange="app.updateSetting({voice_rate: Number(this.value)})" />
            </label>
            <label>Daily Briefing Time
              <input type="time" value="${esc(s.daily_briefing_time)}" onchange="app.updateSetting({daily_briefing_time: this.value})" />
            </label>
            <label>Night Review Time
              <input type="time" value="${esc(s.night_review_time)}" onchange="app.updateSetting({night_review_time: this.value})" />
            </label>
          </div>
          <div class="switch-row mt-2">
            <div><strong>Voice Reminders (TTS)</strong><div class="small muted">Speak reminders aloud when triggered.</div></div>
            <input type="checkbox" ${s.voice_enabled ? "checked" : ""} onchange="app.updateSetting({voice_enabled: this.checked})" />
          </div>
          <div class="switch-row">
            <div><strong>Alarm Sound</strong><div class="small muted">Play chime for high/critical reminders.</div></div>
            <input type="checkbox" ${s.alarm_enabled ? "checked" : ""} onchange="app.updateSetting({alarm_enabled: this.checked})" />
          </div>
          <div class="row mt-2">
            <button class="btn btn-soft btn-sm" onclick="speechService.speak('Shiv, your AI Reminder voice assistant is ready.', {lang: '${esc(s.voice_lang)}', rate: ${s.voice_rate}})">🔊 Test Voice</button>
            <button class="btn btn-outline btn-sm" onclick="app.loadDemoData()">✨ Load Demo Sample Data</button>
          </div>
        </div>

        <div class="card">
          <h3>Future AI Agent Interfaces (Extensible Architecture)</h3>
          <p class="small muted">Clean backend interfaces prepared for post-MVP autonomous execution — always requiring explicit user confirmation.</p>
          <div class="grid-2">
            ${(agents || []).map((a) => `
              <div class="item-row">
                <div>
                  <div class="item-title">${esc(a.display_name)}</div>
                  <div class="item-sub">${esc(a.description)}</div>
                </div>
                <span class="chip chip-tag">Ready</span>
              </div>
            `).join("")}
          </div>
        </div>
      </div>
    `;
  },
};
