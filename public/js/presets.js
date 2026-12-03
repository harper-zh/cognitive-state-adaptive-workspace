/**
 * Bilingual preset checkpoints and completely blank workspace factory
 * for Tempo (RQ2 Prototype).
 */

import { getDict } from "./i18n.js";

export const COGNITIVE_STATE_IDS = ["diverge", "converge", "refine"];

export const DEFAULT_LONG_TERM_MEMORY_BY_LANG = {
  en: [
    "Indie solo developer: prioritize architectures maintainable by 1 person (<$20/mo infra).",
    "Writing preference: crisp, concrete PRD prose; avoid vague marketing buzzwords.",
    "Default stack familiarity: TypeScript, React/Tauri, local SQLite.",
  ],
  zh: [
    "独立开发者：优先选择 1 人可维护、低运维成本的架构（月服务器成本 < ¥150）。",
    "写作风格偏好：PRD 表述简洁具体，避免空泛的营销词汇。",
    "常用技术栈：TypeScript、React/Tauri、本地 SQLite。",
  ],
};

export function getDefaultMemory(lang = "en") {
  return [...(DEFAULT_LONG_TERM_MEMORY_BY_LANG[lang] || DEFAULT_LONG_TERM_MEMORY_BY_LANG.en)];
}

export const FACET_PALETTE = [
  "#e11d48", // rose (pain)
  "#d97706", // amber (scenario)
  "#2563eb", // blue (interaction)
  "#7c3aed", // violet (tech)
  "#059669", // emerald (scope)
  "#0891b2", // cyan
];

export function getDefaultFacets(lang = "en") {
  if (lang === "zh") {
    return [
      { id: "pain", label: "痛点", color: "#e11d48" },
      { id: "scenario", label: "场景", color: "#d97706" },
      { id: "interaction", label: "交互机制", color: "#2563eb" },
      { id: "tech", label: "技术方案", color: "#7c3aed" },
      { id: "scope", label: "范围与原则", color: "#059669" },
    ];
  }
  return [
    { id: "pain", label: "Pain Point", color: "#e11d48" },
    { id: "scenario", label: "Scenario", color: "#d97706" },
    { id: "interaction", label: "Interaction", color: "#2563eb" },
    { id: "tech", label: "Tech & Arch", color: "#7c3aed" },
    { id: "scope", label: "Scope & Guardrails", color: "#059669" },
  ];
}

export function getContextualActionsForFacet(facetId, lang = "en", cardTitle = "") {
  const isZh = lang === "zh";
  const topic = cardTitle ? `「${cardTitle}」` : isZh ? "这条内容" : "this item";
  if (facetId === "pain" || /痛点|问题|pain|problem/i.test(facetId)) {
    return isZh
      ? [
          { label: "💡 发散解法", prompt: `针对痛点${topic}，发散 2 个具体的产品或交互解法方向。`, targetState: "diverge" },
          { label: "🎯 补全场景", prompt: `围绕痛点${topic}，补全典型用户的具体触发场景和上下游行为。`, targetState: "diverge" },
        ]
      : [
          { label: "💡 Brainstorm Solutions", prompt: `Brainstorm 2 concrete solution ideas addressing the pain point "${cardTitle}".`, targetState: "diverge" },
          { label: "🎯 Expand Scenario", prompt: `Flesh out the concrete user scenario around "${cardTitle}".`, targetState: "diverge" },
        ];
  }
  if (facetId === "tech" || /技术|架构|tech|arch|question/i.test(facetId)) {
    return isZh
      ? [
          { label: "↳ 分支查细节", prompt: `关于${topic}，具体实现机制、限制条件和成本是什么？`, targetState: "sidetrip" },
          { label: "⚖ 对比方案", prompt: `针对${topic}，对比 2 种可行技术方案的利弊以便决策。`, targetState: "converge" },
        ]
      : [
          { label: "↳ Side-trip Research", prompt: `Explain the technical trade-offs and constraints of "${cardTitle}".`, targetState: "sidetrip" },
          { label: "⚖ Compare Options", prompt: `Compare 2 concrete technical options for "${cardTitle}".`, targetState: "converge" },
        ];
  }
  if (facetId === "interaction" || /交互|设计|功能|interaction|design|feature/i.test(facetId)) {
    return isZh
      ? [
          { label: "📌 细化交互流程", prompt: `针对${topic}，拆解具体的交互步骤或边界情况。`, targetState: "diverge" },
          { label: "✓ 锁定为决策", action: "promote-card-commitment" },
        ]
      : [
          { label: "📌 Detail Flow", prompt: `Break down the concrete interaction flow and edge cases for "${cardTitle}".`, targetState: "diverge" },
          { label: "✓ Pin Commitment", action: "promote-card-commitment" },
        ];
  }
  return isZh
    ? [
        { label: "💡 延伸细化", prompt: `围绕${topic}进一步展开关键细节或衍生想法。`, targetState: "diverge" },
        { label: "↳ 分支追问", action: "branch-from-card" },
      ]
    : [
        { label: "💡 Elaborate", prompt: `Elaborate on key details and implications of "${cardTitle}".`, targetState: "diverge" },
        { label: "↳ Side-trip Q&A", action: "branch-from-card" },
      ];
}

/**
 * Truly empty workspace for starting any new project/topic from scratch.
 */
export function createBlankWorkspace(lang = "en") {
  const t = getDict(lang);
  return {
    workspaceId: "ws-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6),
    presetSourceId: "blank",
    needsGoalOnboarding: true,
    isDirty: false,
    taskTitle: t.blankWorkspaceTitle,
    taskGoal: "",
    facets: getDefaultFacets(lang),
    divergeLayout: "grouped", // "grouped" (A) | "grid" (B)
    activeFacetFilter: "all",
    cognitiveState: "diverge",
    inferredSignal: {
      state: "diverge",
      reason: t.blankWorkspaceSignal,
    },
    pendingProposal: null,
    viewLocked: false,
    initiativeMode: "propose", // "propose" | "auto" | "manual"
    transitionHistory: [],
    conversation: [],
    ideaCards: [],
    links: [],
    commitments: [],
    openIssues: [],
    activeIssueId: null,
    sideTrips: [],
    activeSideTripId: null,
    focusedSectionId: null,
    selectedExcerpt: "",
    pendingDiff: null,
    prdSections: [],
  };
}

function createDayweaveBase(lang = "en") {
  if (lang === "zh") {
    return {
      workspaceId: "ws-preset-dayweave-zh",
      presetSourceId: "step-1-diverge",
      needsGoalOnboarding: false,
      isDirty: false,
      taskTitle: "PRD：Dayweave — 自适应日程规划应用",
      taskGoal: "设计一款面向独立开发者与创作者的自适应日程规划 App，梳理完整 PRD。",
      facets: getDefaultFacets("zh"),
      divergeLayout: "grouped",
      activeFacetFilter: "all",
      cognitiveState: "diverge",
      inferredSignal: {
        state: "diverge",
        reason: "已记录语音想法与白板草图；保留为松散的原子卡片和待决问题，暂不强制生成文档正文。",
      },
      pendingProposal: null,
      viewLocked: false,
      initiativeMode: "propose",
      transitionHistory: [],
      ideaCards: [],
      links: [],
      commitments: [],
      openIssues: [
        {
          id: "issue-1",
          question: "外部日历会议与弹性个人任务应该如何共存？",
          options: [
            {
              id: "opt-1a",
              title: "双层弹性流（固定锚点 + 精力任务池）",
              summary: "将外部日历会议导入为不可移动的硬锚点；个人任务归入「上午高专注锚点」和「下午低精力池」，围绕会议自动重排。",
              pros: ["彻底消除牵一发动全身的日程坍塌", "贴合人体自然精力曲线"],
              cons: ["颗粒度不如 15 分钟时间盒精细"],
              commitmentText: "采用双层日程模型：不可移动的外部日历硬锚点 + 弹性精力任务池（1 个上午高专注锚点 + 下午低精力池），绝不使用僵化的 15 分钟时间槽。",
              targetSectionId: "sec-solution",
            },
            {
              id: "opt-1b",
              title: "经典时间轴 + AI 一键自动重排",
              summary: "保留传统 30 分钟时间块，但每当任务超时，用大模型按钮把当天剩余日程全部自动重排。",
              pros: ["用户对传统日历界面更熟悉"],
              cons: ["时间块频繁自动跳动让人焦虑，削弱掌控感"],
              commitmentText: "保留 30 分钟时间块，任务延期时提供一键 AI 自动重排。",
              targetSectionId: "sec-solution",
            },
          ],
        },
      ],
      activeIssueId: "issue-1",
      sideTrips: [],
      activeSideTripId: null,
      focusedSectionId: "sec-problem",
      selectedExcerpt: "",
      pendingDiff: null,
      prdSections: [
        {
          id: "sec-problem",
          title: "1. 问题背景与目标用户",
          status: "draft",
          content:
            "独立开发者和自由创作者的工作节奏高度不确定。传统日历时间块假设每项任务都能精准契合 30 分钟刻度：只要一个调试任务超时 20 分钟，后续所有时间块就会像多米诺骨牌一样坍塌，导致用户往往不到中午就彻底放弃使用日程工具。",
        },
        {
          id: "sec-solution",
          title: "2. 核心交互模型",
          status: "empty",
          content: "",
        },
        {
          id: "sec-arch",
          title: "3. 同步与数据架构",
          status: "empty",
          content: "",
        },
        {
          id: "sec-rollover",
          title: "4. 日终复盘与流转机制",
          status: "empty",
          content: "",
        },
      ],
    };
  }

  return {
    workspaceId: "ws-preset-dayweave-en",
    presetSourceId: "step-1-diverge",
    needsGoalOnboarding: false,
    isDirty: false,
    taskTitle: "PRD: Dayweave — Adaptive Day-Planning App",
    taskGoal: "Design an adaptive day-planning app for solo developers and creators, and draft its core PRD.",
    facets: getDefaultFacets("en"),
    divergeLayout: "grouped",
    activeFacetFilter: "all",
    cognitiveState: "diverge",
    inferredSignal: {
      state: "diverge",
      reason: "Captured voice thought + whiteboard sketch; extracting raw idea cards & open questions without forcing prose.",
    },
    pendingProposal: null,
    viewLocked: false,
    initiativeMode: "propose",
    transitionHistory: [],
    conversation: [],
    ideaCards: [],
    links: [],
    commitments: [],
    openIssues: [
      {
        id: "issue-1",
        question: "How should external calendar events coexist with flexible maker tasks?",
        options: [
          {
            id: "opt-1a",
            title: "Two-Layer Stream (Hard Pins + Elastic Pools)",
            summary: "Import calendar events as immovable pins; group maker tasks into Morning Focus & Afternoon Low-Energy pools that reflow around pins.",
            pros: ["Zero domino-effect rescheduling", "Matches natural energy curves"],
            cons: ["Less granular than 15-min timeboxes"],
            commitmentText: "Use a two-layer day model: immovable hard calendar pins + elastic energy pools (1 Morning Focus anchor + Afternoon low-energy pool), never rigid 15-minute slots.",
            targetSectionId: "sec-solution",
          },
          {
            id: "opt-1b",
            title: "AI Auto-Rescheduler on Classic Timeline",
            summary: "Keep 30-min timeline slots, but run an LLM button to reshuffle all remaining blocks whenever a task runs late.",
            pros: ["Familiar calendar UI"],
            cons: ["Moving blocks constantly feels jarring and erodes user agency"],
            commitmentText: "Keep 30-minute timeline slots with one-click AI auto-reshuffling when tasks slip.",
            targetSectionId: "sec-solution",
          },
        ],
      },
    ],
    activeIssueId: "issue-1",
    sideTrips: [],
    activeSideTripId: null,
    focusedSectionId: "sec-problem",
    selectedExcerpt: "",
    pendingDiff: null,
    prdSections: [
      {
        id: "sec-problem",
        title: "1. Problem & Target User",
        status: "draft",
        content:
          "Solo developers and independent makers have highly variable workdays. Traditional calendar time-blocking assumes predictable 30-minute intervals: when one debugging task overruns by 20 minutes, every downstream block cascades out of alignment, causing planner abandonment.",
      },
      {
        id: "sec-solution",
        title: "2. Core Interaction Model",
        status: "empty",
        content: "",
      },
      {
        id: "sec-arch",
        title: "3. Sync & Data Architecture",
        status: "empty",
        content: "",
      },
      {
        id: "sec-rollover",
        title: "4. End-of-Day Rollover Ritual",
        status: "empty",
        content: "",
      },
    ],
  };
}

/**
 * Returns the 5 guided checkpoints localized for `lang` ("en" | "zh").
 */
export function getScenarioCheckpoints(lang = "en") {
  const isZh = lang === "zh";

  const buildStep1 = () => {
    const base = createDayweaveBase(lang);
    base.presetSourceId = "step-1-diverge";
    base.cognitiveState = "diverge";

    if (isZh) {
      base.ideaCards = [
        {
          id: "card-1",
          tag: "voice",
          title: "日程多米诺坍塌痛点",
          body: "把朝九晚五排满时间块后，只要一个 Bug 多花了 30 分钟，后面所有安排全乱，创作者不到中午就弃坑了。",
          imageUrl: null,
        },
        {
          id: "card-2",
          tag: "sketch",
          title: "白板草图：弹性精力流",
          body: "从草图提取：把不可移动的外部会议（硬锚点）与「1 个上午高专注锚点」及「下午低精力任务池」分开展示。",
          imageUrl: "./assets/whiteboard_sketch.svg",
        },
        {
          id: "card-3",
          tag: "question",
          title: "日历同步方案权衡",
          body: "需要只读导入外部会议锚点，但不确定独立开发者 MVP 应该用本地系统日历 / ICS 订阅，还是上完整的 Google Calendar OAuth 后端。",
          imageUrl: null,
        },
        {
          id: "card-4",
          tag: "voice",
          title: "无负罪感日终清零",
          body: "绝不要把 14 个红色逾期徽章默默堆到第二天早上。把日终做成一个有意识的 60 秒轻复盘。",
          imageUrl: null,
        },
      ];
      base.openIssues.push({
        id: "issue-2",
        question: "独立开发者 MVP 的日历集成架构该怎么选？",
        options: [
          {
            id: "opt-2a",
            title: "本地优先 SQLite + 系统日历 / ICS 只读订阅",
            summary: "任务全部存在本地 SQLite；客户端直接读取系统日历或私有 ICS 链接，无需云服务器。",
            pros: ["零 OAuth 安全审计卡点", "¥0 后端成本、原生支持离线", "数据完全本地隐私"],
            cons: ["MVP 阶段仅支持只读外部日程（暂不能直接修改会议邀请）"],
            commitmentText: "架构采用本地优先 SQLite + 客户端只读读取系统日历/ICS，MVP 阶段不建云端 OAuth 后端。",
            targetSectionId: "sec-arch",
          },
          {
            id: "opt-2b",
            title: "云端后端 + Google/Outlook 双向 OAuth 同步",
            summary: "在服务器维护令牌与 Webhook，将任务双向同步为原生 Google Calendar 事件。",
            pros: ["任务可直接出现在手机端 Google 日历中"],
            cons: ["CASA 安全审计费用高，且单人运维负担重"],
            commitmentText: "搭建云端同步服务器并实现 Google Calendar 双向 OAuth 集成。",
            targetSectionId: "sec-arch",
          },
        ],
      });
      base.pendingProposal = {
        fromState: "diverge",
        toState: "sidetrip",
        reason: "卡片 #3 涉及不熟悉的技术权衡（本地 ICS vs Google OAuth 安全审计）。是否打开隔离的「分支探索」，避免技术问答打乱产品发散？",
        sideTripSeed: {
          anchorTitle: "卡片：日历同步方案权衡",
          question: "独立桌面应用申请 Google Calendar OAuth 审核具体需要什么？和本地读取系统日历/ICS 相比差距有多大？",
        },
      };
    } else {
      base.ideaCards = [
        {
          id: "card-1",
          tag: "voice",
          title: "Calendar Domino Collapse",
          body: "Rigid 9-to-5 blocks break the moment a single bug takes 30 extra minutes. Makers quit their todo app by noon.",
          imageUrl: null,
        },
        {
          id: "card-2",
          tag: "sketch",
          title: "Whiteboard: Elastic Energy Streams",
          body: "Extracted from sketch: separate immovable appointments (Hard Pins) from 1 Morning High-Focus Anchor and an Afternoon Low-Energy Pool.",
          imageUrl: "./assets/whiteboard_sketch.svg",
        },
        {
          id: "card-3",
          tag: "question",
          title: "Calendar Sync Trade-off",
          body: "Need read-only calendar pins, but unsure whether local CalDAV/ICS polling or full Google Calendar OAuth backend is realistic for a solo dev.",
          imageUrl: null,
        },
        {
          id: "card-4",
          tag: "voice",
          title: "Guilt-Free End-of-Day Reset",
          body: "Never silently pile 14 overdue red badges onto tomorrow morning. Make end-of-day an intentional 60-second triage.",
          imageUrl: null,
        },
      ];
      base.openIssues.push({
        id: "issue-2",
        question: "Calendar integration architecture for solo-dev MVP?",
        options: [
          {
            id: "opt-2a",
            title: "Local-First SQLite + OS Calendar / ICS Read-Only Feed",
            summary: "Store all tasks locally in SQLite; read system calendar / secret ICS URL directly on device with zero cloud server.",
            pros: ["Zero OAuth verification bottleneck", "$0 backend cost, offline-ready", "Full privacy"],
            cons: ["Read-only calendar visibility in MVP (cannot edit external invites)"],
            commitmentText: "Architecture must be local-first SQLite with client-side OS/ICS read-only calendar ingestion; no cloud OAuth backend in MVP.",
            targetSectionId: "sec-arch",
          },
          {
            id: "opt-2b",
            title: "Cloud Backend + Two-Way Google/Outlook OAuth",
            summary: "Maintain server tokens and webhooks to sync tasks two-way as native Google Calendar events.",
            pros: ["Tasks appear inside mobile Google Calendar"],
            cons: ["CASA security audit cost & high solo maintenance burden"],
            commitmentText: "Build a cloud sync server with two-way Google Calendar OAuth integration.",
            targetSectionId: "sec-arch",
          },
        ],
      });
      base.pendingProposal = {
        fromState: "diverge",
        toState: "sidetrip",
        reason: "Card #3 raises an unfamiliar technical trade-off (CalDAV/ICS vs Google OAuth audit). Open an isolated Side-trip so technical Q&A doesn't clutter your product ideation?",
        sideTripSeed: {
          anchorTitle: "Card: Calendar Sync Trade-off",
          question: "What does Google Calendar OAuth verification actually require for an indie desktop app vs reading local ICS/OS calendars?",
        },
      };
    }

    return base;
  };

  const buildStep2 = () => {
    const s = buildStep1();
    s.presetSourceId = "step-2-sidetrip";
    s.pendingProposal = null;
    s.cognitiveState = "sidetrip";
    if (isZh) {
      s.inferredSignal = {
        state: "sidetrip",
        reason: "正在隔离的上下文窗口中调研技术问题；主区的想法卡片与 PRD 决策保持不动。",
      };
      s.sideTrips = [
        {
          id: "st-1",
          anchorTitle: "日历同步方案权衡",
          messages: [
            {
              role: "user",
              text: "独立桌面应用申请 Google Calendar OAuth 审核具体需要什么？和本地读取系统日历/ICS 相比差距有多大？",
            },
            {
              role: "ai",
              text: "申请 Google Calendar 读写权限（calendar.events）会触发受限/敏感权限审核，通常需要域名验证、隐私政策审核，且一旦令牌经过后端服务器，每年还可能面临 CASA 安全评估费用。相比之下，直接读取 macOS EventKit / Windows 系统日历 API，或客户端轮询私有 .ics 订阅链接，100% 运行在本地，无需 OAuth 审计也不需要任何后端服务器。",
            },
          ],
          takeaway: "Google OAuth 会带来沉重的安全审核与运维成本；客户端只读系统日历 / ICS 订阅零后端成本，最适合独立开发者 MVP。",
          merged: false,
        },
      ];
    } else {
      s.inferredSignal = {
        state: "sidetrip",
        reason: "Exploring technical domain question in an isolated context window; main PRD and idea cards remain untouched.",
      };
      s.sideTrips = [
        {
          id: "st-1",
          anchorTitle: "Calendar Sync Trade-off",
          messages: [
            {
              role: "user",
              text: "What does Google Calendar OAuth verification actually require for an indie desktop app vs reading local ICS/OS calendars?",
            },
            {
              role: "ai",
              text: "Requesting read/write Google Calendar scopes (`calendar.events`) triggers Restricted/Sensitive scope review, often requiring domain verification, privacy policy review, and annual security assessment if token handling touches a server. In contrast, reading macOS EventKit / Windows Calendar APIs or subscribing to a private `.ics` feed runs 100% locally on the client with zero OAuth audit or server infra.",
            },
          ],
          takeaway: "Google OAuth adds heavy security review overhead; client-side OS Calendar / ICS read-only ingestion needs zero backend and fits a solo-dev MVP.",
          merged: false,
        },
      ];
    }
    s.activeSideTripId = "st-1";
    return s;
  };

  const buildStep3 = () => {
    const s = buildStep2();
    s.presetSourceId = "step-3-converge";
    s.sideTrips[0].merged = true;
    s.ideaCards.push({
      id: "card-5",
      tag: "takeaway",
      title: isZh ? "分支结论 · 日历同步调研" : "Takeaway from Side-trip",
      body: s.sideTrips[0].takeaway,
      imageUrl: null,
    });
    s.cognitiveState = "converge";
    s.activeIssueId = "issue-2";

    if (isZh) {
      s.commitments = [
        {
          id: "c-1",
          text: "面向作息不规律的独立创作者，不做企业级团队排班。",
          source: "从问题背景钉选",
          locked: true,
        },
        {
          id: "c-2",
          text: "双层日程模型：不可移动的外部日历硬锚点 + 弹性精力池（1 个上午高专注锚点 + 下午低精力池），绝不用僵化 15 分钟时间槽。",
          source: "在收敛决策中拍板",
          locked: true,
        },
      ];
      s.prdSections[1].status = "draft";
      s.prdSections[1].content =
        "Dayweave 用双层弹性流替代僵化的 15 分钟日历网格：\n• 固定硬锚点：外部会议以不可移动的实体分隔线呈现。\n• 弹性精力池：用户每天最多选定 1 个上午高专注锚点（约 2 小时）和 2–4 个下午低精力任务，遇到突发打断时自动围绕硬锚点顺滑重排。";
      s.inferredSignal = {
        state: "converge",
        reason: "分支探索已消除技术不确定性；正在对比架构方案以锁定第 3 条共享决策。",
      };
    } else {
      s.commitments = [
        {
          id: "c-1",
          text: "Target solo makers with irregular schedules, not enterprise team scheduling.",
          source: "Pinned from Problem framing",
          locked: true,
        },
        {
          id: "c-2",
          text: "Two-layer day model: immovable hard calendar pins + elastic energy pools (1 Morning Focus anchor + Afternoon low-energy pool), never rigid 15-minute slots.",
          source: "Decided in Converge",
          locked: true,
        },
      ];
      s.prdSections[1].status = "draft";
      s.prdSections[1].content =
        "Dayweave replaces rigid 15-minute calendar grids with a two-layer stream:\n• Immovable Hard Pins: fixed external meetings shown as solid dividers.\n• Elastic Energy Pools: users pick at most 1 Morning High-Focus Anchor (~2h) and 2–4 Afternoon Low-Energy tasks that automatically reflow when interruptions happen.";
      s.inferredSignal = {
        state: "converge",
        reason: "Side-trip resolved technical uncertainty; comparing architecture options to lock Commitment #3.",
      };
    }
    return s;
  };

  const buildStep4 = () => {
    const s = buildStep3();
    s.presetSourceId = "step-4-refine";

    if (isZh) {
      s.commitments.push({
        id: "c-3",
        text: "采用本地优先 SQLite + 客户端只读读取系统日历/ICS，MVP 阶段不建云端 OAuth 后端。",
        source: "在收敛决策中拍板",
        locked: true,
      });
      s.openIssues = [
        {
          id: "issue-3",
          question: "日终未完成任务：自动顺延到明天，还是 60 秒主动轻复盘？",
          options: [
            {
              id: "opt-3a",
              title: "60 秒日落轻复盘（默认归档回待办池）",
              summary: "每天结束时，未完成事项默认退回待办池，除非用户主动挑选进入明天——彻底消除红色逾期徽章。",
              pros: ["避免负罪感累积", "保持次日上午高专注锚点清爽"],
              cons: ["需要用户每天花 1 分钟做日终确认"],
              commitmentText: "日终采用 60 秒日落轻复盘：未完成任务默认退回待办池，零红色逾期徽章。",
              targetSectionId: "sec-rollover",
            },
            {
              id: "opt-3b",
              title: "自动跨天顺延",
              summary: "自动把所有未完成任务堆到明天列表的最顶部。",
              pros: ["傍晚无需任何操作"],
              cons: ["一周内就会滚雪球般积压大量陈旧任务，打击积极性"],
              commitmentText: "将未完成任务自动顺延到次日列表顶部。",
              targetSectionId: "sec-rollover",
            },
          ],
        },
      ];
      s.activeIssueId = "issue-3";
      s.prdSections[2].status = "draft";
      s.prdSections[2].content =
        "所有用户任务与精力流数据均保存在设备本地的嵌入式 SQLite 数据库中。外部日历事件通过系统级日历 API 或私有 ICS 链接在客户端只读拉取，MVP 阶段无需任何云端服务器或 OAuth 令牌托管。";
      s.cognitiveState = "refine";
      s.focusedSectionId = "sec-solution";
      s.selectedExcerpt =
        "用户每天最多选定 1 个上午高专注锚点（约 2 小时）和 2–4 个下午低精力任务，遇到突发打断时自动围绕硬锚点顺滑重排。";
      s.pendingDiff = {
        sectionId: "sec-solution",
        before: s.selectedExcerpt,
        after:
          "用户每天只需承诺 1 个上午高专注锚点（90–120 分钟），搭配 2–4 项轻量级下午低精力队列。一旦上午突发打断导致任务延长，下午事项会自动围绕固定硬锚点弹性顺延，既无刺眼的红色逾期提醒，也无需手动拖拽时间槽。",
        rationale:
          "增强了机制表述的具体感，同时严格遵守已锁定决策 C1（独立创作者定位）与 C2（弹性精力池、不用僵化 15 分钟时间槽）。",
      };
      s.inferredSignal = {
        state: "refine",
        reason: "用户划选了「2. 核心交互模型」中的具体句子进行润色；其余章节已淡化聚焦。",
      };
    } else {
      s.commitments.push({
        id: "c-3",
        text: "Local-first SQLite with client-side OS/ICS read-only calendar ingestion; no cloud OAuth backend in MVP.",
        source: "Decided in Converge",
        locked: true,
      });
      s.openIssues = [
        {
          id: "issue-3",
          question: "End-of-day unfinished tasks: silent rollover vs intentional 60-sec sunset triage?",
          options: [
            {
              id: "opt-3a",
              title: "60-Second Sunset Triage (Archive to Backlog by Default)",
              summary: "At day's end, unfinished items return to the unstaged backlog unless explicitly re-picked for tomorrow—zero overdue red badges.",
              pros: ["Prevents guilt accumulation", "Keeps tomorrow's Morning Anchor clean"],
              cons: ["Requires a brief daily check-in"],
              commitmentText: "End-of-day uses a 60-second Sunset Triage: unfinished tasks return to backlog with zero overdue red badges.",
              targetSectionId: "sec-rollover",
            },
            {
              id: "opt-3b",
              title: "Automatic Overnight Carry-Over",
              summary: "Automatically push all incomplete tasks to the top of tomorrow's list.",
              pros: ["Zero effort at 6pm"],
              cons: ["Creates demoralizing snowball of stale tasks within a week"],
              commitmentText: "Automatically roll over incomplete tasks to the top of the next day.",
              targetSectionId: "sec-rollover",
            },
          ],
        },
      ];
      s.activeIssueId = "issue-3";
      s.prdSections[2].status = "draft";
      s.prdSections[2].content =
        "All user tasks and energy streams are stored locally in an embedded SQLite database on device. External calendar events are ingested strictly read-only via OS-level calendar APIs and private ICS feeds, requiring zero server infrastructure or OAuth token storage in the MVP.";
      s.cognitiveState = "refine";
      s.focusedSectionId = "sec-solution";
      s.selectedExcerpt =
        "users pick at most 1 Morning High-Focus Anchor (~2h) and 2–4 Afternoon Low-Energy tasks that automatically reflow when interruptions happen.";
      s.pendingDiff = {
        sectionId: "sec-solution",
        before: s.selectedExcerpt,
        after:
          "users commit to a single Morning High-Focus Anchor (90–120 min) alongside a lightweight Afternoon Low-Energy queue (2–4 tasks). When an unexpected interruption extends a morning task, remaining Afternoon items compress gracefully around Hard Pins—without cascading red alerts or manual slot dragging.",
        rationale:
          "Tightened concrete mechanics while preserving Locked Commitments C1 (solo makers) and C2 (no rigid 15-min slots; elastic energy pools).",
      };
      s.inferredSignal = {
        state: "refine",
        reason: "User highlighted a specific sentence in §2 Core Interaction Model for prose tightening; surrounding sections dimmed.",
      };
    }
    return s;
  };

  const buildStep5 = () => {
    const s = buildStep4();
    s.presetSourceId = "step-5-overview";
    s.prdSections[1].content = s.prdSections[1].content.replace(
      s.pendingDiff.before,
      s.pendingDiff.after
    );
    s.prdSections[0].status = "settled";
    s.prdSections[1].status = "settled";
    s.prdSections[2].status = "settled";
    s.pendingDiff = null;
    s.cognitiveState = "overview";
    s.inferredSignal = {
      state: "overview",
      reason: isZh
        ? "正在审查整体文档完成度：3/4 章节已定稿，第 4 节（日终复盘）仍关联待决问题 #3。"
        : "Reviewing overall PRD completeness: 3/4 sections settled, 1 section (§4 Rollover Ritual) still linked to Open Issue #3.",
    };
    return s;
  };

  return [
    {
      id: "step-1-diverge",
      label: isZh ? "1 · 发散（草图 + 语音）" : "1 · Diverge (Sketch + Voice)",
      buildState: buildStep1,
    },
    {
      id: "step-2-sidetrip",
      label: isZh ? "2 · 分支探索（隔离问答）" : "2 · Side-trip (Isolated Q&A)",
      buildState: buildStep2,
    },
    {
      id: "step-3-converge",
      label: isZh ? "3 · 收敛决策（锁定共识）" : "3 · Converge (Lock Commitments)",
      buildState: buildStep3,
    },
    {
      id: "step-4-refine",
      label: isZh ? "4 · 精修文档（护栏改写）" : "4 · Refine (Scoped Edit + Guard)",
      buildState: buildStep4,
    },
    {
      id: "step-5-overview",
      label: isZh ? "5 · 全局总览（一致性审计）" : "5 · Overview (Audit Alignment)",
      buildState: buildStep5,
    },
  ];
}
