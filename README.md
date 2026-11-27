# Tempo — Cognitive-State-Adaptive Workspace (RQ2 Prototype)

Prototype for PhD application portfolio demonstrating **RQ2a (Dynamic Cognitive-State & Shared-Ground Representation)** and **RQ2b (Adaptive Interaction Paradigms & Human–AI Co-Control)** on an indie developer's Day-Planning App PRD (*Dayweave*).

## 1. Quick Start

Double-click `start_demo.bat` or run:

```bash
python server.py 8765
```

Then open `http://localhost:8765` in Chrome or Edge.

## 2. Backend Model Configuration (`.env`)

API credentials live strictly on the server in `.env` (git-ignored and never exposed to the browser):

1. Copy `.env.example` to `.env` (already created locally).
2. Fill in `OPENAI_API_KEY` (and `OPENAI_BASE_URL` if using a custom gateway).
   - Once `OPENAI_API_KEY` is set in `.env`, the backend automatically switches from local offline simulation to live GPT-6 calls (`FAST_MODEL=gpt-6-luna` for cognitive-state inference, `MAIN_MODEL=gpt-6-sol` for content generation) without needing a server restart.

## 3. Suggested 2.5-Minute Portfolio Video Script

1. **Diverge (0:00–0:35)**: Start from `0 · Blank Slate` or `1 · Diverge`. Tap the microphone to speak a raw frustration about rigid calendar time-blocking, then attach the **Whiteboard Sketch**. Point out that ideas stay as loose cards rather than premature prose.
2. **Co-Controlled Shift → Side-trip (0:35–1:10)**: Ask a technical question (*"What does Google Calendar OAuth verification require vs reading local ICS?"*). Point out the top **Suggested Shift → Side-trip** banner explaining *why* it proposes isolating the tangent. Confirm the shift, inspect the isolated drawer, and click **Bring Back Takeaway →** so only the 1-sentence conclusion returns to the main workspace.
3. **Converge → Lock Shared Commitment (1:10–1:45)**: Switch to **Converge** on the Calendar Sync open issue. Compare the two architecture cards side-by-side and click **Commit to This Option & Update PRD**. Highlight the newly locked green **Commitment** in the right **Shared State** panel.
4. **Refine with Commitment Guardrails (1:45–2:15)**: Confirm the shift to **Refine**. Select a sentence inside `§2 Core Interaction Model` (surrounding sections dim and the selection scope badge appears in the dock). Speak or type *"Make this crisper and more concrete"*, inspect the inline diff + guardrail check against Locked Commitments, and click **Accept Edit**.
5. **Overview & Co-Control Controls (2:15–2:35)**: Switch to **Overview** to show the section readiness map + unresolved issue audit, and demonstrate **Lock View**, **Undo Shift**, and direct editing of **Shared State** commitments.
