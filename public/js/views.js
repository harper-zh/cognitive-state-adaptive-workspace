/**
 * Bilingual view renderers for Tempo's 5 cognitive states, isolated Side-trip drawer,
 * Mixed-Initiative proposal banner, empty states (completely blank mode),
 * and inspectable Shared Representation panel.
 */

import { getDict, getStateMeta } from "./i18n.js";
import { COGNITIVE_STATE_IDS, getScenarioCheckpoints, getContextualActionsForFacet } from "./presets.js";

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

  // Co-Control popover, Lock, Undo, Blank/Presets switch, Lang
  const initLabel = document.getElementById("initiativeLabel");
  if (initLabel) initLabel.textContent = t.initiativeLabel;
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

  const controlsBtn = document.getElementById("controlsMenuBtn");
  if (controlsBtn) {
    controlsBtn.textContent = ws.viewLocked ? t.controlsMenuLockedBtn : t.controlsMenuBtn;
    controlsBtn.title = t.controlsMenuTitle;
    controlsBtn.classList.toggle("locked", ws.viewLocked);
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

  const projectsBtn = document.getElementById("openProjectsBtn");
  if (projectsBtn) projectsBtn.textContent = t.projectsBtn;
  const projectsModalTitle = document.getElementById("projectsModalTitle");
  if (projectsModalTitle) projectsModalTitle.textContent = t.projectsModalTitle;

  const traceBtn = document.getElementById("openTraceLogBtn");
  if (traceBtn) {
    traceBtn.textContent = t.traceLogBtn;
    traceBtn.title = t.traceLogTitle;
  }

  const traceModalTitle = document.getElementById("traceModalTitle");
  if (traceModalTitle) traceModalTitle.textContent = t.traceModalTitle;
  const traceRefreshBtn = document.getElementById("refreshTracesBtn");
  if (traceRefreshBtn) traceRefreshBtn.textContent = t.traceRefreshBtn;
  const traceExportBtn = document.getElementById("exportTracesBtn");
  if (traceExportBtn) traceExportBtn.textContent = t.traceExportBtn;

  const isBlankMode = ws.presetSourceId === "blank";
  const blankBtn = document.getElementById("blankQuickBtn");
  if (blankBtn) {
    blankBtn.textContent = t.blankQuickBtn;
    blankBtn.title = t.blankQuickTitle;
    blankBtn.classList.toggle("active", isBlankMode);
  }

  const scenBtn = document.getElementById("demoWalkthroughBtn");
  if (scenBtn) {
    scenBtn.textContent = t.scenariosBtn;
    scenBtn.title = t.scenariosTitle;
    scenBtn.classList.toggle("active", !isBlankMode);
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

  const isOnboarding = Boolean(ws.needsGoalOnboarding);
  document.getElementById("chatColleaguePanel")?.classList.toggle("hidden", isOnboarding);
  document.getElementById("commonGroundBar")?.classList.toggle("hidden", isOnboarding);
  document.getElementById("stateSwitcher")?.classList.toggle("hidden", isOnboarding);

  if (isOnboarding) {
    document.getElementById("commonGroundDrawer")?.classList.add("hidden");
    container.innerHTML = renderGoalOnboarding(store);
    return;
  }

  renderColleagueChat(store);
  renderCommonGroundBar(store);

  const stateChanged = lastRenderedCognitiveState !== ws.cognitiveState;
  lastRenderedCognitiveState = ws.cognitiveState;

  switch (ws.cognitiveState) {
    case "diverge":
      container.innerHTML = renderDivergeStage(ws, lang, speechRecording, store.lastHighlightedEntityId);
      break;
    case "converge":
      container.innerHTML = renderConvergeStage(ws, lang);
      break;
    case "refine":
      container.innerHTML = renderRefineStage(ws, lang);
      break;
    default:
      container.innerHTML = renderDivergeStage(ws, lang, speechRecording, store.lastHighlightedEntityId);
  }

  if (stateChanged) {
    container.scrollTop = 0;
  }
  renderDockContext(store);
}

/* ---------------- Compact Common Ground Top Bar & Expandable Drawer ---------------- */
export function renderCommonGroundBar(store) {
  const bar = document.getElementById("commonGroundBar");
  const drawer = document.getElementById("commonGroundDrawer");
  if (!bar) return;

  const ws = store.workspace;
  const lang = store.lang;
  const isZh = lang === "zh";
  const t = getDict(lang);
  const lockedCount = (ws.commitments || []).filter((c) => c.locked).length;
  const linksCount = (ws.links || []).length;
  const activeTab = store.cgDrawerTab || null; // null | "commitments" | "lineage"

  bar.innerHTML = `
    <div class="cg-goal-wrap">
      <span title="${isZh ? "点击直接编辑任务目标" : "Click to edit task goal"}">🎯</span>
      <span class="cg-goal-text editable-inline" contenteditable="true" data-edit-task-goal="true">${esc(ws.taskGoal || ws.taskTitle)}</span>
    </div>
    <div class="cg-pills">
      <button class="cg-pill ${lockedCount > 0 ? "has-locked" : ""} ${activeTab === "commitments" ? "active" : ""}" data-action="toggle-cg-drawer" data-tab="commitments">
        🔒 ${isZh ? "硬共识" : "Consensus"} (${lockedCount})
      </button>
      <button class="cg-pill ${activeTab === "lineage" ? "active" : ""}" data-action="toggle-cg-drawer" data-tab="lineage">
        🔗 ${isZh ? "溯源" : "Lineage"} (${linksCount})
      </button>
    </div>
  `;

  if (!drawer) return;
  if (!activeTab) {
    drawer.classList.add("hidden");
    drawer.innerHTML = "";
    return;
  }

  drawer.classList.remove("hidden");
  if (activeTab === "commitments") {
    drawer.innerHTML = `
      <div class="cg-drawer-head">
        <span>🔒 ${isZh ? "已锁定硬共识（AI 后续生成必须遵守的护栏）" : "Locked Consensus Guardrails"}</span>
        <button class="tiny-icon-btn" data-action="close-cg-drawer">✕</button>
      </div>
      ${
        (ws.commitments || []).length === 0
          ? `<div class="muted-hint" style="font-size:12px;">${esc(t.noCommitmentsHint)}</div>`
          : (ws.commitments || [])
              .map(
                (c) => `
            <div class="rep-item commitment ${c.locked ? "locked" : ""}">
              <div class="rep-item-row">
                <span class="editable-inline" contenteditable="true" data-edit-commitment="${esc(c.id)}" style="line-height:1.4;flex:1;">${esc(c.text)}</span>
                <div class="rep-item-actions">
                  <button class="tiny-icon-btn" data-action="toggle-lock-commitment" data-id="${esc(c.id)}">${c.locked ? "🔒" : "🔓"}</button>
                  <button class="tiny-icon-btn" data-action="delete-commitment" data-id="${esc(c.id)}">✕</button>
                </div>
              </div>
            </div>
          `
              )
              .join("")
      }
      <div class="inline-add-row">
        <input type="text" id="newCommitmentInput" placeholder="${esc(t.addCommitmentPlaceholder)}" />
        <button class="mini-btn" data-action="add-commitment">${esc(t.addLockBtn)}</button>
      </div>
    `;
  } else if (activeTab === "lineage") {
    drawer.innerHTML = `
      <div class="cg-drawer-head">
        <span>🔗 ${esc(t.lineagePanelTitle)} (${linksCount})</span>
        <button class="tiny-icon-btn" data-action="close-cg-drawer">✕</button>
      </div>
      ${
        linksCount === 0
          ? `<div class="muted-hint" style="font-size:12px;">${esc(t.lineageEmpty)}</div>`
          : `
        <div class="lineage-list">
          ${(ws.links || [])
            .map((l) => {
              const relLabel = (t.relLabels && t.relLabels[l.relation]) || l.relation;
              return `
                <div class="lineage-edge">
                  <strong>${esc(resolveEntityLabel(ws, l.fromType, l.fromId))}</strong>
                  <span class="lineage-rel">${esc(relLabel)} →</span>
                  <span>${esc(resolveEntityLabel(ws, l.toType, l.toId))}</span>
                </div>
              `;
            })
            .join("")}
        </div>
      `
      }
    `;
  }
}

/* ---------------- Left Column: Colleague Discussion & Proposal Review ---------------- */
export function renderColleagueChat(store) {
  const ws = store.workspace;
  const t = getDict(store.lang);
  const titleEl = document.getElementById("chatPanelTitle");
  const capEl = document.getElementById("chatPanelCaption");
  const streamEl = document.getElementById("chatStream");
  if (titleEl) titleEl.textContent = t.chatPanelTitle;
  if (capEl) capEl.textContent = t.chatPanelCaption;
  if (!streamEl) return;

  const messages = ws.conversation || [];
  if (messages.length === 0) {
    streamEl.innerHTML = `<div class="muted-hint" style="padding:14px 6px;font-size:12.5px;line-height:1.55;">${esc(t.chatEmptyHint)}</div>`;
    return;
  }

  const facets = ws.facets || [];
  streamEl.innerHTML = messages
    .map((msg) => {
      const pendingProps = (msg.proposals || []).filter((p) => p.status === "pending");
      const proposalsHtml =
        Array.isArray(msg.proposals) && msg.proposals.length > 0
          ? `
        ${
          pendingProps.length >= 2
            ? `
          <div class="proposal-batch-bar">
            <span>${pendingProps.length} ${store.lang === "zh" ? "条待复核建议" : "proposals"}</span>
            <button class="mini-btn" data-action="accept-all-proposals" data-msg-id="${esc(msg.id)}">${esc(t.acceptAllBtn)}</button>
          </div>
        `
            : ""
        }
        ${msg.proposals
          .map((p) => {
            const pay = p.payload || {};
            let badge = p.kind;
            let title = "";
            let body = "";
            if (p.kind === "card") {
              const fObj = facets.find((f) => f.id === pay.facetId);
              badge = pay.facetLabel || fObj?.label || pay.facetId || "Card";
              title = pay.title || "";
              body = pay.body || "";
            } else if (p.kind === "commitment") {
              badge = store.lang === "zh" ? "决策" : "Commitment";
              title = pay.text || "";
            } else if (p.kind === "issue") {
              badge = store.lang === "zh" ? "待决权衡" : "Open Issue";
              title = pay.question || "";
              body = (pay.options || []).map((o) => `• ${o.title}`).join("\n");
            } else if (p.kind === "diff") {
              badge = store.lang === "zh" ? "文档改写" : "Doc Diff";
              title = pay.sectionTitle || pay.sectionId || "Draft";
              body = pay.rationale || "";
            }

            const attrsHtml =
              p.kind === "card" && Array.isArray(pay.attributes) && pay.attributes.length > 0
                ? `<div class="card-attrs" style="margin:2px 0;">${pay.attributes
                    .slice(0, 3)
                    .map(
                      (a) =>
                        `<div class="card-attr-row"><span class="card-attr-key">${esc(a.key)}：</span><span class="card-attr-val">${esc(a.value)}</span></div>`
                    )
                    .join("")}</div>`
                : "";

            return `
              <div class="proposal-card ${esc(p.status)}">
                <div class="proposal-card-head">
                  <span class="trace-badge">${esc(badge)}</span>
                  ${
                    p.status === "accepted"
                      ? `<span style="font-size:11px;font-weight:600;color:#15803d;">${esc(t.proposalAcceptedTag)}</span>`
                      : p.status === "dismissed"
                      ? `<span style="font-size:11px;color:var(--ink-muted);">${esc(t.proposalDismissedTag)}</span>`
                      : ""
                  }
                </div>
                ${title ? `<div class="proposal-card-title">${esc(title)}</div>` : ""}
                ${attrsHtml}
                ${body ? `<div class="proposal-card-body">${esc(body)}</div>` : ""}
                ${
                  p.status === "pending"
                    ? `
                  <div class="proposal-card-actions">
                    <button class="primary-btn" style="padding:3px 9px;font-size:11.5px;" data-action="accept-proposal-item" data-msg-id="${esc(msg.id)}" data-prop-id="${esc(p.id)}">${esc(t.acceptProposalBtn)}</button>
                    <button class="ghost-btn" style="padding:3px 8px;font-size:11.5px;" data-action="dismiss-proposal-item" data-msg-id="${esc(msg.id)}" data-prop-id="${esc(p.id)}">${esc(t.dismissProposalBtn)}</button>
                  </div>
                `
                    : ""
                }
              </div>
            `;
          })
          .join("")}
      `
          : "";

      return `
        <div class="chat-msg ${esc(msg.role)}">
          ${msg.text ? `<div class="chat-bubble">${esc(msg.text)}</div>` : ""}
          ${proposalsHtml}
        </div>
      `;
    })
    .join("");

  streamEl.scrollTop = streamEl.scrollHeight;
}

/* ---------------- 0. Goal Onboarding Landing ---------------- */
function renderGoalOnboarding(store) {
  const t = getDict(store.lang);
  const examples = t.goalExamples || [];
  return `
    <div class="goal-onboarding-wrap">
      <div class="goal-onboarding-card">
        <h1 class="goal-onboarding-title">${esc(t.goalTitle)}</h1>
        <p class="goal-onboarding-sub">${esc(t.goalSubtitle)}</p>
        <div class="goal-input-box">
          <textarea
            id="goalOnboardingInput"
            class="goal-textarea"
            rows="3"
            placeholder="${esc(t.goalPlaceholder)}"
            ${store.busy ? "disabled" : ""}
          ></textarea>
          <div class="goal-input-actions">
            <button type="button" class="ghost-btn" data-action="skip-goal-onboarding" ${store.busy ? "disabled" : ""}>
              ${esc(t.goalSkipBtn)}
            </button>
            <button type="button" id="goalSubmitBtn" class="primary-btn" data-action="submit-goal-onboarding" ${store.busy ? "disabled" : ""}>
              ${esc(store.busy ? t.goalGeneratingBtn : t.goalSubmitBtn)}
            </button>
          </div>
        </div>
        <div class="goal-examples">
          ${examples
            .map(
              (ex) => `
            <button type="button" class="goal-example-chip" data-action="pick-goal-example" data-goal="${esc(ex)}" ${store.busy ? "disabled" : ""}>
              ${esc(ex)}
            </button>
          `
            )
            .join("")}
        </div>
        ${
          Array.isArray(store.savedWorkspaces) && store.savedWorkspaces.length > 0
            ? `
          <div class="saved-projects-block">
            <div class="saved-projects-title">${esc(t.resumeProjectsTitle)} (${store.savedWorkspaces.length})</div>
            ${store.savedWorkspaces
              .slice(0, 5)
              .map(
                (p) => `
              <div class="saved-project-row">
                <div class="saved-project-main" data-action="load-saved-workspace" data-ws-id="${esc(p.workspaceId)}">
                  <div class="saved-project-name">${esc(p.taskTitle)}</div>
                  <div class="saved-project-meta">${p.cardsCount} cards · ${p.commitmentsCount} commitments · ${p.linksCount} links · ${esc((p.updatedAt || "").replace("T", " ").slice(0, 16))}</div>
                </div>
                <button type="button" class="tiny-icon-btn" data-action="delete-saved-workspace" data-ws-id="${esc(p.workspaceId)}" title="${esc(t.removeTooltip)}">✕</button>
              </div>
            `
              )
              .join("")}
          </div>
        `
            : ""
        }
      </div>
    </div>
  `;
}

function resolveEntityLabel(ws, type, id) {
  if (type === "card") {
    return ws.ideaCards.find((c) => c.id === id)?.title || id;
  }
  if (type === "sidetrip") {
    return ws.sideTrips.find((s) => s.id === id)?.anchorTitle || id;
  }
  if (type === "issue") {
    return ws.openIssues.find((i) => i.id === id)?.question || id;
  }
  if (type === "commitment") {
    const c = ws.commitments.find((x) => x.id === id);
    return c ? (c.text.length > 26 ? c.text.slice(0, 26) + "…" : c.text) : id;
  }
  if (type === "section") {
    return ws.prdSections.find((s) => s.id === id)?.title || id;
  }
  return id;
}

/* ---------------- 1. Diverge View (Dual: Grouped Lanes A + Free Cards Grid B) ---------------- */
function resolveCardFacetId(card, facets) {
  if (card.facetId && facets.some((f) => f.id === card.facetId)) return card.facetId;
  if (card.tag && facets.some((f) => f.id === card.tag)) return card.tag;
  if (card.tag === "question") {
    return facets.find((f) => /tech|技术|问题/i.test(f.id + f.label))?.id || facets[0]?.id || "pain";
  }
  if (card.tag === "sketch") {
    return facets.find((f) => /interaction|交互|设计/i.test(f.id + f.label))?.id || facets[0]?.id || "pain";
  }
  return facets[0]?.id || "pain";
}

function renderEditableIdeaCard(card, facets, lang, ws, highlightedId = null) {
  const t = getDict(lang);
  const facetId = resolveCardFacetId(card, facets);
  const facet = facets.find((f) => f.id === facetId) || facets[0] || { id: facetId, label: facetId, color: "#64748b" };
  const actions =
    Array.isArray(card.suggestedActions) && card.suggestedActions.length > 0
      ? card.suggestedActions.slice(0, 2)
      : getContextualActionsForFacet(facetId, lang, card.title);
  const links = ws?.links || [];
  const incoming = links.filter((l) => l.toType === "card" && l.toId === card.id);
  const outgoing = links.filter((l) => l.fromType === "card" && l.fromId === card.id);
  const isNew = highlightedId && card.id === highlightedId;
  const isLocked = Boolean(card.lockedCommitmentId);
  const attrs = Array.isArray(card.attributes) ? card.attributes : [];

  return `
    <article class="idea-card ${isNew ? "just-added" : ""} ${card.stale ? "is-stale" : ""} ${isLocked ? "is-locked-consensus" : ""}" data-card-id="${esc(card.id)}">
      <div class="idea-card-top">
        <div style="display:flex;align-items:center;gap:5px;min-width:0;">
          <select
            class="card-facet-select"
            data-edit-card-facet="${esc(card.id)}"
            style="border-color:${esc(facet.color)}55;color:${esc(facet.color)};"
            title="${esc(facet.label)}"
          >
            ${facets
              .map(
                (f) => `<option value="${esc(f.id)}" ${f.id === facetId ? "selected" : ""}>${esc(f.label)}</option>`
              )
              .join("")}
          </select>
          ${isNew ? `<span class="new-pill">${esc(t.newBadge)}</span>` : ""}
        </div>
        <div style="display:flex;align-items:center;gap:4px;">
          <button class="lock-card-btn ${isLocked ? "locked" : ""}" data-action="toggle-card-lock" data-card-id="${esc(card.id)}" title="${lang === "zh" ? "锁定为硬共识（护栏）" : "Lock as hard consensus guardrail"}">
            ${isLocked ? "🔒" : "🔓"}
          </button>
          <button class="tiny-icon-btn" data-action="add-card-attr" data-card-id="${esc(card.id)}" title="${esc(t.addAttrBtn)}">${esc(t.addAttrBtn)}</button>
          <button class="tiny-icon-btn" data-action="delete-card" data-card-id="${esc(card.id)}" title="${esc(t.deleteCardTitle)}">✕</button>
        </div>
      </div>
      ${
        card.stale
          ? `
        <div class="stale-banner">
          <span>${esc(card.staleReason || t.staleBadge)}</span>
          <button class="tiny-icon-btn" data-action="clear-card-stale" data-card-id="${esc(card.id)}">${esc(t.staleClearBtn)}</button>
        </div>
      `
          : ""
      }
      <h3 class="idea-card-title editable-inline" contenteditable="true" data-edit-card-title="${esc(card.id)}">${esc(card.title)}</h3>
      ${
        attrs.length > 0
          ? `
        <div class="card-attrs">
          ${attrs
            .map(
              (a, idx) => `
            <div class="card-attr-row">
              <span class="card-attr-key">${esc(a.key)}：</span>
              <span class="card-attr-val editable-inline" contenteditable="true" data-edit-card-attr="${esc(card.id)}" data-attr-idx="${idx}">${esc(a.value)}</span>
            </div>
          `
            )
            .join("")}
        </div>
      `
          : ""
      }
      ${
        card.imageUrl
          ? `<img class="idea-card-thumb" src="${esc(card.imageUrl)}" alt="${esc(card.title)}" />`
          : ""
      }
      <p class="idea-card-body editable-inline" contenteditable="true" data-edit-card-body="${esc(card.id)}" style="white-space:pre-wrap;">${esc(card.body)}</p>
      ${
        incoming.length > 0 || outgoing.length > 0
          ? `
        <div class="card-provenance-row">
          ${incoming
            .slice(0, 2)
            .map(
              (l) => `<span class="provenance-pill">↳ ${esc(resolveEntityLabel(ws, l.fromType, l.fromId))}</span>`
            )
            .join("")}
          ${
            outgoing.length > 0
              ? `<span class="provenance-pill">→ ${outgoing.length} ${lang === "zh" ? "条衍生关联" : "linked"}</span>`
              : ""
          }
        </div>
      `
          : ""
      }
      <div class="idea-card-actions">
        ${
          card.refreshingActions
            ? `<span class="refreshing-hint">${lang === "zh" ? "正在根据修改联动刷新建议…" : "Refreshing actions…"}</span>`
            : actions
                .map((act) => {
                  if (act.action) {
                    return `<button class="mini-btn" data-action="${esc(act.action)}" data-card-id="${esc(card.id)}">${esc(act.label)}</button>`;
                  }
                  return `<button class="mini-btn" data-action="run-card-followup" data-card-id="${esc(card.id)}" data-prompt="${esc(act.prompt || "")}" data-target-state="${esc(act.targetState || "")}">${esc(act.label)}</button>`;
                })
                .join("")
        }
      </div>
    </article>
  `;
}

function renderDivergeStage(ws, lang, speechRecording, highlightedId = null) {
  const t = getDict(lang);
  const facets = ws.facets || [];
  const layout = ws.divergeLayout || "grouped";
  const filterId = ws.activeFacetFilter || "all";

  const populatedFacets = facets.filter((f) => ws.ideaCards.some((c) => resolveCardFacetId(c, facets) === f.id));
  const emptyFacets = facets.filter((f) => !ws.ideaCards.some((c) => resolveCardFacetId(c, facets) === f.id));

  const filteredCards =
    filterId === "all"
      ? ws.ideaCards
      : ws.ideaCards.filter((c) => resolveCardFacetId(c, facets) === filterId);

  return `
    <div class="diverge-layout">
      <div class="diverge-toolbar">
        <div class="diverge-toolbar-left">
          <div class="mode-switch-group" role="group">
            <button class="mode-switch-btn ${layout === "grouped" ? "active" : ""}" data-action="set-diverge-layout" data-layout="grouped">
              ${esc(t.layoutGroupedBtn)}
            </button>
            <button class="mode-switch-btn ${layout === "grid" ? "active" : ""}" data-action="set-diverge-layout" data-layout="grid">
              ${esc(t.layoutGridBtn)}
            </button>
          </div>
          <button class="ghost-btn" data-action="add-manual-card">${esc(t.addCardBtn)}</button>
          <button class="ghost-btn" data-action="add-facet">${esc(t.addFacetBtn)}</button>
        </div>
      </div>

      ${
        ws.ideaCards.length === 0
          ? `
        <div class="empty-stage-card">
          <h3>${esc(t.workspaceEmptyEmergent)}</h3>
          <p class="muted-hint">${esc(t.workspaceEmptyEmergentSub)}</p>
        </div>
      `
          : layout === "grouped"
          ? `
        <div class="lanes-board">
          ${populatedFacets
            .map((facet) => {
              const laneCards = ws.ideaCards.filter((c) => resolveCardFacetId(c, facets) === facet.id);
              return `
                <section class="facet-lane" data-facet-id="${esc(facet.id)}">
                  <div class="facet-lane-header">
                    <div class="facet-lane-title-group">
                      <span class="facet-dot" style="background:${esc(facet.color)};"></span>
                      <span class="facet-lane-title" contenteditable="true" data-edit-facet-label="${esc(facet.id)}">${esc(facet.label)}</span>
                      <span class="facet-lane-count">${laneCards.length}</span>
                    </div>
                    <button class="tiny-icon-btn" data-action="add-manual-card" data-facet-id="${esc(facet.id)}" title="${esc(t.addCardBtn)}">+</button>
                  </div>
                  ${laneCards.map((c) => renderEditableIdeaCard(c, facets, lang, ws, highlightedId)).join("")}
                </section>
              `;
            })
            .join("")}
        </div>
        ${
          emptyFacets.length > 0
            ? `
          <div class="unused-facets-bar">
            <span>${esc(t.unusedFacetsLabel)}</span>
            ${emptyFacets
              .map(
                (f) => `
              <button class="facet-chip" data-action="add-manual-card" data-facet-id="${esc(f.id)}">
                <span class="facet-dot" style="background:${esc(f.color)};"></span>
                <span>+ ${esc(f.label)}</span>
              </button>
            `
              )
              .join("")}
          </div>
        `
            : ""
        }
      `
          : `
        <div class="facet-filter-bar">
          <button class="facet-chip ${filterId === "all" ? "active" : ""}" data-action="set-facet-filter" data-facet-id="all">
            ${esc(t.allFacetsFilter)} (${ws.ideaCards.length})
          </button>
          ${populatedFacets
            .map((f) => {
              const cnt = ws.ideaCards.filter((c) => resolveCardFacetId(c, facets) === f.id).length;
              return `
                <button class="facet-chip ${filterId === f.id ? "active" : ""}" data-action="set-facet-filter" data-facet-id="${esc(f.id)}">
                  <span class="facet-dot" style="background:${esc(f.color)};"></span>
                  <span>${esc(f.label)} (${cnt})</span>
                </button>
              `;
            })
            .join("")}
        </div>
        <div class="cards-grid">
          ${filteredCards.map((card) => renderEditableIdeaCard(card, facets, lang, ws, highlightedId)).join("")}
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
      <div class="sidetrip-input-row">
        <textarea
          id="sideTripPromptInput"
          class="sidetrip-input"
          rows="2"
          placeholder="${esc(t.sidetripInputPlaceholder)}"
          ${store.busy ? "disabled" : ""}
        ></textarea>
        <button
          id="sideTripSendBtn"
          class="primary-btn sidetrip-send-btn"
          data-action="send-sidetrip"
          ${store.busy ? "disabled" : ""}
        >${esc(t.sendBtn)}</button>
      </div>
      <span class="muted-hint">${esc(t.sidetripFooter)}</span>
    </div>
  `;

  const msgBox = drawer.querySelector(".sidetrip-messages");
  if (msgBox) {
    msgBox.scrollTop = msgBox.scrollHeight;
  }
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

/* ---------------- 4. Refine / Document View (Projected from Unified Entities) ---------------- */
function deriveDefaultProse(card, lang) {
  const attrs = (card.attributes || []).map((a) => `${a.key}：${a.value}`).join("；");
  if (!attrs) return card.body || "";
  return lang === "zh" ? `${card.body}\n要点：${attrs}。` : `${card.body}\nKey points: ${attrs}.`;
}

function renderRefineStage(ws, lang) {
  const t = getDict(lang);
  const isZh = lang === "zh";
  const locked = ws.commitments.filter((c) => c.locked);
  const facets = ws.facets || [];
  const populatedFacets = facets.filter((f) => ws.ideaCards.some((c) => resolveCardFacetId(c, facets) === f.id));

  return `
    <div class="refine-layout">
      <div class="diverge-toolbar">
        <div class="diverge-toolbar-left">
          <span class="muted-hint" style="font-size:12.5px;">
            ${isZh ? "文档与卡片共享同一数据源：编辑正文失焦后会自动提炼同步回卡片。" : "Doc and Cards share one entity model: editing prose auto-syncs back to Cards."}
          </span>
        </div>
        <button class="ghost-btn" data-action="add-manual-card">${esc(t.addCardBtn)}</button>
      </div>

      ${
        locked.length > 0
          ? `
        <div class="commitments-guard-strip">
          <strong>${esc(t.activeGuardrails(locked.length))}</strong>
          ${locked.map((c, idx) => `<span>[C${idx + 1}] ${esc(c.text.slice(0, 62))}${c.text.length > 62 ? "…" : ""}</span>`).join(" · ")}
        </div>
      `
          : ""
      }

      ${
        ws.ideaCards.length === 0
          ? `
        <div class="empty-stage-card">
          <h3>${esc(t.workspaceEmptyEmergent)}</h3>
          <p class="muted-hint">${esc(t.workspaceEmptyEmergentSub)}</p>
        </div>
      `
          : populatedFacets
              .map((facet, fIdx) => {
                const chapterEntities = ws.ideaCards.filter((c) => resolveCardFacetId(c, facets) === facet.id);
                return `
                  <section class="doc-chapter-block" data-facet-id="${esc(facet.id)}">
                    <div class="doc-chapter-header">
                      <div style="display:flex;align-items:center;gap:8px;">
                        <span class="facet-dot" style="background:${esc(facet.color)};width:9px;height:9px;"></span>
                        <h2 class="doc-chapter-title">${fIdx + 1}. ${esc(facet.label)}</h2>
                      </div>
                      <button class="tiny-icon-btn" data-action="add-manual-card" data-facet-id="${esc(facet.id)}" title="${esc(t.addCardBtn)}">+</button>
                    </div>

                    ${chapterEntities
                      .map((card) => {
                        const isLocked = Boolean(card.lockedCommitmentId);
                        const displayProse = (card.prose && card.prose.trim()) ? card.prose : deriveDefaultProse(card, lang);
                        const syncStatus = card.proseSyncStatus || "synced";
                        let syncUi = "";
                        if (syncStatus === "syncing") {
                          syncUi = `<span class="sync-pill syncing">↻ ${isZh ? "正在同步回卡片…" : "Syncing to card…"}</span>`;
                        } else if (syncStatus === "card_updated") {
                          syncUi = `<button class="mini-btn sync-warn-btn" data-action="sync-card-to-prose" data-card-id="${esc(card.id)}">↻ ${isZh ? "卡片已改，同步正文" : "Sync from card"}</button>`;
                        } else if (!card.prose) {
                          syncUi = `<button class="mini-btn" data-action="sync-card-to-prose" data-card-id="${esc(card.id)}">✨ ${isZh ? "展开为书面正文" : "Expand prose"}</button>`;
                        } else {
                          syncUi = `<span class="sync-pill synced">✓ ${isZh ? "与卡片已同步" : "Synced"}</span>`;
                        }

                        return `
                          <article class="doc-entity-card ${isLocked ? "is-locked-consensus" : ""}" data-card-id="${esc(card.id)}">
                            <div class="doc-entity-head">
                              <h3 class="doc-entity-title editable-inline" contenteditable="true" data-edit-card-title="${esc(card.id)}">${esc(card.title)}</h3>
                              <div style="display:flex;align-items:center;gap:6px;">
                                ${syncUi}
                                <button class="lock-card-btn ${isLocked ? "locked" : ""}" data-action="toggle-card-lock" data-card-id="${esc(card.id)}" title="${isZh ? "锁定为硬共识" : "Lock consensus"}">
                                  ${isLocked ? "🔒" : "🔓"}
                                </button>
                              </div>
                            </div>
                            <div
                              class="prd-editable-prose"
                              contenteditable="true"
                              data-edit-entity-prose="${esc(card.id)}"
                              spellcheck="false"
                            >${esc(displayProse)}</div>
                          </article>
                        `;
                      })
                      .join("")}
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

      <!-- Provenance Graph (Entity Links across Diverge -> Side-trip -> Converge -> Refine) -->
      <div class="overview-panel-card" style="margin-top:16px;">
        <h3 style="margin-top:0;font-size:14px;">${esc(t.lineagePanelTitle)} (${(ws.links || []).length})</h3>
        ${
          (ws.links || []).length === 0
            ? `<div class="muted-hint" style="font-size:12px;">${esc(t.lineageEmpty)}</div>`
            : `
          <div class="lineage-list">
            ${(ws.links || [])
              .map((l) => {
                const relLabel = (t.relLabels && t.relLabels[l.relation]) || l.relation;
                return `
                  <div class="lineage-edge">
                    <strong>${esc(resolveEntityLabel(ws, l.fromType, l.fromId))}</strong>
                    <span class="lineage-rel">${esc(relLabel)} →</span>
                    <span>${esc(resolveEntityLabel(ws, l.toType, l.toId))}</span>
                  </div>
                `;
              })
              .join("")}
          </div>
        `
        }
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
    <!-- 0. Task Goal & Semantic Dimensions (Directly Editable) -->
    <section class="rep-section">
      <div class="rep-sec-label">
        <span>${esc(t.repGoalLabel)}</span>
        <button class="tiny-icon-btn" data-action="add-facet" title="${esc(t.addFacetBtn)}">+</button>
      </div>
      <div class="rep-item">
        <div class="editable-inline" contenteditable="true" data-edit-task-goal="true" style="font-size:12px;line-height:1.45;">${esc(ws.taskGoal || ws.taskTitle)}</div>
        <div class="rep-facet-list">
          ${(ws.facets || [])
            .map(
              (f) => `
            <span class="rep-facet-pill">
              <span class="facet-dot" style="background:${esc(f.color)};"></span>
              <span class="editable-inline" contenteditable="true" data-edit-facet-label="${esc(f.id)}">${esc(f.label)}</span>
              ${
                (ws.facets || []).length > 1
                  ? `<button class="tiny-icon-btn" data-action="remove-facet" data-facet-id="${esc(f.id)}" title="${esc(t.removeTooltip)}">✕</button>`
                  : ""
              }
            </span>
          `
            )
            .join("")}
        </div>
      </div>
    </section>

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
                <span class="editable-inline" contenteditable="true" data-edit-commitment="${esc(c.id)}" style="line-height:1.4;flex:1;">${esc(c.text)}</span>
                <div class="rep-item-actions">
                  <button class="tiny-icon-btn" data-action="toggle-lock-commitment" data-id="${esc(c.id)}" title="${esc(c.locked ? t.lockedTooltip : t.unlockedTooltip)}">
                    ${c.locked ? "🔒" : "🔓"}
                  </button>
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

    <!-- 3. Open Issues (Directly Editable) -->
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
              <div class="rep-item-row">
                <div class="editable-inline" contenteditable="true" data-edit-issue="${esc(iss.id)}" style="flex:1;">${esc(iss.question)}</div>
                <button class="tiny-icon-btn" data-action="delete-issue" data-issue-id="${esc(iss.id)}" title="${esc(t.removeTooltip)}">✕</button>
              </div>
              <div style="display:flex;gap:5px;margin-top:3px;">
                <button class="mini-btn" data-action="jump-converge-issue" data-issue-id="${esc(iss.id)}">${esc(t.compareBtn)}</button>
                <button class="mini-btn" data-action="sidetrip-from-issue" data-issue-id="${esc(iss.id)}">${esc(t.sidetripBtn)}</button>
              </div>
            </div>
          `
              )
              .join("")
      }
      <div class="inline-add-row">
        <input type="text" id="newIssueInput" placeholder="${esc(t.addIssuePlaceholder)}" />
        <button class="mini-btn" data-action="add-issue">+</button>
      </div>
    </section>

    <!-- 4. Cross-Task Personal Memory (Collapsible to keep 3-column Common Ground crisp) -->
    <details class="rep-section">
      <summary class="rep-sec-label" style="cursor:pointer;">
        <span>${esc(t.repSec4)} (${store.longTermMemory.length})</span>
      </summary>
      <div style="margin-top:6px;">
        ${
          store.longTermMemory.length === 0
            ? `<div class="muted-hint" style="font-size:11.5px;">${esc(t.noMemoryHint)}</div>`
            : store.longTermMemory
                .map(
                  (m, idx) => `
                <div class="rep-item" style="background:var(--bg-subtle);margin-bottom:5px;">
                  <div class="rep-item-row">
                    <span class="editable-inline" contenteditable="true" data-edit-memory="${idx}" style="font-size:11.5px;flex:1;">${esc(m)}</span>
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
      </div>
    </details>
  `;
}

/* ==================== TRACE LOG MODAL RENDERER ==================== */
function fmtJson(obj) {
  if (obj === null || obj === undefined) return "(none)";
  if (typeof obj === "string") return obj;
  try {
    return JSON.stringify(obj, null, 2);
  } catch {
    return String(obj);
  }
}

export function renderTraceModalContent(data, lang = "zh") {
  const t = getDict(lang);
  const metaEl = document.getElementById("traceModalMeta");
  const bodyEl = document.getElementById("traceModalBody");
  if (!bodyEl) return;

  if (metaEl) {
    metaEl.textContent = `SQLite: ${data.dbPath || "demo/data/traces.db"} · ${data.totalTraces || 0} turns`;
  }

  const traces = data.traces || [];
  const events = data.events || [];

  if (traces.length === 0 && events.length === 0) {
    bodyEl.innerHTML = `<div class="muted-hint" style="padding:24px;text-align:center;">${esc(t.traceEmpty)}</div>`;
    return;
  }

  const tracesHtml = traces
    .map((tr, idx) => {
      const modeClass = tr.status !== "ok" ? "err" : tr.mode === "live" ? "live" : "sim";
      const fromState = tr.beforeState?.cognitiveState || "?";
      const toState = tr.afterState?.cognitiveState || tr.parsedResult?.inferredState || fromState;
      const transition = fromState === toState ? fromState : `${fromState} → ${toState}`;
      const timeLabel = (tr.createdAt || "").replace("T", " ").slice(0, 19);
      return `
        <details class="trace-card" ${idx === 0 ? "open" : ""}>
          <summary>
            <div class="trace-summary-left">
              <span class="trace-badge ${modeClass}">${esc(tr.mode === "live" ? "LIVE" : "SIM")}</span>
              <span class="trace-badge">${esc(tr.inputSource || "main")}</span>
              <span class="trace-badge">${esc(transition)}</span>
              <span class="trace-summary-input">${esc(tr.userInput || "(sketch / empty)")}</span>
            </div>
            <div class="trace-summary-right">
              <span>${esc(tr.model || "")}</span>
              <span>${tr.durationMs != null ? `${tr.durationMs}ms` : ""}</span>
              <span>${esc(timeLabel)}</span>
            </div>
          </summary>
          <div class="trace-sections">
            <div class="trace-step-block">
              <div class="trace-step-title">${esc(t.traceStepInput)}</div>
              <pre class="trace-pre">${esc(fmtJson({ inputSource: tr.inputSource, userInput: tr.userInput, hasImage: tr.hasImage, beforeState: tr.beforeState }))}</pre>
            </div>
            ${
              tr.systemPrompt || tr.userPrompt
                ? `
              <details class="trace-step-block">
                <summary class="trace-step-title" style="cursor:pointer;">${esc(t.traceStepPrompt)}</summary>
                <pre class="trace-pre">${esc(`--- SYSTEM PROMPT ---\n${tr.systemPrompt || ""}\n\n--- USER PROMPT ---\n${tr.userPrompt || ""}`)}</pre>
              </details>
            `
                : ""
            }
            <div class="trace-step-block">
              <div class="trace-step-title">${esc(t.traceStepResponse)}</div>
              <pre class="trace-pre">${esc(fmtJson({ status: tr.status, parsedResult: tr.parsedResult, extractedText: tr.extractedText, rawResponse: tr.rawResponse }))}</pre>
            </div>
            <div class="trace-step-block">
              <div class="trace-step-title">${esc(t.traceStepApplied)}</div>
              <pre class="trace-pre">${esc(fmtJson({ appliedChanges: tr.appliedChanges, afterState: tr.afterState }))}</pre>
            </div>
          </div>
        </details>
      `;
    })
    .join("");

  const eventsHtml =
    events.length > 0
      ? `
      <details class="trace-card">
        <summary>
          <div class="trace-summary-left">
            <span class="trace-badge">${events.length}</span>
            <span class="trace-summary-input">${esc(t.traceEventsTitle)}</span>
          </div>
        </summary>
        <div class="trace-sections">
          <div class="trace-events-list">
            ${events
              .slice(0, 30)
              .map(
                (ev) => `
              <div class="trace-event-row">
                <div><strong>${esc(ev.eventType)}</strong> · <span class="muted-hint">${esc(fmtJson(ev.payload))}</span></div>
                <span class="muted-hint">${esc((ev.createdAt || "").replace("T", " ").slice(0, 19))}</span>
              </div>
            `
              )
              .join("")}
          </div>
        </div>
      </details>
    `
      : "";

  bodyEl.innerHTML = tracesHtml + eventsHtml;
}

export function renderProjectsModalContent(store) {
  const t = getDict(store.lang);
  const bodyEl = document.getElementById("projectsModalBody");
  if (!bodyEl) return;
  const list = store.savedWorkspaces || [];
  if (list.length === 0) {
    bodyEl.innerHTML = `<div class="muted-hint" style="padding:20px;text-align:center;">${esc(t.noSavedProjects)}</div>`;
    return;
  }
  const activeId = store.workspace?.workspaceId;
  bodyEl.innerHTML = list
    .map(
      (p) => `
    <div class="saved-project-row" style="${p.workspaceId === activeId ? "border-color:var(--ink-primary);background:var(--bg-surface);" : ""}">
      <div class="saved-project-main" data-action="load-saved-workspace" data-ws-id="${esc(p.workspaceId)}">
        <div class="saved-project-name">${p.workspaceId === activeId ? "● " : ""}${esc(p.taskTitle)}</div>
        <div class="saved-project-meta">${p.cardsCount} cards · ${p.commitmentsCount} commitments · ${p.linksCount} links · ${esc((p.updatedAt || "").replace("T", " ").slice(0, 16))}</div>
      </div>
      <button type="button" class="tiny-icon-btn" data-action="delete-saved-workspace" data-ws-id="${esc(p.workspaceId)}" title="${esc(t.removeTooltip)}">✕</button>
    </div>
  `
    )
    .join("");
}
