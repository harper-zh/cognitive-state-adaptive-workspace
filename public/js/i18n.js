/**
 * Bilingual i18n dictionary (zh / en) for Tempo (RQ2 Prototype).
 */

export const I18N = {
  en: {
    pageTitle: "Tempo · Cognitive-State-Adaptive Workspace",
    brandBadge: "RQ2 Prototype",
    renameTitleTooltip: "Click to rename workspace",
    renameTitlePrompt: "Workspace title:",
    coControlPropose: "Co-Control: Propose",
    coControlAuto: "Co-Control: Auto",
    coControlManual: "Co-Control: Manual",
    initiativeLabel: "Co-Control Mode",
    initiativeTitle: "Adaptation Initiative Mode",
    controlsMenuBtn: "⚙ Controls ▾",
    controlsMenuLockedBtn: "🔒 Controls ▾",
    controlsMenuTitle: "Adaptation & view controls",
    viewLocked: "View Locked",
    unlocked: "Unlocked",
    lockViewTitle: "Lock current cognitive view against automatic or proposed shifts",
    undoShift: "↩ Undo Shift",
    undoShiftTitle: "Undo last interface transition",
    traceLogBtn: "📊 Trace Log",
    traceLogTitle: "Inspect recorded data chain & export JSON",
    projectsBtn: "🗂 Saved Projects",
    projectsModalTitle: "Saved Projects",
    resumeProjectsTitle: "Resume Saved Projects",
    noSavedProjects: "No saved projects yet. Enter a goal to create one — it auto-saves to SQLite.",
    lineagePanelTitle: "Provenance Graph (Entity Links)",
    lineageEmpty: "No entity links yet. Trigger a card follow-up, branch Q&A, or lock a decision to build lineage.",
    relLabels: {
      derived_from: "derived",
      explored_in: "explored in",
      resolved_by: "resolved by",
      drafted_into: "drafted into",
      guards: "guards",
    },
    traceModalTitle: "Data Chain Trace Log",
    traceRefreshBtn: "↻ Refresh",
    traceExportBtn: "⬇ Export JSON",
    traceEmpty: "No turns recorded yet. Send a message in the workspace to see the full data chain here.",
    traceStepInput: "1 · User Input & Pre-Turn State",
    traceStepPrompt: "2 · Prompt Sent to Model",
    traceStepResponse: "3 · Model Raw Response & Parsed Output",
    traceStepApplied: "4 · Organized Updates Applied to Page",
    traceEventsTitle: "Recent UI Events",
    scenariosBtn: "Presets ▾",
    scenariosTitle: "Toggle example preset snapshots (replaces current workspace)",
    blankQuickBtn: "Blank",
    blankQuickTitle: "Start a completely blank workspace from scratch",
    langToggleLabel: "中文",
    langToggleTitle: "Switch interface language to Chinese",
    sharedStateTitle: "Common Ground",
    sharedStateCaption: "Inspectable & co-editable",
    collapseRepTitle: "Collapse or expand Common Ground panel",

    // Cognitive states (3 morphing views of the unified Common Ground canvas)
    states: {
      diverge: {
        label: "Cards",
        shortDesc: "Diverge: emergent semantic cards & attributes",
      },
      converge: {
        label: "Compare",
        shortDesc: "Converge: side-by-side trade-offs & lock consensus",
      },
      refine: {
        label: "Doc",
        shortDesc: "Refine: prose drafting guarded by locked consensus",
      },
    },

    // Card tags & statuses
    tags: {
      voice: "voice",
      sketch: "sketch",
      question: "question",
      takeaway: "takeaway",
    },
    statuses: {
      empty: "empty",
      draft: "draft",
      settled: "settled",
    },

    // Proposal banner
    suggestedShift: (label) => `Suggested Shift → ${label}`,
    switchTo: (label) => `Switch to ${label}`,
    keepCurrentView: "Keep Current View",

    // Scenario drawer
    checkpointsLabel: "Workspace Presets:",
    blankModeChip: "0 · Completely Blank",
    closeBarTitle: "Close bar",

    // Diverge stage
    divergeTitle: "Diverge · Low-Friction Voice & Sketch Ideation",
    divergeDesc:
      "Dump raw thoughts via speech or sketches. Ideas stay as loose atomic cards—avoiding premature document structure.",
    loadSampleSketch: "🖼 Load Sample Sketch",
    listeningHint: "Listening… speak naturally, pauses won't force formatting",
    tapMicHint: "Tap microphone to ramble ideas out loud",
    voiceHeroSub:
      "Each spoken thought or uploaded sketch becomes movable raw material; questions can branch into Side-trips.",
    toggleMicTitle: "Start or stop voice dictation",
    deleteCardTitle: "Delete card",
    btnSideTripQA: "↳ Side-trip Q&A",
    btnPinCommitment: "✓ Pin Commitment",
    btnSendToDoc: "→ Draft into Doc",
    divergeEmptyTitle: "Blank Canvas Ready",
    divergeEmptyDesc:
      "Speak, type a raw idea, or upload an image below. You can also click the workspace title in the top-left to name your topic.",
    btnRenameTopic: "✎ Set Topic Title",
    goalTitle: "What are we working on today?",
    goalSubtitle:
      "Describe your goal once. Tempo will generate a directly-editable adaptive workspace with task-specific dimensions.",
    goalPlaceholder:
      "e.g., Build an adaptive day-planning app for solo developers and draft its PRD…",
    goalSubmitBtn: "Generate Adaptive Workspace →",
    goalGeneratingBtn: "Designing workspace structure…",
    goalSkipBtn: "Start with empty canvas",
    goalExamples: [
      "Build an adaptive day-planning app for solo developers and draft its PRD",
      "Design an HCI user study evaluating cognitive-state-adaptive AI workspaces",
      "Plan a 2-hour interactive product design workshop for a 20-person team",
    ],
    layoutGroupedBtn: "Grouped Lanes",
    layoutGridBtn: "Free Cards",
    allFacetsFilter: "All",
    addCardBtn: "+ Add Card",
    addFacetBtn: "+ Dimension",
    addFacetPrompt: "New task dimension name (e.g., Constraints, Metrics):",
    emptyLaneHint: "No cards yet — type below or click +",
    repGoalLabel: "0 · Task Goal & Dimensions",
    addIssuePlaceholder: "Add an open question…",
    chatPanelTitle: "Discussion",
    chatPanelCaption: "Review before adding to workspace",
    chatEmptyHint: "Discuss your ideas or ask 'how can we solve this?' — AI will reply here with reviewable cards you can add to the workspace.",
    acceptProposalBtn: "+ Add to Workspace",
    acceptAllBtn: "+ Add All",
    dismissProposalBtn: "Ignore",
    proposalAcceptedTag: "✓ Added",
    proposalDismissedTag: "Ignored",
    workspaceEmptyEmergent: "Your workspace grows only from what you accept or create.",
    workspaceEmptyEmergentSub: "Chat on the left and click \"+ Add to Workspace\" on useful proposals, or click \"+ Add Card\" above.",
    unusedFacetsLabel: "Add to empty dimension:",
    addAttrBtn: "+ Field",
    addAttrPrompt: "Field name (e.g., Trigger, Impact, Cost):",
    staleBadge: "⚠ Upstream changed",
    staleClearBtn: "✓ Mark reviewed",
    newBadge: "NEW",

    // Side-trip stage & drawer
    sidetripTitle: "Side-trip Active · Main Context Preserved",
    sidetripDesc:
      "Your main idea cards and locked commitments remain frozen on the left while you explore a domain or technical tangent in the isolated drawer on the right.",
    newBlankSidetrip: "+ New Blank Side-trip",
    protectedLabel: "Protected",
    sidetripMainEmpty:
      "No main idea cards yet. Your main workspace stays completely untouched while you explore in the Side-trip drawer.",
    sidetripBadge: "Isolated Branch · Zero Context Pollution",
    anchoredTo: "Anchored to:",
    closeSidetripTitle: "Return to previous view",
    sidetripEmptyHint:
      "Ask any technical or conceptual question in the prompt bar below. Your main document and commitments won't be altered.",
    distilledTakeaway: "Distilled Takeaway (Editable)",
    mergedToMain: "✓ Merged to main workspace",
    onlySummaryReturns: "Only this summary returns",
    mergedBtn: "Merged ✓",
    bringBackTakeaway: "Bring Back Takeaway →",
    sidetripInputPlaceholder: "Ask in this isolated branch… (Enter to send)",
    sidetripFooter:
      'Isolated Q&A — only the takeaway returns to the main workspace.',
    defaultSidetripAnchor: "Technical / Domain Tangent",

    // Converge stage
    convergeTitle: "Converge · Weigh Trade-offs & Mint Shared Commitments",
    convergeDesc:
      "Compare candidate directions side-by-side. Selecting an option locks it into Shared Commitments and drafts the corresponding document section.",
    allIssuesSettled: "No open trade-offs right now",
    convergeEmptyHint:
      "Type a trade-off question below (e.g., comparing two approaches or architectures) to generate side-by-side options, or switch to Refine to edit your document.",
    openIssueLabel: "Open Issue:",
    prosLabel: "Pros",
    consLabel: "Trade-offs",
    willLockCommitment: "Will lock Commitment:",
    commitOptionBtn: "Commit to This Option & Update Doc",

    // Refine stage
    refineTitle: "Refine · Scoped Document Editing with Commitment Guardrails",
    refineDesc:
      "Click a section to focus (dimming others), highlight any phrase to scope your voice/text edit, and verify inline diffs against locked commitments.",
    addSectionBtn: "+ New Section",
    activeGuardrails: (n) => `🛡 Active Guardrails (${n} Locked Commitments):`,
    noGuardrailsYet: "None locked yet — lock decisions in Converge or the right panel.",
    markStatusBtn: "Mark Status",
    cycleStatusTitle: "Cycle status: empty / draft / settled",
    btnSidetripShort: "↳ Side-trip",
    emptySectionPlaceholder:
      "(Section empty — type directly here, switch to Converge, or instruct AI below to draft this section.)",
    proposedRevision: "Proposed Scoped Revision",
    acceptEditBtn: "Accept Edit",
    discardBtn: "Discard",
    refineEmptyTitle: "No Document Sections Yet",
    refineEmptyDesc:
      "Create your first section below, send an idea card from Diverge, or simply tell the AI what you want to write.",
    newSectionPrompt: "New section title:",
    defaultNewSectionTitle: (n) => `${n}. Untitled Section`,

    // Overview stage
    overviewTitle: "Overview · Holistic Structure & Commitment Audit",
    overviewDesc:
      "Step back from local prose to inspect section readiness, unresolved Open Issues, and alignment with Locked Commitments.",
    sectionMapTitle: (settled, total) => `Document Section Map (${settled}/${total} Settled)`,
    refineJumpBtn: "Refine →",
    noContentDrafted: "No content drafted yet.",
    overviewNoSections: "No document sections created yet.",
    alignmentAuditTitle: "Alignment & Gaps Audit",
    gapLabel: "Gap:",
    sectionNotDrafted: (title) => `"${title}" has not been drafted yet.`,
    allSectionsDrafted: "✓ Every document section has drafted prose.",
    noSectionsAuditHint: "Start by brainstorming in Diverge or creating sections in Refine.",
    unresolvedIssueLabel: "Unresolved Issue:",
    resolveInConvergeBtn: "Resolve in Converge →",
    activeLockedCommitments: (n) => `Active Locked Commitments (${n})`,
    noLockedCommitmentsOverview: "No locked commitments yet.",

    // Dock
    modeLabel: "Mode:",
    sectionScope: "Section:",
    selectionScope: "Selection:",
    clearSelectionTitle: "Clear selection",
    isolatedContextPill: "Isolated Context Window",
    speakBtn: "Speak",
    stopBtn: "Stop",
    micBtnTitle: "Click to speak (Voice Input)",
    sketchBtn: "🖼 Sketch",
    sketchBtnTitle: "Attach image or whiteboard sketch",
    sendBtn: "Send",
    busyIndicator: "Inferring cognitive state & updating workspace…",
    dockPlaceholders: {
      diverge: "Speak or type raw ideas, upload a sketch, or ask a question…",
      sidetrip: "Ask a technical or domain follow-up inside this isolated Side-trip branch…",
      converge: "Describe a design/technical trade-off to generate side-by-side options…",
      refineSelected:
        "Speak or type how to revise the highlighted selection (e.g., 'Make this crisper and more concrete')…",
      refineDefault:
        "Highlight text in the focused section above, or describe how to draft/revise this section…",
      overview: "Ask to check consistency across sections or jump to an unresolved issue…",
    },
    voiceReadyPrefix: "Voice ready (Web Speech API · ",
    voiceReadyMid: ") · Or ",
    attachSampleLink: "attach sample sketch",

    // Speech messages
    speechListening: (lang) => `Listening (${lang}) — speak freely, click Stop when done.`,
    speechError: (err) => `Speech error (${err}). Check microphone permission in Chrome/Edge.`,
    speechUnsupported: "Web Speech API not supported in this browser — open in Chrome or Edge for voice.",

    // Right sidebar (Shared Representation)
    repSec1: "1 · Cognitive State Signal",
    repSec2: (n) => `2 · Commitments (${n})`,
    commonGround: "Common Ground",
    noCommitmentsHint:
      "No commitments locked yet. Pin from Diverge cards, decide in Converge, or add below.",
    lockedTooltip: "Locked (AI cannot override)",
    unlockedTooltip: "Unlocked",
    editCommitmentTooltip: "Edit commitment",
    editCommitmentPrompt: "Edit shared commitment:",
    removeTooltip: "Remove",
    addCommitmentPlaceholder: "Add commitment / constraint…",
    addLockBtn: "+ Lock",
    repSec3: (n) => `3 · Open Issues (${n})`,
    allTrackedSettled: "All tracked issues settled.",
    compareBtn: "Compare →",
    sidetripBtn: "Side-trip →",
    repSec4: "4 · Cross-Task Memory",
    persistentLabel: "Persistent",
    noMemoryHint: "No persistent preferences saved.",
    addMemoryPlaceholder: "Add persistent preference…",
    removeMemoryTooltip: "Remove memory",

    // Dynamic system reasons & sources
    sourceInferred: "Inferred from user statement",
    sourcePinnedDiverge: "Pinned from Diverge card",
    sourceAddedShared: "Added directly in Shared State",
    sourceDecidedConverge: "Decided in Converge",
    sourceAddedUser: "Added by user",
    manualSwitchReason: (label) => `Manually selected ${label} view`,
    confirmedProposalReason: (reason) => `Confirmed AI proposal: ${reason}`,
    observedReason: (label, reason) => `Observed (${label}): ${reason}`,
    autoAdaptedReason: (reason) => `Auto-adapted: ${reason}`,
    openedSidetripReason: (anchor) => `Opened isolated Side-trip anchored to "${anchor}"`,
    closedSidetripReason: "Closed Side-trip drawer",
    mergedTakeawayProposal:
      "Side-trip takeaway merged into main workspace. Shift to Converge to turn this insight into a locked Commitment?",
    sentCardToDocReason: (cardTitle, secTitle) =>
      `Sent "${cardTitle}" into ${secTitle} for prose refinement`,
    commitOptionProposal: (optTitle, secTitle) =>
      `Decision locked as Commitment ("${optTitle}") and drafted into ${secTitle}. Shift to Refine to polish the section?`,
    jumpedOverviewRefine: "Jumped from Overview to refine section",
    comparingOpenIssue: "Comparing options for Open Issue",
    sampleSketchPrompt: "Extract product ideas and open technical questions from my whiteboard sketch.",
    takeawayCardPrefix: "Takeaway · ",
    cardAnchorPrefix: "Card: ",
    newInquiryAnchor: "New Domain / Tech Inquiry",
    capturedThoughtTitle: "Captured Thought",
    apiErrorPrefix: "API Error: ",
    blankWorkspaceTitle: "Untitled Workspace",
    blankWorkspaceSignal: "Blank workspace ready — speak, type, or upload a sketch to start from scratch.",
  },

  zh: {
    pageTitle: "Tempo · 认知状态自适应工作区",
    brandBadge: "RQ2 原型",
    renameTitleTooltip: "点击修改工作区标题",
    renameTitlePrompt: "工作区标题：",
    coControlPropose: "建议确认",
    coControlAuto: "自动切换",
    coControlManual: "仅手动",
    initiativeLabel: "协同切换模式",
    initiativeTitle: "界面自适应协同模式",
    controlsMenuBtn: "⚙ 控制 ▾",
    controlsMenuLockedBtn: "🔒 控制 ▾",
    controlsMenuTitle: "协同模式、锁定与撤销",
    viewLocked: "视图已锁定",
    unlocked: "未锁定",
    lockViewTitle: "锁定当前认知视图，阻止自动切换或弹窗建议",
    undoShift: "↩ 撤销切换",
    undoShiftTitle: "撤销上一次界面切换",
    traceLogBtn: "📊 数据链路日志",
    traceLogTitle: "查看后台记录的完整数据链路并导出 JSON",
    projectsBtn: "🗂 我的项目",
    projectsModalTitle: "已保存的项目（SQLite）",
    resumeProjectsTitle: "继续之前的项目",
    noSavedProjects: "暂无已保存项目。输入任务目标生成工作区后会自动保存到本地 SQLite，刷新不丢失。",
    lineagePanelTitle: "溯源关系链（Provenance Graph）",
    lineageEmpty: "暂无实体关联。点击卡片延伸动作、开分支探索、锁定决策或写入文档时会自动建立溯源边。",
    relLabels: {
      derived_from: "衍生出",
      explored_in: "分支探索",
      resolved_by: "沉淀为决策",
      drafted_into: "写入章节",
      guards: "护栏约束",
    },
    traceModalTitle: "全链路数据记录（SQLite）",
    traceRefreshBtn: "↻ 刷新",
    traceExportBtn: "⬇ 导出 JSON",
    traceEmpty: "暂无记录。在页面中发送一条消息后，这里会展示「用户输入 → 模型 Prompt → 模型返回 → 页面整理结果」的完整链路。",
    traceStepInput: "1 · 用户输入 & 发送前状态",
    traceStepPrompt: "2 · 发给模型的完整 Prompt",
    traceStepResponse: "3 · 模型原始返回 & 解析结果",
    traceStepApplied: "4 · 整理并写入页面的变更",
    traceEventsTitle: "近期页面交互事件",
    scenariosBtn: "示例预设 ▾",
    scenariosTitle: "展开或收起演示用示例存档（切换会重置当前内容）",
    blankQuickBtn: "空白模式",
    blankQuickTitle: "从零开始创建一个完全空白的工作区",
    langToggleLabel: "EN",
    langToggleTitle: "切换界面语言为英文",
    sharedStateTitle: "Common Ground",
    sharedStateCaption: "可查看 · 可共同编辑",
    collapseRepTitle: "收起或展开 Common Ground 面板",

    // Cognitive states (3 morphing views of the unified Common Ground canvas)
    states: {
      diverge: {
        label: "卡片",
        shortDesc: "发散态：按内容维度自然生长的结构化卡片",
      },
      converge: {
        label: "对比",
        shortDesc: "收敛态：并排权衡候选方案，拍板锁定为硬共识",
      },
      refine: {
        label: "文档",
        shortDesc: "精修态：受已锁定硬共识保护的文档起草与润色",
      },
    },

    // Card tags & statuses
    tags: {
      voice: "语音",
      sketch: "草图",
      question: "待决问题",
      takeaway: "分支结论",
    },
    statuses: {
      empty: "空白",
      draft: "草稿",
      settled: "已定稿",
    },

    // Proposal banner
    suggestedShift: (label) => `建议切换至 → ${label}`,
    switchTo: (label) => `切换到「${label}」`,
    keepCurrentView: "保持当前视图",

    // Scenario drawer
    checkpointsLabel: "工作区预设：",
    blankModeChip: "0 · 完全空白模式",
    closeBarTitle: "关闭预设栏",

    // Diverge stage
    divergeTitle: "发散 · 低摩擦语音与草图构思",
    divergeDesc:
      "通过语音口述或上传草图自由倾倒灵感。所有想法以松散的原子卡片保留，避免过早强行套用文档格式。",
    loadSampleSketch: "🖼 加载示例草图",
    listeningHint: "正在聆听… 自由表达即可，停顿不会打断或强制排版",
    tapMicHint: "点击麦克风，直接口述你的想法",
    voiceHeroSub:
      "每段口述灵感或上传的草图都会变成可自由流转的素材卡片；遇到技术或概念疑问可随时开分支探索。",
    toggleMicTitle: "开始或停止语音输入",
    deleteCardTitle: "删除卡片",
    btnSideTripQA: "↳ 分支问答",
    btnPinCommitment: "✓ 锁定决策",
    btnSendToDoc: "→ 写入文档",
    divergeEmptyTitle: "完全空白画布已就绪",
    divergeEmptyDesc:
      "你可以直接在下方说话、打字或上传草图从零开始；也可以点击左上角标题自定义本次项目主题。",
    goalTitle: "今天你想推进什么任务？",
    goalSubtitle:
      "像和 Agent 对话一样先说清楚目标，系统会自动生成贴合该任务的语义维度和可直接编辑的工作区。",
    goalPlaceholder:
      "例如：我想做一个面向独立开发者的自适应日程 App，先帮我梳理一份 PRD…",
    goalSubmitBtn: "生成自适应工作区 →",
    goalGeneratingBtn: "正在生成任务维度与工作区…",
    goalSkipBtn: "直接进入空白画布",
    goalExamples: [
      "我想做一个面向独立开发者的自适应日程 App，先梳理核心 PRD",
      "设计一个评估「认知状态自适应 AI 工作区」的 HCI 用户研究方案",
      "策划一场 20 人参与的 2 小时产品创新工作坊",
    ],
    layoutGroupedBtn: "分组看板",
    layoutGridBtn: "自由卡片",
    allFacetsFilter: "全部",
    addCardBtn: "+ 新建卡片",
    addFacetBtn: "+ 添加维度",
    addFacetPrompt: "输入新的任务维度名称（如：商业模式、边界约束）：",
    emptyLaneHint: "暂无内容，可在下方输入或点 + 手动添加",
    repGoalLabel: "0 · 任务目标与维度骨架",
    addIssuePlaceholder: "手动添加待决问题…",
    chatPanelTitle: "协同讨论",
    chatPanelCaption: "先商量，认可后再加入工作区",
    chatEmptyHint: "像和同事讨论一样在这里提问或倾倒想法——AI 会先回复思路，再给出可勾选加入工作区的候选卡片。",
    acceptProposalBtn: "+ 加入工作区",
    acceptAllBtn: "+ 全部加入",
    dismissProposalBtn: "忽略",
    proposalAcceptedTag: "✓ 已加入工作区",
    proposalDismissedTag: "已忽略",
    workspaceEmptyEmergent: "工作区只展示已有内容，随你的采纳自然生长",
    workspaceEmptyEmergentSub: "在左侧讨论并点击「+ 加入工作区」，或直接点上方「+ 新建卡片」手动创建。",
    unusedFacetsLabel: "快速补充空维度：",
    addAttrBtn: "+ 属性",
    addAttrPrompt: "输入结构化字段名（如：触发条件、预期收益、代价）：",
    staleBadge: "⚠ 上游已变更",
    staleClearBtn: "✓ 已知悉",
    newBadge: "新加入",
    btnRenameTopic: "✎ 设置项目主题",

    // Side-trip stage & drawer
    sidetripTitle: "分支探索中 · 主上下文已保护",
    sidetripDesc:
      "左侧的想法卡片和已锁定决策保持冻结不受干扰，你可以在右侧隔离抽屉中放心追问技术细节或背景知识。",
    newBlankSidetrip: "+ 新建空白分支",
    protectedLabel: "已保护",
    sidetripMainEmpty: "主工作区目前为空。你在右侧分支抽屉中的所有问答都不会污染主上下文。",
    sidetripBadge: "隔离分支 · 零上下文污染",
    anchoredTo: "关联主题：",
    closeSidetripTitle: "返回上一个视图",
    sidetripEmptyHint:
      "在下方输入框提出任何技术或概念问题，主文档和已锁定决策都不会被改动。",
    distilledTakeaway: "提炼结论（可编辑）",
    mergedToMain: "✓ 已带回主工作区",
    onlySummaryReturns: "仅将这条结论带回主工作区",
    mergedBtn: "已带回 ✓",
    bringBackTakeaway: "带回这条结论 →",
    sidetripInputPlaceholder: "在此分支直接提问…（Enter 发送）",
    sidetripFooter: "问答隔离保存，仅点击「带回这条结论」后同步到主区。",
    defaultSidetripAnchor: "技术 / 领域概念探索",

    // Converge stage
    convergeTitle: "收敛决策 · 方案权衡与锁定共识",
    convergeDesc:
      "并排对比候选方案的优缺点。选定方案后，系统会将其锁定为共享决策（Commitment）并自动起草对应文档章节。",
    allIssuesSettled: "当前没有待权衡的问题",
    convergeEmptyHint:
      "在下方输入一个需要权衡的问题（例如对比两种实现方案或架构取舍），AI 会自动生成并排对比卡片；或直接切到「精修文档」编辑内容。",
    openIssueLabel: "待决问题：",
    prosLabel: "优势",
    consLabel: "权衡 / 风险",
    willLockCommitment: "将锁定决策：",
    commitOptionBtn: "采纳此方案并更新文档",

    // Refine stage
    refineTitle: "精修文档 · 受决策护栏保护的局部编辑",
    refineDesc:
      "点击任意章节聚焦编辑（其余章节自动淡化），选中任意句段即可针对该选区用语音或文字下达改写指令，并通过 Diff 核对决策约束。",
    addSectionBtn: "+ 新建章节",
    activeGuardrails: (n) => `🛡 当前生效护栏（${n} 条已锁定决策）：`,
    noGuardrailsYet: "暂未锁定决策 — 可在「收敛决策」中选定方案，或在右侧面板直接添加。",
    markStatusBtn: "切换状态",
    cycleStatusTitle: "循环切换状态：空白 / 草稿 / 已定稿",
    btnSidetripShort: "↳ 分支问答",
    emptySectionPlaceholder: "（此章节为空 — 可直接点击输入、切至「收敛决策」生成，或在下方让 AI 起草。）",
    proposedRevision: "建议的局部改写",
    acceptEditBtn: "采纳修改",
    discardBtn: "放弃",
    refineEmptyTitle: "暂无文档章节",
    refineEmptyDesc:
      "点击下方按钮创建第一个章节，或从「发散」将想法卡片写入文档，也可以直接在底部输入框让 AI 起草内容。",
    newSectionPrompt: "请输入新章节标题：",
    defaultNewSectionTitle: (n) => `${n}. 未命名章节`,

    // Overview stage
    overviewTitle: "全局总览 · 结构完整性与决策一致性审计",
    overviewDesc:
      "从局部文字抽离出来，全局检查各章节完成度、未解决的待决问题以及已锁定决策的对齐情况。",
    sectionMapTitle: (settled, total) => `文档章节总览（${settled}/${total} 已定稿）`,
    refineJumpBtn: "去精修 →",
    noContentDrafted: "尚未起草内容。",
    overviewNoSections: "尚未创建任何文档章节。",
    alignmentAuditTitle: "一致性与缺口审计",
    gapLabel: "内容缺口：",
    sectionNotDrafted: (title) => `「${title}」尚未起草内容。`,
    allSectionsDrafted: "✓ 所有文档章节均已有草稿内容。",
    noSectionsAuditHint: "可以先在「发散」记录灵感，或在「精修文档」新建章节。",
    unresolvedIssueLabel: "未决问题：",
    resolveInConvergeBtn: "去收敛决策 →",
    activeLockedCommitments: (n) => `已生效的锁定决策（${n}）`,
    noLockedCommitmentsOverview: "暂未锁定任何决策。",

    // Dock
    modeLabel: "当前模式：",
    sectionScope: "当前章节：",
    selectionScope: "已选片段：",
    clearSelectionTitle: "清除选区",
    isolatedContextPill: "隔离上下文窗口",
    speakBtn: "语音",
    stopBtn: "停止",
    micBtnTitle: "点击开始语音输入",
    sketchBtn: "🖼 草图",
    sketchBtnTitle: "上传图片或白板草图",
    sendBtn: "发送",
    busyIndicator: "正在识别认知状态并更新工作区…",
    dockPlaceholders: {
      diverge: "说话或输入原始想法、上传草图，或随时提出问题…",
      sidetrip: "在这个隔离分支里继续追问技术或概念问题…",
      converge: "描述一个设计或技术权衡，让 AI 生成并排对比方案…",
      refineSelected: "用语音或文字说明如何修改已选中的片段（例如：写得更精炼具体）…",
      refineDefault: "在上方章节中划选文字进行局部改写，或直接描述本章节的起草/修改要求…",
      overview: "让 AI 检查全文一致性、遗漏项，或跳转到待决问题…",
    },
    voiceReadyPrefix: "语音就绪 (Web Speech API · ",
    voiceReadyMid: ") · 或",
    attachSampleLink: "加载示例草图",

    // Speech messages
    speechListening: (lang) => `正在聆听 (${lang}) — 自由说话，说完点击停止。`,
    speechError: (err) => `语音识别出错 (${err})，请检查 Chrome/Edge 的麦克风权限。`,
    speechUnsupported: "当前浏览器不支持 Web Speech API，请使用 Chrome 或 Edge 开启语音输入。",

    // Right sidebar (Shared Representation)
    repSec1: "1 · 认知状态信号",
    repSec2: (n) => `2 · 已定决策 (${n})`,
    commonGround: "共同基础",
    noCommitmentsHint: "暂未锁定决策。可从发散卡片钉选、在收敛视图拍板，或在下方手动添加。",
    lockedTooltip: "已锁定（AI 不可违背或覆写）",
    unlockedTooltip: "未锁定",
    editCommitmentTooltip: "编辑决策",
    editCommitmentPrompt: "编辑共享决策：",
    removeTooltip: "删除",
    addCommitmentPlaceholder: "添加决策或硬性约束…",
    addLockBtn: "+ 锁定",
    repSec3: (n) => `3 · 待决问题 (${n})`,
    allTrackedSettled: "所有跟踪中的问题均已解决。",
    compareBtn: "去对比 →",
    sidetripBtn: "开分支 →",
    repSec4: "4 · 跨任务个人记忆",
    persistentLabel: "持久保存",
    noMemoryHint: "暂无跨任务个人偏好。",
    addMemoryPlaceholder: "添加长期个人偏好…",
    removeMemoryTooltip: "删除此记忆",

    // Dynamic system reasons & sources
    sourceInferred: "从用户发言中识别",
    sourcePinnedDiverge: "从发散卡片钉选",
    sourceAddedShared: "在共享状态面板直接添加",
    sourceDecidedConverge: "在收敛决策中拍板",
    sourceAddedUser: "用户手动添加",
    manualSwitchReason: (label) => `用户手动切换至「${label}」视图`,
    confirmedProposalReason: (reason) => `已确认 AI 建议：${reason}`,
    observedReason: (label, reason) => `识别到（${label}）：${reason}`,
    autoAdaptedReason: (reason) => `已自动切换：${reason}`,
    openedSidetripReason: (anchor) => `已打开关联「${anchor}」的隔离分支`,
    closedSidetripReason: "已关闭分支抽屉",
    mergedTakeawayProposal:
      "分支结论已带回主工作区。是否切换至「收敛决策」，将这一结论转化为锁定决策？",
    sentCardToDocReason: (cardTitle, secTitle) =>
      `已将「${cardTitle}」写入「${secTitle}」以便进一步精修`,
    commitOptionProposal: (optTitle, secTitle) =>
      `已将「${optTitle}」锁定为决策并起草至「${secTitle}」。是否切换至「精修文档」继续打磨？`,
    jumpedOverviewRefine: "从全局总览跳转至章节精修",
    comparingOpenIssue: "正在对比待决问题的候选方案",
    sampleSketchPrompt: "请从我的白板草图中提取核心产品想法和待决技术问题。",
    takeawayCardPrefix: "分支结论 · ",
    cardAnchorPrefix: "卡片：",
    newInquiryAnchor: "新的领域 / 技术探索",
    capturedThoughtTitle: "已记录想法",
    apiErrorPrefix: "API 调用出错：",
    blankWorkspaceTitle: "未命名工作区",
    blankWorkspaceSignal: "完全空白模式已就绪 — 直接说话、打字或上传草图即可从零开始。",
  },
};

export function getDict(lang) {
  return I18N[lang] || I18N.en;
}

export function getStateMeta(lang, stateId) {
  const dict = getDict(lang);
  return dict.states[stateId] || { label: stateId, shortDesc: "" };
}

export function detectDefaultLang() {
  try {
    const saved = localStorage.getItem("tempo_rq2_lang_v1");
    if (saved === "zh" || saved === "en") return saved;
  } catch {
    // ignore
  }
  const nav = (navigator.language || "").toLowerCase();
  return nav.startsWith("zh") ? "zh" : "en";
}
