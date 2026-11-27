/**
 * Central observable state store for Tempo (RQ2 Prototype).
 * Manages both the slow-changing shared ground (Commitments, PRD sections, Long-term memory)
 * and fast-changing cognitive state + co-control transition history.
 */

import {
  createBlankWorkspace,
  DEFAULT_LONG_TERM_MEMORY,
  SCENARIO_CHECKPOINTS,
} from "./presets.js";

const STORAGE_SETTINGS_KEY = "tempo_rq2_api_settings_v1";
const STORAGE_MEMORY_KEY = "tempo_rq2_long_term_memory_v1";

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

export const store = {
  workspace: SCENARIO_CHECKPOINTS[0].buildState(),
  longTermMemory: loadJson(STORAGE_MEMORY_KEY, [...DEFAULT_LONG_TERM_MEMORY]),
  repCollapsed: false,
  attachedImage: null, // { name, dataUrl }
  busy: false,
  settings: loadJson(STORAGE_SETTINGS_KEY, {
    useLiveApi: false,
    baseUrl: "https://api.openai.com/v1",
    apiKey: "",
    endpointMode: "responses", // "responses" | "chat"
    reasoningEffort: "low",
    fastModel: "gpt-6-luna",
    mainModel: "gpt-6-sol",
  }),
  listeners: new Set(),

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  },

  notify() {
    for (const fn of this.listeners) {
      fn(this);
    }
  },

  updateSettings(patch) {
    this.settings = { ...this.settings, ...patch };
    saveJson(STORAGE_SETTINGS_KEY, this.settings);
    this.notify();
  },

  addMemory(itemText) {
    const trimmed = itemText.trim();
    if (!trimmed) return;
    this.longTermMemory = [...this.longTermMemory, trimmed];
    saveJson(STORAGE_MEMORY_KEY, this.longTermMemory);
    this.notify();
  },

  removeMemory(idx) {
    this.longTermMemory = this.longTermMemory.filter((_, i) => i !== idx);
    saveJson(STORAGE_MEMORY_KEY, this.longTermMemory);
    this.notify();
  },

  loadBlank() {
    this.workspace = createBlankWorkspace();
    this.attachedImage = null;
    this.notify();
  },

  loadCheckpoint(checkpointId) {
    const found = SCENARIO_CHECKPOINTS.find((c) => c.id === checkpointId);
    if (!found) return;
    this.workspace = found.buildState();
    this.attachedImage = null;
    this.notify();
  },

  /**
   * Transitions cognitive state while recording undo history for Human-AI Co-Control.
   */
  transitionState(nextState, reason = "Switched manually by user", extraPatch = {}) {
    const ws = this.workspace;
    if (ws.cognitiveState !== nextState) {
      ws.transitionHistory.push({
        prevState: ws.cognitiveState,
        prevSignal: { ...ws.inferredSignal },
        prevSideTripId: ws.activeSideTripId,
        timestamp: Date.now(),
      });
    }
    ws.cognitiveState = nextState;
    ws.inferredSignal = { state: nextState, reason };
    ws.pendingProposal = null;
    Object.assign(ws, extraPatch);
    this.notify();
  },

  undoLastShift() {
    const ws = this.workspace;
    const last = ws.transitionHistory.pop();
    if (!last) return;
    ws.cognitiveState = last.prevState;
    ws.inferredSignal = last.prevSignal;
    ws.activeSideTripId = last.prevSideTripId;
    ws.pendingProposal = null;
    this.notify();
  },

  proposeOrApplyShift(toState, reason, sideTripSeed = null) {
    const ws = this.workspace;
    if (ws.viewLocked || ws.initiativeMode === "manual" || toState === ws.cognitiveState) {
      ws.inferredSignal = { state: ws.cognitiveState, reason: `Observed (${toState}): ${reason}` };
      this.notify();
      return;
    }

    if (ws.initiativeMode === "auto") {
      if (toState === "sidetrip" && sideTripSeed) {
        this.openSideTrip(sideTripSeed.anchorTitle, sideTripSeed.question, sideTripSeed.answer, sideTripSeed.takeaway);
      } else {
        this.transitionState(toState, `Auto-adapted: ${reason}`);
      }
      return;
    }

    // Default: Mixed-Initiative "propose" mode -> AI suggests, human confirms
    ws.pendingProposal = {
      fromState: ws.cognitiveState,
      toState,
      reason,
      sideTripSeed,
    };
    this.notify();
  },

  openSideTrip(anchorTitle, initialQuestion = "", initialAnswer = "", takeaway = "") {
    const ws = this.workspace;
    const id = "st-" + Date.now().toString(36);
    const messages = [];
    if (initialQuestion) messages.push({ role: "user", text: initialQuestion });
    if (initialAnswer) messages.push({ role: "ai", text: initialAnswer });
    ws.sideTrips.push({
      id,
      anchorTitle: anchorTitle || "General Concept Check",
      messages,
      takeaway: takeaway || "",
      merged: false,
    });
    this.transitionState("sidetrip", `Opened isolated Side-trip anchored to "${anchorTitle}"`, {
      activeSideTripId: id,
    });
    return id;
  },

  mergeSideTripTakeaway(sideTripId, customTakeaway) {
    const ws = this.workspace;
    const st = ws.sideTrips.find((s) => s.id === sideTripId);
    if (!st) return;
    const text = (customTakeaway ?? st.takeaway).trim();
    if (!text) return;
    st.takeaway = text;
    st.merged = true;
    ws.ideaCards.push({
      id: "card-" + Date.now().toString(36),
      tag: "takeaway",
      title: `Takeaway · ${st.anchorTitle}`,
      body: text,
      imageUrl: null,
    });
    this.notify();
  },

  addCommitment(text, source = "Added by user") {
    const trimmed = text.trim();
    if (!trimmed) return;
    this.workspace.commitments.push({
      id: "c-" + Date.now().toString(36),
      text: trimmed,
      source,
      locked: true,
    });
    this.notify();
  },

  toggleCommitmentLock(id) {
    const c = this.workspace.commitments.find((item) => item.id === id);
    if (c) {
      c.locked = !c.locked;
      this.notify();
    }
  },

  updateCommitmentText(id, nextText) {
    const c = this.workspace.commitments.find((item) => item.id === id);
    if (c && nextText.trim()) {
      c.text = nextText.trim();
      this.notify();
    }
  },

  deleteCommitment(id) {
    this.workspace.commitments = this.workspace.commitments.filter((item) => item.id !== id);
    this.notify();
  },

  commitOption(issueId, optionId) {
    const ws = this.workspace;
    const issue = ws.openIssues.find((i) => i.id === issueId);
    if (!issue) return;
    const opt = issue.options.find((o) => o.id === optionId);
    if (!opt) return;

    ws.commitments.push({
      id: "c-" + Date.now().toString(36),
      text: opt.commitmentText,
      source: "Decided in Converge",
      locked: true,
    });

    // Update linked PRD section without clobbering existing prose
    const sec = ws.prdSections.find((s) => s.id === opt.targetSectionId) || ws.prdSections[1];
    if (sec) {
      const addition = `${opt.title}: ${opt.summary}`;
      sec.content = sec.content ? `${sec.content}\n\n${addition}` : addition;
      if (sec.status === "empty") sec.status = "draft";
    }

    // Remove resolved open issue
    ws.openIssues = ws.openIssues.filter((i) => i.id !== issueId);
    ws.activeIssueId = ws.openIssues[0]?.id || null;

    // Propose shifting to Refine or Overview next
    this.proposeOrApplyShift(
      "refine",
      `Decision locked as Commitment ("${opt.title}") and drafted into ${sec?.title || "PRD"}. Shift to Refine to polish the section?`
    );
    if (sec) ws.focusedSectionId = sec.id;
    this.notify();
  },
};
