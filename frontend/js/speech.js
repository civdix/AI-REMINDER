/* Speech-To-Text (Web Speech API) and Text-To-Speech (SpeechSynthesis) helpers */

const speechService = {
  recognition: null,
  isSupported() {
    return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  },
  ttsSupported() {
    return Boolean(window.speechSynthesis);
  },
  startRecognition({ lang = "en-IN", onResult, onError, onEnd }) {
    const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Rec) {
      if (onError) onError("Live speech recognition is not supported in this browser. You can still type or paste the conversation below.");
      return null;
    }
    const rec = new Rec();
    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (event) => {
      let interim = "";
      let finals = [];
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const txt = res[0].transcript.trim();
        if (res.isFinal) finals.push(txt);
        else interim += txt + " ";
      }
      if (onResult) onResult({ finals, interim: interim.trim() });
    };
    rec.onerror = (e) => {
      if (onError && e.error !== "no-speech" && e.error !== "aborted") {
        onError(`Microphone error: ${e.error}`);
      }
    };
    rec.onend = () => {
      if (onEnd) onEnd();
    };
    rec.start();
    this.recognition = rec;
    return rec;
  },
  stopRecognition() {
    if (this.recognition) {
      try { this.recognition.stop(); } catch {}
      this.recognition = null;
    }
  },
  speak(text, { lang = "en-IN", rate = 1.0 } = {}) {
    if (!this.ttsSupported() || !text) return false;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = lang;
      utter.rate = rate;
      window.speechSynthesis.speak(utter);
      return true;
    } catch {
      return false;
    }
  },
};
