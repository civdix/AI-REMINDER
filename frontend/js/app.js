/* Main application controller for AI REMINDER */

const PAGE_TITLES = {
  dashboard: ["AI REMINDER", "Your Personal Memory Assistant"],
  record: ["Record Conversation", "Visible, consent-first recording with real-time AI detection"],
  conversations: ["Conversation History", "All recorded and processed conversations"],
  "conversation-detail": ["Conversation Details", "Transcript, summary, and source context"],
  memories: ["Memories", "Structured MEMORY, NOTE, TASK, REMINDER, and EVENT vault"],
  tasks: ["Tasks", "Track commitments and deadlines automatically extracted from speech"],
  reminders: ["Reminders", "Context-aware notification, alarm, and voice reminders"],
  calendar: ["Calendar", "Upcoming events, birthdays, deadlines, and tasks"],
  people: ["People Memory", "Everything you discussed and promised with each person"],
  ask: ["Ask My Memory", "Natural-language Hinglish/Hindi/English Q&A & semantic search"],
  notifications: ["Notifications", "Multi-channel reminder delivery inbox"],
  privacy: ["Privacy Center", "Local-first security, retention, export & forget controls"],
  settings: ["Settings", "Voice, delivery modes, briefing schedule & future agents"],
};

const app = {
  user: null,
  settings: null,
  currentView: "dashboard",
  activeTriggerReminder: null,
  memoryFilter: "ALL",
  taskFilter: "pending",
  recState: {
    recActive: false,
    recPaused: false,
    recSeconds: 0,
    recLines: [],
    recInterim: "",
    recTags: [],
    recLang: "en-IN",
    lastProcessedResult: null,
  },
  recTimerHandle: null,
  detectTimerHandle: null,
  askMessages: [],
  searchResults: [],
  calYear: new Date().getFullYear(),
  calMonth: new Date().getMonth(),
  cachedReminders: [],
  cachedTasks: [],
  cachedMemories: [],
  cachedPeople: [],

  async init() {
    if (!api.getToken()) {
      this.showAuth();
      return;
    }
    try {
      this.user = await api.get("/api/auth/me");
      this.settings = await api.get("/api/settings");
      this.showApp();
      if (this.settings.app_lock_enabled && this.settings.has_pin) {
        this.lockApp();
      }
      await this.navigate("dashboard");
      this.startReminderPolling();
    } catch {
      this.showAuth();
    }
  },

  showAuth() {
    document.getElementById("auth-shell").classList.remove("hidden");
    document.getElementById("app-shell").classList.add("hidden");
  },

  showAuthTab(tab) {
    document.getElementById("tab-login").classList.toggle("active", tab === "login");
    document.getElementById("tab-register").classList.toggle("active", tab === "register");
    document.getElementById("login-form").classList.toggle("hidden", tab !== "login");
    document.getElementById("register-form").classList.toggle("hidden", tab !== "register");
    document.getElementById("auth-error").classList.add("hidden");
  },

  showAuthError(msg) {
    const el = document.getElementById("auth-error");
    el.textContent = msg;
    el.classList.remove("hidden");
  },

  async handleLogin(e) {
    e.preventDefault();
    try {
      const data = await api.post("/api/auth/login", {
        email: document.getElementById("login-email").value,
        password: document.getElementById("login-password").value,
      });
      api.setToken(data.access_token);
      this.user = data.user;
      this.settings = await api.get("/api/settings");
      this.showApp();
      await this.navigate("dashboard");
      this.startReminderPolling();
    } catch (err) {
      this.showAuthError(err.message);
    }
  },

  async handleRegister(e) {
    e.preventDefault();
    try {
      const data = await api.post("/api/auth/register", {
        name: document.getElementById("reg-name").value,
        email: document.getElementById("reg-email").value,
        password: document.getElementById("reg-password").value,
        consent_accepted: document.getElementById("reg-consent").checked,
      });
      api.setToken(data.access_token);
      this.user = data.user;
      this.settings = await api.get("/api/settings");
      this.showApp();
      await this.navigate("dashboard");
      this.toast("Welcome! Your private memory vault is ready.", "success");
      this.startReminderPolling();
    } catch (err) {
      this.showAuthError(err.message);
    }
  },

  async handleDemoLogin() {
    try {
      const data = await api.post("/api/auth/demo");
      api.setToken(data.access_token);
      this.user = data.user;
      this.settings = await api.get("/api/settings");
      this.showApp();
      await this.navigate("dashboard");
      this.toast("Demo Mode loaded (Teacher, Rahul, Agent).", "success");
      this.startReminderPolling();
    } catch (err) {
      this.showAuthError(err.message);
    }
  },

  showApp() {
    document.getElementById("auth-shell").classList.add("hidden");
    document.getElementById("app-shell").classList.remove("hidden");
    document.getElementById("user-name").textContent = this.user.name;
    document.getElementById("user-avatar").textContent = (this.user.name || "U")[0].toUpperCase();
    document.getElementById("user-privacy-pill").textContent =
      this.settings?.ai_cloud_processing ? "☁ Cloud Opt-in" : "🔒 Local-First";
  },

  handleUnauthorized() {
    this.logout(false);
  },

  logout(toastMsg = true) {
    api.setToken("");
    this.user = null;
    this.stopRecordingQuiet();
    if (this.pollHandle) clearInterval(this.pollHandle);
    this.showAuth();
    if (toastMsg) this.toast("Signed out securely.");
  },

  lockApp() {
    if (!this.settings?.has_pin) {
      this.toast("Set a PIN in Privacy Center first.");
      this.navigate("privacy");
      return;
    }
    document.getElementById("lock-overlay").classList.remove("hidden");
    document.getElementById("unlock-pin-input").value = "";
  },

  async unlockWithPin(e) {
    e.preventDefault();
    const errEl = document.getElementById("unlock-error");
    errEl.classList.add("hidden");
    try {
      await api.post("/api/auth/verify-pin", { pin: document.getElementById("unlock-pin-input").value });
      document.getElementById("lock-overlay").classList.add("hidden");
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove("hidden");
    }
  },

  toggleSidebar(open) {
    document.getElementById("sidebar").classList.toggle("open", open);
  },

  async navigate(view, param = null) {
    this.currentView = view;
    this.toggleSidebar(false);
    document.querySelectorAll(".nav-item, .mobile-bottom-nav button").forEach((b) => {
      b.classList.toggle("active", b.dataset.view === view);
    });
    const [title, sub] = PAGE_TITLES[view] || PAGE_TITLES.dashboard;
    document.getElementById("page-title").textContent = title;
    document.getElementById("page-subtitle").textContent = sub;

    const root = document.getElementById("view-root");
    root.innerHTML = `<div class="card"><p class="muted">Loading...</p></div>`;

    try {
      if (view === "dashboard") {
        const data = await api.get("/api/assistant/dashboard");
        this.updateNotifBadges(data.stats.unread_notifications);
        root.innerHTML = views.dashboard(data);
      } else if (view === "record") {
        root.innerHTML = views.record(this.recState);
      } else if (view === "conversations") {
        const data = await api.get("/api/conversations");
        root.innerHTML = views.conversations(data.items);
      } else if (view === "conversation-detail" && param) {
        const conv = await api.get(`/api/conversations/${param}`);
        root.innerHTML = views.conversationDetail(conv);
      } else if (view === "memories") {
        const q = this.memoryFilter === "ALL" ? "" : `?type=${this.memoryFilter}`;
        const data = await api.get(`/api/memories${q}`);
        this.cachedMemories = data.items;
        root.innerHTML = views.memories(data.items, this.memoryFilter);
      } else if (view === "tasks") {
        const q = this.taskFilter === "all" ? "" : `?status=${this.taskFilter}`;
        const data = await api.get(`/api/tasks${q}`);
        this.cachedTasks = data.items;
        root.innerHTML = views.tasks(data.items, this.taskFilter);
      } else if (view === "reminders") {
        const data = await api.get("/api/reminders");
        this.cachedReminders = data.items;
        root.innerHTML = views.reminders(data.items);
      } else if (view === "calendar") {
        const [evData, taskData] = await Promise.all([api.get("/api/events"), api.get("/api/tasks")]);
        root.innerHTML = views.calendar({
          calYear: this.calYear,
          calMonth: this.calMonth,
          events: evData.items,
          tasks: taskData.items,
        });
      } else if (view === "people") {
        const data = await api.get("/api/people");
        this.cachedPeople = data.items;
        root.innerHTML = views.people(data.items);
      } else if (view === "ask") {
        root.innerHTML = views.ask({ askMessages: this.askMessages, searchResults: this.searchResults });
      } else if (view === "notifications") {
        const data = await api.get("/api/notifications");
        this.updateNotifBadges(data.unread_count);
        root.innerHTML = views.notifications(data);
      } else if (view === "privacy") {
        const [status, s] = await Promise.all([api.get("/api/privacy/status"), api.get("/api/settings")]);
        this.settings = s;
        root.innerHTML = views.privacy(status, s);
      } else if (view === "settings") {
        const [s, ag] = await Promise.all([api.get("/api/settings"), api.get("/api/agents")]);
        this.settings = s;
        root.innerHTML = views.settings(s, ag.items);
      }
    } catch (err) {
      root.innerHTML = `<div class="alert alert-error">${esc(err.message)}</div>`;
    }
  },

  updateNotifBadges(count) {
    const top = document.getElementById("top-notif-count");
    const badge = document.getElementById("nav-notif-badge");
    top.textContent = count;
    badge.textContent = count;
    badge.classList.toggle("hidden", !count);
  },

  toast(message, kind = "") {
    const root = document.getElementById("toast-root");
    const el = document.createElement("div");
    el.className = `toast ${kind}`;
    el.textContent = message;
    root.appendChild(el);
    setTimeout(() => el.remove(), 3400);
  },

  openModal(html) {
    document.getElementById("modal-card").innerHTML = html;
    document.getElementById("modal-root").classList.remove("hidden");
  },

  closeModal() {
    document.getElementById("modal-root").classList.add("hidden");
  },

  // --- Quick Capture & Night Review ---
  async handleQuickCapture(e) {
    e.preventDefault();
    const inp = document.getElementById("quick-input");
    const text = inp.value.trim();
    if (!text) return;
    try {
      const res = await api.post("/api/assistant/quick-capture", { text, speaker: this.user.name });
      inp.value = "";
      this.toast(
        `Saved! Tasks: ${res.counts.tasks}, Reminders: ${res.counts.reminders}, Memories: ${res.counts.memories}`,
        "success"
      );
      this.navigate("dashboard");
    } catch (err) {
      this.toast(err.message, "error");
    }
  },

  openNightReview() {
    this.openModal(`
      <h3>🌙 Night Review</h3>
      <p class="muted">What important things happened today? Speak or write naturally — AI will turn them into memories, tasks, events, and future reminders.</p>
      <form class="stack mt-2" onsubmit="app.submitNightReview(event)">
        <textarea id="night-review-text" rows="5" required placeholder="e.g. Aaj sir ne bola Monday ko report submit karni hai. Rahul ka birthday 25 December hai."></textarea>
        <div class="row">
          <button type="submit" class="btn btn-primary">Process Night Review</button>
          <button type="button" class="btn btn-outline" onclick="app.closeModal()">Cancel</button>
        </div>
      </form>
    `);
  },

  async submitNightReview(e) {
    e.preventDefault();
    try {
      const res = await api.post("/api/assistant/night-review", {
        text: document.getElementById("night-review-text").value,
      });
      this.closeModal();
      this.toast(`Night review processed! (${res.counts.tasks} tasks, ${res.counts.memories} memories)`, "success");
      this.navigate("dashboard");
    } catch (err) {
      this.toast(err.message, "error");
    }
  },

  // --- Conversation Recording ---
  setRecLang(lang) {
    this.recState.recLang = lang;
  },

  startRecording() {
    this.recState.recActive = true;
    this.recState.recPaused = false;
    this.recState.recSeconds = 0;
    this.recState.recLines = [];
    this.recState.recTags = [];
    this.recState.recInterim = "";
    this.recState.lastProcessedResult = null;
    document.getElementById("global-recording-banner").classList.remove("hidden");

    this.recTimerHandle = setInterval(() => {
      if (this.recState.recActive && !this.recState.recPaused) {
        this.recState.recSeconds += 1;
        const formatted = fmtClock(this.recState.recSeconds);
        document.getElementById("global-rec-timer").textContent = formatted;
        const el = document.getElementById("rec-timer-display");
        if (el) el.textContent = formatted;
      }
    }, 1000);

    speechService.startRecognition({
      lang: this.recState.recLang,
      onResult: ({ finals, interim }) => {
        if (this.recState.recPaused) return;
        this.recState.recInterim = interim;
        finals.forEach((txt) => {
          this.recState.recLines.push({
            speaker: "Speaker",
            text: txt,
            timestamp_offset_seconds: this.recState.recSeconds,
          });
        });
        if (finals.length) this.refreshLiveDetection();
        if (this.currentView === "record") {
          document.getElementById("view-root").innerHTML = views.record(this.recState);
        }
      },
      onError: (msg) => this.toast(msg, "error"),
      onEnd: () => {
        if (this.recState.recActive && !this.recState.recPaused) {
          // Keep live session going until user explicitly stops
          try { speechService.startRecognition({ lang: this.recState.recLang, onResult: () => {} }); } catch {}
        }
      },
    });
    this.navigate("record");
  },

  togglePauseRecording() {
    this.recState.recPaused = !this.recState.recPaused;
    if (this.currentView === "record") {
      document.getElementById("view-root").innerHTML = views.record(this.recState);
    }
  },

  stopRecordingQuiet() {
    speechService.stopRecognition();
    if (this.recTimerHandle) clearInterval(this.recTimerHandle);
    this.recState.recActive = false;
    this.recState.recPaused = false;
    document.getElementById("global-recording-banner").classList.add("hidden");
  },

  async refreshLiveDetection() {
    const text = this.recState.recLines.map((l) => `${l.speaker}: ${l.text}`).join("\n");
    if (!text.trim()) return;
    try {
      const res = await api.post("/api/conversations/live-detect", { transcript: text });
      this.recState.recTags = res.detected_tags || [];
      const area = document.getElementById("live-detected-area");
      if (area) {
        area.innerHTML = this.recState.recTags.length
          ? this.recState.recTags.map((t) => `<span class="chip chip-tag">✓ ${esc(t)}</span>`).join("")
          : `<span class="muted">Listening for commitments...</span>`;
      }
    } catch {}
  },

  addManualLine(e) {
    e.preventDefault();
    const spk = document.getElementById("manual-speaker").value.trim() || "Speaker";
    const txt = document.getElementById("manual-text").value.trim();
    if (!txt) return;
    this.recState.recLines.push({
      speaker: spk,
      text: txt,
      timestamp_offset_seconds: this.recState.recSeconds,
    });
    this.refreshLiveDetection();
    document.getElementById("view-root").innerHTML = views.record(this.recState);
  },

  fillExampleConversation() {
    document.getElementById("paste-transcript").value =
      'Teacher: "Shiv, Friday ko Class 6 ka project mujhe dikha dena."\nShiv: "Okay sir."\nTeacher: "PDF format mein submit karna."';
  },

  async stopAndProcessRecording() {
    const lines = [...this.recState.recLines];
    const duration = this.recState.recSeconds;
    this.stopRecordingQuiet();
    if (!lines.length) {
      this.toast("No transcript captured yet. You can paste text below to process.");
      this.navigate("record");
      return;
    }
    try {
      const res = await api.post("/api/conversations", {
        language: this.settings?.preferred_language || "hinglish",
        source_type: "recording",
        duration_seconds: duration,
        consent_acknowledged: true,
        transcript_lines: lines,
        auto_analyze: true,
      });
      this.recState.lastProcessedResult = res;
      this.toast("Conversation processed and reminders created!", "success");
      this.navigate("record");
    } catch (err) {
      this.toast(err.message, "error");
    }
  },

  async processPastedTranscript() {
    const txt = document.getElementById("paste-transcript").value.trim();
    if (!txt) return this.toast("Please enter a conversation transcript first.");
    try {
      const res = await api.post("/api/conversations", {
        language: this.settings?.preferred_language || "hinglish",
        source_type: "recording",
        consent_acknowledged: true,
        transcript_text: txt,
        auto_analyze: true,
      });
      this.recState.lastProcessedResult = res;
      this.toast(`Processed! Tasks: ${res.counts.tasks}, Reminders: ${res.counts.reminders}, Memories: ${res.counts.memories}`, "success");
      this.navigate("record");
    } catch (err) {
      this.toast(err.message, "error");
    }
  },

  // --- Conversations CRUD ---
  openConversation(id) {
    this.navigate("conversation-detail", id);
  },

  openEditConversation(id) {
    this.openModal(`
      <h3>Edit Conversation</h3>
      <form class="stack mt-2" onsubmit="app.saveConversationEdit(event, '${esc(id)}')">
        <label>Title <input id="edit-conv-title" required /></label>
        <label>Summary <textarea id="edit-conv-summary" rows="3"></textarea></label>
        <div class="row">
          <button type="submit" class="btn btn-primary">Save</button>
          <button type="button" class="btn btn-outline" onclick="app.closeModal()">Cancel</button>
        </div>
      </form>
    `);
  },

  async saveConversationEdit(e, id) {
    e.preventDefault();
    try {
      await api.patch(`/api/conversations/${id}`, {
        title: document.getElementById("edit-conv-title").value,
        summary: document.getElementById("edit-conv-summary").value,
      });
      this.closeModal();
      this.toast("Conversation updated.", "success");
      this.openConversation(id);
    } catch (err) { this.toast(err.message, "error"); }
  },

  async deleteConversation(id) {
    if (!confirm("Delete this conversation and its transcript?")) return;
    await api.del(`/api/conversations/${id}`);
    this.toast("Conversation deleted.");
    this.navigate("conversations");
  },

  // --- Memories ---
  setMemoryFilter(t) { this.memoryFilter = t; this.navigate("memories"); },

  openAddMemory() {
    this.openModal(`
      <h3>Add Memory</h3>
      <form class="stack mt-2" onsubmit="app.saveNewMemory(event)">
        <label>Type
          <select id="mem-type">
            <option value="MEMORY">MEMORY</option>
            <option value="NOTE">NOTE</option>
            <option value="TASK">TASK</option>
            <option value="EVENT">EVENT</option>
          </select>
        </label>
        <label>Title <input id="mem-title" required /></label>
        <label>Content <textarea id="mem-content" rows="3" required></textarea></label>
        <label>Importance
          <select id="mem-imp">
            <option value="memory">Memory</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="critical">Critical</option>
          </select>
        </label>
        <div class="row">
          <button type="submit" class="btn btn-primary">Save</button>
          <button type="button" class="btn btn-outline" onclick="app.closeModal()">Cancel</button>
        </div>
      </form>
    `);
  },

  async saveNewMemory(e) {
    e.preventDefault();
    try {
      await api.post("/api/memories", {
        type: document.getElementById("mem-type").value,
        title: document.getElementById("mem-title").value,
        content: document.getElementById("mem-content").value,
        importance: document.getElementById("mem-imp").value,
      });
      this.closeModal();
      this.toast("Memory saved.", "success");
      this.navigate("memories");
    } catch (err) { this.toast(err.message, "error"); }
  },

  openEditMemory(id) {
    const m = this.cachedMemories.find((x) => x.id === id);
    if (!m) return;
    this.openModal(`
      <h3>Edit Memory</h3>
      <form class="stack mt-2" onsubmit="app.saveEditMemory(event, '${esc(id)}')">
        <label>Title <input id="em-title" value="${esc(m.title)}" required /></label>
        <label>Content <textarea id="em-content" rows="3" required>${esc(m.content)}</textarea></label>
        <label>Importance
          <select id="em-imp">
            ${["memory", "low", "medium", "high", "critical"].map((p) => `<option value="${p}" ${m.importance === p ? "selected" : ""}>${p}</option>`).join("")}
          </select>
        </label>
        <label>Source Context <input id="em-ctx" value="${esc(m.source_context || "")}" /></label>
        <div class="row">
          <button type="submit" class="btn btn-primary">Save</button>
          <button type="button" class="btn btn-outline" onclick="app.closeModal()">Cancel</button>
        </div>
      </form>
    `);
  },

  async saveEditMemory(e, id) {
    e.preventDefault();
    await api.patch(`/api/memories/${id}`, {
      title: document.getElementById("em-title").value,
      content: document.getElementById("em-content").value,
      importance: document.getElementById("em-imp").value,
      source_context: document.getElementById("em-ctx").value,
    });
    this.closeModal();
    this.toast("Memory updated.", "success");
    this.navigate("memories");
  },

  async deleteMemory(id) {
    if (!confirm("Forget this memory permanently? It will no longer appear in search.")) return;
    await api.del(`/api/memories/${id}`);
    this.toast("Memory forgotten.");
    this.navigate("memories");
  },

  // --- Tasks ---
  setTaskFilter(s) { this.taskFilter = s; this.navigate("tasks"); },

  openAddTask() {
    this.openModal(`
      <h3>Add Task</h3>
      <form class="stack mt-2" onsubmit="app.saveNewTask(event)">
        <label>Title <input id="tk-title" required /></label>
        <label>Description <textarea id="tk-desc" rows="2"></textarea></label>
        <div class="grid-2">
          <label>Due Date <input type="date" id="tk-date" /></label>
          <label>Due Time <input type="time" id="tk-time" /></label>
        </div>
        <label>Priority
          <select id="tk-pri">
            <option value="critical">Critical</option>
            <option value="high" selected>High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </label>
        <label class="checkbox-row">
          <input type="checkbox" id="tk-rem" checked />
          <span>Automatically create a reminder if a date is set</span>
        </label>
        <div class="row">
          <button type="submit" class="btn btn-primary">Create Task</button>
          <button type="button" class="btn btn-outline" onclick="app.closeModal()">Cancel</button>
        </div>
      </form>
    `);
  },

  async saveNewTask(e) {
    e.preventDefault();
    try {
      await api.post("/api/tasks", {
        title: document.getElementById("tk-title").value,
        description: document.getElementById("tk-desc").value,
        due_date: document.getElementById("tk-date").value || null,
        due_time: document.getElementById("tk-time").value || null,
        priority: document.getElementById("tk-pri").value,
        create_reminder: document.getElementById("tk-rem").checked,
      });
      this.closeModal();
      this.toast("Task created.", "success");
      this.navigate("tasks");
    } catch (err) { this.toast(err.message, "error"); }
  },

  openEditTask(id) {
    const t = this.cachedTasks.find((x) => x.id === id);
    if (!t) return;
    this.openModal(`
      <h3>Edit Task</h3>
      <form class="stack mt-2" onsubmit="app.saveEditTask(event, '${esc(id)}')">
        <label>Title <input id="et-title" value="${esc(t.title)}" required /></label>
        <label>Description <textarea id="et-desc" rows="2">${esc(t.description || "")}</textarea></label>
        <div class="grid-2">
          <label>Due Date <input type="date" id="et-date" value="${esc(t.due_date || "")}" /></label>
          <label>Due Time <input type="time" id="et-time" value="${esc(t.due_time || "")}" /></label>
        </div>
        <label>Priority
          <select id="et-pri">
            ${["critical", "high", "medium", "low"].map((p) => `<option value="${p}" ${t.priority === p ? "selected" : ""}>${p}</option>`).join("")}
          </select>
        </label>
        <div class="row">
          <button type="submit" class="btn btn-primary">Save</button>
          <button type="button" class="btn btn-outline" onclick="app.closeModal()">Cancel</button>
        </div>
      </form>
    `);
  },

  async saveEditTask(e, id) {
    e.preventDefault();
    await api.patch(`/api/tasks/${id}`, {
      title: document.getElementById("et-title").value,
      description: document.getElementById("et-desc").value,
      due_date: document.getElementById("et-date").value,
      due_time: document.getElementById("et-time").value,
      priority: document.getElementById("et-pri").value,
    });
    this.closeModal();
    this.toast("Task updated.", "success");
    this.navigate("tasks");
  },

  async completeTask(id) {
    await api.post(`/api/tasks/${id}/complete`);
    this.toast("Task completed!", "success");
    this.navigate(this.currentView);
  },

  async deleteTask(id) {
    if (!confirm("Delete this task?")) return;
    await api.del(`/api/tasks/${id}`);
    this.toast("Task deleted.");
    this.navigate("tasks");
  },

  // --- Reminders & Trigger Overlay ---
  openAddReminder() {
    const defDt = new Date(Date.now() + 3600000).toISOString().slice(0, 16);
    this.openModal(`
      <h3>Create Reminder</h3>
      <form class="stack mt-2" onsubmit="app.saveNewReminder(event)">
        <label>Title <input id="rm-title" required /></label>
        <label>Voice/Alert Message <textarea id="rm-msg" rows="2" required></textarea></label>
        <label>Scheduled Date &amp; Time <input type="datetime-local" id="rm-dt" value="${defDt}" required /></label>
        <div class="grid-2">
          <label>Delivery Mode
            <select id="rm-mode">
              <option value="voice+notification">Voice + Notification</option>
              <option value="notification">Notification</option>
              <option value="alarm">Alarm</option>
              <option value="voice">Voice</option>
            </select>
          </label>
          <label>Priority
            <select id="rm-pri">
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium" selected>Medium</option>
              <option value="low">Low</option>
            </select>
          </label>
        </div>
        <div class="row">
          <button type="submit" class="btn btn-primary">Schedule</button>
          <button type="button" class="btn btn-outline" onclick="app.closeModal()">Cancel</button>
        </div>
      </form>
    `);
  },

  async saveNewReminder(e) {
    e.preventDefault();
    try {
      await api.post("/api/reminders", {
        title: document.getElementById("rm-title").value,
        message: document.getElementById("rm-msg").value,
        scheduled_at: new Date(document.getElementById("rm-dt").value).toISOString(),
        notification_type: document.getElementById("rm-mode").value,
        priority: document.getElementById("rm-pri").value,
      });
      this.closeModal();
      this.toast("Reminder scheduled!", "success");
      this.navigate("reminders");
    } catch (err) { this.toast(err.message, "error"); }
  },

  openEditReminder(id) {
    const r = this.cachedReminders.find((x) => x.id === id);
    if (!r) return;
    this.openModal(`
      <h3>Edit Reminder</h3>
      <form class="stack mt-2" onsubmit="app.saveEditReminder(event, '${esc(id)}')">
        <label>Title <input id="er-title" value="${esc(r.title)}" required /></label>
        <label>Message <textarea id="er-msg" rows="2" required>${esc(r.message)}</textarea></label>
        <div class="grid-2">
          <label>Mode
            <select id="er-mode">
              ${["voice+notification", "notification", "alarm", "voice"].map((m) => `<option value="${m}" ${r.notification_type === m ? "selected" : ""}>${m}</option>`).join("")}
            </select>
          </label>
          <label>Priority
            <select id="er-pri">
              ${["critical", "high", "medium", "low"].map((p) => `<option value="${p}" ${r.priority === p ? "selected" : ""}>${p}</option>`).join("")}
            </select>
          </label>
        </div>
        <div class="row">
          <button type="submit" class="btn btn-primary">Save</button>
          <button type="button" class="btn btn-outline" onclick="app.closeModal()">Cancel</button>
        </div>
      </form>
    `);
  },

  async saveEditReminder(e, id) {
    e.preventDefault();
    await api.patch(`/api/reminders/${id}`, {
      title: document.getElementById("er-title").value,
      message: document.getElementById("er-msg").value,
      notification_type: document.getElementById("er-mode").value,
      priority: document.getElementById("er-pri").value,
    });
    this.closeModal();
    this.toast("Reminder updated.", "success");
    this.navigate("reminders");
  },

  async markReminderDone(id) {
    await api.post(`/api/reminders/${id}/done`);
    this.toast("Marked done!", "success");
    this.navigate(this.currentView);
  },

  async escalateReminder(id) {
    await api.patch(`/api/reminders/${id}`, { priority: "high" });
    this.toast("Escalated to HIGH priority.", "success");
    this.navigate("reminders");
  },

  async deleteReminder(id) {
    if (!confirm("Delete this reminder?")) return;
    await api.del(`/api/reminders/${id}`);
    this.toast("Reminder deleted.");
    this.navigate("reminders");
  },

  async previewTrigger(id) {
    let rem = this.cachedReminders.find((x) => x.id === id);
    if (!rem) {
      const list = await api.get("/api/reminders");
      this.cachedReminders = list.items;
      rem = list.items.find((x) => x.id === id);
    }
    if (!rem) return;
    this.showTriggerOverlay(rem);
  },

  showTriggerOverlay(rem) {
    this.activeTriggerReminder = rem;
    document.getElementById("trig-mode").textContent =
      rem.notification_type.includes("alarm") ? "🚨 ALARM REMINDER" : "🔊 VOICE REMINDER";
    document.getElementById("trig-title").textContent = rem.title;
    document.getElementById("trig-message").textContent = rem.message;
    const ctxEl = document.getElementById("trig-context");
    ctxEl.textContent = rem.source_context ? `Source: ${rem.source_context}` : "No extra source context.";
    ctxEl.classList.add("hidden");
    document.getElementById("trig-snooze-menu").classList.add("hidden");
    document.getElementById("trig-call-btn").classList.toggle("hidden", rem.action_type !== "call");

    const escEl = document.getElementById("trig-escalation");
    if (rem.escalation_prompt) {
      escEl.innerHTML = `${esc(rem.escalation_prompt)} <button class="btn btn-xs btn-primary" onclick="app.escalateActiveTrigger()">Mark High Priority</button>`;
      escEl.classList.remove("hidden");
    } else {
      escEl.classList.add("hidden");
    }

    document.getElementById("reminder-trigger-overlay").classList.remove("hidden");
    if (this.settings?.alarm_enabled !== false && (rem.notification_type.includes("alarm") || rem.priority === "critical")) {
      notifier.playAlarmTone();
    }
    if (this.settings?.voice_enabled !== false && rem.notification_type.includes("voice")) {
      speechService.speak(rem.message, { lang: this.settings?.voice_lang || "en-IN", rate: this.settings?.voice_rate || 1.0 });
    }
    notifier.showBrowserNotification(rem.title, rem.message);
  },

  triggerViewContext() {
    document.getElementById("trig-context").classList.toggle("hidden");
  },

  toggleSnoozeMenu() {
    document.getElementById("trig-snooze-menu").classList.toggle("hidden");
  },

  triggerCallAction() {
    const target = this.activeTriggerReminder?.action_target || "contact";
    this.toast(`Ready to call ${target} (AI Calling Agent interface ready for post-MVP).`);
  },

  async triggerMarkDone() {
    if (!this.activeTriggerReminder) return;
    await api.post(`/api/reminders/${this.activeTriggerReminder.id}/done`);
    document.getElementById("reminder-trigger-overlay").classList.add("hidden");
    this.activeTriggerReminder = null;
    this.toast("Completed! Great job.", "success");
    this.navigate(this.currentView);
  },

  async triggerSnooze(payload) {
    if (!this.activeTriggerReminder) return;
    const updated = await api.post(`/api/reminders/${this.activeTriggerReminder.id}/snooze`, payload);
    if (updated.escalation_prompt) {
      this.activeTriggerReminder = updated;
      const escEl = document.getElementById("trig-escalation");
      escEl.innerHTML = `${esc(updated.escalation_prompt)} <button class="btn btn-xs btn-primary" onclick="app.escalateActiveTrigger()">Mark High Priority</button>`;
      escEl.classList.remove("hidden");
      this.toast("Reminder snoozed — consider raising priority!");
    } else {
      document.getElementById("reminder-trigger-overlay").classList.add("hidden");
      this.activeTriggerReminder = null;
      this.toast("Reminder snoozed.");
      this.navigate(this.currentView);
    }
  },

  async triggerCustomSnooze() {
    const val = document.getElementById("custom-snooze-dt").value;
    if (!val) return;
    await this.triggerSnooze({ custom_scheduled_at: new Date(val).toISOString() });
  },

  async escalateActiveTrigger() {
    if (!this.activeTriggerReminder) return;
    await api.patch(`/api/reminders/${this.activeTriggerReminder.id}`, { priority: "high" });
    document.getElementById("reminder-trigger-overlay").classList.add("hidden");
    this.activeTriggerReminder = null;
    this.toast("Priority raised to HIGH.", "success");
    this.navigate(this.currentView);
  },

  async triggerCancel() {
    if (!this.activeTriggerReminder) return;
    await api.post(`/api/reminders/${this.activeTriggerReminder.id}/cancel`);
    document.getElementById("reminder-trigger-overlay").classList.add("hidden");
    this.activeTriggerReminder = null;
    this.toast("Reminder cancelled.");
    this.navigate(this.currentView);
  },

  startReminderPolling() {
    if (this.pollHandle) clearInterval(this.pollHandle);
    this.pollHandle = setInterval(async () => {
      if (!api.getToken()) return;
      try {
        const notifs = await api.get("/api/notifications");
        this.updateNotifBadges(notifs.unread_count);
      } catch {}
    }, 30000);
  },

  // --- Calendar ---
  shiftCalendar(delta) {
    this.calMonth += delta;
    if (this.calMonth < 0) { this.calMonth = 11; this.calYear -= 1; }
    if (this.calMonth > 11) { this.calMonth = 0; this.calYear += 1; }
    this.navigate("calendar");
  },

  selectCalendarDate(iso) {
    this.openAddEvent(iso);
  },

  openAddEvent(presetDate = "") {
    this.openModal(`
      <h3>Add Calendar Event</h3>
      <form class="stack mt-2" onsubmit="app.saveNewEvent(event)">
        <label>Title <input id="ev-title" required /></label>
        <div class="grid-2">
          <label>Type
            <select id="ev-type">
              <option value="meeting">Meeting</option>
              <option value="birthday">Birthday</option>
              <option value="appointment">Appointment</option>
              <option value="wedding">Wedding</option>
              <option value="deadline">Deadline</option>
              <option value="event">Event</option>
            </select>
          </label>
          <label>Date <input type="date" id="ev-date" value="${esc(presetDate)}" required /></label>
        </div>
        <label>Time (optional) <input type="time" id="ev-time" /></label>
        <label>Notes <textarea id="ev-desc" rows="2"></textarea></label>
        <label class="checkbox-row"><input type="checkbox" id="ev-rem" /><span>Also create a reminder</span></label>
        <div class="row">
          <button type="submit" class="btn btn-primary">Save Event</button>
          <button type="button" class="btn btn-outline" onclick="app.closeModal()">Cancel</button>
        </div>
      </form>
    `);
  },

  async saveNewEvent(e) {
    e.preventDefault();
    await api.post("/api/events", {
      title: document.getElementById("ev-title").value,
      event_type: document.getElementById("ev-type").value,
      event_date: document.getElementById("ev-date").value,
      event_time: document.getElementById("ev-time").value || null,
      description: document.getElementById("ev-desc").value,
      create_reminder: document.getElementById("ev-rem").checked,
    });
    this.closeModal();
    this.toast("Event saved.", "success");
    this.navigate("calendar");
  },

  async promoteEvent(id) {
    await api.post(`/api/events/${id}/create-reminder`);
    this.toast("Reminder created from memory event!", "success");
    this.navigate(this.currentView);
  },

  async deleteEvent(id) {
    await api.del(`/api/events/${id}`);
    this.toast("Event deleted.");
    this.navigate("calendar");
  },

  // --- People ---
  openAddPerson() {
    this.openModal(`
      <h3>Add Person</h3>
      <form class="stack mt-2" onsubmit="app.saveNewPerson(event)">
        <label>Name <input id="pe-name" required /></label>
        <label>Role / Relationship <input id="pe-role" placeholder="Teacher, Friend, Agent, Manager..." /></label>
        <label>Phone <input id="pe-phone" /></label>
        <label>Notes <textarea id="pe-notes" rows="2"></textarea></label>
        <div class="row">
          <button type="submit" class="btn btn-primary">Save</button>
          <button type="button" class="btn btn-outline" onclick="app.closeModal()">Cancel</button>
        </div>
      </form>
    `);
  },

  async saveNewPerson(e) {
    e.preventDefault();
    await api.post("/api/people", {
      name: document.getElementById("pe-name").value,
      role: document.getElementById("pe-role").value || "Contact",
      phone: document.getElementById("pe-phone").value || null,
      notes: document.getElementById("pe-notes").value || null,
    });
    this.closeModal();
    this.toast("Person saved.", "success");
    this.navigate("people");
  },

  async forgetPerson(id, name) {
    if (!confirm(`Forget ${name} and remove memories/tasks/events directly linked to them?`)) return;
    await api.del(`/api/people/${id}/forget`);
    this.toast(`${name} has been forgotten.`);
    this.navigate("people");
  },

  // --- Ask My Memory & I Forgot ---
  async openIForgot() {
    await this.navigate("ask");
    await this.runAskQuery("Mujhe yaad nahi aa raha kal kya karna tha", true);
  },

  async askPreset(q) {
    await this.runAskQuery(q, false);
  },

  async handleAskSubmit(e) {
    e.preventDefault();
    const inp = document.getElementById("ask-input");
    const q = inp.value.trim();
    if (!q) return;
    inp.value = "";
    await this.runAskQuery(q, false);
  },

  async runAskQuery(query, isIForgot) {
    this.askMessages.push({ role: "user", text: query });
    try {
      const endpoint = isIForgot ? "/api/assistant/i-forgot" : "/api/assistant/ask";
      const res = await api.post(endpoint, { query });
      this.askMessages.push({ role: "ai", text: res.answer, sources: res.sources || [] });
    } catch (err) {
      this.askMessages.push({ role: "ai", text: err.message });
    }
    if (this.currentView === "ask") {
      document.getElementById("view-root").innerHTML = views.ask({
        askMessages: this.askMessages,
        searchResults: this.searchResults,
      });
      const log = document.getElementById("ask-chat-log");
      if (log) log.scrollTop = log.scrollHeight;
    }
  },

  async handleSemanticSearch(e) {
    e.preventDefault();
    const q = document.getElementById("semantic-input").value.trim();
    if (!q) return;
    const res = await api.get(`/api/assistant/search?q=${encodeURIComponent(q)}`);
    this.searchResults = res.items || [];
    document.getElementById("view-root").innerHTML = views.ask({
      askMessages: this.askMessages,
      searchResults: this.searchResults,
    });
  },

  // --- Notifications ---
  async enableBrowserNotifications() {
    const res = await notifier.requestBrowserPermission();
    this.toast(`Browser notifications: ${res}`);
  },

  async sendTestNotification() {
    const n = await api.post("/api/notifications/test");
    notifier.playAlarmTone();
    speechService.speak(n.message, { lang: this.settings?.voice_lang || "en-IN", rate: this.settings?.voice_rate || 1.0 });
    notifier.showBrowserNotification(n.title, n.message);
    this.toast("Test alert sent!", "success");
    this.navigate("notifications");
  },

  async markNotifRead(id) {
    await api.post(`/api/notifications/${id}/read`);
    this.navigate("notifications");
  },

  async markAllNotifsRead() {
    await api.post("/api/notifications/read-all");
    this.toast("All notifications marked read.");
    this.navigate("notifications");
  },

  // --- Privacy & Settings ---
  async updateSetting(patch) {
    this.settings = await api.patch("/api/settings", patch);
    document.getElementById("user-privacy-pill").textContent =
      this.settings.ai_cloud_processing ? "☁ Cloud Opt-in" : "🔒 Local-First";
    this.toast("Privacy setting updated.", "success");
    if (this.currentView === "privacy" || this.currentView === "settings") {
      this.navigate(this.currentView);
    }
  },

  openSetPinModal() {
    this.openModal(`
      <h3>App Lock PIN</h3>
      <form class="stack mt-2" onsubmit="app.savePin(event)">
        <label>New PIN (4-12 digits)
          <input type="password" id="new-pin" inputmode="numeric" minlength="4" maxlength="12" placeholder="Enter PIN" />
        </label>
        <div class="row">
          <button type="submit" class="btn btn-primary">Save PIN &amp; Enable Lock</button>
          ${this.settings?.has_pin ? `<button type="button" class="btn btn-danger-soft" onclick="app.disablePin()">Disable Lock</button>` : ""}
          <button type="button" class="btn btn-outline" onclick="app.closeModal()">Cancel</button>
        </div>
      </form>
    `);
  },

  async savePin(e) {
    e.preventDefault();
    const pin = document.getElementById("new-pin").value.trim();
    if (pin.length < 4) return this.toast("PIN must be at least 4 characters.", "error");
    await this.updateSetting({ new_pin: pin });
    this.closeModal();
  },

  async disablePin() {
    await this.updateSetting({ clear_pin: true });
    this.closeModal();
  },

  async exportMyData() {
    const data = await api.get("/api/privacy/export");
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ai-reminder-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    this.toast("Data exported as JSON.", "success");
  },

  async runRetentionCleanup() {
    const res = await api.post("/api/privacy/run-retention");
    this.toast(`Cleanup complete: ${res.purged_transcripts} transcripts, ${res.purged_memories} memories purged.`);
    this.navigate("privacy");
  },

  openForgetEverything() {
    this.openModal(`
      <h3>⚠ Delete All Data (Forget Everything)</h3>
      <p class="muted">This permanently deletes all your conversations, transcripts, memories, tasks, reminders, events, and people. This cannot be undone.</p>
      <form class="stack mt-2" onsubmit="app.confirmForgetEverything(event)">
        <label>Type <strong>DELETE</strong> to confirm
          <input id="delete-confirm-input" required placeholder="DELETE" />
        </label>
        <div class="row">
          <button type="submit" class="btn btn-danger">Permanently Forget Everything</button>
          <button type="button" class="btn btn-outline" onclick="app.closeModal()">Cancel</button>
        </div>
      </form>
    `);
  },

  async confirmForgetEverything(e) {
    e.preventDefault();
    try {
      await api.post("/api/privacy/delete-all", {
        confirm_phrase: document.getElementById("delete-confirm-input").value,
      });
      this.closeModal();
      this.askMessages = [];
      this.searchResults = [];
      this.toast("All personal data deleted permanently.");
      this.navigate("dashboard");
    } catch (err) { this.toast(err.message, "error"); }
  },

  async loadDemoData() {
    await api.post("/api/settings/load-demo-data");
    this.toast("Demo sample data loaded!", "success");
    this.navigate("dashboard");
  },
};

document.addEventListener("DOMContentLoaded", () => app.init());
