/**
 * Main controller for Tempo (RQ2 Prototype).
 * Wires user interactions, multimodal inputs (voice + sketch + text selection),
 * cognitive state transitions, and inspectable shared ground.
 */

import { store } from "./state.js";
import { processUserTurn, testApiConnection } from "./api.js";
import { SpeechController } from "./speech.js";
import {
  renderTopControls,
  renderProposalBanner,
  renderScenarioDrawer,
  renderStage,
  renderSharedRepresentation,
  renderDockContext,
} from "./views.js";

let scenarioBarOpen = true;

const speech = new SpeechController({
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

function renderAll() {
  renderTopControls(store, speech.recording);
  renderProposalBanner(store);
  renderScenarioDrawer(scenarioBarOpen);
  renderStage(store, speech.recording);
  renderSharedRepresentation(store);
}

store.subscribe(renderAll);

/* ---------------- Turn Submission ---------------- */
async function handleSendTurn() {
  const promptEl = document.getElementById("promptInput");
  const promptText = (promptEl?.value || "").trim();
  const imageAttachment = store.attachedImage;

  if (!promptText && !imageAttachment) return;
  if (speech.recording) speech.toggle("");

  store.busy = true;
  store.notify();

  try {
    const result = await processUserTurn({
      store,
      promptText,
      imageAttachment,
    });

    const ws = store.workspace;

    // 1. Add extracted idea cards (if any)
    if (Array.isArray(result.ideaCards) && result.ideaCards.length > 0) {
      for (const c of result.ideaCards) {
        ws.ideaCards.push({
          id: "card-" + Math.random().toString(36).slice(2, 8),
          tag: c.tag || (imageAttachment ? "sketch" : "voice"),
          title: c.title || "Captured Thought",
          body: c.body || promptText,
          imageUrl: imageAttachment?.dataUrl || null,
        });
      }
    }

    // 2. Explicit commitment detected
    if (result.newCommitment) {
      ws.commitments.push({
        id: "c-" + Date.now().toString(36),
        text: result.newCommitment,
        source: "Inferred from user statement",
        locked: true,
      });
    }

    // 3. New open issue + options for Converge
    if (result.newIssueWithOptions?.question && Array.isArray(result.newIssueWithOptions.options)) {
      const issId = "issue-" + Date.now().toString(36);
      ws.openIssues.push({
        id: issId,
        question: result.newIssueWithOptions.question,
        options: result.newIssueWithOptions.options.map((o, idx) => ({
          id: `${issId}-opt-${idx}`,
          title: o.title || `Option ${idx + 1}`,
          summary: o.summary || "",
          pros: o.pros || [],
          cons: o.cons || [],
          commitmentText: o.commitmentText || o.title,
          targetSectionId: o.targetSectionId || "sec-solution",
        })),
      });
      ws.activeIssueId = issId;
    }

    // 4. Scoped Refine diff
    if (result.refineDiff?.after) {
      ws.pendingDiff = result.refineDiff;
      ws.focusedSectionId = result.refineDiff.sectionId || ws.focusedSectionId;
    }

    // 5. Side-trip response handling
    if (result.sideTripReply) {
      if (ws.cognitiveState === "sidetrip") {
        let activeSt = ws.sideTrips.find((s) => s.id === ws.activeSideTripId) || ws.sideTrips[ws.sideTrips.length - 1];
        if (!activeSt) {
          const id = store.openSideTrip(result.sideTripReply.anchorTitle || "Technical Inquiry");
          activeSt = ws.sideTrips.find((s) => s.id === id);
        }
        if (promptText) activeSt.messages.push({ role: "user", text: promptText });
        activeSt.messages.push({ role: "ai", text: result.sideTripReply.answer });
        if (result.sideTripReply.takeaway) {
          activeSt.takeaway = result.sideTripReply.takeaway;
        }
      } else {
        // Propose (or auto-open) isolated Side-trip with pre-populated Q&A seed
        store.attachedImage = null;
        if (promptEl) promptEl.value = "";
        store.busy = false;
        store.proposeOrApplyShift("sidetrip", result.reason, {
          anchorTitle: result.sideTripReply.anchorTitle || "Concept Inquiry",
          question: promptText,
          answer: result.sideTripReply.answer,
          takeaway: result.sideTripReply.takeaway || "",
        });
        return;
      }
    }

    // Clear input & attachment
    if (promptEl) promptEl.value = "";
    store.attachedImage = null;
    store.busy = false;

    // 6. Propose or apply cognitive state shift if inferredState differs from current state
    if (result.inferredState && result.inferredState !== ws.cognitiveState) {
      store.proposeOrApplyShift(result.inferredState, result.reason);
    } else {
      ws.inferredSignal = { state: ws.cognitiveState, reason: result.reason };
      store.notify();
    }
  } catch (err) {
    store.busy = false;
    store.workspace.inferredSignal = {
      state: store.workspace.cognitiveState,
      reason: `API Error: ${err.message}`,
    };
    store.notify();
  }
}

/* ---------------- Image & Sketch Attachment Helpers ---------------- */
function attachSampleSketch() {
  store.attachedImage = {
    name: "whiteboard_sketch.svg",
    dataUrl: "./assets/whiteboard_sketch.svg",
  };
  const promptEl = document.getElementById("promptInput");
  if (promptEl && !promptEl.value.trim()) {
    promptEl.value = "Extract product ideas and open technical questions from my whiteboard sketch.";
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

/* ---------------- Settings Modal ---------------- */
function openSettingsModal() {
  const modal = document.getElementById("settingsModal");
  if (!modal) return;
  const s = store.settings;
  document.getElementById("useLiveApiCheckbox").checked = Boolean(s.useLiveApi);
  document.getElementById("baseUrlInput").value = s.baseUrl || "https://api.openai.com/v1";
  document.getElementById("apiKeyInput").value = s.apiKey || "";
  document.getElementById("endpointModeSelect").value = s.endpointMode || "responses";
  document.getElementById("reasoningEffortSelect").value = s.reasoningEffort || "low";
  document.getElementById("fastModelInput").value = s.fastModel || "gpt-6-luna";
  document.getElementById("mainModelInput").value = s.mainModel || "gpt-6-sol";
  const testBox = document.getElementById("testApiResult");
  testBox.classList.add("hidden");
  modal.classList.remove("hidden");
}

function readModalFormSettings() {
  return {
    useLiveApi: document.getElementById("useLiveApiCheckbox").checked,
    baseUrl: document.getElementById("baseUrlInput").value.trim() || "https://api.openai.com/v1",
    apiKey: document.getElementById("apiKeyInput").value.trim(),
    endpointMode: document.getElementById("endpointModeSelect").value,
    reasoningEffort: document.getElementById("reasoningEffortSelect").value,
    fastModel: document.getElementById("fastModelInput").value.trim() || "gpt-6-luna",
    mainModel: document.getElementById("mainModelInput").value.trim() || "gpt-6-sol",
  };
}

/* ---------------- Delegated Click & Input Handlers ---------------- */
function setupEventListeners() {
  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const action = btn.dataset.action;
    const ws = store.workspace;

    switch (action) {
      case "switch-state": {
        const targetState = btn.dataset.state;
        if (targetState) {
          store.transitionState(targetState, `Manually selected ${targetState} view`);
        }
        break;
      }

      case "accept-proposal": {
        const prop = ws.pendingProposal;
        if (!prop) break;
        if (prop.toState === "sidetrip" && prop.sideTripSeed) {
          store.openSideTrip(
            prop.sideTripSeed.anchorTitle,
            prop.sideTripSeed.question,
            prop.sideTripSeed.answer || "",
            prop.sideTripSeed.takeaway || ""
          );
        } else {
          store.transitionState(prop.toState, `Confirmed AI proposal: ${prop.reason}`);
        }
        break;
      }

      case "dismiss-proposal": {
        ws.pendingProposal = null;
        store.notify();
        break;
      }

      case "load-blank": {
        store.loadBlank();
        break;
      }

      case "load-checkpoint": {
        store.loadCheckpoint(btn.dataset.checkpoint);
        break;
      }

      case "close-scenarios": {
        scenarioBarOpen = false;
        renderScenarioDrawer(false);
        break;
      }

      case "attach-sample-sketch": {
        attachSampleSketch();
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
        store.notify();
        break;
      }

      case "branch-from-card": {
        const card = ws.ideaCards.find((c) => c.id === btn.dataset.cardId);
        if (card) {
          store.openSideTrip(`Card: ${card.title}`);
          document.getElementById("promptInput")?.focus();
        }
        break;
      }

      case "promote-card-commitment": {
        const card = ws.ideaCards.find((c) => c.id === btn.dataset.cardId);
        if (card) {
          store.addCommitment(`${card.title} — ${card.body}`, "Pinned from Diverge card");
        }
        break;
      }

      case "send-card-to-prd": {
        const card = ws.ideaCards.find((c) => c.id === btn.dataset.cardId);
        if (card) {
          const sec = ws.prdSections[1] || ws.prdSections[0];
          sec.content = sec.content ? `${sec.content}\n\n• ${card.title}: ${card.body}` : `• ${card.title}: ${card.body}`;
          if (sec.status === "empty") sec.status = "draft";
          ws.focusedSectionId = sec.id;
          store.transitionState("refine", `Sent "${card.title}" into ${sec.title} for prose refinement`);
        }
        break;
      }

      case "new-sidetrip": {
        store.openSideTrip("New Domain / Tech Inquiry");
        document.getElementById("promptInput")?.focus();
        break;
      }

      case "close-sidetrip": {
        store.undoLastShift();
        if (store.workspace.cognitiveState === "sidetrip") {
          store.transitionState("diverge", "Closed Side-trip drawer");
        }
        break;
      }

      case "merge-takeaway": {
        const stId = btn.dataset.stId;
        const takeawayEl = document.getElementById("sideTripTakeawayInput");
        store.mergeSideTripTakeaway(stId, takeawayEl?.value);
        store.proposeOrApplyShift(
          "converge",
          "Side-trip takeaway merged into main workspace. Shift to Converge to turn this insight into a locked Commitment?"
        );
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
        // Avoid hijacking clicks on buttons inside the section header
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
          store.notify();
        }
        break;
      }

      case "sidetrip-from-sec": {
        e.stopPropagation();
        const sec = ws.prdSections.find((s) => s.id === btn.dataset.secId);
        if (sec) {
          store.openSideTrip(`PRD ${sec.title}`);
          document.getElementById("promptInput")?.focus();
        }
        break;
      }

      case "accept-diff": {
        e.stopPropagation();
        if (ws.pendingDiff) {
          const sec = ws.prdSections.find((s) => s.id === ws.pendingDiff.sectionId);
          if (sec) {
            if (sec.content && sec.content.includes(ws.pendingDiff.before)) {
              sec.content = sec.content.replace(ws.pendingDiff.before, ws.pendingDiff.after);
            } else {
              sec.content = ws.pendingDiff.after;
            }
            if (sec.status === "empty") sec.status = "draft";
          }
          ws.pendingDiff = null;
          ws.selectedExcerpt = "";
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
        store.transitionState("refine", `Jumped from Overview to refine section`);
        break;
      }

      case "jump-converge-issue": {
        ws.activeIssueId = btn.dataset.issueId;
        store.transitionState("converge", `Comparing options for Open Issue`);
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
          const updated = window.prompt("Edit shared commitment:", item.text);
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
          store.addCommitment(inp.value, "Added directly in Shared State");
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
    renderScenarioDrawer(scenarioBarOpen);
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

  document.getElementById("speechLangBtn")?.addEventListener("click", (e) => {
    const nextLang = speech.toggleLanguage();
    e.target.textContent = nextLang;
  });

  document.getElementById("loadSampleSketchBtn")?.addEventListener("click", () => {
    attachSampleSketch();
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
  document.getElementById("sendPromptBtn")?.addEventListener("click", handleSendTurn);
  document.getElementById("promptInput")?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendTurn();
    }
  });

  // Track text selection inside Refine PRD sections for scoped editing
  document.getElementById("stageContent")?.addEventListener("mouseup", () => {
    if (store.workspace.cognitiveState !== "refine") return;
    const sel = window.getSelection();
    const selectedText = (sel?.toString() || "").trim();
    if (selectedText.length > 3) {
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
        if (!cleaned.startsWith("(Section empty")) {
          sec.content = cleaned;
          if (cleaned && sec.status === "empty") sec.status = "draft";
        }
      }
    },
    true
  );

  // Settings Modal controls
  document.getElementById("apiSettingsBtn")?.addEventListener("click", openSettingsModal);
  document.getElementById("closeSettingsBtn")?.addEventListener("click", () => {
    document.getElementById("settingsModal")?.classList.add("hidden");
  });

  document.getElementById("saveSettingsBtn")?.addEventListener("click", () => {
    store.updateSettings(readModalFormSettings());
    document.getElementById("settingsModal")?.classList.add("hidden");
  });

  document.getElementById("testApiBtn")?.addEventListener("click", async () => {
    const testBox = document.getElementById("testApiResult");
    const candidate = readModalFormSettings();
    testBox.className = "test-api-result";
    testBox.textContent = `Testing ${candidate.fastModel} via ${candidate.endpointMode}…`;
    try {
      const out = await testApiConnection(candidate);
      testBox.classList.add("ok");
      testBox.textContent = `Connected ✓ Response: ${out.slice(0, 120)}`;
    } catch (err) {
      testBox.classList.add("err");
      testBox.textContent = `Connection failed: ${err.message.slice(0, 180)}`;
    }
  });
}

// Initialize app
setupEventListeners();
renderAll();
