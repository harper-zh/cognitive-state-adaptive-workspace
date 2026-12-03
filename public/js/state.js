/**
 * Central observable state store for Tempo (RQ2 Prototype).
 * Manages bilingual UI language, slow-changing shared ground (Commitments, Document sections,
 * Long-term memory), completely blank mode, and fast-changing cognitive state + co-control history.
 */

import { detectDefaultLang, getDict, getStateMeta } from "./i18n.js";
import {
  createBlankWorkspace,
  DEFAULT_LONG_TERM_MEMORY_BY_LANG,
  FACET_PALETTE,
  getDefaultMemory,
  getScenarioCheckpoints,
} from "./presets.js";

const STORAGE_MEMORY_KEY = "tempo_rq2_long_term_memory_v1";
const STORAGE_LANG_KEY = "tempo_rq2_lang_v1";
const STORAGE_ACTIVE_WS_KEY = "tempo_rq2_active_workspace_id_v1";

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
  workspace: createBlankWorkspace(initialLang),
  savedWorkspaces: [],
  longTermMemory: loadJson(STORAGE_MEMORY_KEY, getDefaultMemory(initialLang)),
  repCollapsed: false,
  attachedImage: null, // { name, dataUrl }
  busy: false,
  saveStatus: "idle", // "idle" | "saving" | "saved"
  listeners: new Set(),
  _persistCallback: null,

  setPersistCallback(fn) {
    this._persistCallback = fn;
  },

  rememberActiveWorkspaceId(wsId) {
    try {
      if (wsId) localStorage.setItem(STORAGE_ACTIVE_WS_KEY, wsId);
      else localStorage.removeItem(STORAGE_ACTIVE_WS_KEY);
    } catch {
      // ignore
    }
  },

  getLastActiveWorkspaceId() {
    try {
      return localStorage.getItem(STORAGE_ACTIVE_WS_KEY) || null;
    } catch {
      return null;
    }
  },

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
    if (!this.workspace.needsGoalOnboarding && this._persistCallback) {
      this._persistCallback(this.workspace);
    }
  },

  hydrateWorkspace(wsObj) {
    if (!wsObj || typeof wsObj !== "object") return;
    const base = createBlankWorkspace(this.lang);
    let normalizedState = wsObj.cognitiveState || "diverge";
    if (normalizedState === "sidetrip") normalizedState = "diverge";
    if (normalizedState === "overview") normalizedState = "refine";
    const merged = {
      ...base,
      ...wsObj,
      cognitiveState: normalizedState,
      needsGoalOnboarding: false,
      conversation: Array.isArray(wsObj.conversation) ? wsObj.conversation : [],
      links: Array.isArray(wsObj.links) ? wsObj.links : [],
      facets: Array.isArray(wsObj.facets) && wsObj.facets.length ? wsObj.facets : base.facets,
    };
    this.workspace = merged;
    this.attachedImage = null;
    this.rememberActiveWorkspaceId(merged.workspaceId);
    this.notify();
  },

  lastHighlightedEntityId: null,

  propagateStaleFrom(fromType, fromId, reason = "") {
    const ws = this.workspace;
    const links = ws.links || [];
    const downstream = links.filter((l) => l.fromType === fromType && l.fromId === fromId);
    for (const edge of downstream) {
      if (edge.toType === "card") {
        const target = ws.ideaCards.find((c) => c.id === edge.toId);
        if (target) {
          target.stale = true;
          target.staleReason = reason || (this.lang === "zh" ? "上游关联内容已修改，请复核" : "Upstream item changed — please review");
        }
      } else if (edge.toType === "section") {
        const sec = ws.prdSections.find((s) => s.id === edge.toId);
        if (sec) {
          sec.stale = true;
          sec.staleReason = reason || (this.lang === "zh" ? "上游决策或卡片已修改，请核对章节" : "Upstream decision changed — review section");
        }
      }
    }
  },

  clearCardStale(cardId) {
    const card = this.workspace.ideaCards.find((c) => c.id === cardId);
    if (card && card.stale) {
      card.stale = false;
      card.staleReason = "";
      this.markDirty();
      this.notify();
    }
  },

  addConversationMessage({ role, text, proposals = [] }) {
    const ws = this.workspace;
    if (!Array.isArray(ws.conversation)) ws.conversation = [];
    const msg = {
      id: "msg-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 5),
      role,
      text: (text || "").trim(),
      createdAt: new Date().toISOString(),
      proposals: proposals.map((p, idx) => ({
        id: p.id || `prop-${Date.now().toString(36)}-${idx}`,
        kind: p.kind || "card",
        status: p.status || "pending",
        sourceCardId: p.sourceCardId || null,
        payload: p.payload || {},
      })),
    };
    ws.conversation.push(msg);
    this.markDirty();
    this.notify();
    return msg;
  },

  acceptProposalItem(msgId, propId) {
    const ws = this.workspace;
    const t = getDict(this.lang);
    const msg = (ws.conversation || []).find((m) => m.id === msgId);
    const prop = msg?.proposals?.find((p) => p.id === propId);
    if (!prop || prop.status === "accepted") return null;

    prop.status = "accepted";
    let createdEntity = null;

    if (prop.kind === "card") {
      const p = prop.payload || {};
      let chosenFacetId = p.facetId || ws.facets?.[0]?.id || "pain";
      // Dynamic schema evolution: if proposal introduces a new facet, create it automatically
      if (p.facetLabel && !(ws.facets || []).some((f) => f.id === chosenFacetId)) {
        const color = FACET_PALETTE[(ws.facets || []).length % FACET_PALETTE.length];
        ws.facets.push({ id: chosenFacetId, label: p.facetLabel, color });
      } else if (!(ws.facets || []).some((f) => f.id === chosenFacetId)) {
        chosenFacetId = ws.facets?.[0]?.id || "pain";
      }

      const cardObj = {
        id: "card-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 5),
        facetId: chosenFacetId,
        tag: chosenFacetId,
        title: p.title || t.capturedThoughtTitle,
        body: p.body || "",
        attributes: Array.isArray(p.attributes)
          ? p.attributes.filter((a) => a && a.key).map((a) => ({ key: String(a.key), value: String(a.value ?? "") }))
          : [],
        imageUrl: p.imageUrl || null,
        suggestedActions: Array.isArray(p.suggestedActions) ? p.suggestedActions : null,
        stale: false,
      };
      ws.ideaCards.push(cardObj);
      createdEntity = { type: "card", id: cardObj.id, item: cardObj };
      this.lastHighlightedEntityId = cardObj.id;
      if (prop.sourceCardId) {
        this.addLink({
          fromType: "card",
          fromId: prop.sourceCardId,
          toType: "card",
          toId: cardObj.id,
          relation: "derived_from",
        });
      }
    } else if (prop.kind === "commitment") {
      const text = (prop.payload?.text || "").trim();
      if (text) {
        const commObj = {
          id: "c-" + Date.now().toString(36),
          text,
          source: t.sourceInferred,
          locked: true,
        };
        ws.commitments.push(commObj);
        createdEntity = { type: "commitment", id: commObj.id, item: commObj };
        this.lastHighlightedEntityId = commObj.id;
      }
    } else if (prop.kind === "issue") {
      const iss = prop.payload || {};
      if (iss.question) {
        const issId = "issue-" + Date.now().toString(36);
        const fallbackSecId = ws.prdSections[0]?.id || "sec-1";
        const issueObj = {
          id: issId,
          question: iss.question,
          options: (iss.options || []).map((o, idx) => ({
            id: `${issId}-opt-${idx}`,
            title: o.title || `Option ${idx + 1}`,
            summary: o.summary || "",
            pros: o.pros || [],
            cons: o.cons || [],
            commitmentText: o.commitmentText || o.title,
            targetSectionId: o.targetSectionId || fallbackSecId,
          })),
        };
        ws.openIssues.push(issueObj);
        ws.activeIssueId = issId;
        ws.cognitiveState = "converge";
        createdEntity = { type: "issue", id: issId, item: issueObj };
        this.lastHighlightedEntityId = issId;
        if (prop.sourceCardId) {
          this.addLink({
            fromType: "card",
            fromId: prop.sourceCardId,
            toType: "issue",
            toId: issId,
            relation: "derived_from",
          });
        }
      }
    } else if (prop.kind === "diff") {
      const d = prop.payload || {};
      if (d.after) {
        let targetCard =
          (prop.sourceCardId && ws.ideaCards.find((c) => c.id === prop.sourceCardId)) ||
          ws.ideaCards.find((c) => d.sectionTitle && c.title.includes(d.sectionTitle)) ||
          ws.ideaCards.find((c) => /流程|时间|节奏|agenda/i.test(c.title + c.facetId)) ||
          ws.ideaCards[0];
        if (!targetCard) {
          targetCard = {
            id: "card-" + Date.now().toString(36),
            facetId: ws.facets?.[0]?.id || "pain",
            tag: ws.facets?.[0]?.id || "pain",
            title: d.sectionTitle || t.capturedThoughtTitle,
            body: d.rationale || d.after.slice(0, 40),
            attributes: [],
            imageUrl: null,
            suggestedActions: null,
            stale: false,
          };
          ws.ideaCards.push(targetCard);
        }
        targetCard.prose = d.after.trim();
        targetCard.proseSyncStatus = "syncing";
        ws.cognitiveState = "refine";
        this.lastHighlightedEntityId = targetCard.id;
        createdEntity = { type: "card_prose", id: targetCard.id, item: targetCard };
      }
    }

    this.markDirty();
    this.notify();
    return createdEntity;
  },

  acceptAllProposalsInMessage(msgId) {
    const msg = (this.workspace.conversation || []).find((m) => m.id === msgId);
    if (!msg || !Array.isArray(msg.proposals)) return;
    for (const p of msg.proposals) {
      if (p.status === "pending") {
        this.acceptProposalItem(msgId, p.id);
      }
    }
  },

  dismissProposalItem(msgId, propId) {
    const msg = (this.workspace.conversation || []).find((m) => m.id === msgId);
    const prop = msg?.proposals?.find((p) => p.id === propId);
    if (prop && prop.status === "pending") {
      prop.status = "dismissed";
      this.markDirty();
      this.notify();
    }
  },

  updateCardAttribute(cardId, attrIdx, nextValue) {
    const card = this.workspace.ideaCards.find((c) => c.id === cardId);
    if (!card || !Array.isArray(card.attributes) || !card.attributes[attrIdx]) return;
    const cleaned = (nextValue || "").trim();
    if (card.attributes[attrIdx].value === cleaned) return;
    card.attributes[attrIdx].value = cleaned;
    if (card.prose && card.prose.trim()) {
      card.proseSyncStatus = "card_updated";
    }
    this.propagateStaleFrom("card", cardId);
    this.markDirty();
    this.notify();
  },

  addCardAttribute(cardId, key, value = "") {
    const card = this.workspace.ideaCards.find((c) => c.id === cardId);
    if (!card || !(key || "").trim()) return;
    if (!Array.isArray(card.attributes)) card.attributes = [];
    card.attributes.push({ key: key.trim(), value: value.trim() || "—" });
    this.markDirty();
    this.notify();
  },

  setCardSuggestedActions(cardId, actions) {
    const card = this.workspace.ideaCards.find((c) => c.id === cardId);
    if (!card || !Array.isArray(actions) || actions.length === 0) return;
    card.suggestedActions = actions.slice(0, 2);
    card.refreshingActions = false;
    this.markDirty();
    this.notify();
  },

  updateEntityProse(cardId, nextProse) {
    const card = this.workspace.ideaCards.find((c) => c.id === cardId);
    if (!card) return false;
    const cleaned = (nextProse || "").trim();
    const currentDisplay = (card.prose || card.body || "").trim();
    const norm = (s) => s.replace(/\s+/g, " ").trim();
    if (!cleaned || norm(cleaned) === norm(currentDisplay)) return false;
    card.prose = cleaned;
    card.proseSyncStatus = "syncing";
    this.markDirty();
    this.notify();
    return true;
  },

  applyProseSyncToCard(cardId, { title, summary, attributes }) {
    const card = this.workspace.ideaCards.find((c) => c.id === cardId);
    if (!card) return;
    if (typeof title === "string" && title.trim()) card.title = title.trim();
    if (typeof summary === "string" && summary.trim()) card.body = summary.trim();
    if (Array.isArray(attributes) && attributes.length > 0) {
      card.attributes = attributes
        .filter((a) => a && a.key)
        .map((a) => ({ key: String(a.key).trim(), value: String(a.value ?? "").trim() }));
    }
    card.proseSyncStatus = "synced";
    this.lastHighlightedEntityId = card.id;
    this.propagateStaleFrom("card", card.id);
    this.markDirty();
    this.notify();
  },

  applyCardSyncToProse(cardId, nextProse) {
    const card = this.workspace.ideaCards.find((c) => c.id === cardId);
    if (!card || !(nextProse || "").trim()) return;
    card.prose = nextProse.trim();
    card.proseSyncStatus = "synced";
    this.markDirty();
    this.notify();
  },

  toggleCardLock(cardId) {
    const ws = this.workspace;
    const t = getDict(this.lang);
    const card = ws.ideaCards.find((c) => c.id === cardId);
    if (!card) return;
    if (card.lockedCommitmentId) {
      ws.commitments = ws.commitments.filter((c) => c.id !== card.lockedCommitmentId);
      card.lockedCommitmentId = null;
    } else {
      const commId = "c-" + Date.now().toString(36);
      ws.commitments.push({
        id: commId,
        text: `${card.title}：${card.body}`,
        source: t.sourcePinnedDiverge,
        locked: true,
        linkedCardId: card.id,
      });
      card.lockedCommitmentId = commId;
      this.addLink({
        fromType: "card",
        fromId: card.id,
        toType: "commitment",
        toId: commId,
        relation: "resolved_by",
      });
    }
    this.markDirty();
    this.notify();
  },

  addLink({ fromType, fromId, toType, toId, relation }) {
    if (!fromId || !toId || fromId === toId) return null;
    const ws = this.workspace;
    if (!Array.isArray(ws.links)) ws.links = [];
    const exists = ws.links.some(
      (l) => l.fromType === fromType && l.fromId === fromId && l.toType === toType && l.toId === toId && l.relation === relation
    );
    if (exists) return null;
    const link = {
      id: "lnk-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 5),
      fromType,
      fromId,
      toType,
      toId,
      relation,
      createdAt: new Date().toISOString(),
    };
    ws.links.push(link);
    return link;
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

  updateMemory(idx, nextText) {
    const trimmed = (nextText || "").trim();
    if (!trimmed || idx < 0 || idx >= this.longTermMemory.length) return;
    if (this.longTermMemory[idx] === trimmed) return;
    this.longTermMemory = this.longTermMemory.map((m, i) => (i === idx ? trimmed : m));
    saveJson(STORAGE_MEMORY_KEY, this.longTermMemory);
    this.notify();
  },

  initializeFromGoal({ taskTitle, taskGoal, facets, initialCards = [], initialSections = [], signalReason = "" }) {
    const ws = this.workspace;
    ws.needsGoalOnboarding = false;
    ws.taskTitle = (taskTitle || taskGoal || ws.taskTitle).trim();
    ws.taskGoal = (taskGoal || "").trim();
    if (Array.isArray(facets) && facets.length > 0) {
      ws.facets = facets.map((f, idx) => ({
        id: f.id || `facet-${idx + 1}`,
        label: f.label || f.id || `Facet ${idx + 1}`,
        color: f.color || FACET_PALETTE[idx % FACET_PALETTE.length],
      }));
    }
    if (Array.isArray(initialCards) && initialCards.length > 0) {
      ws.ideaCards = initialCards.map((c, idx) => ({
        id: c.id || `card-${Date.now().toString(36)}-${idx}`,
        facetId: c.facetId || ws.facets[0]?.id || "pain",
        tag: c.tag || c.facetId || ws.facets[0]?.id || "pain",
        title: c.title || "",
        body: c.body || "",
        imageUrl: c.imageUrl || null,
        suggestedActions: Array.isArray(c.suggestedActions) ? c.suggestedActions : null,
      }));
    }
    if (Array.isArray(initialSections) && initialSections.length > 0) {
      ws.prdSections = initialSections.map((s, idx) => ({
        id: s.id || `sec-${idx + 1}`,
        title: s.title || `Section ${idx + 1}`,
        status: s.content ? "draft" : "empty",
        content: s.content || "",
      }));
      ws.focusedSectionId = ws.prdSections[0]?.id || null;
    }
    ws.cognitiveState = "diverge";
    if (signalReason) {
      ws.inferredSignal = { state: "diverge", reason: signalReason };
    }
    this.rememberActiveWorkspaceId(ws.workspaceId);
    this.markDirty();
    this.notify();
  },

  updateTaskGoal(nextGoal) {
    const trimmed = (nextGoal || "").trim();
    if (this.workspace.taskGoal === trimmed) return;
    this.workspace.taskGoal = trimmed;
    this.markDirty();
    this.notify();
  },

  setDivergeLayout(layout) {
    if (layout !== "grouped" && layout !== "grid") return;
    this.workspace.divergeLayout = layout;
    this.notify();
  },

  setFacetFilter(facetId) {
    this.workspace.activeFacetFilter = facetId || "all";
    this.notify();
  },

  addFacet(label) {
    const trimmed = (label || "").trim();
    if (!trimmed) return null;
    const ws = this.workspace;
    const id = "facet-" + Date.now().toString(36).slice(-4) + "-" + Math.random().toString(36).slice(2, 5);
    const color = FACET_PALETTE[ws.facets.length % FACET_PALETTE.length];
    const facet = { id, label: trimmed, color };
    ws.facets.push(facet);
    this.markDirty();
    this.notify();
    return facet;
  },

  renameFacet(facetId, nextLabel) {
    const trimmed = (nextLabel || "").trim();
    if (!trimmed) return;
    const f = this.workspace.facets.find((item) => item.id === facetId);
    if (f && f.label !== trimmed) {
      f.label = trimmed;
      this.markDirty();
      this.notify();
    }
  },

  removeFacet(facetId) {
    const ws = this.workspace;
    if (ws.facets.length <= 1) return;
    ws.facets = ws.facets.filter((f) => f.id !== facetId);
    const fallbackId = ws.facets[0].id;
    ws.ideaCards.forEach((c) => {
      if (c.facetId === facetId) c.facetId = fallbackId;
    });
    if (ws.activeFacetFilter === facetId) ws.activeFacetFilter = "all";
    this.markDirty();
    this.notify();
  },

  addManualCard(facetId = null) {
    const ws = this.workspace;
    const targetFacet = facetId && ws.facets.some((f) => f.id === facetId)
      ? facetId
      : ws.facets[0]?.id || "pain";
    const isZh = this.lang === "zh";
    const card = {
      id: "card-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 5),
      facetId: targetFacet,
      tag: targetFacet,
      title: isZh ? "新想法（点击编辑标题）" : "New Idea (click to edit)",
      body: isZh ? "点击此处直接输入或修改内容…" : "Click here to edit content directly…",
      imageUrl: null,
      suggestedActions: null,
    };
    ws.ideaCards.push(card);
    this.markDirty();
    this.notify();
    return card;
  },

  updateCard(cardId, patch) {
    const card = this.workspace.ideaCards.find((c) => c.id === cardId);
    if (!card) return;
    let changed = false;
    if (typeof patch.title === "string" && patch.title.trim() && card.title !== patch.title.trim()) {
      card.title = patch.title.trim();
      changed = true;
    }
    if (typeof patch.body === "string" && card.body !== patch.body.trim()) {
      card.body = patch.body.trim();
      changed = true;
    }
    if (typeof patch.facetId === "string" && card.facetId !== patch.facetId) {
      card.facetId = patch.facetId;
      card.tag = patch.facetId;
      card.suggestedActions = null; // refresh contextual actions for new semantic dimension
      changed = true;
    }
    if (changed) {
      if (card.prose && card.prose.trim()) {
        card.proseSyncStatus = "card_updated";
      }
      this.propagateStaleFrom("card", cardId);
      this.markDirty();
      this.notify();
    }
  },

  addOpenIssue(question) {
    const trimmed = (question || "").trim();
    if (!trimmed) return;
    const id = "issue-" + Date.now().toString(36);
    this.workspace.openIssues.push({ id, question: trimmed, options: [] });
    if (!this.workspace.activeIssueId) this.workspace.activeIssueId = id;
    this.markDirty();
    this.notify();
  },

  updateIssueQuestion(issueId, nextQuestion) {
    const trimmed = (nextQuestion || "").trim();
    const iss = this.workspace.openIssues.find((i) => i.id === issueId);
    if (iss && trimmed && iss.question !== trimmed) {
      iss.question = trimmed;
      this.markDirty();
      this.notify();
    }
  },

  deleteIssue(issueId) {
    const ws = this.workspace;
    ws.openIssues = ws.openIssues.filter((i) => i.id !== issueId);
    if (ws.activeIssueId === issueId) ws.activeIssueId = ws.openIssues[0]?.id || null;
    this.markDirty();
    this.notify();
  },

  updateSectionTitle(secId, nextTitle) {
    const trimmed = (nextTitle || "").trim();
    const sec = this.workspace.prdSections.find((s) => s.id === secId);
    if (sec && trimmed && sec.title !== trimmed) {
      sec.title = trimmed;
      this.markDirty();
      this.notify();
    }
  },

  loadBlank() {
    const keepMode = this.workspace?.initiativeMode || "propose";
    const blank = createBlankWorkspace(this.lang);
    blank.initiativeMode = keepMode;
    this.workspace = blank;
    this.attachedImage = null;
    this.rememberActiveWorkspaceId(null);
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
    const newCardId = "card-" + Date.now().toString(36);
    const techFacet = (ws.facets || []).find((f) => /tech|技术|方法|method/i.test(f.id + f.label))?.id || ws.facets?.[0]?.id || "pain";
    ws.ideaCards.push({
      id: newCardId,
      facetId: techFacet,
      tag: techFacet,
      title: `${t.takeawayCardPrefix}${st.anchorTitle}`,
      body: text,
      imageUrl: null,
      suggestedActions: null,
    });
    this.addLink({
      fromType: "sidetrip",
      fromId: st.id,
      toType: "card",
      toId: newCardId,
      relation: "derived_from",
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
    if (c && nextText.trim() && c.text !== nextText.trim()) {
      c.text = nextText.trim();
      this.propagateStaleFrom("commitment", id);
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

    const newCommId = "c-" + Date.now().toString(36);
    ws.commitments.push({
      id: newCommId,
      text: opt.commitmentText,
      source: t.sourceDecidedConverge,
      locked: true,
    });
    this.addLink({
      fromType: "issue",
      fromId: issue.id,
      toType: "commitment",
      toId: newCommId,
      relation: "resolved_by",
    });

    // Sync decision back into the Cards view (same facet as originating card or matching facet)
    const isZh = this.lang === "zh";
    const srcLink = (ws.links || []).find(
      (l) => l.toType === "issue" && l.toId === issue.id && l.fromType === "card"
    );
    const sourceCard = srcLink ? ws.ideaCards.find((c) => c.id === srcLink.fromId) : null;
    const matchedFacet =
      sourceCard?.facetId ||
      (ws.facets || []).find((f) => issue.question.includes(f.label) || f.label.includes("分组") && issue.question.includes("分组"))?.id ||
      ws.facets?.[0]?.id ||
      "pain";

    if (sourceCard) {
      if (!Array.isArray(sourceCard.attributes)) sourceCard.attributes = [];
      const attrKey = isZh ? "已定方案" : "Adopted Option";
      const existingAttr = sourceCard.attributes.find((a) => a.key === attrKey);
      if (existingAttr) existingAttr.value = opt.title;
      else sourceCard.attributes.push({ key: attrKey, value: opt.title });
    }

    const decisionCardId = "card-" + Date.now().toString(36) + "-dec";
    ws.ideaCards.push({
      id: decisionCardId,
      facetId: matchedFacet,
      tag: matchedFacet,
      title: opt.title,
      body: opt.summary || opt.commitmentText,
      prose: `${opt.title}：${opt.summary}\n\n已锁定决策：${opt.commitmentText}`,
      proseSyncStatus: "synced",
      attributes: [
        { key: isZh ? "来源问题" : "Resolved Issue", value: issue.question },
        { key: isZh ? "已定共识" : "Locked Decision", value: opt.commitmentText },
      ],
      imageUrl: null,
      lockedCommitmentId: newCommId,
      suggestedActions: null,
      stale: false,
    });
    this.lastHighlightedEntityId = decisionCardId;
    if (sourceCard) {
      this.addLink({
        fromType: "card",
        fromId: sourceCard.id,
        toType: "card",
        toId: decisionCardId,
        relation: "resolved_by",
      });
    }

    // Update linked section (or auto-create one in blank mode) without clobbering existing prose
    const sec = this.ensureSection(opt.targetSectionId, opt.title);
    if (sec) {
      const addition = `${opt.title}: ${opt.summary}`;
      sec.content = sec.content ? `${sec.content}\n\n${addition}` : addition;
      if (sec.status === "empty") sec.status = "draft";
      this.addLink({
        fromType: "commitment",
        fromId: newCommId,
        toType: "section",
        toId: sec.id,
        relation: "drafted_into",
      });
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
