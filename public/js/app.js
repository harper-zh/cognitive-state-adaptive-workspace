/**
 * Main controller for Tempo (RQ2 Prototype).
 * Wires bilingual UI switching, completely blank mode, multimodal inputs
 * (voice + sketch + text selection), cognitive state transitions, and shared ground.
 */

import { getDict, getStateMeta } from "./i18n.js";
import { store } from "./state.js";
import {
  processUserTurn,
  bootstrapWorkspaceFromGoal,
  refreshCardActions,
  syncProseToCard,
  syncCardToProse,
  commitTrace,
  logUiEvent,
  fetchTraces,
  saveWorkspaceRemote,
  listWorkspacesRemote,
  loadWorkspaceRemote,
  deleteWorkspaceRemote,
} from "./api.js";
import { SpeechController } from "./speech.js";
import {
  renderTopControls,
  renderProposalBanner,
  renderScenarioDrawer,
  renderStage,
  renderSharedRepresentation,
  renderDockContext,
  renderTraceModalContent,
  renderProjectsModalContent,
} from "./views.js";

const SESSION_ID = "sess-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6);
let lastTraceId = null;
let scenarioBarOpen = false;
let controlsPopoverOpen = false;

function snapshotWorkspace(ws) {
  return {
    taskTitle: ws.taskTitle,
    presetSourceId: ws.presetSourceId || null,
    cognitiveState: ws.cognitiveState,
    initiativeMode: ws.initiativeMode,
    viewLocked: ws.viewLocked,
    focusedSectionId: ws.focusedSectionId || null,
    selectedExcerpt: ws.selectedExcerpt || "",
    activeSideTripId: ws.activeSideTripId || null,
    counts: {
      ideaCards: ws.ideaCards.length,
      commitments: ws.commitments.length,
      openIssues: ws.openIssues.length,
      prdSections: ws.prdSections.length,
      sideTrips: ws.sideTrips.length,
    },
    pendingProposal: ws.pendingProposal
      ? { toState: ws.pendingProposal.toState, reason: ws.pendingProposal.reason }
      : null,
  };
}

async function refreshTraceModal() {
  const bodyEl = document.getElementById("traceModalBody");
  if (bodyEl) bodyEl.innerHTML = `<div class="muted-hint" style="padding:20px;text-align:center;">Loading...</div>`;
  try {
    const data = await fetchTraces(60);
    renderTraceModalContent(data, store.lang);
  } catch (err) {
    if (bodyEl) {
      bodyEl.innerHTML = `<div class="muted-hint" style="padding:20px;color:#b91c1c;">Failed to load traces: ${err.message}</div>`;
    }
  }
}

function openTraceModal() {
  document.getElementById("traceModal")?.classList.remove("hidden");
  refreshTraceModal();
}

function closeTraceModal() {
  document.getElementById("traceModal")?.classList.add("hidden");
}

async function openProjectsModal() {
  document.getElementById("projectsModal")?.classList.remove("hidden");
  store.savedWorkspaces = await listWorkspacesRemote();
  renderProjectsModalContent(store);
}

function closeProjectsModal() {
  document.getElementById("projectsModal")?.classList.add("hidden");
}

let saveTimer = null;
store.setPersistCallback((ws) => {
  if (!ws || ws.needsGoalOnboarding) return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    await saveWorkspaceRemote(ws);
    store.savedWorkspaces = await listWorkspacesRemote();
  }, 500);
});

async function initPersistence() {
  store.savedWorkspaces = await listWorkspacesRemote();
  const lastId = store.getLastActiveWorkspaceId();
  if (lastId && store.savedWorkspaces.some((w) => w.workspaceId === lastId)) {
    const saved = await loadWorkspaceRemote(lastId);
    if (saved) {
      store.hydrateWorkspace(saved);
      return;
    }
  }
  renderAll();
}

const speech = new SpeechController({
  getUiLang: () => store.lang,
  initialSpeechLang: store.lang === "zh" ? "zh-CN" : "en-US",
  onTranscript: (text) => {
    const promptEl = document.getElementById("promptInput");
    if (promptEl) promptEl.value = text;
  },
  onStateChange: () => {
    renderAll();
  },
  onStatusMessage: (msg) => {
    const statusEl = document.getElementById("speechStatusText");
    if (statusEl) statusEl.textContent = msg;
  },
});

const cardRefreshTimers = new Map();
function scheduleCardActionRefresh(cardId) {
  const card = store.workspace.ideaCards.find((c) => c.id === cardId);
  if (!card) return;
  if (cardRefreshTimers.has(cardId)) {
    clearTimeout(cardRefreshTimers.get(cardId));
  }
  card.refreshingActions = true;
  store.notify();
  const timer = setTimeout(async () => {
    cardRefreshTimers.delete(cardId);
    const currentCard = store.workspace.ideaCards.find((c) => c.id === cardId);
    if (!currentCard) return;
    const nextActions = await refreshCardActions({
      card: currentCard,
      taskGoal: store.workspace.taskGoal || store.workspace.taskTitle,
      facets: store.workspace.facets,
      lang: store.lang,
      sessionId: SESSION_ID,
    });
    store.setCardSuggestedActions(cardId, nextActions);
  }, 600);
  cardRefreshTimers.set(cardId, timer);
}

function renderAll() {
  renderTopControls(store, speech.recording, speech.lang);
  renderProposalBanner(store);
  renderScenarioDrawer(scenarioBarOpen, store);
  renderStage(store, speech.recording);
}

store.subscribe(renderAll);

/* ---------------- Goal Onboarding Submission ---------------- */
async function handleGoalBootstrap(rawGoalText) {
  const goalText = (rawGoalText || "").trim();
  if (!goalText) return;
  const traceId = "tr-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7);
  lastTraceId = traceId;
  const beforeState = snapshotWorkspace(store.workspace);

  store.busy = true;
  store.notify();
  try {
    const res = await bootstrapWorkspaceFromGoal({
      goalText,
      lang: store.lang,
      traceId,
      sessionId: SESSION_ID,
    });
    const traceMeta = res._trace || {};
    const { _trace, ...cleanParsed } = res;
    store.busy = false;
    store.initializeFromGoal(cleanParsed);
    const facetNames = (store.workspace.facets || []).map((f) => f.label).join("、");
    store.addConversationMessage({
      role: "user",
      text: goalText,
    });
    store.addConversationMessage({
      role: "assistant",
      text:
        store.lang === "zh"
          ? `收到！我已为「${store.workspace.taskTitle}」准备好语义维度（${facetNames}）。中间的工作区只会在你采纳或手动添加后按需长出内容——现在可以直接告诉我你的想法、痛点或问题，我们一起讨论。`
          : `Got it! I prepared the semantic dimensions (${facetNames}) for "${store.workspace.taskTitle}". The center workspace only grows from items you accept or create — share your thoughts or questions here to start discussing.`,
    });
    commitTrace({
      traceId: traceMeta.traceId || traceId,
      sessionId: SESSION_ID,
      mode: traceMeta.mode || "live",
      model: traceMeta.model,
      durationMs: traceMeta.durationMs,
      status: "ok",
      inputSource: "goal_onboarding",
      userInput: goalText,
      hasImage: false,
      beforeState,
      extractedText: traceMeta.extractedText,
      parsedResult: cleanParsed,
      appliedChanges: {
        initializedWorkspace: {
          taskTitle: store.workspace.taskTitle,
          taskGoal: store.workspace.taskGoal,
          facets: store.workspace.facets,
          initialCardsCount: store.workspace.ideaCards.length,
          initialSectionsCount: store.workspace.prdSections.length,
        },
      },
      afterState: snapshotWorkspace(store.workspace),
    });
  } catch (err) {
    store.busy = false;
    store.initializeFromGoal({ taskTitle: goalText.slice(0, 26), taskGoal: goalText });
  }
}

/* ---------------- Turn Submission ---------------- */
async function handleSendTurn(options = {}) {
  const fromSideTrip = Boolean(options?.fromSideTrip);
  const sourceCardId = options?.sourceCardId || null;
  const overridePrompt = typeof options?.overridePrompt === "string" ? options.overridePrompt.trim() : "";
  const promptEl = fromSideTrip
    ? document.getElementById("sideTripPromptInput")
    : document.getElementById("promptInput");
  const promptText = overridePrompt || (promptEl?.value || "").trim();
  const imageAttachment = fromSideTrip || overridePrompt ? null : store.attachedImage;

  if (!promptText && !imageAttachment) return;
  if (speech.recording) speech.toggle("");

  const t = getDict(store.lang);
  const traceId = "tr-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7);
  lastTraceId = traceId;
  const inputSource = fromSideTrip ? "sidetrip" : "main";
  const beforeState = snapshotWorkspace(store.workspace);

  if (!fromSideTrip && promptText) {
    store.addConversationMessage({ role: "user", text: promptText });
  }
  if (!overridePrompt && promptEl) promptEl.value = "";

  store.busy = true;
  store.notify();

  try {
    const result = await processUserTurn({
      store,
      promptText,
      imageAttachment,
      forceSideTrip: fromSideTrip,
      traceId,
      sessionId: SESSION_ID,
      meta: {
        inputSource,
        userInput: promptText,
        hasImage: Boolean(imageAttachment),
        beforeState,
      },
    });

    const traceMeta = result._trace || {};
    const { _trace, ...cleanParsedResult } = result;
    const ws = store.workspace;
    store.markDirty();

    const appliedChanges = {
      stagedProposals: [],
      sideTripUpdate: null,
      stateAction: null,
    };

    // Side-trip isolated branch handling
    if (result.sideTripReply) {
      if (ws.cognitiveState === "sidetrip" || fromSideTrip) {
        let activeSt = ws.sideTrips.find((s) => s.id === ws.activeSideTripId) || ws.sideTrips[ws.sideTrips.length - 1];
        if (!activeSt) {
          const id = store.openSideTrip(result.sideTripReply.anchorTitle || t.defaultSidetripAnchor);
          activeSt = ws.sideTrips.find((s) => s.id === id);
        }
        if (promptText) activeSt.messages.push({ role: "user", text: promptText });
        activeSt.messages.push({ role: "ai", text: result.sideTripReply.answer });
        if (result.sideTripReply.takeaway) {
          activeSt.takeaway = result.sideTripReply.takeaway;
        }
        appliedChanges.sideTripUpdate = {
          sideTripId: activeSt.id,
          anchorTitle: activeSt.anchorTitle,
          answer: result.sideTripReply.answer,
          takeaway: activeSt.takeaway,
        };
      } else {
        // Propose isolated Side-trip while also showing colleague reply in chat
        store.addConversationMessage({
          role: "assistant",
          text: result.assistantReply || result.sideTripReply.answer,
        });
        store.attachedImage = null;
        store.busy = false;
        store.proposeOrApplyShift("sidetrip", result.reason, {
          anchorTitle: result.sideTripReply.anchorTitle || t.defaultSidetripAnchor,
          question: promptText,
          answer: result.sideTripReply.answer,
          takeaway: result.sideTripReply.takeaway || "",
        });
        appliedChanges.sideTripUpdate = result.sideTripReply;
        appliedChanges.stateAction = { proposedOrApplied: "sidetrip", reason: result.reason };
        commitTrace({
          traceId: traceMeta.traceId || traceId,
          sessionId: SESSION_ID,
          mode: traceMeta.mode || "live",
          model: traceMeta.model,
          durationMs: traceMeta.durationMs,
          status: "ok",
          inputSource,
          userInput: promptText,
          hasImage: Boolean(imageAttachment),
          beforeState,
          extractedText: traceMeta.extractedText,
          parsedResult: cleanParsedResult,
          appliedChanges,
          afterState: snapshotWorkspace(store.workspace),
        });
        return;
      }
    } else {
      // Stage structured outputs as reviewable proposals in the Left Colleague Chat!
      const proposals = [];
      const defaultFacetId = ws.facets?.[0]?.id || "pain";

      if (Array.isArray(result.ideaCards)) {
        for (const c of result.ideaCards) {
          const chosenFacetId = c.facetId || c.tag || defaultFacetId;
          proposals.push({
            kind: "card",
            sourceCardId,
            payload: {
              facetId: chosenFacetId,
              facetLabel: c.facetLabel || null,
              title: c.title || t.capturedThoughtTitle,
              body: c.body || "",
              attributes: Array.isArray(c.attributes) ? c.attributes : [],
              imageUrl: imageAttachment?.dataUrl || null,
              suggestedActions: Array.isArray(c.suggestedActions) ? c.suggestedActions : null,
            },
          });
        }
      }

      if (result.newCommitment) {
        proposals.push({
          kind: "commitment",
          sourceCardId,
          payload: { text: result.newCommitment },
        });
      }

      if (result.newIssueWithOptions?.question && Array.isArray(result.newIssueWithOptions.options)) {
        proposals.push({
          kind: "issue",
          sourceCardId,
          payload: result.newIssueWithOptions,
        });
      }

      if (result.refineDiff?.after) {
        proposals.push({
          kind: "diff",
          sourceCardId,
          payload: result.refineDiff,
        });
      }

      appliedChanges.stagedProposals = proposals;
      store.addConversationMessage({
        role: "assistant",
        text: result.assistantReply || result.reason,
        proposals,
      });
    }

    // Clear attachment & busy state
    store.attachedImage = null;
    store.busy = false;

    // Update cognitive state signal (or propose shift)
    if (result.inferredState && result.inferredState !== ws.cognitiveState) {
      store.proposeOrApplyShift(result.inferredState, result.reason);
      appliedChanges.stateAction = {
        proposedOrApplied: result.inferredState,
        reason: result.reason,
        resultView: store.workspace.cognitiveState,
        pendingProposal: store.workspace.pendingProposal?.toState || null,
      };
    } else {
      ws.inferredSignal = { state: ws.cognitiveState, reason: result.reason };
      appliedChanges.stateAction = { stayedIn: ws.cognitiveState, reason: result.reason };
      store.notify();
    }

    commitTrace({
      traceId: traceMeta.traceId || traceId,
      sessionId: SESSION_ID,
      mode: traceMeta.mode || "live",
      model: traceMeta.model,
      durationMs: traceMeta.durationMs,
      status: "ok",
      inputSource,
      userInput: promptText,
      hasImage: Boolean(imageAttachment),
      beforeState,
      extractedText: traceMeta.extractedText,
      parsedResult: cleanParsedResult,
      appliedChanges,
      afterState: snapshotWorkspace(store.workspace),
    });
  } catch (err) {
    store.busy = false;
    store.workspace.inferredSignal = {
      state: store.workspace.cognitiveState,
      reason: `${t.apiErrorPrefix}${err.message}`,
    };
    store.notify();
    commitTrace({
      traceId,
      sessionId: SESSION_ID,
      mode: "live",
      status: "error",
      inputSource,
      userInput: promptText,
      hasImage: Boolean(imageAttachment),
      beforeState,
      parsedResult: { error: err.message },
      appliedChanges: { error: err.message },
      afterState: snapshotWorkspace(store.workspace),
    });
  }
}

/* ---------------- Image & Sketch Attachment Helpers ---------------- */
function attachSampleSketch() {
  const t = getDict(store.lang);
  store.attachedImage = {
    name: "whiteboard_sketch.svg",
    dataUrl: "./assets/whiteboard_sketch.svg",
  };
  const promptEl = document.getElementById("promptInput");
  if (promptEl && !promptEl.value.trim()) {
    promptEl.value = t.sampleSketchPrompt;
  }
  renderDockContext(store);
}

function handleImageFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    store.attachedImage = {
      name: file.name || "pasted-image.png",
      dataUrl: String(reader.result),
    };
    renderDockContext(store);
  };
  reader.readAsDataURL(file);
}

/* ---------------- Delegated Click & Input Handlers ---------------- */
function setupEventListeners() {
  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const action = btn.dataset.action;
    const ws = store.workspace;
    const t = getDict(store.lang);

    switch (action) {
      case "switch-state": {
        const targetState = btn.dataset.state;
        if (targetState) {
          const label = getStateMeta(store.lang, targetState).label;
          const fromState = ws.cognitiveState;
          store.transitionState(targetState, t.manualSwitchReason(label));
          logUiEvent({ sessionId: SESSION_ID, traceId: lastTraceId, eventType: "switch_state", payload: { fromState, toState: targetState } });
        }
        break;
      }

      case "accept-proposal": {
        const prop = ws.pendingProposal;
        if (!prop) break;
        logUiEvent({ sessionId: SESSION_ID, traceId: lastTraceId, eventType: "accept_proposal", payload: { toState: prop.toState, reason: prop.reason } });
        if (prop.toState === "sidetrip" && prop.sideTripSeed) {
          store.openSideTrip(
            prop.sideTripSeed.anchorTitle,
            prop.sideTripSeed.question,
            prop.sideTripSeed.answer || "",
            prop.sideTripSeed.takeaway || ""
          );
        } else {
          store.transitionState(prop.toState, t.confirmedProposalReason(prop.reason));
        }
        break;
      }

      case "dismiss-proposal": {
        logUiEvent({ sessionId: SESSION_ID, traceId: lastTraceId, eventType: "dismiss_proposal", payload: { toState: ws.pendingProposal?.toState } });
        ws.pendingProposal = null;
        store.notify();
        break;
      }

      case "load-blank": {
        scenarioBarOpen = false;
        store.loadBlank();
        logUiEvent({ sessionId: SESSION_ID, traceId: lastTraceId, eventType: "load_blank", payload: {} });
        break;
      }

      case "send-sidetrip": {
        handleSendTurn({ fromSideTrip: true });
        break;
      }

      case "open-projects-modal": {
        controlsPopoverOpen = false;
        document.getElementById("controlsPopover")?.classList.add("hidden");
        openProjectsModal();
        break;
      }

      case "close-projects-modal": {
        closeProjectsModal();
        break;
      }

      case "load-saved-workspace": {
        const wsId = btn.dataset.wsId;
        if (!wsId) break;
        loadWorkspaceRemote(wsId).then((loaded) => {
          if (loaded) {
            closeProjectsModal();
            store.hydrateWorkspace(loaded);
          }
        });
        break;
      }

      case "delete-saved-workspace": {
        const wsId = btn.dataset.wsId;
        if (!wsId) break;
        deleteWorkspaceRemote(wsId).then(async () => {
          store.savedWorkspaces = await listWorkspacesRemote();
          if (store.workspace?.workspaceId === wsId) {
            store.loadBlank();
          } else {
            renderProjectsModalContent(store);
            renderAll();
          }
        });
        break;
      }

      case "open-trace-modal": {
        controlsPopoverOpen = false;
        document.getElementById("controlsPopover")?.classList.add("hidden");
        openTraceModal();
        break;
      }

      case "close-trace-modal": {
        closeTraceModal();
        break;
      }

      case "refresh-traces": {
        refreshTraceModal();
        break;
      }

      case "submit-goal-onboarding": {
        const inp = document.getElementById("goalOnboardingInput");
        if (inp?.value.trim()) {
          handleGoalBootstrap(inp.value);
        }
        break;
      }

      case "skip-goal-onboarding": {
        store.workspace.needsGoalOnboarding = false;
        store.notify();
        break;
      }

      case "pick-goal-example": {
        const goal = btn.dataset.goal || "";
        const inp = document.getElementById("goalOnboardingInput");
        if (inp) inp.value = goal;
        if (goal) handleGoalBootstrap(goal);
        break;
      }

      case "set-diverge-layout": {
        store.setDivergeLayout(btn.dataset.layout);
        break;
      }

      case "set-facet-filter": {
        store.setFacetFilter(btn.dataset.facetId);
        break;
      }

      case "add-manual-card": {
        store.addManualCard(btn.dataset.facetId || null);
        break;
      }

      case "add-facet": {
        const name = window.prompt(t.addFacetPrompt, "");
        if (name && name.trim()) {
          store.addFacet(name);
        }
        break;
      }

      case "remove-facet": {
        store.removeFacet(btn.dataset.facetId);
        break;
      }

      case "run-card-followup": {
        const followPrompt = btn.dataset.prompt || "";
        const targetState = btn.dataset.targetState || "";
        const srcCardId = btn.dataset.cardId || null;
        if (!followPrompt) break;
        if (targetState === "sidetrip") {
          const card = ws.ideaCards.find((c) => c.id === srcCardId);
          const stId = store.openSideTrip(card?.title || t.defaultSidetripAnchor);
          if (srcCardId && stId) {
            store.addLink({ fromType: "card", fromId: srcCardId, toType: "sidetrip", toId: stId, relation: "explored_in" });
          }
          handleSendTurn({ fromSideTrip: true, overridePrompt: followPrompt, sourceCardId: srcCardId });
        } else {
          handleSendTurn({ overridePrompt: followPrompt, sourceCardId: srcCardId });
        }
        break;
      }

      case "add-issue": {
        const inp = document.getElementById("newIssueInput");
        if (inp?.value.trim()) {
          store.addOpenIssue(inp.value);
          inp.value = "";
        }
        break;
      }

      case "delete-issue": {
        store.deleteIssue(btn.dataset.issueId);
        break;
      }

      case "accept-proposal-item": {
        const created = store.acceptProposalItem(btn.dataset.msgId, btn.dataset.propId);
        if (created?.type === "card_prose" && created.item) {
          syncProseToCard({
            card: created.item,
            nextProse: created.item.prose,
            facets: store.workspace.facets,
            lang: store.lang,
            sessionId: SESSION_ID,
          }).then((synced) => {
            store.applyProseSyncToCard(created.id, synced);
          });
        }
        logUiEvent({
          sessionId: SESSION_ID,
          traceId: lastTraceId,
          eventType: "accept_proposal_item",
          payload: { msgId: btn.dataset.msgId, propId: btn.dataset.propId, createdType: created?.type, createdId: created?.id },
        });
        break;
      }

      case "accept-all-proposals": {
        store.acceptAllProposalsInMessage(btn.dataset.msgId);
        logUiEvent({ sessionId: SESSION_ID, traceId: lastTraceId, eventType: "accept_all_proposals", payload: { msgId: btn.dataset.msgId } });
        break;
      }

      case "dismiss-proposal-item": {
        store.dismissProposalItem(btn.dataset.msgId, btn.dataset.propId);
        logUiEvent({ sessionId: SESSION_ID, traceId: lastTraceId, eventType: "dismiss_proposal_item", payload: { msgId: btn.dataset.msgId, propId: btn.dataset.propId } });
        break;
      }

      case "add-card-attr": {
        const key = window.prompt(t.addAttrPrompt, "");
        if (key && key.trim()) {
          store.addCardAttribute(btn.dataset.cardId, key);
        }
        break;
      }

      case "clear-card-stale": {
        store.clearCardStale(btn.dataset.cardId);
        break;
      }

      case "toggle-card-lock": {
        store.toggleCardLock(btn.dataset.cardId);
        break;
      }

      case "toggle-cg-drawer": {
        const tab = btn.dataset.tab;
        store.cgDrawerTab = store.cgDrawerTab === tab ? null : tab;
        store.notify();
        break;
      }

      case "close-cg-drawer": {
        store.cgDrawerTab = null;
        store.notify();
        break;
      }

      case "sync-card-to-prose": {
        const cid = btn.dataset.cardId;
        const card = ws.ideaCards.find((c) => c.id === cid);
        if (!card) break;
        card.proseSyncStatus = "syncing";
        store.notify();
        const locked = ws.commitments.filter((c) => c.locked).map((c) => c.text);
        syncCardToProse({
          card,
          lockedCommitments: locked,
          lang: store.lang,
          sessionId: SESSION_ID,
        }).then((nextProse) => {
          store.applyCardSyncToProse(cid, nextProse);
        });
        break;
      }

      case "load-checkpoint": {
        store.loadCheckpoint(btn.dataset.checkpoint);
        logUiEvent({ sessionId: SESSION_ID, traceId: lastTraceId, eventType: "load_checkpoint", payload: { checkpoint: btn.dataset.checkpoint } });
        break;
      }

      case "rename-workspace": {
        const updated = window.prompt(t.renameTitlePrompt, ws.taskTitle);
        if (updated !== null && updated.trim()) {
          store.renameWorkspace(updated);
        }
        break;
      }

      case "add-section": {
        const title = window.prompt(t.newSectionPrompt, t.defaultNewSectionTitle(ws.prdSections.length + 1));
        if (title !== null) {
          store.addSection(title);
          if (ws.cognitiveState !== "refine" && ws.cognitiveState !== "overview") {
            store.transitionState("refine", t.manualSwitchReason(getStateMeta(store.lang, "refine").label));
          }
        }
        break;
      }

      case "close-scenarios": {
        scenarioBarOpen = false;
        renderScenarioDrawer(false, store);
        break;
      }

      case "attach-sample-sketch": {
        attachSampleSketch();
        break;
      }

      case "toggle-speech-lang": {
        speech.toggleLanguage();
        renderTopControls(store, speech.recording, speech.lang);
        break;
      }

      case "toggle-mic": {
        const promptEl = document.getElementById("promptInput");
        speech.toggle(promptEl?.value || "");
        break;
      }

      case "delete-card": {
        const id = btn.dataset.cardId;
        ws.ideaCards = ws.ideaCards.filter((c) => c.id !== id);
        store.markDirty();
        store.notify();
        break;
      }

      case "branch-from-card": {
        const card = ws.ideaCards.find((c) => c.id === btn.dataset.cardId);
        if (card) {
          const stId = store.openSideTrip(`${t.cardAnchorPrefix}${card.title}`);
          if (stId) {
            store.addLink({ fromType: "card", fromId: card.id, toType: "sidetrip", toId: stId, relation: "explored_in" });
            store.markDirty();
          }
          document.getElementById("sideTripPromptInput")?.focus();
        }
        break;
      }

      case "promote-card-commitment": {
        const card = ws.ideaCards.find((c) => c.id === btn.dataset.cardId);
        if (card) {
          const prevCount = ws.commitments.length;
          store.addCommitment(`${card.title} — ${card.body}`, t.sourcePinnedDiverge);
          const added = ws.commitments[prevCount];
          if (added) {
            store.addLink({ fromType: "card", fromId: card.id, toType: "commitment", toId: added.id, relation: "resolved_by" });
            store.markDirty();
            store.notify();
          }
        }
        break;
      }

      case "send-card-to-prd": {
        const card = ws.ideaCards.find((c) => c.id === btn.dataset.cardId);
        if (card) {
          const sec = ws.prdSections[1] || store.ensureSection(null, card.title);
          sec.content = sec.content ? `${sec.content}\n\n• ${card.title}: ${card.body}` : `• ${card.title}: ${card.body}`;
          if (sec.status === "empty") sec.status = "draft";
          ws.focusedSectionId = sec.id;
          store.markDirty();
          store.transitionState("refine", t.sentCardToDocReason(card.title, sec.title));
        }
        break;
      }

      case "new-sidetrip": {
        store.openSideTrip(t.newInquiryAnchor);
        document.getElementById("promptInput")?.focus();
        break;
      }

      case "close-sidetrip": {
        store.undoLastShift();
        if (store.workspace.cognitiveState === "sidetrip") {
          store.transitionState("diverge", t.closedSidetripReason);
        }
        break;
      }

      case "merge-takeaway": {
        const stId = btn.dataset.stId;
        const takeawayEl = document.getElementById("sideTripTakeawayInput");
        store.mergeSideTripTakeaway(stId, takeawayEl?.value);
        store.proposeOrApplyShift("converge", t.mergedTakeawayProposal);
        break;
      }

      case "select-issue": {
        ws.activeIssueId = btn.dataset.issueId;
        store.notify();
        break;
      }

      case "commit-option": {
        store.commitOption(btn.dataset.issueId, btn.dataset.optionId);
        break;
      }

      case "focus-section": {
        if (e.target.closest("button") && e.target.closest("button") !== btn) return;
        const secId = btn.dataset.secId;
        if (secId && ws.focusedSectionId !== secId) {
          ws.focusedSectionId = secId;
          ws.selectedExcerpt = "";
          store.notify();
        }
        break;
      }

      case "cycle-sec-status": {
        e.stopPropagation();
        const sec = ws.prdSections.find((s) => s.id === btn.dataset.secId);
        if (sec) {
          const order = ["empty", "draft", "settled"];
          sec.status = order[(order.indexOf(sec.status) + 1) % order.length];
          store.markDirty();
          store.notify();
        }
        break;
      }

      case "sidetrip-from-sec": {
        e.stopPropagation();
        const sec = ws.prdSections.find((s) => s.id === btn.dataset.secId);
        if (sec) {
          store.openSideTrip(sec.title);
          document.getElementById("promptInput")?.focus();
        }
        break;
      }

      case "accept-diff": {
        e.stopPropagation();
        if (ws.pendingDiff) {
          const sec = ws.prdSections.find((s) => s.id === ws.pendingDiff.sectionId);
          if (sec) {
            if (sec.content && ws.pendingDiff.before && sec.content.includes(ws.pendingDiff.before)) {
              sec.content = sec.content.replace(ws.pendingDiff.before, ws.pendingDiff.after);
            } else {
              sec.content = ws.pendingDiff.after;
            }
            if (sec.status === "empty") sec.status = "draft";
          }
          ws.pendingDiff = null;
          ws.selectedExcerpt = "";
          store.markDirty();
          store.notify();
        }
        break;
      }

      case "reject-diff": {
        e.stopPropagation();
        ws.pendingDiff = null;
        store.notify();
        break;
      }

      case "jump-refine-sec": {
        ws.focusedSectionId = btn.dataset.secId;
        ws.selectedExcerpt = "";
        store.transitionState("refine", t.jumpedOverviewRefine);
        break;
      }

      case "jump-converge-issue": {
        ws.activeIssueId = btn.dataset.issueId;
        store.transitionState("converge", t.comparingOpenIssue);
        break;
      }

      case "sidetrip-from-issue": {
        const iss = ws.openIssues.find((i) => i.id === btn.dataset.issueId);
        if (iss) {
          store.openSideTrip(iss.question);
          document.getElementById("promptInput")?.focus();
        }
        break;
      }

      case "clear-selection": {
        ws.selectedExcerpt = "";
        renderDockContext(store);
        break;
      }

      case "remove-attached-image": {
        store.attachedImage = null;
        renderDockContext(store);
        break;
      }

      case "toggle-lock-commitment": {
        store.toggleCommitmentLock(btn.dataset.id);
        break;
      }

      case "edit-commitment": {
        const item = ws.commitments.find((c) => c.id === btn.dataset.id);
        if (item) {
          const updated = window.prompt(t.editCommitmentPrompt, item.text);
          if (updated !== null) store.updateCommitmentText(item.id, updated);
        }
        break;
      }

      case "delete-commitment": {
        store.deleteCommitment(btn.dataset.id);
        break;
      }

      case "add-commitment": {
        const inp = document.getElementById("newCommitmentInput");
        if (inp?.value.trim()) {
          store.addCommitment(inp.value, t.sourceAddedShared);
          inp.value = "";
        }
        break;
      }

      case "add-memory": {
        const inp = document.getElementById("newMemoryInput");
        if (inp?.value.trim()) {
          store.addMemory(inp.value);
          inp.value = "";
        }
        break;
      }

      case "remove-memory": {
        store.removeMemory(Number(btn.dataset.idx));
        break;
      }
    }
  });

  // Topbar static controls
  document.getElementById("langToggleBtn")?.addEventListener("click", () => {
    const nextLang = store.lang === "zh" ? "en" : "zh";
    speech.setLanguage(nextLang === "zh" ? "zh-CN" : "en-US");
    store.setLang(nextLang);
  });

  document.getElementById("initiativeSelect")?.addEventListener("change", (e) => {
    store.workspace.initiativeMode = e.target.value;
    store.notify();
  });

  document.getElementById("lockViewBtn")?.addEventListener("click", () => {
    store.workspace.viewLocked = !store.workspace.viewLocked;
    if (store.workspace.viewLocked) {
      store.workspace.pendingProposal = null;
    }
    store.notify();
  });

  document.getElementById("undoShiftBtn")?.addEventListener("click", () => {
    store.undoLastShift();
  });

  document.getElementById("demoWalkthroughBtn")?.addEventListener("click", () => {
    scenarioBarOpen = !scenarioBarOpen;
    renderScenarioDrawer(scenarioBarOpen, store);
  });

  const controlsMenuBtn = document.getElementById("controlsMenuBtn");
  const controlsPopover = document.getElementById("controlsPopover");
  const setControlsPopover = (open) => {
    controlsPopoverOpen = open;
    controlsPopover?.classList.toggle("hidden", !open);
    controlsMenuBtn?.setAttribute("aria-expanded", String(open));
  };
  controlsMenuBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    setControlsPopover(!controlsPopoverOpen);
  });
  document.addEventListener("click", (e) => {
    if (controlsPopoverOpen && !e.target.closest(".popover-anchor")) {
      setControlsPopover(false);
    }
    if (e.target?.id === "traceModal") {
      closeTraceModal();
    }
    if (e.target?.id === "projectsModal") {
      closeProjectsModal();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeTraceModal();
      closeProjectsModal();
    }
  });

  document.getElementById("toggleRepCollapseBtn")?.addEventListener("click", () => {
    store.repCollapsed = !store.repCollapsed;
    renderSharedRepresentation(store);
  });

  // Voice & Sketch controls
  document.getElementById("micBtn")?.addEventListener("click", () => {
    const promptEl = document.getElementById("promptInput");
    speech.toggle(promptEl?.value || "");
  });

  document.getElementById("attachImgBtn")?.addEventListener("click", () => {
    document.getElementById("imageFileInput")?.click();
  });

  document.getElementById("imageFileInput")?.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (file) handleImageFile(file);
    e.target.value = "";
  });

  // Clipboard image paste support
  document.addEventListener("paste", (e) => {
    const items = e.clipboardData?.items || [];
    for (const item of items) {
      if (item.type.startsWith("image/")) {
        handleImageFile(item.getAsFile());
        break;
      }
    }
  });

  // Send prompt button & Enter key
  document.getElementById("sendPromptBtn")?.addEventListener("click", () => handleSendTurn());
  document.getElementById("promptInput")?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendTurn();
    }
  });

  // Side-trip drawer Enter key to send directly
  document.getElementById("sideTripDrawer")?.addEventListener("keydown", (e) => {
    if (e.target?.id === "sideTripPromptInput" && e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendTurn({ fromSideTrip: true });
    }
  });

  // Goal onboarding Enter key to submit
  document.getElementById("stageContent")?.addEventListener("keydown", (e) => {
    if (e.target?.id === "goalOnboardingInput" && e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (e.target.value.trim()) {
        handleGoalBootstrap(e.target.value);
      }
    }
  });

  // Re-categorize card semantic facet via dropdown
  document.addEventListener("change", (e) => {
    const sel = e.target.closest?.("[data-edit-card-facet]");
    if (sel) {
      store.updateCard(sel.dataset.editCardFacet, { facetId: sel.value });
    }
  });

  // Universal inline-edit persistence on blur across stage & Common Ground
  document.addEventListener(
    "blur",
    (e) => {
      const target = e.target;
      if (!target || !target.dataset) return;
      if (target.dataset.editCardTitle) {
        const cid = target.dataset.editCardTitle;
        const prev = store.workspace.ideaCards.find((c) => c.id === cid)?.title;
        store.updateCard(cid, { title: target.innerText });
        if (prev !== target.innerText.trim()) scheduleCardActionRefresh(cid);
      } else if (target.dataset.editCardBody) {
        const cid = target.dataset.editCardBody;
        const prev = store.workspace.ideaCards.find((c) => c.id === cid)?.body;
        store.updateCard(cid, { body: target.innerText });
        if (prev !== target.innerText.trim()) scheduleCardActionRefresh(cid);
      } else if (target.dataset.editEntityProse) {
        const cid = target.dataset.editEntityProse;
        const nextProse = target.innerText;
        const changed = store.updateEntityProse(cid, nextProse);
        if (changed) {
          const card = store.workspace.ideaCards.find((c) => c.id === cid);
          if (card) {
            syncProseToCard({
              card,
              nextProse,
              facets: store.workspace.facets,
              lang: store.lang,
              sessionId: SESSION_ID,
            }).then((synced) => {
              store.applyProseSyncToCard(cid, synced);
              scheduleCardActionRefresh(cid);
            });
          }
        }
      } else if (target.dataset.editCardAttr) {
        const cid = target.dataset.editCardAttr;
        const idx = Number(target.dataset.attrIdx);
        const prev = store.workspace.ideaCards.find((c) => c.id === cid)?.attributes?.[idx]?.value;
        store.updateCardAttribute(cid, idx, target.innerText);
        if (prev !== target.innerText.trim()) scheduleCardActionRefresh(cid);
      } else if (target.dataset.editFacetLabel) {
        store.renameFacet(target.dataset.editFacetLabel, target.innerText);
      } else if (target.dataset.editTaskGoal) {
        store.updateTaskGoal(target.innerText);
      } else if (target.dataset.editCommitment) {
        store.updateCommitmentText(target.dataset.editCommitment, target.innerText);
      } else if (target.dataset.editIssue) {
        store.updateIssueQuestion(target.dataset.editIssue, target.innerText);
      } else if (target.dataset.editMemory !== undefined) {
        store.updateMemory(Number(target.dataset.editMemory), target.innerText);
      }
    },
    true
  );

  // Track text selection inside Refine sections for scoped editing
  document.getElementById("stageContent")?.addEventListener("mouseup", () => {
    if (store.workspace.cognitiveState !== "refine") return;
    const sel = window.getSelection();
    const selectedText = (sel?.toString() || "").trim();
    if (selectedText.length > 2) {
      const editableParent = sel.anchorNode?.parentElement?.closest("[data-editable-sec]");
      if (editableParent) {
        store.workspace.focusedSectionId = editableParent.dataset.editableSec;
        store.workspace.selectedExcerpt = selectedText;
        renderDockContext(store);
      }
    }
  });

  // Persist manual inline edits on blur in Refine view
  document.getElementById("stageContent")?.addEventListener(
    "blur",
    (e) => {
      const el = e.target.closest?.("[data-editable-sec]");
      if (!el) return;
      const sec = store.workspace.prdSections.find((s) => s.id === el.dataset.editableSec);
      if (sec) {
        const cleaned = el.innerText.trim();
        const placeholderEn = "(Section empty";
        const placeholderZh = "（此章节为空";
        if (!cleaned.startsWith(placeholderEn) && !cleaned.startsWith(placeholderZh)) {
          sec.content = cleaned;
          if (cleaned && sec.status === "empty") sec.status = "draft";
          store.markDirty();
        }
      }
    },
    true
  );
}

// Initialize app & restore last saved workspace from SQLite if present
setupEventListeners();
renderAll();
initPersistence();
