/**
 * Dual-mode AI Engine for Tempo (RQ2 Prototype):
 * 1. Live GPT-6 API mode via local Python CORS proxy (/api/proxy):
 *    - Supports both `/v1/responses` and `/v1/chat/completions`
 *    - Uses fast model (`gpt-6-luna`) for cognitive state inference and
 *      main model (`gpt-6-sol` / `gpt-6-astra`) for grounded generation
 *    - Supports base64 / SVG rasterized image inputs
 * 2. Context-aware local simulation mode (zero-config fallback for offline testing & rehearsal)
 */

async function rasterizeIfSvg(dataUrl) {
  if (!dataUrl) return null;
  if (!dataUrl.startsWith("data:image/svg") && !dataUrl.endsWith(".svg")) {
    return dataUrl;
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth || 760;
      canvas.height = img.naturalHeight || 460;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
      resolve(canvas.toDataURL("image/png"));
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

function extractTextFromResponseData(data) {
  if (!data) return "";
  if (typeof data.output_text === "string" && data.output_text.trim()) {
    return data.output_text.trim();
  }
  if (Array.isArray(data.output)) {
    const chunks = [];
    for (const item of data.output) {
      if (Array.isArray(item.content)) {
        for (const c of item.content) {
          if (typeof c.text === "string") chunks.push(c.text);
        }
      }
    }
    if (chunks.length) return chunks.join("\n").trim();
  }
  if (data.choices?.[0]?.message?.content) {
    const content = data.choices[0].message.content;
    if (typeof content === "string") return content.trim();
    if (Array.isArray(content)) {
      return content.map((p) => p.text || "").join("\n").trim();
    }
  }
  return "";
}

function extractJsonObject(rawText) {
  if (!rawText) throw new Error("Empty model output");
  const fenced = rawText.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1] : rawText;
  const firstBrace = candidate.indexOf("{");
  const lastBrace = candidate.lastIndexOf("}");
  if (firstBrace === -1 || lastBrace === -1) {
    throw new Error("Model output did not contain a JSON object");
  }
  return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
}

export async function callGptEndpoint({ settings, model, systemPrompt, userPrompt, imageDataUrl = null }) {
  const cleanImage = await rasterizeIfSvg(imageDataUrl);
  const mode = settings.endpointMode || "responses";
  const effort = settings.reasoningEffort || "low";

  async function sendOnce(includeReasoning) {
    let endpointPath;
    let payload;

    if (mode === "responses") {
      endpointPath = "/responses";
      const userContent = [{ type: "input_text", text: userPrompt }];
      if (cleanImage) {
        userContent.push({ type: "input_image", image_url: cleanImage });
      }
      payload = {
        model,
        input: [
          { role: "system", content: [{ type: "input_text", text: systemPrompt }] },
          { role: "user", content: userContent },
        ],
      };
      if (includeReasoning && effort) {
        payload.reasoning = { effort };
      }
    } else {
      endpointPath = "/chat/completions";
      const userContent = cleanImage
        ? [
            { type: "text", text: userPrompt },
            { type: "image_url", image_url: { url: cleanImage } },
          ]
        : userPrompt;
      payload = {
        model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userContent },
        ],
      };
      if (includeReasoning && effort) {
        payload.reasoning_effort = effort;
      }
    }

    const res = await fetch("/api/proxy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        baseUrl: settings.baseUrl,
        apiKey: settings.apiKey,
        endpointPath,
        payload,
      }),
    });

    const json = await res.json();
    if (!res.ok || !json.ok) {
      const msg = JSON.stringify(json.error || json);
      const err = new Error(msg);
      err.status = res.status;
      throw err;
    }
    return extractTextFromResponseData(json.data);
  }

  try {
    return await sendOnce(true);
  } catch (err) {
    // Graceful retry without reasoning parameter if custom proxy rejects it
    if (String(err.message).toLowerCase().includes("reasoning")) {
      return await sendOnce(false);
    }
    throw err;
  }
}

export async function testApiConnection(settings) {
  const text = await callGptEndpoint({
    settings,
    model: settings.fastModel || "gpt-6-luna",
    systemPrompt: "Reply with a short JSON object: {\"ok\": true, \"model_echo\": \"ready\"}",
    userPrompt: "Ping connection test.",
  });
  return text;
}

/**
 * Main turn processor:
 * Step 1: Fast cognitive state & intent inference (`gpt-6-luna` in live mode)
 * Step 2: Grounded workspace action (`gpt-6-sol` in live mode), strictly respecting Locked Commitments
 */
export async function processUserTurn({ store, promptText, imageAttachment }) {
  const ws = store.workspace;
  const settings = store.settings;
  const lockedCommitments = ws.commitments.filter((c) => c.locked).map((c) => c.text);

  if (!settings.useLiveApi) {
    return runLocalSimulation({ ws, promptText, imageAttachment, lockedCommitments });
  }

  // 1) Fast cognitive-state inference with gpt-6-luna
  const inferSys = `You are the Cognitive-State & Shared-Ground Monitor of an adaptive knowledge-work environment (RQ2 prototype).
Infer the user's current cognitive state from their input, selection scope, and workspace context.
Valid states: "diverge" | "sidetrip" | "converge" | "refine" | "overview".
Guidelines:
- "diverge": brainstorming new features/ideas, rambling thoughts, uploading sketches.
- "sidetrip": asking a factual/technical/domain clarification question ("what is...", "difference between...", "how does X work?") that shouldn't pollute main PRD drafting.
- "converge": asking to compare options, weigh pros/cons, or make a product/architecture decision.
- "refine": editing, rewriting, shortening, or polishing a specific PRD section or selected excerpt.
- "overview": asking to check overall completeness, consistency, or missing pieces across the PRD.
Return ONLY valid JSON:
{
  "inferredState": "diverge|sidetrip|converge|refine|overview",
  "reason": "1 concise sentence explaining the behavioral signal",
  "newCommitment": "string or null if user explicitly stated a firm decision"
}`;

  const contextDigest = JSON.stringify({
    currentView: ws.cognitiveState,
    hasSelectedExcerpt: Boolean(ws.selectedExcerpt),
    selectedExcerpt: ws.selectedExcerpt || null,
    focusedSection: ws.focusedSectionId,
    hasAttachedImage: Boolean(imageAttachment),
    openIssuesCount: ws.openIssues.length,
    lockedCommitments,
  });

  const inferRaw = await callGptEndpoint({
    settings,
    model: settings.fastModel || "gpt-6-luna",
    systemPrompt: inferSys,
    userPrompt: `Workspace context: ${contextDigest}\nUser input: ${promptText || "(Uploaded sketch image)"}`,
    imageDataUrl: imageAttachment?.dataUrl || null,
  });
  const inferObj = extractJsonObject(inferRaw);

  // 2) Main generation with gpt-6-sol tailored to target cognitive mechanism
  const targetActionState =
    ws.cognitiveState === "sidetrip" && inferObj.inferredState === "sidetrip"
      ? "sidetrip"
      : inferObj.inferredState;

  const genSys = `You are the Workspace Engine for an indie developer writing a PRD ("${ws.taskTitle}").
CRITICAL RULE — LOCKED COMMITMENTS (COMMON GROUND):
${lockedCommitments.length ? lockedCommitments.map((c, i) => `${i + 1}. ${c}`).join("\n") : "(None locked yet)"}
You MUST NEVER contradict or silently overwrite any Locked Commitment above.
Long-term user preferences:
${store.longTermMemory.join("; ")}

Based on target cognitive mode "${targetActionState}", return ONLY valid JSON with this structure:
{
  "ideaCards": [ { "tag": "voice|sketch|question", "title": "...", "body": "..." } ],
  "sideTripReply": { "anchorTitle": "...", "answer": "...", "takeaway": "1-sentence takeaway to bring back" } | null,
  "newIssueWithOptions": {
    "question": "...",
    "options": [
      { "title": "...", "summary": "...", "pros": ["..."], "cons": ["..."], "commitmentText": "...", "targetSectionId": "sec-problem|sec-solution|sec-arch|sec-rollover" }
    ]
  } | null,
  "refineDiff": {
    "sectionId": "${ws.focusedSectionId || "sec-solution"}",
    "before": "exact target substring or current section text",
    "after": "revised prose strictly respecting Locked Commitments",
    "rationale": "how this edit satisfies user intent while preserving Locked Commitments"
  } | null
}
Populate ONLY the field(s) relevant to "${targetActionState}" (leave irrelevant fields empty/null).`;

  const currentSec = ws.prdSections.find((s) => s.id === ws.focusedSectionId) || ws.prdSections[0];
  const genRaw = await callGptEndpoint({
    settings,
    model: settings.mainModel || "gpt-6-sol",
    systemPrompt: genSys,
    userPrompt: `Current focused PRD section (${currentSec.id} - ${currentSec.title}):\n"""${currentSec.content}"""\nSelected excerpt: """${ws.selectedExcerpt || ""}"""\nUser input: ${promptText || "Extract structured idea cards and open questions from this sketch."}`,
    imageDataUrl: imageAttachment?.dataUrl || null,
  });

  const genObj = extractJsonObject(genRaw);
  return {
    inferredState: inferObj.inferredState || ws.cognitiveState,
    reason: inferObj.reason || "Updated from user input.",
    newCommitment: inferObj.newCommitment || null,
    ...genObj,
  };
}

/**
 * Deterministic, responsive local simulation so the prototype works immediately
 * before an API key is entered, while faithfully exercising every RQ2 mechanism.
 */
async function runLocalSimulation({ ws, promptText, imageAttachment, lockedCommitments }) {
  await new Promise((r) => setTimeout(r, 420));
  const text = (promptText || "").trim();
  const lower = text.toLowerCase();

  // Case A: Image / Whiteboard Sketch attached -> Diverge extraction
  if (imageAttachment) {
    return {
      inferredState: "diverge",
      reason: "Sketch attached — extracting atomic idea cards & open questions instead of premature prose.",
      newCommitment: null,
      ideaCards: [
        {
          tag: "sketch",
          title: "Sketch: Two-Layer Elastic Stream",
          body: "Extracted from image: separate fixed calendar Hard Pins from 1 Morning High-Focus Anchor and an Afternoon Low-Energy pool.",
        },
        {
          tag: "question",
          title: "Sketch Sticky Note: Calendar Sync Scope",
          body: "Should MVP use local OS/ICS read-only feeds or full two-way Google Calendar OAuth?",
        },
      ],
      sideTripReply: null,
      newIssueWithOptions: null,
      refineDiff: null,
    };
  }

  // Case B: Selected text in Refine OR explicit rewrite/tighten request
  if (
    ws.selectedExcerpt ||
    /\b(rewrite|tighten|shorten|concise|polish|rephrase|tone|edit|make this)\b/i.test(lower)
  ) {
    const sec = ws.prdSections.find((s) => s.id === ws.focusedSectionId) || ws.prdSections[0];
    const targetBefore = ws.selectedExcerpt || sec.content || "(Empty section)";
    const guardSummary = lockedCommitments.length
      ? `Checked against ${lockedCommitments.length} locked commitment(s) — preserved elastic streams & solo-maker scope.`
      : "Scoped strictly to selected passage without altering other sections.";

    let revised = targetBefore;
    if (sec.id === "sec-problem") {
      revised =
        "Independent makers face unpredictable task durations. Rigid 30-minute time-blocking turns a single 20-minute debugging overrun into a full-day schedule cascade, driving users to abandon their planner by midday.";
    } else if (sec.id === "sec-arch") {
      revised =
        "Tasks live locally in an on-device SQLite database. External meetings are read client-side via OS Calendar APIs or private ICS links—eliminating server costs, OAuth audits, and cloud lock-in for the MVP.";
    } else {
      revised =
        "Users choose at most one Morning High-Focus Anchor (90–120 min) and 2–4 Afternoon Low-Energy items. When a task runs long, downstream items reflow around immovable Hard Pins without triggering overdue alerts.";
    }

    return {
      inferredState: "refine",
      reason: ws.selectedExcerpt
        ? "Selection + edit instruction detected — scoping revision to highlighted passage."
        : "Prose refinement intent detected — proposing inline diff on focused PRD section.",
      newCommitment: null,
      ideaCards: [],
      sideTripReply: null,
      newIssueWithOptions: null,
      refineDiff: {
        sectionId: sec.id,
        before: targetBefore,
        after: revised,
        rationale: `${guardSummary} (Instruction: "${text || "Tighten prose"}")`,
      },
    };
  }

  // Case C: Domain / Technical curiosity question -> Side-trip
  if (
    ws.cognitiveState === "sidetrip" ||
    /\?|^(what|how|why|difference|compare caldav|oauth|sqlite|tauri|ics)\b/i.test(lower)
  ) {
    return {
      inferredState: "sidetrip",
      reason: "Detected a conceptual/technical inquiry — isolating in Side-trip to prevent main-context pollution.",
      newCommitment: null,
      ideaCards: [],
      sideTripReply: {
        anchorTitle: ws.cognitiveState === "sidetrip" ? "Follow-up Inquiry" : "Technical Concept Check",
        answer:
          `For "${text}": In a desktop/local-first day planner, reading local OS calendars (EventKit on macOS / WinRT Appointments) or polling a read-only .ics URL avoids Google OAuth CASA security reviews (which can cost $500–$4,500+/yr if tokens touch a backend) while delivering ~90% of time-awareness value for solo makers.`,
        takeaway:
          "Client-side OS/ICS calendar reading delivers hard-pin visibility with $0 infra and zero OAuth audit burden.",
      },
      newIssueWithOptions: null,
      refineDiff: null,
    };
  }

  // Case D: Trade-off / decision language -> Converge
  if (/\b(decide|options|versus|vs\.?|trade-?off|choose|which approach)\b/i.test(lower)) {
    return {
      inferredState: "converge",
      reason: "Detected trade-off framing — structuring candidate options for side-by-side commitment.",
      newCommitment: null,
      ideaCards: [],
      sideTripReply: null,
      newIssueWithOptions: {
        question: text,
        options: [
          {
            title: "Lightweight Local-First MVP Approach",
            summary: "Keep logic client-side with explicit user control and zero background cloud jobs.",
            pros: ["Ships in <2 weeks", "Predictable behavior, zero server cost"],
            cons: ["Manual export/sync across devices initially"],
            commitmentText: `Adopt lightweight local-first approach for: ${text}`,
            targetSectionId: "sec-arch",
          },
          {
            title: "Managed Cloud Sync Service",
            summary: "Add hosted account system and background cloud synchronization from day one.",
            pros: ["Seamless multi-device access"],
            cons: ["Adds auth, billing, and server maintenance before validating core UX"],
            commitmentText: `Include managed cloud sync from day one for: ${text}`,
            targetSectionId: "sec-arch",
          },
        ],
      },
      refineDiff: null,
    };
  }

  // Case E: Overview / holistic audit
  if (/\b(overview|missing|contradict|whole prd|summary|check all|audit)\b/i.test(lower)) {
    return {
      inferredState: "overview",
      reason: "User asked to inspect overall PRD completeness and commitment alignment.",
      newCommitment: null,
      ideaCards: [],
      sideTripReply: null,
      newIssueWithOptions: null,
      refineDiff: null,
    };
  }

  // Default: Diverge — turn spoken/typed thought into a clean atomic card
  const titleWords = text.split(/\s+/).slice(0, 6).join(" ");
  return {
    inferredState: "diverge",
    reason: "Spontaneous product thought captured — adding atomic card to Diverge wall without forcing structure.",
    newCommitment: /\bmust never\b|\balways\b|\bstrictly\b/i.test(lower) ? text : null,
    ideaCards: [
      {
        tag: "voice",
        title: titleWords.length > 3 ? `${titleWords}…` : "Captured Product Idea",
        body: text,
      },
    ],
    sideTripReply: null,
    newIssueWithOptions: null,
    refineDiff: null,
  };
}
