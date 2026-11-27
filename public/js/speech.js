/**
 * Browser Web Speech API wrapper for low-friction voice input.
 * Streams interim and final transcripts directly into the prompt box,
 * supporting quick switching between en-US and zh-CN.
 */

export class SpeechController {
  constructor({ onTranscript, onStateChange, onStatusMessage }) {
    this.onTranscript = onTranscript;
    this.onStateChange = onStateChange;
    this.onStatusMessage = onStatusMessage;
    this.recording = false;
    this.lang = "en-US";
    this.recognition = null;
    this.baseTextBeforeStart = "";

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    this.supported = Boolean(SpeechRec);

    if (this.supported) {
      const rec = new SpeechRec();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = this.lang;

      rec.onstart = () => {
        this.recording = true;
        this.onStateChange?.(true);
        this.onStatusMessage?.(`Listening (${this.lang}) — speak freely, click Stop when done.`);
      };

      rec.onresult = (event) => {
        let finalChunk = "";
        let interimChunk = "";
        for (let i = 0; i < event.results.length; i++) {
          const res = event.results[i];
          if (res.isFinal) {
            finalChunk += res[0].transcript + " ";
          } else {
            interimChunk += res[0].transcript;
          }
        }
        const combined = `${this.baseTextBeforeStart}${this.baseTextBeforeStart ? " " : ""}${finalChunk}${interimChunk}`.trim();
        this.onTranscript?.(combined);
      };

      rec.onerror = (event) => {
        this.recording = false;
        this.onStateChange?.(false);
        this.onStatusMessage?.(`Speech error (${event.error}). Check microphone permission in Chrome/Edge.`);
      };

      rec.onend = () => {
        this.recording = false;
        this.onStateChange?.(false);
      };

      this.recognition = rec;
    }
  }

  toggleLanguage() {
    this.lang = this.lang === "en-US" ? "zh-CN" : "en-US";
    if (this.recognition) {
      this.recognition.lang = this.lang;
    }
    return this.lang;
  }

  toggle(currentInputValue = "") {
    if (!this.supported) {
      this.onStatusMessage?.("Web Speech API not supported in this browser — open in Chrome or Edge for voice.");
      return;
    }
    if (this.recording) {
      this.recognition.stop();
    } else {
      this.baseTextBeforeStart = currentInputValue.trim();
      try {
        this.recognition.start();
      } catch {
        // already started
      }
    }
  }
}
