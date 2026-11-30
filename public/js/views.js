/**
 * Bilingual view renderers for Tempo's 5 cognitive states, isolated Side-trip drawer,
 * Mixed-Initiative proposal banner, empty states (completely blank mode),
 * and inspectable Shared Representation panel.
 */

import { getDict, getStateMeta } from "./i18n.js";
import { COGNITIVE_STATE_IDS, getScenarioCheckpoints } from "./presets.js";

export function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderTopControls(store, speechRecording, speechLang = "en-US") {
  const ws = store.workspace;
  const lang = store.lang;
  const t = getDict(lang);

  document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
  document.title = t.pageTitle;

  const brandBadge = document.getElementById("brandBadge");
  if (brandBadge) brandBadge.textContent = t.brandBadge;

  // Task title (clickable to rename)
  const titleEl = document.getElementById("taskTitleDisplay");
  if (titleEl) {
    titleEl.textContent = ws.taskTitle;
    titleEl.title = t.renameTitleTooltip;
  }

  // 5 State Switcher Pills
  const switcher = document.getElementById("stateSwitcher");
  if (switcher) {
    switcher.innerHTML = COGNITIVE_STATE_IDS.map((stateId) => {
      const meta = getStateMeta(lang, stateId);
      const isActive = ws.cognitiveState === stateId;
      const isSuggested = ws.pendingProposal?.toState === stateId;
      return `
        <button
          class="state-pill ${isActive ? "active" : ""} ${isSuggested ? "suggested" : ""}"
          data-state="${stateId}"
          data-action="switch-state"
          title="${esc(meta.shortDesc)}"
        >
          <span class="state-dot"></span>
          <span>${esc(meta.label)}</span>
        </button>
      `;
    }).join("");
  }

  // Co-Control select, Lock, Undo, Blank, Scenarios, Lang
  const initGroup = document.getElementById("initiativeGroup");
  if (initGroup) initGroup.title = t.initiativeTitle;
  const optPropose = document.getElementById("optInitPropose");
  const optAuto = document.getElementById("optInitAuto");
  const optManual = document.getElementById("optInitManual");
  if (optPropose) optPropose.textContent = t.coControlPropose;
  if (optAuto) optAuto.textContent = t.coControlAuto;
  if (optManual) optManual.textContent = t.coControlManual;

  const initSel = document.getElementById("initiativeSelect");
  if (initSel && initSel.value !== ws.initiativeMode) {
    initSel.value = ws.initiativeMode;
  }

  const lockBtn = document.getElementById("lockViewBtn");
  const lockIcon = document.getElementById("lockIcon");
  const lockLabel = document.getElementById("lockLabel");
  if (lockBtn && lockIcon && lockLabel) {
    lockBtn.classList.toggle("locked", ws.viewLocked);
    lockBtn.title = t.lockViewTitle;
    lockIcon.textContent = ws.viewLocked ? "🔒" : "🔓";
    lockLabel.textContent = ws.viewLocked ? t.viewLocked : t.unlocked;
  }

  const undoBtn = document.getElementById("undoShiftBtn");
  if (undoBtn) {
    undoBtn.disabled = ws.transitionHistory.length === 0;
    undoBtn.textContent = t.undoShift;
    undoBtn.title = t.undoShiftTitle;
  }

  const blankBtn = document.getElementById("blankQuickBtn");
  if (blankBtn) {
    blankBtn.textContent = t.blankQuickBtn;
    blankBtn.title = t.blankQuickTitle;
  }

  const scenBtn = document.getElementById("demoWalkthroughBtn");
  if (scenBtn) {
    scenBtn.textContent = t.scenariosBtn;
    scenBtn.title = t.scenariosTitle;
  }

  const langBtn = document.getElementById("langToggleBtn");
  if (langBtn) {
    langBtn.textContent = t.langToggleLabel;
    langBtn.title = t.langToggleTitle;
  }

  // Dock buttons & status
  const micBtn = document.getElementById("micBtn");
  const micLabel = document.getElementById("micBtnLabel");
  if (micBtn && micLabel) {
    micBtn.classList.toggle("recording", speechRecording);
    micBtn.title = t.micBtnTitle;
    micLabel.textContent = speechRecording ? t.stopBtn : t.speakBtn;
  }

  const attachBtn = document.getElementById("attachImgBtn");
  if (attachBtn) {
    attachBtn.textContent = t.sketchBtn;
    attachBtn.title = t.sketchBtnTitle;
  }

  const sendBtn = document.getElementById("sendPromptBtn");
  if (sendBtn) {
    sendBtn.textContent = t.sendBtn;
    sendBtn.disabled = store.busy;
  }

  const busyEl = document.getElementById("llmBusyIndicator");
  if (busyEl) {
    busyEl.textContent = t.busyIndicator;
    busyEl.classList.toggle("hidden", !store.busy);
  }

  // Update default speech footer hint when not actively recording
  const speechStatusEl = document.getElementById("speechStatusText");
  if (speechStatusEl && !speechRecording) {
    speechStatusEl.innerHTML = `${esc(t.voiceReadyPrefix)}<button id="speechLangBtn" class="inline-link-btn" data-action="toggle-speech-lang">${esc(speechLang)}</button>${esc(t.voiceReadyMid)}<button id="loadSampleSketchBtn" class="inline-link-btn" data-action="attach-sample-sketch">${esc(t.attachSampleLink)}</button>`;
  }

  // Right sidebar header
  const repTitle = document.getElementById("repTitle");
  const repCaption = document.getElementById("repCaption");
  const collapseBtn = document.getElementById("toggleRepCollapseBtn");
  if (repTitle) repTitle.textContent = t.sharedStateTitle;
  if (repCaption) repCaption.textContent = t.sharedStateCaption;
  if (collapseBtn) collapseBtn.title = t.collapseRepTitle;
}

export function renderProposalBanner(store) {
  const banner = document.getElementById("proposalBanner");
  if (!banner) return;
  const prop = store.workspace.pendingProposal;
  if (!prop || store.workspace.viewLocked) {
    banner.classList.add("hidden");
    banner.innerHTML = "";
    return;
  }
  const t = getDict(store.lang);
  const toMeta = getStateMeta(store.lang, prop.toState);
  banner.classList.remove("hidden");
  banner.innerHTML = `
    <div class="proposal-banner-left">
      <span class="proposal-tag">${esc(t.suggestedShift(toMeta.label))}</span>
      <span>${esc(prop.reason)}</span>
    </div>
    <div class="proposal-actions">
      <button class="primary-btn" data-action="accept-proposal">${esc(t.switchTo(toMeta.label))}</button>
      <button class="ghost-btn" data-action="dismiss-proposal">${esc(t.keepCurrentView)}</button>
    </div>
  `;
}

export function renderScenarioDrawer(open, store) {
  const drawer = document.getElementById("scenarioDrawer");
  if (!drawer) return;
  if (!open) {
    drawer.classList.add("hidden");
    return;
  }
  const lang = store?.lang || "en";
  const t = getDict(lang);
  const checkpoints = getScenarioCheckpoints(lang);
  const activePreset = store?.workspace?.presetSourceId;

  drawer.classList.remove("hidden");
  drawer.innerHTML = `
    <div class="scenario-steps">
      <strong style="font-size:12px;color:var(--ink-secondary);">${esc(t.checkpointsLabel)}</strong>
      <button class="scenario-chip ${activePreset === "blank" ? "active-chip" : ""}" data-action="load-blank">${esc(t.blankModeChip)}</button>
      ${checkpoints
        .map(
          (cp) =>
            `<button class="scenario-chip ${activePreset === cp.id ? "active-chip" : ""}" data-action="load-checkpoint" data-checkpoint="${cp.id}">${esc(cp.label)}</button>`
        )
        .join("")}
    </div>
    <button class="tiny-icon-btn" data-action="close-scenarios" title="${esc(t.closeBarTitle)}">✕</button>
  `;
}

let lastRenderedCognitiveState = null;

export function renderStage(store, speechRecording) {
  const ws = store.workspace;
  const lang = store.lang;
  const container = document.getElementById("stageContent");
  if (!container) return;
  const stateChanged = lastRenderedCognitiveState !== ws.cognitiveState;
  lastRenderedCognitiveState = ws.cognitiveState;

  switch (ws.cognitiveState) {
    case "diverge":
      container.innerHTML = renderDivergeStage(ws, lang, speechRecording);
      break;
    case "sidetrip":
      container.innerHTML = renderSideTripMainStage(ws, lang);
      break;
    case "converge":
      container.innerHTML = renderConvergeStage(ws, lang);
      break;
    case "refine":
      container.innerHTML = renderRefineStage(ws, lang);
      break;
    case "overview":
      container.innerHTML = renderOverviewStage(ws, lang);
      break;
    default:
      container.innerHTML = renderDivergeStage(ws, lang, speechRecording);
  }

  if (stateChanged) {
    container.scrollTop = 0;
  }
  renderSideTripDrawer(store);
  renderDockContext(store);
}

/* ---------------- 1. Diverge View ---------------- */
function renderDivergeStage(ws, lang, speechRecording) {
  const t = getDict(lang);
  return `
    <div class="diverge-layout">
      <div class="stage-mode-header">
        <div>
          <h1 class="stage-mode-title">
            <span class="state-dot" style="background:var(--acc-diverge);width:10px;height:10px;"></span>
            ${esc(t.divergeTitle)}
          </h1>
          <p class="stage-mode-desc">${esc(t.divergeDesc)}</p>
        </div>
        <button class="ghost-btn" data-action="attach-sample-sketch">${esc(t.loadSampleSketch)}</button>
      </div>

      <div class="voice-hero-bar">
        <div class="voice-hero-left">
          <button class="pulse-orb ${speechRecording ? "recording" : ""}" data-action="toggle-mic" title="${esc(t.toggleMicTitle)}">
            🎙
          </button>
          <div>
            <div style="font-weight:600;font-size:13.5px;">
              ${esc(speechRecording ? t.listeningHint : t.tapMicHint)}
            </div>
            <div style="font-size:12px;color:var(--ink-secondary);">
              ${esc(t.voiceHeroSub)}
            </div>
          </div>
        </div>
      </div>

      ${
        ws.ideaCards.length === 0
          ? `
        <div class="empty-stage-card">
          <h3>${esc(t.divergeEmptyTitle)}</h3>
          <p class="muted-hint">${esc(t.divergeEmptyDesc)}</p>
          <div style="display:flex;gap:8px;justify-content:center;margin-top:12px;flex-wrap:wrap;">
            <button class="ghost-btn" data-action="rename-workspace">${esc(t.btnRenameTopic)}</button>
            <button class="ghost-btn" data-action="toggle-mic">🎙 ${esc(t.speakBtn)}</button>
          </div>
        </div>
      `
          : `
        <div class="cards-grid">
          ${ws.ideaCards
            .map(
              (card) => `
            <article class="idea-card" data-card-id="${esc(card.id)}">
              <div class="idea-card-top">
                <span class="card-tag ${esc(card.tag)}">${esc(t.tags[card.tag] || card.tag)}</span>
                <button class="tiny-icon-btn" data-action="delete-card" data-card-id="${esc(card.id)}" title="${esc(t.deleteCardTitle)}">✕</button>
              </div>
              <h3 class="idea-card-title">${esc(card.title)}</h3>
              ${
                card.imageUrl
                  ? `<img class="idea-card-thumb" src="${esc(card.imageUrl)}" alt="${esc(card.title)}" />`
                  : ""
              }
              <p class="idea-card-body">${esc(card.body)}</p>
              <div class="idea-card-actions">
                <button class="mini-btn" data-action="branch-from-card" data-card-id="${esc(card.id)}">
                  ${esc(t.btnSideTripQA)}
                </button>
                <button class="mini-btn" data-action="promote-card-commitment" data-card-id="${esc(card.id)}">
                  ${esc(t.btnPinCommitment)}
                </button>
                <button class="mini-btn" data-action="send-card-to-prd" data-card-id="${esc(card.id)}">
                  ${esc(t.btnSendToDoc)}
                </button>
              </div>
            </article>
          `
            )
            .join("")}
        </div>
      `
      }
    </div>
  `;
}

/* ---------------- 2. Side-trip Backdrop + Isolated Drawer ---------------- */
function renderSideTripMainStage(ws, lang) {
  const t = getDict(lang);
  return `
    <div class="diverge-layout">
      <div class="stage-mode-header">
        <div>
          <h1 class="stage-mode-title">
            <span class="state-dot" style="background:var(--acc-sidetrip);width:10px;height:10px;"></span>
            ${esc(t.sidetripTitle)}
          </h1>
          <p class="stage-mode-desc">${esc(t.sidetripDesc)}</p>
        </div>
        <button class="ghost-btn" data-action="new-sidetrip">${esc(t.newBlankSidetrip)}</button>
      </div>

      ${
        ws.ideaCards.length === 0
          ? `<div class="empty-stage-card"><p class="muted-hint" style="margin:0;">${esc(t.sidetripMainEmpty)}</p></div>`
          : `
        <div class="cards-grid" style="opacity:0.74;">
          ${ws.ideaCards
            .map(
              (card) => `
            <article class="idea-card">
              <div class="idea-card-top">
                <span class="card-tag ${esc(card.tag)}">${esc(t.tags[card.tag] || card.tag)}</span>
                <span style="font-size:11px;color:var(--ink-muted);">${esc(t.protectedLabel)}</span>
              </div>
              <h3 class="idea-card-title">${esc(card.title)}</h3>
              <p class="idea-card-body">${esc(card.body)}</p>
            </article>
          `
            )
            .join("")}
        </div>
      `
      }
    </div>
  `;
}

function renderSideTripDrawer(store) {
  const ws = store.workspace;
  const t = getDict(store.lang);
  const drawer = document.getElementById("sideTripDrawer");
  if (!drawer) return;

  if (ws.cognitiveState !== "sidetrip") {
    drawer.classList.add("hidden");
    drawer.innerHTML = "";
    return;
  }

  drawer.classList.remove("hidden");
  let active = ws.sideTrips.find((s) => s.id === ws.activeSideTripId) || ws.sideTrips[ws.sideTrips.length - 1];
  if (!active) {
    active = {
      id: "st-default",
      anchorTitle: t.defaultSidetripAnchor,
      messages: [],
      takeaway: "",
      merged: false,
    };
    ws.sideTrips.push(active);
    ws.activeSideTripId = active.id;
  }

  drawer.innerHTML = `
    <div class="sidetrip-header">
      <div>
        <span class="sidetrip-badge">${esc(t.sidetripBadge)}</span>
        <div class="sidetrip-anchor-label">${esc(t.anchoredTo)} <strong>${esc(active.anchorTitle)}</strong></div>
      </div>
      <button class="tiny-icon-btn" data-action="close-sidetrip" title="${esc(t.closeSidetripTitle)}">✕</button>
    </div>

    <div class="sidetrip-messages">
      ${
        active.messages.length === 0
          ? `<div class="muted-hint" style="padding:12px 4px;">${esc(t.sidetripEmptyHint)}</div>`
          : active.messages
              .map(
                (m) => `
            <div class="st-msg ${m.role === "user" ? "user" : "ai"}">
              ${esc(m.text)}
            </div>
          `
              )
              .join("")
      }

      ${
        active.takeaway || active.messages.length > 0
          ? `
        <div class="takeaway-box">
          <div style="font-weight:600;margin-bottom:4px;color:var(--acc-sidetrip);">${esc(t.distilledTakeaway)}</div>
          <textarea id="sideTripTakeawayInput" rows="2" style="width:100%;font-size:12px;padding:5px;border:1px solid #c4b5fd;border-radius:4px;">${esc(active.takeaway)}</textarea>
          <div style="margin-top:6px;display:flex;justify-content:space-between;align-items:center;">
            <span style="font-size:11px;color:var(--ink-muted);">${esc(active.merged ? t.mergedToMain : t.onlySummaryReturns)}</span>
            <button class="primary-btn" style="padding:4px 9px;font-size:11.5px;" data-action="merge-takeaway" data-st-id="${esc(active.id)}">
              ${esc(active.merged ? t.mergedBtn : t.bringBackTakeaway)}
            </button>
          </div>
        </div>
      `
          : ""
      }
    </div>

    <div class="sidetrip-footer">
      <span class="muted-hint">${esc(t.sidetripFooter)}</span>
    </div>
  `;
}

/* ---------------- 3. Converge View ---------------- */
function renderConvergeStage(ws, lang) {
  const t = getDict(lang);
  const activeIssue = ws.openIssues.find((i) => i.id === ws.activeIssueId) || ws.openIssues[0];

  return `
    <div class="converge-layout">
      <div class="stage-mode-header">
        <div>
          <h1 class="stage-mode-title">
            <span class="state-dot" style="background:var(--acc-converge);width:10px;height:10px;"></span>
            ${esc(t.convergeTitle)}
          </h1>
          <p class="stage-mode-desc">${esc(t.convergeDesc)}</p>
        </div>
      </div>

      ${
        ws.openIssues.length === 0
          ? `
        <div class="overview-panel-card">
          <h3 style="margin-top:0;">${esc(t.allIssuesSettled)}</h3>
          <p class="muted-hint">${esc(t.convergeEmptyHint)}</p>
        </div>
      `
          : `
        <div class="issue-selector-bar">
          <strong style="font-size:12.5px;">${esc(t.openIssueLabel)}</strong>
          ${ws.openIssues
            .map(
              (iss) => `
            <button
              class="scenario-chip"
              style="${iss.id === activeIssue.id ? "border-color:var(--acc-converge);font-weight:600;color:var(--ink-primary);" : ""}"
              data-action="select-issue"
              data-issue-id="${esc(iss.id)}"
            >
              ${esc(iss.question)}
            </button>
          `
            )
            .join("")}
        </div>

        <div class="options-columns">
          ${activeIssue.options
            .map(
              (opt) => `
            <div class="option-card">
              <h4>${esc(opt.title)}</h4>
              <p class="option-summary">${esc(opt.summary)}</p>
              <div>
                <div style="font-size:11.5px;font-weight:600;color:var(--commit-green);margin-bottom:3px;">${esc(t.prosLabel)}</div>
                <ul class="pros-cons-list">
                  ${(opt.pros || []).map((p) => `<li>${esc(p)}</li>`).join("")}
                </ul>
              </div>
              <div>
                <div style="font-size:11.5px;font-weight:600;color:var(--danger-red);margin-bottom:3px;">${esc(t.consLabel)}</div>
                <ul class="pros-cons-list">
                  ${(opt.cons || []).map((c) => `<li>${esc(c)}</li>`).join("")}
                </ul>
              </div>
              <div class="commitment-preview-pill">
                <strong>${esc(t.willLockCommitment)}</strong> ${esc(opt.commitmentText)}
              </div>
              <button
                class="primary-btn"
                style="margin-top:auto;justify-content:center;"
                data-action="commit-option"
                data-issue-id="${esc(activeIssue.id)}"
                data-option-id="${esc(opt.id)}"
              >
                ${esc(t.commitOptionBtn)}
              </button>
            </div>
          `
            )
            .join("")}
        </div>
      `
      }
    </div>
  `;
}

/* ---------------- 4. Refine View ---------------- */
function renderRefineStage(ws, lang) {
  const t = getDict(lang);
  const locked = ws.commitments.filter((c) => c.locked);

  return `
    <div class="refine-layout">
      <div class="stage-mode-header">
        <div>
          <h1 class="stage-mode-title">
            <span class="state-dot" style="background:var(--acc-refine);width:10px;height:10px;"></span>
            ${esc(t.refineTitle)}
          </h1>
          <p class="stage-mode-desc">${esc(t.refineDesc)}</p>
        </div>
        <button class="ghost-btn" data-action="add-section">${esc(t.addSectionBtn)}</button>
      </div>

      <div class="commitments-guard-strip">
        <strong>${esc(t.activeGuardrails(locked.length))}</strong>
        ${
          locked.length === 0
            ? `<span>${esc(t.noGuardrailsYet)}</span>`
            : locked.map((c, idx) => `<span>[C${idx + 1}] ${esc(c.text.slice(0, 62))}${c.text.length > 62 ? "…" : ""}</span>`).join(" · ")
        }
      </div>

      ${
        ws.prdSections.length === 0
          ? `
        <div class="empty-stage-card">
          <h3>${esc(t.refineEmptyTitle)}</h3>
          <p class="muted-hint">${esc(t.refineEmptyDesc)}</p>
          <div style="margin-top:12px;">
            <button class="primary-btn" data-action="add-section">${esc(t.addSectionBtn)}</button>
          </div>
        </div>
      `
          : ws.prdSections
              .map((sec) => {
                const isFocused = sec.id === ws.focusedSectionId;
                const hasDiff = ws.pendingDiff && ws.pendingDiff.sectionId === sec.id;
                return `
                  <section
                    class="prd-section-card ${isFocused ? "focused" : "dimmed"}"
                    data-sec-id="${esc(sec.id)}"
                    data-action="focus-section"
                  >
                    <div class="prd-sec-header">
                      <h3 class="prd-sec-title">${esc(sec.title)}</h3>
                      <div style="display:flex;align-items:center;gap:6px;">
                        <span class="sec-status-badge ${esc(sec.status)}">${esc(t.statuses[sec.status] || sec.status)}</span>
                        <button class="mini-btn" data-action="cycle-sec-status" data-sec-id="${esc(sec.id)}" title="${esc(t.cycleStatusTitle)}">
                          ${esc(t.markStatusBtn)}
                        </button>
                        <button class="mini-btn" data-action="sidetrip-from-sec" data-sec-id="${esc(sec.id)}">
                          ${esc(t.btnSidetripShort)}
                        </button>
                      </div>
                    </div>

                    <div
                      class="prd-editable-prose"
                      contenteditable="true"
                      data-editable-sec="${esc(sec.id)}"
                      spellcheck="false"
                    >${esc(sec.content || t.emptySectionPlaceholder)}</div>

                    ${
                      hasDiff
                        ? `
                      <div class="diff-proposal-box">
                        <div class="diff-header">
                          <span>${esc(t.proposedRevision)}</span>
                          <div style="display:flex;gap:6px;">
                            <button class="primary-btn" style="padding:3px 9px;font-size:11.5px;" data-action="accept-diff">${esc(t.acceptEditBtn)}</button>
                            <button class="ghost-btn" style="padding:3px 9px;font-size:11.5px;" data-action="reject-diff">${esc(t.discardBtn)}</button>
                          </div>
                        </div>
                        <div class="diff-before">${esc(ws.pendingDiff.before)}</div>
                        <div class="diff-after">${esc(ws.pendingDiff.after)}</div>
                        <div class="diff-guard-note">✓ ${esc(ws.pendingDiff.rationale)}</div>
                      </div>
                    `
                        : ""
                    }
                  </section>
                `;
              })
              .join("")
      }
    </div>
  `;
}

/* ---------------- 5. Overview View ---------------- */
function renderOverviewStage(ws, lang) {
  const t = getDict(lang);
  const emptySecs = ws.prdSections.filter((s) => s.status === "empty" || !s.content.trim());
  const settledCount = ws.prdSections.filter((s) => s.status === "settled").length;
  const lockedCount = ws.commitments.filter((c) => c.locked).length;

  return `
    <div style="max-width:1060px;margin:0 auto;">
      <div class="stage-mode-header">
        <div>
          <h1 class="stage-mode-title">
            <span class="state-dot" style="background:var(--acc-overview);width:10px;height:10px;"></span>
            ${esc(t.overviewTitle)}
          </h1>
          <p class="stage-mode-desc">${esc(t.overviewDesc)}</p>
        </div>
        <button class="ghost-btn" data-action="add-section">${esc(t.addSectionBtn)}</button>
      </div>

      <div class="overview-layout">
        <div class="overview-panel-card">
          <h3 style="margin-top:0;font-size:14.5px;">${esc(t.sectionMapTitle(settledCount, ws.prdSections.length))}</h3>
          ${
            ws.prdSections.length === 0
              ? `<p class="muted-hint">${esc(t.overviewNoSections)}</p>`
              : ws.prdSections
                  .map(
                    (sec) => `
                  <div class="overview-sec-row">
                    <div style="display:flex;justify-content:space-between;align-items:center;">
                      <strong>${esc(sec.title)}</strong>
                      <div style="display:flex;gap:6px;align-items:center;">
                        <span class="sec-status-badge ${esc(sec.status)}">${esc(t.statuses[sec.status] || sec.status)}</span>
                        <button class="mini-btn" data-action="jump-refine-sec" data-sec-id="${esc(sec.id)}">${esc(t.refineJumpBtn)}</button>
                      </div>
                    </div>
                    <div style="font-size:12px;color:var(--ink-secondary);">
                      ${sec.content ? esc(sec.content.slice(0, 155)) + (sec.content.length > 155 ? "…" : "") : `<em>${esc(t.noContentDrafted)}</em>`}
                    </div>
                  </div>
                `
                  )
                  .join("")
          }
        </div>

        <div class="overview-panel-card">
          <h3 style="margin-top:0;font-size:14.5px;">${esc(t.alignmentAuditTitle)}</h3>
          ${
            ws.prdSections.length === 0
              ? `<p class="muted-hint">${esc(t.noSectionsAuditHint)}</p>`
              : emptySecs.length > 0
                ? emptySecs
                    .map(
                      (s) => `
                  <div class="audit-alert">
                    <strong>${esc(t.gapLabel)}</strong> ${esc(t.sectionNotDrafted(s.title))}
                  </div>
                `
                    )
                    .join("")
                : `<div style="padding:8px 10px;background:var(--commit-green-bg);border-radius:6px;color:var(--commit-green);font-size:12px;margin-bottom:10px;">${esc(t.allSectionsDrafted)}</div>`
          }

          ${ws.openIssues
            .map(
              (iss) => `
            <div class="audit-alert">
              <div style="margin-bottom:5px;"><strong>${esc(t.unresolvedIssueLabel)}</strong> ${esc(iss.question)}</div>
              <button class="mini-btn" data-action="jump-converge-issue" data-issue-id="${esc(iss.id)}">${esc(t.resolveInConvergeBtn)}</button>
            </div>
          `
            )
            .join("")}

          <div style="margin-top:12px;">
            <div style="font-size:12px;font-weight:700;margin-bottom:6px;">${esc(t.activeLockedCommitments(lockedCount))}</div>
            ${
              ws.commitments.length === 0
                ? `<div class="muted-hint" style="font-size:12px;">${esc(t.noLockedCommitmentsOverview)}</div>`
                : ws.commitments
                    .map(
                      (c) => `
                    <div style="font-size:12px;padding:6px 8px;border-left:3px solid ${c.locked ? "var(--commit-green)" : "var(--border-strong)"};background:var(--bg-subtle);margin-bottom:6px;border-radius:4px;">
                      ${c.locked ? "🔒" : "🔓"} ${esc(c.text)}
                    </div>
                  `
                    )
                    .join("")
            }
          </div>
        </div>
      </div>
    </div>
  `;
}

/* ---------------- Dock Scope & Image Preview ---------------- */
export function renderDockContext(store) {
  const ws = store.workspace;
  const t = getDict(store.lang);
  const row = document.getElementById("dockContextRow");
  const promptEl = document.getElementById("promptInput");
  const imgPreview = document.getElementById("attachedImagePreview");

  if (row) {
    const chips = [];
    const stateMeta = getStateMeta(store.lang, ws.cognitiveState);
    chips.push(`<span class="muted-hint">${esc(t.modeLabel)} <strong>${esc(stateMeta.label)}</strong></span>`);

    if (ws.cognitiveState === "refine") {
      const sec = ws.prdSections.find((s) => s.id === ws.focusedSectionId);
      if (sec) {
        chips.push(`<span class="scope-pill">${esc(t.sectionScope)} ${esc(sec.title)}</span>`);
      }
      if (ws.selectedExcerpt) {
        const shortSel = ws.selectedExcerpt.slice(0, 48) + (ws.selectedExcerpt.length > 48 ? "…" : "");
        chips.push(
          `<span class="scope-pill">${esc(t.selectionScope)} "${esc(shortSel)}" <button class="tiny-icon-btn" data-action="clear-selection" title="${esc(t.clearSelectionTitle)}">✕</button></span>`
        );
      }
    } else if (ws.cognitiveState === "sidetrip") {
      chips.push(
        `<span class="scope-pill" style="background:var(--acc-sidetrip-bg);color:var(--acc-sidetrip);border-color:#ddd6fe;">${esc(t.isolatedContextPill)}</span>`
      );
    }
    row.innerHTML = chips.join("");
  }

  if (promptEl) {
    const ph = t.dockPlaceholders;
    const map = {
      diverge: ph.diverge,
      sidetrip: ph.sidetrip,
      converge: ph.converge,
      refine: ws.selectedExcerpt ? ph.refineSelected : ph.refineDefault,
      overview: ph.overview,
    };
    promptEl.placeholder = map[ws.cognitiveState] || ph.diverge;
  }

  if (imgPreview) {
    if (store.attachedImage) {
      imgPreview.classList.remove("hidden");
      imgPreview.innerHTML = `
        <img src="${esc(store.attachedImage.dataUrl)}" alt="Attached" />
        <span style="font-size:12px;">${esc(store.attachedImage.name)}</span>
        <button class="tiny-icon-btn" data-action="remove-attached-image">✕</button>
      `;
    } else {
      imgPreview.classList.add("hidden");
      imgPreview.innerHTML = "";
    }
  }
}

/* ---------------- Right Sidebar: Inspectable Shared Representation ---------------- */
export function renderSharedRepresentation(store) {
  const panel = document.getElementById("sharedRepPanel");
  const body = document.getElementById("repBody");
  const toggleBtn = document.getElementById("toggleRepCollapseBtn");
  if (!panel || !body) return;

  panel.classList.toggle("collapsed", store.repCollapsed);
  if (toggleBtn) {
    toggleBtn.textContent = store.repCollapsed ? "⇤" : "⇥";
  }
  if (store.repCollapsed) return;

  const ws = store.workspace;
  const t = getDict(store.lang);
  const sigMeta = getStateMeta(store.lang, ws.inferredSignal.state);

  body.innerHTML = `
    <!-- 1. Inferred Cognitive State Signal -->
    <section class="rep-section">
      <div class="rep-sec-label">
        <span>${esc(t.repSec1)}</span>
      </div>
      <div class="signal-card">
        <div class="signal-state-name">${esc(sigMeta.label)}</div>
        <div class="signal-reason">${esc(ws.inferredSignal.reason)}</div>
      </div>
    </section>

    <!-- 2. Shared Commitments (Common Ground) -->
    <section class="rep-section">
      <div class="rep-sec-label">
        <span>${esc(t.repSec2(ws.commitments.length))}</span>
        <span style="font-weight:400;text-transform:none;">${esc(t.commonGround)}</span>
      </div>
      ${
        ws.commitments.length === 0
          ? `<div class="muted-hint" style="font-size:11.5px;">${esc(t.noCommitmentsHint)}</div>`
          : ws.commitments
              .map(
                (c) => `
            <div class="rep-item commitment ${c.locked ? "locked" : ""}">
              <div class="rep-item-row">
                <span style="line-height:1.4;">${esc(c.text)}</span>
                <div class="rep-item-actions">
                  <button class="tiny-icon-btn" data-action="toggle-lock-commitment" data-id="${esc(c.id)}" title="${esc(c.locked ? t.lockedTooltip : t.unlockedTooltip)}">
                    ${c.locked ? "🔒" : "🔓"}
                  </button>
                  <button class="tiny-icon-btn" data-action="edit-commitment" data-id="${esc(c.id)}" title="${esc(t.editCommitmentTooltip)}">✎</button>
                  <button class="tiny-icon-btn" data-action="delete-commitment" data-id="${esc(c.id)}" title="${esc(t.removeTooltip)}">✕</button>
                </div>
              </div>
              <span class="muted-hint" style="font-size:10.5px;">${esc(c.source)}</span>
            </div>
          `
              )
              .join("")
      }
      <div class="inline-add-row">
        <input type="text" id="newCommitmentInput" placeholder="${esc(t.addCommitmentPlaceholder)}" />
        <button class="mini-btn" data-action="add-commitment">${esc(t.addLockBtn)}</button>
      </div>
    </section>

    <!-- 3. Open Issues -->
    <section class="rep-section">
      <div class="rep-sec-label">
        <span>${esc(t.repSec3(ws.openIssues.length))}</span>
      </div>
      ${
        ws.openIssues.length === 0
          ? `<div class="muted-hint" style="font-size:11.5px;">${esc(t.allTrackedSettled)}</div>`
          : ws.openIssues
              .map(
                (iss) => `
            <div class="rep-item">
              <div>${esc(iss.question)}</div>
              <div style="display:flex;gap:5px;margin-top:3px;">
                <button class="mini-btn" data-action="jump-converge-issue" data-issue-id="${esc(iss.id)}">${esc(t.compareBtn)}</button>
                <button class="mini-btn" data-action="sidetrip-from-issue" data-issue-id="${esc(iss.id)}">${esc(t.sidetripBtn)}</button>
              </div>
            </div>
          `
              )
              .join("")
      }
    </section>

    <!-- 4. Cross-Task Personal Memory -->
    <section class="rep-section">
      <div class="rep-sec-label">
        <span>${esc(t.repSec4)}</span>
        <span style="font-weight:400;text-transform:none;">${esc(t.persistentLabel)}</span>
      </div>
      ${
        store.longTermMemory.length === 0
          ? `<div class="muted-hint" style="font-size:11.5px;">${esc(t.noMemoryHint)}</div>`
          : store.longTermMemory
              .map(
                (m, idx) => `
              <div class="rep-item" style="background:var(--bg-subtle);">
                <div class="rep-item-row">
                  <span style="font-size:11.5px;">${esc(m)}</span>
                  <button class="tiny-icon-btn" data-action="remove-memory" data-idx="${idx}" title="${esc(t.removeMemoryTooltip)}">✕</button>
                </div>
              </div>
            `
              )
              .join("")
      }
      <div class="inline-add-row">
        <input type="text" id="newMemoryInput" placeholder="${esc(t.addMemoryPlaceholder)}" />
        <button class="mini-btn" data-action="add-memory">+</button>
      </div>
    </section>
  `;
}
