/**
 * Preset checkpoints and sample assets for the Day-Planning App PRD ("Dayweave").
 * Supports both starting from an empty slate and jumping across realistic moments
 * during a portfolio video recording.
 */

export const COGNITIVE_STATES = [
  {
    id: "diverge",
    label: "Diverge",
    shortDesc: "Unstructured voice & sketch ideation without premature formatting",
  },
  {
    id: "sidetrip",
    label: "Side-trip",
    shortDesc: "Context-isolated branch for technical or domain questions",
  },
  {
    id: "converge",
    label: "Converge",
    shortDesc: "Compare trade-offs and lock shared commitments",
  },
  {
    id: "refine",
    label: "Refine",
    shortDesc: "Scoped inline PRD editing guarded by locked commitments",
  },
  {
    id: "overview",
    label: "Overview",
    shortDesc: "Cross-check PRD structure against commitments & open issues",
  },
];

export const DEFAULT_LONG_TERM_MEMORY = [
  "Indie solo developer: prioritize architectures maintainable by 1 person (<$20/mo infra).",
  "Writing preference: crisp, concrete PRD prose; avoid vague marketing buzzwords.",
  "Default stack familiarity: TypeScript, React/Tauri, local SQLite.",
];

export function createBlankWorkspace() {
  return {
    taskTitle: "PRD: Dayweave — Adaptive Day-Planning App",
    cognitiveState: "diverge",
    inferredSignal: {
      state: "diverge",
      reason: "Session started — ready for voice rambling or sketch capture.",
    },
    pendingProposal: null,
    viewLocked: false,
    initiativeMode: "propose", // "propose" | "auto" | "manual"
    transitionHistory: [],
    ideaCards: [
      {
        id: "card-1",
        tag: "voice",
        title: "Core Frustration: Calendar Domino Collapse",
        body: "Whenever I time-block my day from 9am to 6pm, a single 25-minute interruption ruins every subsequent block and makes me abandon the planner.",
        imageUrl: null,
      },
    ],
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
 * 5 Guided Checkpoints for smooth demo walkthrough / rehearsal
 */
export const SCENARIO_CHECKPOINTS = [
  {
    id: "step-1-diverge",
    label: "1 · Diverge (Sketch + Voice)",
    buildState: () => {
      const base = createBlankWorkspace();
      base.cognitiveState = "diverge";
      base.inferredSignal = {
        state: "diverge",
        reason: "Captured voice thought + whiteboard sketch; extracting raw idea cards & open questions without forcing prose.",
      };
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
      return base;
    },
  },
  {
    id: "step-2-sidetrip",
    label: "2 · Side-trip (Isolated Q&A)",
    buildState: () => {
      const s = SCENARIO_CHECKPOINTS[0].buildState();
      s.pendingProposal = null;
      s.cognitiveState = "sidetrip";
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
      s.activeSideTripId = "st-1";
      return s;
    },
  },
  {
    id: "step-3-converge",
    label: "3 · Converge (Lock Commitments)",
    buildState: () => {
      const s = SCENARIO_CHECKPOINTS[1].buildState();
      s.sideTrips[0].merged = true;
      s.ideaCards.push({
        id: "card-5",
        tag: "takeaway",
        title: "Takeaway from Side-trip",
        body: s.sideTrips[0].takeaway,
        imageUrl: null,
      });
      s.cognitiveState = "converge";
      s.activeIssueId = "issue-2";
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
      return s;
    },
  },
  {
    id: "step-4-refine",
    label: "4 · Refine (Scoped Edit + Guard)",
    buildState: () => {
      const s = SCENARIO_CHECKPOINTS[2].buildState();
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
        before:
          "users pick at most 1 Morning High-Focus Anchor (~2h) and 2–4 Afternoon Low-Energy tasks that automatically reflow when interruptions happen.",
        after:
          "users commit to a single Morning High-Focus Anchor (90–120 min) alongside a lightweight Afternoon Low-Energy queue (2–4 tasks). When an unexpected interruption extends a morning task, remaining Afternoon items compress gracefully around Hard Pins—without cascading red alerts or manual slot dragging.",
        rationale:
          "Tightened concrete mechanics while preserving Locked Commitments C1 (solo makers) and C2 (no rigid 15-min slots; elastic energy pools).",
      };
      s.inferredSignal = {
        state: "refine",
        reason: "User highlighted a specific sentence in §2 Core Interaction Model for prose tightening; surrounding sections dimmed.",
      };
      return s;
    },
  },
  {
    id: "step-5-overview",
    label: "5 · Overview (Audit Alignment)",
    buildState: () => {
      const s = SCENARIO_CHECKPOINTS[3].buildState();
      // Apply the diff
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
        reason: "Reviewing overall PRD completeness: 3/4 sections settled, 1 section (§4 Rollover Ritual) still linked to Open Issue #3.",
      };
      return s;
    },
  },
];
