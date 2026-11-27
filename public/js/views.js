/**
 * View renderers for Tempo's 5 cognitive states, isolated Side-trip drawer,
 * Mixed-Initiative proposal banner, and inspectable Shared Representation panel.
 */

import { COGNITIVE_STATES, SCENARIO_CHECKPOINTS } from "./presets.js";

export function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderTopControls(store, speechRecording) {
  const ws = store.workspace;

  // Task title
  const titleEl = document.getElementById("taskTitleDisplay");
  if (titleEl) titleEl.textContent = ws.taskTitle;

  // 5 State Switcher Pills
  const switcher = document.getElementById("stateSwitcher");
  if (switcher) {
    switcher.innerHTML = COGNITIVE_STATES.map((st) => {
      const isActive = ws.cognitiveState === st.id;
      const isSuggested = ws.pendingProposal?.toState === st.id;
      return `
        <button
          class="state-pill ${isActive ? "active" : ""} ${isSuggested ? "suggested" : ""}"
          data-state="${st.id}"
          data-action="switch-state"
          title="${esc(st.shortDesc)}"
        >
          <span class="state-dot"></span>
          <span>${esc(st.label)}</span>
        </button>
      `;
    }).join("");
  }

  // Co-Control select, Lock, Undo
  const initSel = document.getElementById("initiativeSelect");
  if (initSel && initSel.value !== ws.initiativeMode) {
    initSel.value = ws.initiativeMode;
  }

  const lockBtn = document.getElementById("lockViewBtn");
  const lockIcon = document.getElementById("lockIcon");
  const lockLabel = document.getElementById("lockLabel");
  if (lockBtn && lockIcon && lockLabel) {
    lockBtn.classList.toggle("locked", ws.viewLocked);
    lockIcon.textContent = ws.viewLocked ? "🔒" : "🔓";
    lockLabel.textContent = ws.viewLocked ? "View Locked" : "Unlocked";
  }

  const undoBtn = document.getElementById("undoShiftBtn");
  if (undoBtn) {
    undoBtn.disabled = ws.transitionHistory.length === 0;
  }

  // API Status badge
  const dot = document.getElementById("apiStatusDot");
  const label = document.getElementById("apiStatusLabel");
  if (dot && label) {
    const isLive = store.settings.useLiveApi && Boolean(store.settings.apiKey);
    dot.classList.toggle("live", isLive);
    label.textContent = isLive
      ? `Live (${store.settings.mainModel || "gpt-6-sol"})`
      : "Simulation";
  }

  // Mic button visual state
  const micBtn = document.getElementById("micBtn");
  const micLabel = document.getElementById("micBtnLabel");
  if (micBtn && micLabel) {
    micBtn.classList.toggle("recording", speechRecording);
    micLabel.textContent = speechRecording ? "Stop" : "Speak";
  }

  // Busy indicator
  const busyEl = document.getElementById("llmBusyIndicator");
  const sendBtn = document.getElementById("sendPromptBtn");
  if (busyEl) busyEl.classList.toggle("hidden", !store.busy);
  if (sendBtn) sendBtn.disabled = store.busy;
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
  const toMeta = COGNITIVE_STATES.find((s) => s.id === prop.toState);
  banner.classList.remove("hidden");
  banner.innerHTML = `
    <div class="proposal-banner-left">
      <span class="proposal-tag">Suggested Shift → ${esc(toMeta?.label || prop.toState)}</span>
      <span>${esc(prop.reason)}</span>
    </div>
    <div class="proposal-actions">
      <button class="primary-btn" data-action="accept-proposal">Switch to ${esc(toMeta?.label || prop.toState)}</button>
      <button class="ghost-btn" data-action="dismiss-proposal">Keep Current View</button>
    </div>
  `;
}

export function renderScenarioDrawer(open) {
  const drawer = document.getElementById("scenarioDrawer");
  if (!drawer) return;
  if (!open) {
    drawer.classList.add("hidden");
    return;
  }
  drawer.classList.remove("hidden");
  drawer.innerHTML = `
    <div class="scenario-steps">
      <strong style="font-size:12px;color:var(--ink-secondary);">Portfolio Walkthrough Checkpoints:</strong>
      <button class="scenario-chip" data-action="load-blank">0 · Blank Slate</button>
      ${SCENARIO_CHECKPOINTS.map(
        (cp) =>
          `<button class="scenario-chip" data-action="load-checkpoint" data-checkpoint="${cp.id}">${esc(cp.label)}</button>`
      ).join("")}
    </div>
    <button class="tiny-icon-btn" data-action="close-scenarios" title="Close bar">✕</button>
  `;
}

let lastRenderedCognitiveState = null;

export function renderStage(store, speechRecording) {
  const ws = store.workspace;
  const container = document.getElementById("stageContent");
  if (!container) return;
  const stateChanged = lastRenderedCognitiveState !== ws.cognitiveState;
  lastRenderedCognitiveState = ws.cognitiveState;

  switch (ws.cognitiveState) {
    case "diverge":
      container.innerHTML = renderDivergeStage(ws, speechRecording);
      break;
    case "sidetrip":
      // When in side-trip, keep contextual backdrop visible while Side-trip drawer opens alongside
      container.innerHTML = renderSideTripMainStage(ws);
      break;
    case "converge":
      container.innerHTML = renderConvergeStage(ws);
      break;
    case "refine":
      container.innerHTML = renderRefineStage(ws);
      break;
    case "overview":
      container.innerHTML = renderOverviewStage(ws);
      break;
    default:
      container.innerHTML = renderDivergeStage(ws, speechRecording);
  }

  if (stateChanged) {
    container.scrollTop = 0;
  }
  renderSideTripDrawer(store);
  renderDockContext(store);
}

/* ---------------- 1. Diverge View ---------------- */
function renderDivergeStage(ws, speechRecording) {
  return `
    <div class="diverge-layout">
      <div class="stage-mode-header">
        <div>
          <h1 class="stage-mode-title">
            <span class="state-dot" style="background:var(--acc-diverge);width:10px;height:10px;"></span>
            Diverge · Low-Friction Voice & Sketch Ideation
          </h1>
          <p class="stage-mode-desc">
            Dump raw thoughts via speech or whiteboard sketches. Ideas stay as loose atomic cards—avoiding premature document structure.
          </p>
        </div>
        <button class="ghost-btn" data-action="attach-sample-sketch">🖼 Load Whiteboard Sketch</button>
      </div>

      <div class="voice-hero-bar">
        <div class="voice-hero-left">
          <button class="pulse-orb ${speechRecording ? "recording" : ""}" data-action="toggle-mic" title="Start or stop voice dictation">
            🎙
          </button>
          <div>
            <div style="font-weight:600;font-size:13.5px;">
              ${speechRecording ? "Listening… speak naturally, pauses won't force formatting" : "Tap microphone to ramble product ideas out loud"}
            </div>
            <div style="font-size:12px;color:var(--ink-secondary);">
              Each spoken thought or uploaded sketch becomes movable raw material; questions can branch into Side-trips.
            </div>
          </div>
        </div>
      </div>

      <div class="cards-grid">
        ${ws.ideaCards
          .map(
            (card) => `
          <article class="idea-card" data-card-id="${esc(card.id)}">
            <div class="idea-card-top">
              <span class="card-tag ${esc(card.tag)}">${esc(card.tag)}</span>
              <button class="tiny-icon-btn" data-action="delete-card" data-card-id="${esc(card.id)}" title="Delete card">✕</button>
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
                ↳ Side-trip Q&A
              </button>
              <button class="mini-btn" data-action="promote-card-commitment" data-card-id="${esc(card.id)}">
                ✓ Pin Commitment
              </button>
              <button class="mini-btn" data-action="send-card-to-prd" data-card-id="${esc(card.id)}">
                → Draft into PRD
              </button>
            </div>
          </article>
        `
          )
          .join("")}
      </div>
    </div>
  `;
}

/* ---------------- 2. Side-trip Backdrop + Isolated Drawer ---------------- */
function renderSideTripMainStage(ws) {
  return `
    <div class="diverge-layout">
      <div class="stage-mode-header">
        <div>
          <h1 class="stage-mode-title">
            <span class="state-dot" style="background:var(--acc-sidetrip);width:10px;height:10px;"></span>
            Side-trip Active · Main Context Preserved
          </h1>
          <p class="stage-mode-desc">
            Your main idea cards and locked PRD commitments remain frozen on the left while you explore a domain or technical tangent in the isolated drawer on the right.
          </p>
        </div>
        <button class="ghost-btn" data-action="new-sidetrip">+ New Blank Side-trip</button>
      </div>

      <div class="cards-grid" style="opacity:0.74;">
        ${ws.ideaCards
          .map(
            (card) => `
          <article class="idea-card">
            <div class="idea-card-top">
              <span class="card-tag ${esc(card.tag)}">${esc(card.tag)}</span>
              <span style="font-size:11px;color:var(--ink-muted);">Protected</span>
            </div>
            <h3 class="idea-card-title">${esc(card.title)}</h3>
            <p class="idea-card-body">${esc(card.body)}</p>
          </article>
        `
          )
          .join("")}
      </div>
    </div>
  `;
}

function renderSideTripDrawer(store) {
  const ws = store.workspace;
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
      anchorTitle: "Technical / Domain Tangent",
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
        <span class="sidetrip-badge">Isolated Branch · Zero Context Pollution</span>
        <div class="sidetrip-anchor-label">Anchored to: <strong>${esc(active.anchorTitle)}</strong></div>
      </div>
      <button class="tiny-icon-btn" data-action="close-sidetrip" title="Return to previous view">✕</button>
    </div>

    <div class="sidetrip-messages">
      ${
        active.messages.length === 0
          ? `<div class="muted-hint" style="padding:12px 4px;">Ask any technical or conceptual question in the prompt bar below (e.g., "What does Google Calendar OAuth review require vs local ICS?"). Main PRD commitments won't be altered.</div>`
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
          <div style="font-weight:600;margin-bottom:4px;color:var(--acc-sidetrip);">Distilled Takeaway (Editable)</div>
          <textarea id="sideTripTakeawayInput" rows="2" style="width:100%;font-size:12px;padding:5px;border:1px solid #c4b5fd;border-radius:4px;">${esc(active.takeaway)}</textarea>
          <div style="margin-top:6px;display:flex;justify-content:space-between;align-items:center;">
            <span style="font-size:11px;color:var(--ink-muted);">${active.merged ? "✓ Merged to main workspace" : "Only this summary returns"}</span>
            <button class="primary-btn" style="padding:4px 9px;font-size:11.5px;" data-action="merge-takeaway" data-st-id="${esc(active.id)}">
              ${active.merged ? "Merged ✓" : "Bring Back Takeaway →"}
            </button>
          </div>
        </div>
      `
          : ""
      }
    </div>

    <div class="sidetrip-footer">
      <span class="muted-hint">Raw Q&A stays isolated here; click "Bring Back Takeaway" to carry back only the conclusion.</span>
    </div>
  `;
}

/* ---------------- 3. Converge View ---------------- */
function renderConvergeStage(ws) {
  const activeIssue = ws.openIssues.find((i) => i.id === ws.activeIssueId) || ws.openIssues[0];

  return `
    <div class="converge-layout">
      <div class="stage-mode-header">
        <div>
          <h1 class="stage-mode-title">
            <span class="state-dot" style="background:var(--acc-converge);width:10px;height:10px;"></span>
            Converge · Weigh Trade-offs & Mint Shared Commitments
          </h1>
          <p class="stage-mode-desc">
            Compare candidate directions side-by-side. Selecting an option locks it into Shared Commitments and drafts the corresponding PRD section.
          </p>
        </div>
      </div>

      ${
        ws.openIssues.length === 0
          ? `
        <div class="overview-panel-card">
          <h3 style="margin-top:0;">All current Open Issues are settled ✓</h3>
          <p class="muted-hint">Type a trade-off question below (e.g., "Should notifications be desktop banners vs silent menu-bar timer?") to generate side-by-side options, or shift to <strong>Refine</strong> to polish PRD prose.</p>
        </div>
      `
          : `
        <div class="issue-selector-bar">
          <strong style="font-size:12.5px;">Open Issue:</strong>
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
                <div style="font-size:11.5px;font-weight:600;color:var(--commit-green);margin-bottom:3px;">Pros</div>
                <ul class="pros-cons-list">
                  ${(opt.pros || []).map((p) => `<li>${esc(p)}</li>`).join("")}
                </ul>
              </div>
              <div>
                <div style="font-size:11.5px;font-weight:600;color:var(--danger-red);margin-bottom:3px;">Trade-offs</div>
                <ul class="pros-cons-list">
                  ${(opt.cons || []).map((c) => `<li>${esc(c)}</li>`).join("")}
                </ul>
              </div>
              <div class="commitment-preview-pill">
                <strong>Will lock Commitment:</strong> ${esc(opt.commitmentText)}
              </div>
              <button
                class="primary-btn"
                style="margin-top:auto;justify-content:center;"
                data-action="commit-option"
                data-issue-id="${esc(activeIssue.id)}"
                data-option-id="${esc(opt.id)}"
              >
                Commit to This Option & Update PRD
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
function renderRefineStage(ws) {
  const locked = ws.commitments.filter((c) => c.locked);

  return `
    <div class="refine-layout">
      <div class="stage-mode-header">
        <div>
          <h1 class="stage-mode-title">
            <span class="state-dot" style="background:var(--acc-refine);width:10px;height:10px;"></span>
            Refine · Scoped Document Editing with Commitment Guardrails
          </h1>
          <p class="stage-mode-desc">
            Click a section to focus (dimming others), highlight any phrase to scope your voice/text edit, and verify inline diffs against locked commitments.
          </p>
        </div>
      </div>

      <div class="commitments-guard-strip">
        <strong>🛡 Active Guardrails (${locked.length} Locked Commitments):</strong>
        ${
          locked.length === 0
            ? `<span>None locked yet — lock decisions in Converge or the right panel.</span>`
            : locked.map((c, idx) => `<span>[C${idx + 1}] ${esc(c.text.slice(0, 62))}${c.text.length > 62 ? "…" : ""}</span>`).join(" · ")
        }
      </div>

      ${ws.prdSections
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
                  <span class="sec-status-badge ${esc(sec.status)}">${esc(sec.status)}</span>
                  <button class="mini-btn" data-action="cycle-sec-status" data-sec-id="${esc(sec.id)}" title="Cycle status: empty / draft / settled">
                    Mark Status
                  </button>
                  <button class="mini-btn" data-action="sidetrip-from-sec" data-sec-id="${esc(sec.id)}">
                    ↳ Side-trip
                  </button>
                </div>
              </div>

              <div
                class="prd-editable-prose"
                contenteditable="true"
                data-editable-sec="${esc(sec.id)}"
                spellcheck="false"
              >${esc(sec.content || "(Section empty — switch to Converge or instruct AI below to draft this section.)")}</div>

              ${
                hasDiff
                  ? `
                <div class="diff-proposal-box">
                  <div class="diff-header">
                    <span>Proposed Scoped Revision</span>
                    <div style="display:flex;gap:6px;">
                      <button class="primary-btn" style="padding:3px 9px;font-size:11.5px;" data-action="accept-diff">Accept Edit</button>
                      <button class="ghost-btn" style="padding:3px 9px;font-size:11.5px;" data-action="reject-diff">Discard</button>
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
        .join("")}
    </div>
  `;
}

/* ---------------- 5. Overview View ---------------- */
function renderOverviewStage(ws) {
  const emptySecs = ws.prdSections.filter((s) => s.status === "empty" || !s.content.trim());

  return `
    <div style="max-width:1060px;margin:0 auto;">
      <div class="stage-mode-header">
        <div>
          <h1 class="stage-mode-title">
            <span class="state-dot" style="background:var(--acc-overview);width:10px;height:10px;"></span>
            Overview · Holistic Structure & Commitment Audit
          </h1>
          <p class="stage-mode-desc">
            Step back from local prose to inspect section readiness, unresolved Open Issues, and alignment with Locked Commitments.
          </p>
        </div>
      </div>

      <div class="overview-layout">
        <div class="overview-panel-card">
          <h3 style="margin-top:0;font-size:14.5px;">PRD Section Map (${ws.prdSections.filter((s) => s.status === "settled").length}/${ws.prdSections.length} Settled)</h3>
          ${ws.prdSections
            .map(
              (sec) => `
            <div class="overview-sec-row">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <strong>${esc(sec.title)}</strong>
                <div style="display:flex;gap:6px;align-items:center;">
                  <span class="sec-status-badge ${esc(sec.status)}">${esc(sec.status)}</span>
                  <button class="mini-btn" data-action="jump-refine-sec" data-sec-id="${esc(sec.id)}">Refine →</button>
                </div>
              </div>
              <div style="font-size:12px;color:var(--ink-secondary);">
                ${sec.content ? esc(sec.content.slice(0, 155)) + (sec.content.length > 155 ? "…" : "") : "<em>No content drafted yet.</em>"}
              </div>
            </div>
          `
            )
            .join("")}
        </div>

        <div class="overview-panel-card">
          <h3 style="margin-top:0;font-size:14.5px;">Alignment & Gaps Audit</h3>
          ${
            emptySecs.length > 0
              ? emptySecs
                  .map(
                    (s) => `
                <div class="audit-alert">
                  <strong>Gap:</strong> "${esc(s.title)}" has not been drafted yet.
                </div>
              `
                  )
                  .join("")
              : `<div style="padding:8px 10px;background:var(--commit-green-bg);border-radius:6px;color:var(--commit-green);font-size:12px;margin-bottom:10px;">✓ Every PRD section has drafted prose.</div>`
          }

          ${ws.openIssues
            .map(
              (iss) => `
            <div class="audit-alert">
              <div style="margin-bottom:5px;"><strong>Unresolved Issue:</strong> ${esc(iss.question)}</div>
              <button class="mini-btn" data-action="jump-converge-issue" data-issue-id="${esc(iss.id)}">Resolve in Converge →</button>
            </div>
          `
            )
            .join("")}

          <div style="margin-top:12px;">
            <div style="font-size:12px;font-weight:700;margin-bottom:6px;">Active Locked Commitments (${ws.commitments.filter((c) => c.locked).length})</div>
            ${ws.commitments
              .map(
                (c) => `
              <div style="font-size:12px;padding:6px 8px;border-left:3px solid ${c.locked ? "var(--commit-green)" : "var(--border-strong)"};background:var(--bg-subtle);margin-bottom:6px;border-radius:4px;">
                ${c.locked ? "🔒" : "🔓"} ${esc(c.text)}
              </div>
            `
              )
              .join("")}
          </div>
        </div>
      </div>
    </div>
  `;
}

/* ---------------- Dock Scope & Image Preview ---------------- */
export function renderDockContext(store) {
  const ws = store.workspace;
  const row = document.getElementById("dockContextRow");
  const promptEl = document.getElementById("promptInput");
  const imgPreview = document.getElementById("attachedImagePreview");

  if (row) {
    const chips = [];
    const stateMeta = COGNITIVE_STATES.find((s) => s.id === ws.cognitiveState);
    chips.push(`<span class="muted-hint">Mode: <strong>${esc(stateMeta?.label)}</strong></span>`);

    if (ws.cognitiveState === "refine") {
      const sec = ws.prdSections.find((s) => s.id === ws.focusedSectionId);
      if (sec) {
        chips.push(`<span class="scope-pill">Section: ${esc(sec.title)}</span>`);
      }
      if (ws.selectedExcerpt) {
        const shortSel = ws.selectedExcerpt.slice(0, 48) + (ws.selectedExcerpt.length > 48 ? "…" : "");
        chips.push(
          `<span class="scope-pill">Selection: "${esc(shortSel)}" <button class="tiny-icon-btn" data-action="clear-selection" title="Clear selection">✕</button></span>`
        );
      }
    } else if (ws.cognitiveState === "sidetrip") {
      chips.push(`<span class="scope-pill" style="background:var(--acc-sidetrip-bg);color:var(--acc-sidetrip);border-color:#ddd6fe;">Isolated Context Window</span>`);
    }
    row.innerHTML = chips.join("");
  }

  if (promptEl) {
    const placeholders = {
      diverge: "Speak or type raw product ideas, upload a whiteboard sketch, or ask a question…",
      sidetrip: "Ask a technical or domain follow-up inside this isolated Side-trip branch…",
      converge: "Describe a design/technical trade-off to generate side-by-side options…",
      refine: ws.selectedExcerpt
        ? "Speak or type how to revise the highlighted selection (e.g., 'Make this crisper and more concrete')…"
        : "Highlight text in the focused PRD section above, or describe how to revise this section…",
      overview: "Ask to check consistency across sections or jump to an unresolved issue…",
    };
    promptEl.placeholder = placeholders[ws.cognitiveState] || placeholders.diverge;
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
  const sigMeta = COGNITIVE_STATES.find((s) => s.id === ws.inferredSignal.state);

  body.innerHTML = `
    <!-- 1. Inferred Cognitive State Signal -->
    <section class="rep-section">
      <div class="rep-sec-label">
        <span>1 · Cognitive State Signal</span>
      </div>
      <div class="signal-card">
        <div class="signal-state-name">${esc(sigMeta?.label || ws.inferredSignal.state)}</div>
        <div class="signal-reason">${esc(ws.inferredSignal.reason)}</div>
      </div>
    </section>

    <!-- 2. Shared Commitments (Common Ground) -->
    <section class="rep-section">
      <div class="rep-sec-label">
        <span>2 · Commitments (${ws.commitments.length})</span>
        <span style="font-weight:400;text-transform:none;">Common Ground</span>
      </div>
      ${
        ws.commitments.length === 0
          ? `<div class="muted-hint" style="font-size:11.5px;">No commitments locked yet. Pin from Diverge cards, decide in Converge, or add below.</div>`
          : ws.commitments
              .map(
                (c) => `
            <div class="rep-item commitment ${c.locked ? "locked" : ""}">
              <div class="rep-item-row">
                <span style="line-height:1.4;">${esc(c.text)}</span>
                <div class="rep-item-actions">
                  <button class="tiny-icon-btn" data-action="toggle-lock-commitment" data-id="${esc(c.id)}" title="${c.locked ? "Locked (AI cannot override)" : "Unlocked"}">
                    ${c.locked ? "🔒" : "🔓"}
                  </button>
                  <button class="tiny-icon-btn" data-action="edit-commitment" data-id="${esc(c.id)}" title="Edit commitment">✎</button>
                  <button class="tiny-icon-btn" data-action="delete-commitment" data-id="${esc(c.id)}" title="Remove">✕</button>
                </div>
              </div>
              <span class="muted-hint" style="font-size:10.5px;">${esc(c.source)}</span>
            </div>
          `
              )
              .join("")
      }
      <div class="inline-add-row">
        <input type="text" id="newCommitmentInput" placeholder="Add commitment / constraint…" />
        <button class="mini-btn" data-action="add-commitment">+ Lock</button>
      </div>
    </section>

    <!-- 3. Open Issues -->
    <section class="rep-section">
      <div class="rep-sec-label">
        <span>3 · Open Issues (${ws.openIssues.length})</span>
      </div>
      ${
        ws.openIssues.length === 0
          ? `<div class="muted-hint" style="font-size:11.5px;">All tracked issues settled.</div>`
          : ws.openIssues
              .map(
                (iss) => `
            <div class="rep-item">
              <div>${esc(iss.question)}</div>
              <div style="display:flex;gap:5px;margin-top:3px;">
                <button class="mini-btn" data-action="jump-converge-issue" data-issue-id="${esc(iss.id)}">Compare →</button>
                <button class="mini-btn" data-action="sidetrip-from-issue" data-issue-id="${esc(iss.id)}">Side-trip →</button>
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
        <span>4 · Cross-Task Memory</span>
        <span style="font-weight:400;text-transform:none;">Persistent</span>
      </div>
      ${store.longTermMemory
        .map(
          (m, idx) => `
        <div class="rep-item" style="background:var(--bg-subtle);">
          <div class="rep-item-row">
            <span style="font-size:11.5px;">${esc(m)}</span>
            <button class="tiny-icon-btn" data-action="remove-memory" data-idx="${idx}" title="Remove memory">✕</button>
          </div>
        </div>
      `
        )
        .join("")}
      <div class="inline-add-row">
        <input type="text" id="newMemoryInput" placeholder="Add persistent preference…" />
        <button class="mini-btn" data-action="add-memory">+</button>
      </div>
    </section>
  `;
}
