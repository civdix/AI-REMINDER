/* Multi-mode reminder alerts: Browser Notification + Web Audio Alarm + Voice TTS */

const notifier = {
  async requestBrowserPermission() {
    if (!("Notification" in window)) return "unsupported";
    if (Notification.permission === "granted") return "granted";
    return await Notification.requestPermission();
  },
  showBrowserNotification(title, body) {
    if (!("Notification" in window) || Notification.permission !== "granted") return false;
    try {
      new Notification(title, { body, tag: `ai-reminder-${title}` });
      return true;
    } catch {
      return false;
    }
  },
  playAlarmTone() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const pattern = [0, 0.28, 0.56];
      pattern.forEach((offset) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(880, ctx.currentTime + offset);
        gain.gain.setValueAtTime(0.001, ctx.currentTime + offset);
        gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + offset + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + offset + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + offset);
        osc.stop(ctx.currentTime + offset + 0.24);
      });
    } catch {}
  },
};
