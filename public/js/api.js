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

async function callBackendLlm({ systemPrompt, userPrompt, imageDataUrl = null }) {
  const cleanImage = await rasterizeIfSvg(imageDataUrl);

  async function sendOnce(includeReasoning) {
    const res = await fetch("/api/llm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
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
    return extractTextFromResponseData(json.data);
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

export async function processUserTurn({ store, promptText, imageAttachment }) {
  const ws = store.workspace;
  const lang = store.lang || "en";
  const lockedCommitments = ws.commitments.filter((c) => c.locked).map((c) => c.text);

  const liveEnabled = await isServerLiveConfigured();
  if (!liveEnabled) {
    return runLocalSimulation({ ws, lang, promptText, imageAttachment, lockedCommitments });
  }

  const sectionIds = ws.prdSections.map((s) => `${s.id} (${s.title})`).join(", ");
  const defaultSecId = ws.focusedSectionId || ws.prdSections[0]?.id || "sec-1";
  const langDirective =
    lang === "zh"
      ? "Write all human-readable JSON values (reason, titles, bodies, answers, takeaways, options, diffs, commitments) in concise, natural Simplified Chinese (unless the user explicitly wrote in English and asked for English output)."
      : "Write all human-readable JSON values (reason, titles, bodies, answers, takeaways, options, diffs, commitments) in concise, natural English (unless the user explicitly wrote in Chinese and asked for Chinese output).";

  // Unified single-pass inference + grounded workspace generation (`OPENAI_MODEL` in .env)
  const unifiedSys = `You are the Cognitive-State & Shared-Ground Engine for an adaptive workspace ("${ws.taskTitle}").
${langDirective}

1) Infer the user's current cognitive state ("diverge" | "sidetrip" | "converge" | "refine" | "overview"):
- "diverge": brainstorming new features/ideas, rambling thoughts, uploading sketches.
- "sidetrip": asking a factual/technical/domain clarification question ("what is...", "difference between...", "how does X work?", "什么是...", "怎么实现...") that shouldn't pollute main document drafting.
- "converge": asking to compare options, weigh pros/cons, or make a product/architecture decision ("对比", "权衡", "选哪个", "trade-off", "vs").
- "refine": drafting, editing, rewriting, shortening, or polishing a specific document section or selected excerpt ("润色", "改写", "精简", "起草", "rewrite", "polish").
- "overview": asking to check overall completeness, consistency, or missing pieces across the whole document ("总览", "检查遗漏", "总结", "overview", "audit").

2) CRITICAL RULE — LOCKED COMMITMENTS (COMMON GROUND):
${lockedCommitments.length ? lockedCommitments.map((c, i) => `${i + 1}. ${c}`).join("\n") : "(None locked yet)"}
You MUST NEVER contradict or silently overwrite any Locked Commitment above.
Long-term user preferences: ${store.longTermMemory.length ? store.longTermMemory.join("; ") : "(None)"}

3) Existing document sections: ${sectionIds || "(No sections yet — you may use sectionId 'sec-1' and provide a sectionTitle)"}

4) Return ONLY valid JSON with this exact schema (populate ONLY the field matching inferredState; leave irrelevant fields empty/null):
{
  "inferredState": "diverge|sidetrip|converge|refine|overview",
  "reason": "1 concise sentence explaining the behavioral signal",
  "newCommitment": "string or null if user explicitly stated a firm decision",
  "ideaCards": [ { "tag": "voice|sketch|question", "title": "...", "body": "..." } ],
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

  const raw = await callBackendLlm({
    systemPrompt: unifiedSys,
    userPrompt: `Workspace context: ${contextDigest}\n${secContext}\nSelected excerpt: """${ws.selectedExcerpt || ""}"""\nUser input: ${promptText || defaultImagePrompt}`,
    imageDataUrl: imageAttachment?.dataUrl || null,
  });

  const parsed = extractJsonObject(raw);
  return {
    inferredState: parsed.inferredState || ws.cognitiveState,
    reason: parsed.reason || (lang === "zh" ? "已根据你的输入更新工作区。" : "Updated from user input."),
    newCommitment: parsed.newCommitment || null,
    ideaCards: parsed.ideaCards || [],
    sideTripReply: parsed.sideTripReply || null,
    newIssueWithOptions: parsed.newIssueWithOptions || null,
    refineDiff: parsed.refineDiff || null,
  };
}

async function runLocalSimulation({ ws, lang, promptText, imageAttachment, lockedCommitments }) {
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

  return {
    inferredState: "diverge",
    reason: isZh
      ? "捕捉到自由发散的想法 — 作为原子卡片添加到「发散」画布，不强制结构化。"
      : "Spontaneous thought captured — adding atomic card to Diverge wall without forcing structure.",
    newCommitment: isFirmDecision ? text : null,
    ideaCards: [
      {
        tag: "voice",
        title: shortTitle,
        body: text,
      },
    ],
    sideTripReply: null,
    newIssueWithOptions: null,
    refineDiff: null,
  };
}
