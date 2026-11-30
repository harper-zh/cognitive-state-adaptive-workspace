/**
 * Central observable state store for Tempo (RQ2 Prototype).
 * Manages bilingual UI language, slow-changing shared ground (Commitments, Document sections,
 * Long-term memory), completely blank mode, and fast-changing cognitive state + co-control history.
 */

import { detectDefaultLang, getDict, getStateMeta } from "./i18n.js";
import {
  createBlankWorkspace,
  DEFAULT_LONG_TERM_MEMORY_BY_LANG,
  getDefaultMemory,
  getScenarioCheckpoints,
} from "./presets.js";

const STORAGE_MEMORY_KEY = "tempo_rq2_long_term_memory_v1";
const STORAGE_LANG_KEY = "tempo_rq2_lang_v1";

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

function arraysEqual(a, b) {
  return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => v === b[i]);
}

const initialLang = detectDefaultLang();

export const store = {
  lang: initialLang,
  workspace: getScenarioCheckpoints(initialLang)[0].buildState(),
  longTermMemory: loadJson(STORAGE_MEMORY_KEY, getDefaultMemory(initialLang)),
  repCollapsed: false,
  attachedImage: null, // { name, dataUrl }
  busy: false,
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

  markDirty() {
    this.workspace.isDirty = true;
  },

  setLang(nextLang) {
    if (nextLang !== "zh" && nextLang !== "en") return;
    const prevLang = this.lang;
    if (prevLang === nextLang) return;
    this.lang = nextLang;
    try {
      localStorage.setItem(STORAGE_LANG_KEY, nextLang);
    } catch {
      // ignore
    }

    // If longTermMemory is still the untouched default of previous language, switch it too
    const prevDefaultMem = DEFAULT_LONG_TERM_MEMORY_BY_LANG[prevLang] || [];
    if (arraysEqual(this.longTermMemory, prevDefaultMem)) {
      this.longTermMemory = getDefaultMemory(nextLang);
      saveJson(STORAGE_MEMORY_KEY, this.longTermMemory);
    }

    // If workspace is an untouched preset or untouched blank slate, re-localize it seamlessly
    const ws = this.workspace;
    if (ws.presetSourceId && !ws.isDirty) {
      const keepMode = ws.initiativeMode;
      const keepLocked = ws.viewLocked;
      const keepState = ws.cognitiveState;
      let rebuilt;
      if (ws.presetSourceId === "blank") {
        rebuilt = createBlankWorkspace(nextLang);
      } else {
        const cp = getScenarioCheckpoints(nextLang).find((c) => c.id === ws.presetSourceId);
        rebuilt = cp ? cp.buildState() : createBlankWorkspace(nextLang);
      }
      rebuilt.initiativeMode = keepMode;
      rebuilt.viewLocked = keepLocked;
      rebuilt.cognitiveState = keepState;
      this.workspace = rebuilt;
    }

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
    const keepMode = this.workspace?.initiativeMode || "propose";
    const blank = createBlankWorkspace(this.lang);
    blank.initiativeMode = keepMode;
    this.workspace = blank;
    this.attachedImage = null;
    this.notify();
  },

  loadCheckpoint(checkpointId) {
    const found = getScenarioCheckpoints(this.lang).find((c) => c.id === checkpointId);
    if (!found) return;
    const keepMode = this.workspace?.initiativeMode || "propose";
    const nextWs = found.buildState();
    nextWs.initiativeMode = keepMode;
    this.workspace = nextWs;
    this.attachedImage = null;
    this.notify();
  },

  renameWorkspace(nextTitle) {
    const trimmed = (nextTitle || "").trim();
    if (!trimmed) return;
    this.workspace.taskTitle = trimmed;
    this.markDirty();
    this.notify();
  },

  addSection(title, initialContent = "") {
    const t = getDict(this.lang);
    const ws = this.workspace;
    const nextNum = ws.prdSections.length + 1;
    const cleanTitle = (title || "").trim() || t.defaultNewSectionTitle(nextNum);
    const id = "sec-" + Date.now().toString(36) + "-" + nextNum;
    const sec = {
      id,
      title: cleanTitle,
      status: initialContent.trim() ? "draft" : "empty",
      content: initialContent,
    };
    ws.prdSections.push(sec);
    ws.focusedSectionId = id;
    this.markDirty();
    this.notify();
    return sec;
  },

  ensureSection(preferredId = null, fallbackTitle = "") {
    const ws = this.workspace;
    if (preferredId) {
      const found = ws.prdSections.find((s) => s.id === preferredId);
      if (found) return found;
    }
    if (ws.prdSections.length > 0) {
      return ws.prdSections.find((s) => s.id === ws.focusedSectionId) || ws.prdSections[0];
    }
    const t = getDict(this.lang);
    const sec = {
      id: preferredId || "sec-1",
      title: fallbackTitle || t.defaultNewSectionTitle(1),
      status: "empty",
      content: "",
    };
    ws.prdSections.push(sec);
    ws.focusedSectionId = sec.id;
    return sec;
  },

  /**
   * Transitions cognitive state while recording undo history for Human-AI Co-Control.
   */
  transitionState(nextState, reason = "", extraPatch = {}) {
    const t = getDict(this.lang);
    const label = getStateMeta(this.lang, nextState).label;
    const finalReason = reason || t.manualSwitchReason(label);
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
    ws.inferredSignal = { state: nextState, reason: finalReason };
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
    const t = getDict(this.lang);
    const ws = this.workspace;
    const toLabel = getStateMeta(this.lang, toState).label;
    if (ws.viewLocked || ws.initiativeMode === "manual" || toState === ws.cognitiveState) {
      ws.inferredSignal = { state: ws.cognitiveState, reason: t.observedReason(toLabel, reason) };
      this.notify();
      return;
    }

    if (ws.initiativeMode === "auto") {
      if (toState === "sidetrip" && sideTripSeed) {
        this.openSideTrip(sideTripSeed.anchorTitle, sideTripSeed.question, sideTripSeed.answer, sideTripSeed.takeaway);
      } else {
        this.transitionState(toState, t.autoAdaptedReason(reason));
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
    const t = getDict(this.lang);
    const ws = this.workspace;
    const id = "st-" + Date.now().toString(36);
    const anchor = anchorTitle || t.defaultSidetripAnchor;
    const messages = [];
    if (initialQuestion) messages.push({ role: "user", text: initialQuestion });
    if (initialAnswer) messages.push({ role: "ai", text: initialAnswer });
    ws.sideTrips.push({
      id,
      anchorTitle: anchor,
      messages,
      takeaway: takeaway || "",
      merged: false,
    });
    this.markDirty();
    this.transitionState("sidetrip", t.openedSidetripReason(anchor), {
      activeSideTripId: id,
    });
    return id;
  },

  mergeSideTripTakeaway(sideTripId, customTakeaway) {
    const t = getDict(this.lang);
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
      title: `${t.takeawayCardPrefix}${st.anchorTitle}`,
      body: text,
      imageUrl: null,
    });
    this.markDirty();
    this.notify();
  },

  addCommitment(text, source = "") {
    const t = getDict(this.lang);
    const trimmed = text.trim();
    if (!trimmed) return;
    this.workspace.commitments.push({
      id: "c-" + Date.now().toString(36),
      text: trimmed,
      source: source || t.sourceAddedUser,
      locked: true,
    });
    this.markDirty();
    this.notify();
  },

  toggleCommitmentLock(id) {
    const c = this.workspace.commitments.find((item) => item.id === id);
    if (c) {
      c.locked = !c.locked;
      this.markDirty();
      this.notify();
    }
  },

  updateCommitmentText(id, nextText) {
    const c = this.workspace.commitments.find((item) => item.id === id);
    if (c && nextText.trim()) {
      c.text = nextText.trim();
      this.markDirty();
      this.notify();
    }
  },

  deleteCommitment(id) {
    this.workspace.commitments = this.workspace.commitments.filter((item) => item.id !== id);
    this.markDirty();
    this.notify();
  },

  commitOption(issueId, optionId) {
    const t = getDict(this.lang);
    const ws = this.workspace;
    const issue = ws.openIssues.find((i) => i.id === issueId);
    if (!issue) return;
    const opt = issue.options.find((o) => o.id === optionId);
    if (!opt) return;

    ws.commitments.push({
      id: "c-" + Date.now().toString(36),
      text: opt.commitmentText,
      source: t.sourceDecidedConverge,
      locked: true,
    });

    // Update linked section (or auto-create one in blank mode) without clobbering existing prose
    const sec = this.ensureSection(opt.targetSectionId, opt.title);
    if (sec) {
      const addition = `${opt.title}: ${opt.summary}`;
      sec.content = sec.content ? `${sec.content}\n\n${addition}` : addition;
      if (sec.status === "empty") sec.status = "draft";
    }

    // Remove resolved open issue
    ws.openIssues = ws.openIssues.filter((i) => i.id !== issueId);
    ws.activeIssueId = ws.openIssues[0]?.id || null;
    this.markDirty();

    // Propose shifting to Refine next
    this.proposeOrApplyShift(
      "refine",
      t.commitOptionProposal(opt.title, sec?.title || "Doc")
    );
    if (sec) ws.focusedSectionId = sec.id;
    this.notify();
  },
};
