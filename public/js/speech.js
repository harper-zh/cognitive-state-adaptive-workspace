/**
 * Browser Web Speech API wrapper for low-friction voice input.
 * Streams interim and final transcripts directly into the prompt box,
 * supporting quick switching between en-US and zh-CN.
 */

import { getDict } from "./i18n.js";

export class SpeechController {
  constructor({ onTranscript, onStateChange, onStatusMessage, getUiLang, initialSpeechLang }) {
    this.onTranscript = onTranscript;
    this.onStateChange = onStateChange;
    this.onStatusMessage = onStatusMessage;
    this.getUiLang = getUiLang || (() => "en");
    this.recording = false;
    this.lang = initialSpeechLang || "en-US";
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
        const t = getDict(this.getUiLang());
        this.onStatusMessage?.(t.speechListening(this.lang));
      };

      rec.onresult = (event) => {
        let finalChunk = "";
        let interimChunk = "";
        for (let i = 0; i < event.results.length; i++) {
          const res = event.results[i];
          if (res.isFinal) {
            finalChunk += res[0].transcript + (this.lang.startsWith("zh") ? "" : " ");
          } else {
            interimChunk += res[0].transcript;
          }
        }
        const sep = this.baseTextBeforeStart ? (this.lang.startsWith("zh") ? "" : " ") : "";
        const combined = `${this.baseTextBeforeStart}${sep}${finalChunk}${interimChunk}`.trim();
        this.onTranscript?.(combined);
      };

      rec.onerror = (event) => {
        this.recording = false;
        this.onStateChange?.(false);
        const t = getDict(this.getUiLang());
        this.onStatusMessage?.(t.speechError(event.error));
      };

      rec.onend = () => {
        this.recording = false;
        this.onStateChange?.(false);
      };

      this.recognition = rec;
    }
  }

  setLanguage(speechLang) {
    this.lang = speechLang;
    if (this.recognition) {
      this.recognition.lang = this.lang;
    }
    return this.lang;
  }

  toggleLanguage() {
    return this.setLanguage(this.lang === "en-US" ? "zh-CN" : "en-US");
  }

  toggle(currentInputValue = "") {
    if (!this.supported) {
      const t = getDict(this.getUiLang());
      this.onStatusMessage?.(t.speechUnsupported);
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
