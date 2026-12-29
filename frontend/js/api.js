/* API client for AI REMINDER backend (JWT auth, strict error handling) */

const api = {
  getToken() {
    return localStorage.getItem("ai_reminder_token") || "";
  },
  setToken(token) {
    if (token) localStorage.setItem("ai_reminder_token", token);
    else localStorage.removeItem("ai_reminder_token");
  },
  async request(path, options = {}) {
    const headers = Object.assign({ "Content-Type": "application/json" }, options.headers || {});
    const token = this.getToken();
    if (token) headers.Authorization = `Bearer ${token}`;

    const resp = await fetch(path, {
      method: options.method || "GET",
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });

    if (resp.status === 401 && !path.startsWith("/api/auth/login") && !path.startsWith("/api/auth/register")) {
      this.setToken("");
      if (window.app && typeof window.app.handleUnauthorized === "function") {
        window.app.handleUnauthorized();
      }
      throw new Error("Session expired. Please sign in again.");
    }

    const text = await resp.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = { detail: text }; }
    if (!resp.ok) {
      throw new Error((data && data.detail) || `Request failed (${resp.status})`);
    }
    return data;
  },
  get(path) { return this.request(path); },
  post(path, body) { return this.request(path, { method: "POST", body }); },
  patch(path, body) { return this.request(path, { method: "PATCH", body }); },
  del(path) { return this.request(path, { method: "DELETE" }); },
};
