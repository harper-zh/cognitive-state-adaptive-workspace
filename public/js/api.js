/**
 * Backend-configured Bilingual AI Engine for Tempo (RQ2 Prototype):
 * - Reads whether OPENAI_API_KEY is configured in server-side `.env` via `/api/status`.
 * - Never exposes API keys, endpoints, or model forms in the browser UI.
 * - Supports both Chinese (zh) and English (en) in Live LLM mode and local simulation fallback.
 * - Handles completely blank workspaces (0 preset sections/cards) gracefully.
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

async function isServerLiveConfigured() {
  try {
    const res = await fetch("/api/status");
    if (!res.ok) return false;
    const data = await res.json();
    return Boolean(data.liveEnabled);
  } catch {
    return false;
  }
}

export async function commitTrace(payload) {
  try {
    await fetch("/api/traces/commit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    // non-blocking telemetry
  }
}

export async function logUiEvent(payload) {
  try {
    await fetch("/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    // non-blocking telemetry
  }
}

export async function fetchTraces(limit = 50, sessionId = null) {
  const params = new URLSearchParams({ limit: String(limit) });
  if (sessionId) params.set("sessionId", sessionId);
  const res = await fetch(`/api/traces?${params.toString()}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function saveWorkspaceRemote(workspace) {
  try {
    const res = await fetch("/api/workspaces/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workspaceId: workspace.workspaceId, workspace }),
    });
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

export async function listWorkspacesRemote(limit = 50) {
  try {
    const res = await fetch(`/api/workspaces?limit=${limit}`);
    if (!res.ok) return [];
    const data = await res.json();
    return data.workspaces || [];
  } catch {
    return [];
  }
}

export async function loadWorkspaceRemote(workspaceId) {
  const res = await fetch(`/api/workspaces/${encodeURIComponent(workspaceId)}`);
  if (!res.ok) return null;
  const data = await res.json();
  return data.workspace || null;
}

export async function deleteWorkspaceRemote(workspaceId) {
  const res = await fetch(`/api/workspaces/${encodeURIComponent(workspaceId)}`, {
    method: "DELETE",
  });
  return res.ok;
}

async function callBackendLlm({
  systemPrompt,
  userPrompt,
  imageDataUrl = null,
  traceId = null,
  sessionId = null,
  meta = null,
}) {
  const cleanImage = await rasterizeIfSvg(imageDataUrl);

  async function sendOnce(includeReasoning) {
    const res = await fetch("/api/llm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        traceId,
        sessionId,
        meta,
        systemPrompt,
        userPrompt,
        imageDataUrl: cleanImage,
        includeReasoning,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      throw new Error(JSON.stringify(json.error || json));
    }
    return {
      traceId: json.traceId || traceId,
      extractedText: extractTextFromResponseData(json.data),
    };
  }

  try {
    return await sendOnce(true);
  } catch (err) {
    if (String(err.message).toLowerCase().includes("reasoning")) {
      return await sendOnce(false);
    }
    throw err;
  }
}

export async function bootstrapWorkspaceFromGoal({ goalText, lang = "zh", traceId = null, sessionId = null }) {
  const cleanGoal = (goalText || "").trim();
  const hasCjk = /[\u4e00-\u9fff]/.test(cleanGoal);
  const isZh = lang === "zh" || hasCjk;
  const liveEnabled = await isServerLiveConfigured();

  const buildLocalBootstrap = () => {
    const lower = cleanGoal.toLowerCase();
    const isResearch = /(论文|研究|实验|课题|paper|study|research|hci|rq)/i.test(cleanGoal);
    const isEvent = /(活动|发布会|工作坊|workshop|event|conference|策划)/i.test(cleanGoal);
    let facets;
    let initialSections;
    if (isResearch) {
      facets = isZh
        ? [
            { id: "rq", label: "研究问题", color: "#e11d48" },
            { id: "hypothesis", label: "核心假设", color: "#d97706" },
            { id: "method", label: "实验方法", color: "#2563eb" },
            { id: "metrics", label: "评估指标", color: "#7c3aed" },
            { id: "risk", label: "局限与风险", color: "#059669" },
          ]
        : [
            { id: "rq", label: "Research Question", color: "#e11d48" },
            { id: "hypothesis", label: "Hypothesis", color: "#d97706" },
            { id: "method", label: "Method", color: "#2563eb" },
            { id: "metrics", label: "Metrics", color: "#7c3aed" },
            { id: "risk", label: "Limitations", color: "#059669" },
          ];
      initialSections = isZh
        ? [
            { id: "sec-1", title: "1. 研究背景与问题" },
            { id: "sec-2", title: "2. 方法与实验设计" },
            { id: "sec-3", title: "3. 评估指标与预期发现" },
          ]
        : [
            { id: "sec-1", title: "1. Background & RQ" },
            { id: "sec-2", title: "2. Study Design" },
            { id: "sec-3", title: "3. Metrics & Analysis" },
          ];
    } else if (isEvent) {
      facets = isZh
        ? [
            { id: "audience", label: "目标受众", color: "#e11d48" },
            { id: "agenda", label: "流程环节", color: "#d97706" },
            { id: "experience", label: "体验设计", color: "#2563eb" },
            { id: "logistics", label: "物料与预算", color: "#7c3aed" },
            { id: "contingency", label: "风险预案", color: "#059669" },
          ]
        : [
            { id: "audience", label: "Audience", color: "#e11d48" },
            { id: "agenda", label: "Agenda", color: "#d97706" },
            { id: "experience", label: "Experience", color: "#2563eb" },
            { id: "logistics", label: "Logistics", color: "#7c3aed" },
            { id: "contingency", label: "Contingency", color: "#059669" },
          ];
      initialSections = isZh
        ? [
            { id: "sec-1", title: "1. 活动目标与受众" },
            { id: "sec-2", title: "2. 流程与互动设计" },
            { id: "sec-3", title: "3. 执行清单与预案" },
          ]
        : [
            { id: "sec-1", title: "1. Goal & Audience" },
            { id: "sec-2", title: "2. Agenda & Experience" },
            { id: "sec-3", title: "3. Execution Plan" },
          ];
    } else {
      facets = isZh
        ? [
            { id: "pain", label: "痛点", color: "#e11d48" },
            { id: "scenario", label: "用户场景", color: "#d97706" },
            { id: "interaction", label: "交互机制", color: "#2563eb" },
            { id: "tech", label: "技术方案", color: "#7c3aed" },
            { id: "scope", label: "范围与原则", color: "#059669" },
          ]
        : [
            { id: "pain", label: "Pain Point", color: "#e11d48" },
            { id: "scenario", label: "Scenario", color: "#d97706" },
            { id: "interaction", label: "Interaction", color: "#2563eb" },
            { id: "tech", label: "Tech & Arch", color: "#7c3aed" },
            { id: "scope", label: "Scope & Guardrails", color: "#059669" },
          ];
      initialSections = isZh
        ? [
            { id: "sec-1", title: "1. 问题背景与目标用户" },
            { id: "sec-2", title: "2. 核心功能与交互机制" },
            { id: "sec-3", title: "3. 技术架构与范围边界" },
          ]
        : [
            { id: "sec-1", title: "1. Problem & Target Users" },
            { id: "sec-2", title: "2. Core Features & Interaction" },
            { id: "sec-3", title: "3. Tech Architecture & Scope" },
          ];
    }
    const shortTitle = cleanGoal.length > 26 ? cleanGoal.slice(0, 26) + "…" : cleanGoal || (isZh ? "新建任务工作区" : "New Workspace");
    return {
      taskTitle: shortTitle,
      taskGoal: cleanGoal,
      facets,
      initialCards: [],
      initialSections,
      signalReason: isZh
        ? `已根据任务目标生成 ${facets.length} 个任务维度骨架，可直接开始发散或手动编辑。`
        : `Generated ${facets.length} task facets from your goal. Ready to ideate or edit directly.`,
    };
  };

  if (!liveEnabled) {
    const started = performance.now();
    await new Promise((r) => setTimeout(r, 260));
    const localRes = buildLocalBootstrap();
    return {
      ...localRes,
      _trace: {
        traceId,
        mode: "simulation",
        model: "local-simulation",
        durationMs: Math.round(performance.now() - started),
        extractedText: JSON.stringify(localRes, null, 2),
      },
    };
  }

  const langDirective = isZh
    ? "Write all human-readable JSON values in concise, natural Simplified Chinese."
    : "Write all human-readable JSON values in concise, natural English.";

  const sysPrompt = `You are the Workspace Architect for Tempo, a directly-manipulable adaptive workspace agent.
${langDirective}

Given the user's task goal, design a clean semantic skeleton for their workspace:
1) "taskTitle": crisp short title (<= 24 chars).
2) "taskGoal": crisp 1-sentence restatement of the user's goal.
3) "facets": 4 to 5 semantic task-content dimensions tailored SPECIFICALLY to this task (e.g. for an App PRD: 痛点, 用户场景, 交互机制, 技术方案, 范围与原则; for a research study: 研究问题, 核心假设, 实验方法, 评估指标, 风险局限). Each facet has { "id": "short-slug", "label": "2-6 char label" }.
4) "initialSections": 3 to 4 matching deliverable outline sections [{ "id": "sec-1", "title": "..." }].
5) "initialCards": ONLY if the user's goal message already included concrete details, pain points, or ideas, extract 1-2 structured cards [{ "facetId": "...", "title": "...", "body": "concise structured synthesis (NOT verbatim echo)", "suggestedActions": [{ "label": "short action", "prompt": "focused follow-up prompt", "targetState": "diverge|sidetrip|converge" }] }]; otherwise return [].
6) "signalReason": 1 concise sentence explaining the generated workspace structure.

Return ONLY valid JSON.`;

  const started = performance.now();
  try {
    const llmRes = await callBackendLlm({
      systemPrompt: sysPrompt,
      userPrompt: `User task goal: ${cleanGoal}`,
      traceId,
      sessionId,
      meta: {
        inputSource: "goal_onboarding",
        userInput: cleanGoal,
        hasImage: false,
        beforeState: { needsGoalOnboarding: true },
      },
    });
    const parsed = extractJsonObject(llmRes.extractedText);
    const fallback = buildLocalBootstrap();
    return {
      taskTitle: parsed.taskTitle || fallback.taskTitle,
      taskGoal: parsed.taskGoal || cleanGoal,
      facets: Array.isArray(parsed.facets) && parsed.facets.length > 0 ? parsed.facets : fallback.facets,
      initialCards: Array.isArray(parsed.initialCards) ? parsed.initialCards : [],
      initialSections:
        Array.isArray(parsed.initialSections) && parsed.initialSections.length > 0
          ? parsed.initialSections
          : fallback.initialSections,
      signalReason: parsed.signalReason || fallback.signalReason,
      _trace: {
        traceId: llmRes.traceId,
        mode: "live",
        durationMs: Math.round(performance.now() - started),
        extractedText: llmRes.extractedText,
      },
    };
  } catch {
    const localRes = buildLocalBootstrap();
    return {
      ...localRes,
      _trace: {
        traceId,
        mode: "simulation",
        model: "fallback-bootstrap",
        durationMs: Math.round(performance.now() - started),
        extractedText: JSON.stringify(localRes, null, 2),
      },
    };
  }
}

export async function refreshCardActions({ card, taskGoal, facets, lang = "zh", sessionId = null }) {
  const isZh = lang === "zh";
  const facetLabel = (facets || []).find((f) => f.id === (card.facetId || card.tag))?.label || card.facetId || "";
  const attrText = (card.attributes || []).map((a) => `${a.key}: ${a.value}`).join("; ");
  const fullText = `${card.title} ${card.body} ${attrText}`;

  const localFallback = () => {
    if (/(技术|架构|接口|同步|oauth|ics|sqlite|api|成本|性能|风险|限制)/i.test(fullText)) {
      return isZh
        ? [
            { label: "⚖ 对比实现方案", prompt: `针对「${card.title}」(${card.body})，对比 2 种可行技术方案的利弊。`, targetState: "converge" },
            { label: "🔍 深挖边界风险", prompt: `围绕「${card.title}」，有哪些容易忽略的技术限制或边界情况？`, targetState: "diverge" },
          ]
        : [
            { label: "⚖ Compare Approaches", prompt: `Compare 2 concrete technical approaches for "${card.title}".`, targetState: "converge" },
            { label: "🔍 Check Edge Cases", prompt: `What constraints or edge cases should we watch out for in "${card.title}"?`, targetState: "diverge" },
          ];
    }
    if (/(痛点|崩|全乱|弃坑|焦虑|失效|困难|痛|problem|pain|frustrat)/i.test(fullText)) {
      return isZh
        ? [
            { label: "💡 发散解法", prompt: `针对痛点「${card.title}」(${card.body})，给出 2 个具体的解决机制。`, targetState: "diverge" },
            { label: "🎯 细化触发场景", prompt: `围绕「${card.title}」，补充最典型的用户触发场景。`, targetState: "diverge" },
          ]
        : [
            { label: "💡 Brainstorm Solutions", prompt: `Propose 2 concrete mechanisms to solve "${card.title}".`, targetState: "diverge" },
            { label: "🎯 Detail Scenario", prompt: `Describe the concrete trigger scenario for "${card.title}".`, targetState: "diverge" },
          ];
    }
    return isZh
      ? [
          { label: "📌 细化具体设计", prompt: `针对「${card.title}」(${card.body})，细化具体的交互流程或落地步骤。`, targetState: "diverge" },
          { label: "✍ 整理进文档", prompt: `把「${card.title}」(${card.body}) 整理成一段清晰的文档草稿。`, targetState: "refine" },
        ]
      : [
          { label: "📌 Detail Design", prompt: `Flesh out concrete workflow details for "${card.title}".`, targetState: "diverge" },
          { label: "✍ Draft into Doc", prompt: `Draft a crisp document section incorporating "${card.title}".`, targetState: "refine" },
        ];
  };

  const liveEnabled = await isServerLiveConfigured();
  if (!liveEnabled) {
    return localFallback();
  }

  try {
    const sys = `You are a reactive UI affordance generator.
Given a user-edited workspace card, return ONLY valid JSON with 2 short, highly specific next-step action buttons tailored to the card's UPDATED content:
{ "actions": [ { "label": "emoji + 3-6 chars", "prompt": "specific follow-up prompt referencing the updated content", "targetState": "diverge|converge|refine" } ] }
Write in ${isZh ? "Simplified Chinese" : "English"}.`;

    const llmRes = await callBackendLlm({
      systemPrompt: sys,
      userPrompt: `Task Goal: ${taskGoal || ""}\nFacet: ${facetLabel}\nUpdated Card Title: ${card.title}\nUpdated Card Body: ${card.body}\nAttributes: ${attrText || "(none)"}`,
      sessionId,
      meta: { inputSource: "reactive_card_refresh", userInput: card.title, hasImage: false },
    });
    const parsed = extractJsonObject(llmRes.extractedText);
    if (Array.isArray(parsed.actions) && parsed.actions.length > 0) {
      return parsed.actions.slice(0, 2);
    }
  } catch {
    // fall through
  }
  return localFallback();
}

export async function syncProseToCard({ card, nextProse, facets, lang = "zh", sessionId = null }) {
  const isZh = lang === "zh";
  const facetLabel = (facets || []).find((f) => f.id === (card.facetId || card.tag))?.label || card.facetId || "";
  const cleanProse = (nextProse || "").trim();

  const localFallback = () => {
    const firstSentence = cleanProse.split(/[。！？.!?\n]/).filter(Boolean)[0] || cleanProse;
    const summary = firstSentence.length > 60 ? firstSentence.slice(0, 60) + "…" : firstSentence;
    const existingAttrs = Array.isArray(card.attributes) && card.attributes.length > 0 ? [...card.attributes] : [];
    const syncKey = isZh ? "文档要点" : "Doc Keypoint";
    const found = existingAttrs.find((a) => a.key === syncKey);
    if (found) found.value = summary;
    else existingAttrs.unshift({ key: syncKey, value: summary });
    return {
      title: card.title,
      summary,
      attributes: existingAttrs.slice(0, 3),
    };
  };

  const liveEnabled = await isServerLiveConfigured();
  if (!liveEnabled) return localFallback();

  try {
    const sys = `You synchronize a detailed Document prose paragraph back into a scannable, ultra-concise Card overview for the same entity.
CRITICAL STYLE RULE:
- "summary" MUST be ultra-crisp card shorthand (<= 25 Chinese chars or <= 15 English words) — NEVER formal prose paragraphs!
- Put concrete numbers, timings, and rules into 2-3 short key-value "attributes" (e.g. { "key": "总时长", "value": "120分钟" }, { "key": "时间分配", "value": "发散45/筛选55/收尾20" }).
Return ONLY valid JSON:
{
  "title": "short card title (<= 10 chars)",
  "summary": "ultra-concise 1-line card takeaway (NOT prose)",
  "attributes": [ { "key": "short key", "value": "short value" } ]
}
Write in ${isZh ? "Simplified Chinese" : "English"}.`;

    const llmRes = await callBackendLlm({
      systemPrompt: sys,
      userPrompt: `Facet: ${facetLabel}\nPrevious Card Title: ${card.title}\nPrevious Card Summary: ${card.body}\nUpdated Document Prose:\n"""${cleanProse}"""`,
      sessionId,
      meta: { inputSource: "sync_prose_to_card", userInput: cleanProse.slice(0, 200), hasImage: false },
    });
    const parsed = extractJsonObject(llmRes.extractedText);
    return {
      title: parsed.title || card.title,
      summary: parsed.summary || localFallback().summary,
      attributes: Array.isArray(parsed.attributes) && parsed.attributes.length > 0 ? parsed.attributes : localFallback().attributes,
    };
  } catch {
    return localFallback();
  }
}

export async function syncCardToProse({ card, lockedCommitments = [], lang = "zh", sessionId = null }) {
  const isZh = lang === "zh";
  const attrText = (card.attributes || []).map((a) => `${a.key}：${a.value}`).join("；");

  const localFallback = () => {
    return isZh
      ? `${card.title}：${card.body}${attrText ? `\n关键要素：${attrText}。` : ""}`
      : `${card.title}: ${card.body}${attrText ? `\nKey details: ${attrText}.` : ""}`;
  };

  const liveEnabled = await isServerLiveConfigured();
  if (!liveEnabled) return localFallback();

  try {
    const sys = `You expand or update the detailed Document prose layer from a compact Card entity.
Respect these Locked Consensus Guardrails strictly:
${lockedCommitments.length ? lockedCommitments.map((c, i) => `${i + 1}. ${c}`).join("\n") : "(None)"}
Return ONLY valid JSON: { "prose": "2-4 crisp, natural sentences of structured document prose incorporating all card facts and attributes" }.
Write in ${isZh ? "Simplified Chinese" : "English"}.`;

    const llmRes = await callBackendLlm({
      systemPrompt: sys,
      userPrompt: `Card Title: ${card.title}\nCard Summary: ${card.body}\nAttributes: ${attrText || "(none)"}\nPrevious Prose (if any):\n"""${card.prose || ""}"""`,
      sessionId,
      meta: { inputSource: "sync_card_to_prose", userInput: card.title, hasImage: false },
    });
    const parsed = extractJsonObject(llmRes.extractedText);
    return parsed.prose || localFallback();
  } catch {
    return localFallback();
  }
}

export async function processUserTurn({
  store,
  promptText,
  imageAttachment,
  forceSideTrip = false,
  traceId = null,
  sessionId = null,
  meta = null,
}) {
  const ws = store.workspace;
  const lang = store.lang || "en";
  const lockedCommitments = ws.commitments.filter((c) => c.locked).map((c) => c.text);

  const liveEnabled = await isServerLiveConfigured();
  if (!liveEnabled) {
    const started = performance.now();
    const simResult = await runLocalSimulation({
      ws,
      lang,
      promptText,
      imageAttachment,
      lockedCommitments,
      forceSideTrip,
    });
    return {
      ...simResult,
      _trace: {
        traceId,
        mode: "simulation",
        model: "local-simulation",
        durationMs: Math.round(performance.now() - started),
        extractedText: JSON.stringify(simResult, null, 2),
      },
    };
  }

  const sectionIds = ws.prdSections.map((s) => `${s.id} (${s.title})`).join(", ");
  const facetList = (ws.facets || []).map((f) => `${f.id} (${f.label})`).join(", ");
  const defaultFacetId = ws.facets?.[0]?.id || "pain";
  const defaultSecId = ws.focusedSectionId || ws.prdSections[0]?.id || "sec-1";
  const langDirective =
    lang === "zh"
      ? "Write all human-readable JSON values (reason, titles, bodies, answers, takeaways, options, diffs, commitments, suggestedActions) in concise, natural Simplified Chinese (unless the user explicitly wrote in English and asked for English output)."
      : "Write all human-readable JSON values (reason, titles, bodies, answers, takeaways, options, diffs, commitments, suggestedActions) in concise, natural English (unless the user explicitly wrote in Chinese and asked for Chinese output).";

  // Unified single-pass inference + grounded workspace generation (`OPENAI_MODEL` in .env)
  const unifiedSys = `You are the Cognitive-State & Task-Content Adaptive Engine for a directly-manipulable workspace ("${ws.taskTitle}").
Task Goal: ${ws.taskGoal || ws.taskTitle}
Task Semantic Dimensions (facets): ${facetList || "pain (痛点), scenario (场景), interaction (交互机制), tech (技术方案), scope (范围与原则)"}
${langDirective}

1) Infer the user's current cognitive state ("diverge" | "converge" | "refine"):
- "diverge": brainstorming ideas, describing pain points/scenarios, asking exploratory/technical questions (answer directly in assistantReply; optionally propose a structured card).
- "converge": asking to compare options, weigh pros/cons, or make a product/architecture decision ("对比", "权衡", "选哪个", "trade-off", "vs").
- "refine": drafting, editing, rewriting, shortening, or polishing a document section or summarizing everything into prose ("润色", "改写", "精简", "起草", "整理成文档", "rewrite", "polish").

2) CRITICAL RULE — LOCKED COMMITMENTS (COMMON GROUND):
${lockedCommitments.length ? lockedCommitments.map((c, i) => `${i + 1}. ${c}`).join("\n") : "(None locked yet)"}
You MUST NEVER contradict or silently overwrite any Locked Commitment above.
Long-term user preferences: ${store.longTermMemory.length ? store.longTermMemory.join("; ") : "(None)"}

3) CRITICAL RULE — COLLEAGUE REPLY + REVIEWABLE PROPOSALS:
- ALWAYS include "assistantReply": 2-4 crisp, natural sentences speaking directly to the user like a thoughtful colleague (explaining your ideas, trade-offs, or answers BEFORE they decide what to add to the workspace).
- For every item in "ideaCards":
  * NEVER tag with input modality ("voice"/"text"). Assign "facetId" from existing facets above (default "${defaultFacetId}"), OR if the conversation introduces a genuinely new dimension not yet in facets, invent a short slug "facetId" AND provide "facetLabel" (2-5 chars) so the data model evolves!
  * NEVER echo the user's raw sentence verbatim! Distill a crisp "title", a 1-2 sentence "body", AND 2-3 typed "attributes": [{ "key": "...", "value": "..." }] (e.g., for a pain point: 诱因/后果/人群; for a solution mechanism: 核心机制/解决痛点/代价).
  * Include 1-2 context-specific "suggestedActions" tailored to this card.

4) Existing document sections: ${sectionIds || "(No sections yet — you may use sectionId 'sec-1' and provide a sectionTitle)"}

5) Return ONLY valid JSON with this exact schema:
{
  "inferredState": "diverge|sidetrip|converge|refine|overview",
  "reason": "1 concise sentence explaining the cognitive signal",
  "assistantReply": "2-4 natural colleague-style sentences directly answering the user and summarizing the proposed items below",
  "newCommitment": "string or null if user explicitly stated a firm decision",
  "ideaCards": [
    {
      "facetId": "${defaultFacetId}",
      "facetLabel": "optional label ONLY if introducing a brand-new dimension",
      "title": "crisp semantic title",
      "body": "concise distilled summary (NOT verbatim echo)",
      "attributes": [
        { "key": "structured field name", "value": "concise value" }
      ],
      "suggestedActions": [
        { "label": "short contextual action", "prompt": "focused follow-up prompt when clicked", "targetState": "diverge|sidetrip|converge" }
      ]
    }
  ],
  "sideTripReply": { "anchorTitle": "...", "answer": "...", "takeaway": "1-sentence takeaway to bring back" } | null,
  "newIssueWithOptions": {
    "question": "...",
    "options": [
      { "title": "...", "summary": "...", "pros": ["..."], "cons": ["..."], "commitmentText": "...", "targetSectionId": "${defaultSecId}" }
    ]
  } | null,
  "refineDiff": {
    "sectionId": "${defaultSecId}",
    "sectionTitle": "optional title if creating a new section",
    "before": "exact target substring or current section text (or empty string if drafting new)",
    "after": "revised/drafted prose strictly respecting Locked Commitments",
    "rationale": "how this edit satisfies user intent while preserving Locked Commitments"
  } | null
}`;

  const contextDigest = JSON.stringify({
    currentView: ws.cognitiveState,
    uiLanguage: lang,
    hasSelectedExcerpt: Boolean(ws.selectedExcerpt),
    focusedSection: ws.focusedSectionId,
    sectionsCount: ws.prdSections.length,
    hasAttachedImage: Boolean(imageAttachment),
    openIssuesCount: ws.openIssues.length,
  });

  const currentSec = ws.prdSections.find((s) => s.id === ws.focusedSectionId) || ws.prdSections[0] || null;
  const secContext = currentSec
    ? `Current focused section (${currentSec.id} - ${currentSec.title}):\n"""${currentSec.content}"""`
    : "Current focused section: (None yet — workspace is blank)";

  const defaultImagePrompt =
    lang === "zh"
      ? "请从这张草图中提取结构化的想法卡片和待决问题。"
      : "Extract structured idea cards and open questions from this sketch.";

  const sideTripDirective = forceSideTrip
    ? "\nIMPORTANT: The user typed directly inside the isolated Side-trip drawer. You MUST set inferredState to \"sidetrip\" and return a helpful, concrete sideTripReply ({ anchorTitle, answer, takeaway }). Do NOT return refineDiff or switch away from sidetrip."
    : "";

  const recentChat = (ws.conversation || [])
    .slice(-6)
    .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.text}`)
    .join("\n");
  const existingCardsDigest = (ws.ideaCards || [])
    .slice(-10)
    .map((c) => `- [${c.facetId || c.tag}] ${c.title}: ${c.body}`)
    .join("\n");

  const started = performance.now();
  const llmRes = await callBackendLlm({
    systemPrompt: unifiedSys + sideTripDirective,
    userPrompt: `Workspace context: ${contextDigest}\nExisting workspace cards:\n${existingCardsDigest || "(None yet)"}\nRecent conversation:\n${recentChat || "(First turn)"}\n${secContext}\nSelected excerpt: """${ws.selectedExcerpt || ""}"""\nUser input: ${promptText || defaultImagePrompt}`,
    imageDataUrl: imageAttachment?.dataUrl || null,
    traceId,
    sessionId,
    meta,
  });

  const parsed = extractJsonObject(llmRes.extractedText);
  let normalizedInferred = parsed.inferredState || ws.cognitiveState;
  if (normalizedInferred === "sidetrip") normalizedInferred = "diverge";
  if (normalizedInferred === "overview") normalizedInferred = "refine";
  return {
    inferredState: normalizedInferred,
    reason: parsed.reason || (lang === "zh" ? "已根据你的输入分析当前认知状态。" : "Inferred cognitive state from user input."),
    assistantReply:
      parsed.assistantReply ||
      parsed.sideTripReply?.answer ||
      parsed.reason ||
      (lang === "zh" ? "我整理了以下建议，你可以勾选合适的加入右侧工作区。" : "Here are a few proposals you can review and add to the workspace."),
    newCommitment: parsed.newCommitment || null,
    ideaCards: parsed.ideaCards || [],
    sideTripReply: null,
    newIssueWithOptions: parsed.newIssueWithOptions || null,
    refineDiff: parsed.refineDiff || null,
    _trace: {
      traceId: llmRes.traceId,
      mode: "live",
      durationMs: Math.round(performance.now() - started),
      extractedText: llmRes.extractedText,
    },
  };
}

async function runLocalSimulation({ ws, lang, promptText, imageAttachment, lockedCommitments, forceSideTrip = false }) {
  await new Promise((r) => setTimeout(r, 380));
  const text = (promptText || "").trim();
  const lower = text.toLowerCase();
  const hasCjk = /[\u4e00-\u9fff]/.test(text);
  const isZh = lang === "zh" || hasCjk;

  if (imageAttachment) {
    return {
      inferredState: "diverge",
      reason: isZh
        ? "检测到草图上传 — 提取为原子想法卡片与待决问题，避免过早强行写成文档。"
        : "Sketch attached — extracting atomic idea cards & open questions instead of premature prose.",
      newCommitment: null,
      ideaCards: isZh
        ? [
            {
              tag: "sketch",
              title: "草图提取：双层弹性任务流",
              body: "从图像提取：将固定外部会议锚点与「上午高专注锚点」及「下午低精力任务池」分开组织。",
            },
            {
              tag: "question",
              title: "草图便签：同步范围待定",
              body: "MVP 阶段是只读本地系统日历 / ICS 订阅，还是接入完整的双向云端日历 OAuth？",
            },
          ]
        : [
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

  const isRefineIntent =
    Boolean(ws.selectedExcerpt) ||
    /\b(rewrite|tighten|shorten|concise|polish|rephrase|tone|edit|make this|draft)\b/i.test(lower) ||
    /(重写|润色|精简|缩短|改写|优化|修改|起草|写成文档|整理成文)/.test(text);

  if (isRefineIntent) {
    const sec = ws.prdSections.find((s) => s.id === ws.focusedSectionId) || ws.prdSections[0] || null;
    const targetBefore = ws.selectedExcerpt || sec?.content || "";
    const guardSummary = lockedCommitments.length
      ? isZh
        ? `已对照 ${lockedCommitments.length} 条已锁定决策进行护栏校验，未违背任何核心约束。`
        : `Checked against ${lockedCommitments.length} locked commitment(s) — preserved all core constraints.`
      : isZh
        ? "已严格限定在当前选区/章节内修改，不影响其他部分。"
        : "Scoped strictly to selected passage without altering other sections.";

    let revised;
    if (isZh) {
      revised = targetBefore
        ? `${targetBefore}\n（已按指令精炼优化，表述更具体清晰，并保持与已锁定决策一致。）`
        : `基于指令「${text || "起草章节"}」生成的初稿：明确核心目标、关键约束与可执行机制，避免空泛表述。`;
    } else {
      revised = targetBefore
        ? `${targetBefore}\n(Refined for clarity and concreteness while preserving all locked commitments.)`
        : `Draft based on "${text || "Draft section"}": defines concrete user value, core mechanics, and explicit constraints without vague buzzwords.`;
    }

    return {
      inferredState: "refine",
      reason: isZh
        ? ws.selectedExcerpt
          ? "检测到划选文本与修改指令 — 仅针对选中片段生成局部改写 Diff。"
          : "检测到文档起草/润色意图 — 在当前章节生成内联修改建议。"
        : ws.selectedExcerpt
          ? "Selection + edit instruction detected — scoping revision to highlighted passage."
          : "Prose refinement intent detected — proposing inline diff on focused section.",
      newCommitment: null,
      ideaCards: [],
      sideTripReply: null,
      newIssueWithOptions: null,
      refineDiff: {
        sectionId: sec?.id || "sec-1",
        sectionTitle: sec?.title || (isZh ? "1. 核心方案草稿" : "1. Core Draft"),
        before: targetBefore || (isZh ? "（空白章节）" : "(Empty section)"),
        after: revised,
        rationale: `${guardSummary} (${isZh ? "指令" : "Instruction"}: "${text || (isZh ? "润色文字" : "Tighten prose")}")`,
      },
    };
  }

  const isSideTripIntent =
    forceSideTrip ||
    ws.cognitiveState === "sidetrip" ||
    /[?？]$|^(what|how|why|difference|compare caldav|oauth|sqlite|tauri|ics)\b/i.test(lower) ||
    /(什么是|怎么实现|为什么|有什么区别|原理是什么|介绍一下|科普一下|查资料)/.test(text);

  if (isSideTripIntent) {
    return {
      inferredState: "sidetrip",
      reason: isZh
        ? "检测到概念/技术类追问 — 在隔离的「分支探索」中回答，避免污染主文档上下文。"
        : "Detected a conceptual/technical inquiry — isolating in Side-trip to prevent main-context pollution.",
      newCommitment: null,
      ideaCards: [],
      sideTripReply: isZh
        ? {
            anchorTitle: ws.cognitiveState === "sidetrip" ? "延伸追问" : "技术 / 概念核查",
            answer: `关于「${text}」：当前处于本地离线模拟模式。在独立产品 MVP 中，优先采用客户端本地能力（如本地 SQLite、系统原生 API 或只读订阅）通常能省去服务器运维与第三方安全审计成本，快速验证核心交互价值。接入 .env 中的真实 AI API 后，这里会给出针对你具体问题的实时深度解答。`,
            takeaway: `针对「${text.slice(0, 28)}」的结论：MVP 优先轻量级本地实现，先验证核心体验再考虑重型后端。`,
          }
        : {
            anchorTitle: ws.cognitiveState === "sidetrip" ? "Follow-up Inquiry" : "Technical Concept Check",
            answer: `For "${text}": Running in local offline simulation mode. For an indie MVP, client-side approaches (local SQLite, OS APIs, or read-only feeds) avoid backend ops and security audit overhead while validating core UX quickly. Configure OPENAI_API_KEY in .env for live tailored answers.`,
            takeaway: `Takeaway for "${text.slice(0, 36)}": prefer lightweight local-first MVP approach before adding heavy backend infrastructure.`,
          },
      newIssueWithOptions: null,
      refineDiff: null,
    };
  }

  const isConvergeIntent =
    /\b(decide|options|versus|vs\.?|trade-?off|choose|which approach|compare)\b/i.test(lower) ||
    /(对比|权衡|方案|选哪个|决定|比较|取舍|二选一)/.test(text);

  if (isConvergeIntent) {
    const defaultSecId = ws.prdSections[0]?.id || "sec-1";
    return {
      inferredState: "converge",
      reason: isZh
        ? "检测到方案权衡意图 — 生成并排候选方案以便对比并锁定决策。"
        : "Detected trade-off framing — structuring candidate options for side-by-side commitment.",
      newCommitment: null,
      ideaCards: [],
      sideTripReply: null,
      newIssueWithOptions: isZh
        ? {
            question: text,
            options: [
              {
                title: "方案 A：轻量本地优先 MVP",
                summary: "将核心逻辑放在客户端，用户掌控度高，零后台常驻服务成本。",
                pros: ["2 周内可上线验证", "行为可预测、零服务器运维成本"],
                cons: ["初期多端同步需要手动导出或后续迭代"],
                commitmentText: `针对「${text}」采用轻量本地优先方案。`,
                targetSectionId: defaultSecId,
              },
              {
                title: "方案 B：全功能云端托管同步",
                summary: "从第一天就引入账号体系与云端后台实时同步。",
                pros: ["多设备无缝实时同步"],
                cons: ["核心体验尚未验证前就引入鉴权、计费与服务器维护负担"],
                commitmentText: `针对「${text}」从第一天起引入云端托管同步方案。`,
                targetSectionId: defaultSecId,
              },
            ],
          }
        : {
            question: text,
            options: [
              {
                title: "Lightweight Local-First MVP Approach",
                summary: "Keep logic client-side with explicit user control and zero background cloud jobs.",
                pros: ["Ships in <2 weeks", "Predictable behavior, zero server cost"],
                cons: ["Manual export/sync across devices initially"],
                commitmentText: `Adopt lightweight local-first approach for: ${text}`,
                targetSectionId: defaultSecId,
              },
              {
                title: "Managed Cloud Sync Service",
                summary: "Add hosted account system and background cloud synchronization from day one.",
                pros: ["Seamless multi-device access"],
                cons: ["Adds auth, billing, and server maintenance before validating core UX"],
                commitmentText: `Include managed cloud sync from day one for: ${text}`,
                targetSectionId: defaultSecId,
              },
            ],
          },
      refineDiff: null,
    };
  }

  const isOverviewIntent =
    /\b(overview|missing|contradict|whole prd|summary|check all|audit)\b/i.test(lower) ||
    /(总览|全局|检查遗漏|一致性|总结一下|缺什么|整体看看|审计)/.test(text);

  if (isOverviewIntent) {
    return {
      inferredState: "overview",
      reason: isZh
        ? "用户希望纵览整体文档完整度与决策一致性。"
        : "User asked to inspect overall document completeness and commitment alignment.",
      newCommitment: null,
      ideaCards: [],
      sideTripReply: null,
      newIssueWithOptions: null,
      refineDiff: null,
    };
  }

  const shortTitle = isZh
    ? text.length > 14
      ? `${text.slice(0, 14)}…`
      : text || "新记录的想法"
    : (() => {
        const w = text.split(/\s+/).slice(0, 6).join(" ");
        return w.length > 3 ? `${w}…` : "Captured Idea";
      })();

  const isFirmDecision =
    /\bmust never\b|\balways\b|\bstrictly\b/i.test(lower) || /(绝不|必须|一定不能|严格|确定采用)/.test(text);

  const facets = ws.facets || [];
  let inferredFacetId = facets[0]?.id || "pain";
  if (/(痛点|崩|全乱|弃坑|焦虑|麻烦|失效|痛苦|bug|frustrat|pain|abandon|break)/i.test(text)) {
    inferredFacetId = facets.find((f) => /pain|痛点|问题|rq/i.test(f.id + f.label))?.id || inferredFacetId;
  } else if (/(技术|架构|接口|数据库|同步|api|oauth|sqlite|ics|tech|arch)/i.test(text)) {
    inferredFacetId = facets.find((f) => /tech|技术|架构|method|指标/i.test(f.id + f.label))?.id || inferredFacetId;
  } else if (/(交互|按钮|界面|拖动|滑动|流程|体验|ui|ux|interaction|flow)/i.test(text)) {
    inferredFacetId = facets.find((f) => /interaction|交互|体验|design/i.test(f.id + f.label))?.id || inferredFacetId;
  } else if (/(场景|用户|上午|下午|开会|创作者|开发者|scenario|user|context)/i.test(text)) {
    inferredFacetId = facets.find((f) => /scenario|场景|受众|audience/i.test(f.id + f.label))?.id || inferredFacetId;
  }

  const facetLabel = facets.find((f) => f.id === inferredFacetId)?.label || inferredFacetId;
  const isAskingSolution = /(有什么办法|怎么解决|如何解决|解法|方案建议|how to solve|solution)/i.test(text);
  if (isAskingSolution) {
    const mechFacet = facets.find((f) => /interaction|交互|机制|调整|flow|流程/i.test(f.id + f.label))?.id || inferredFacetId;
    const scopeFacet = facets.find((f) => /scope|范围|原则|flow|流程/i.test(f.id + f.label))?.id || facets[facets.length - 1]?.id || inferredFacetId;
    return {
      inferredState: "diverge",
      reason: isZh ? "用户在寻求解法方向，提出 2 个可复核候选思路。" : "User asked for solutions — proposing 2 reviewable directions.",
      assistantReply: isZh
        ? "针对前面提到的痛点，我觉得可以从两个方向入手：1）在调整机制上取消刚性时间块，改用「固定锚点 + 弹性任务池」；2）在功能流程上增加「无负罪感日终清零」，避免未完成任务滚雪球。下面我整理成 2 张候选卡，觉得合适的点「+ 加入工作区」即可。"
        : "I see two practical directions: (1) replace rigid time-blocks with Hard Pins + Elastic Energy Pools, and (2) add a guilt-free end-of-day rollover. Review the 2 candidate cards below and add whichever fits.",
      newCommitment: null,
      ideaCards: isZh
        ? [
            {
              facetId: mechFacet,
              title: "固定锚点 + 弹性精力池",
              body: "外部会议保持不可移动的硬锚点，个人任务放入弹性池，围绕锚点自动顺延，避免牵一发动全身。",
              attributes: [
                { key: "核心机制", value: "硬锚点 + 弹性池" },
                { key: "解决痛点", value: "单任务超时导致全天坍塌" },
              ],
            },
            {
              facetId: scopeFacet,
              title: "无负罪感日终清零",
              body: "傍晚一键把未完成任务归入明日备选池，不显示刺眼红色逾期徽章，降低弃坑率。",
              attributes: [
                { key: "触发时机", value: "每日结束复盘" },
                { key: "预期效果", value: "消除逾期焦虑与次日弃坑" },
              ],
            },
          ]
        : [
            {
              facetId: mechFacet,
              title: "Hard Pins + Elastic Energy Pools",
              body: "Keep external meetings immovable while maker tasks float in morning/afternoon pools.",
              attributes: [
                { key: "Mechanism", value: "Pins + Elastic Pools" },
                { key: "Addresses", value: "Domino rescheduling collapse" },
              ],
            },
            {
              facetId: scopeFacet,
              title: "Guilt-Free End-of-Day Rollover",
              body: "One-click rollover of unfinished tasks to tomorrow's triage without red overdue badges.",
              attributes: [
                { key: "Trigger", value: "End-of-day closeout" },
                { key: "Effect", value: "Prevents planner abandonment" },
              ],
            },
          ],
      sideTripReply: null,
      newIssueWithOptions: null,
      refineDiff: null,
    };
  }

  return {
    inferredState: "diverge",
    reason: isZh
      ? `识别到「${facetLabel}」维度的发散内容 — 已整理为待复核卡片。`
      : `Classified into "${facetLabel}" dimension — staged for review.`,
    assistantReply: isZh
      ? `我理解你提到了一个「${facetLabel}」方面的关键点。我先帮你提炼成下面这张结构化卡片，你看是否准确，确认后可以点「+ 加入工作区」；也可以继续追问解法。`
      : `Got it — that looks like a key "${facetLabel}" point. I distilled it into a structured card below for you to review and add to the workspace.`,
    newCommitment: isFirmDecision ? text : null,
    ideaCards: [
      {
        facetId: inferredFacetId,
        tag: inferredFacetId,
        title: shortTitle,
        body: text,
        attributes: isZh
          ? [
              { key: "所属维度", value: facetLabel },
              { key: "核心信号", value: shortTitle },
            ]
          : [
              { key: "Dimension", value: facetLabel },
              { key: "Key Signal", value: shortTitle },
            ],
      },
    ],
    sideTripReply: null,
    newIssueWithOptions: null,
    refineDiff: null,
  };
}
