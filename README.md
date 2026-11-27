# Tempo — Cognitive-State-Adaptive Workspace (RQ2 Prototype)

Prototype for PhD application portfolio demonstrating **RQ2a (Dynamic Cognitive-State & Shared-Ground Representation)** and **RQ2b (Adaptive Interaction Paradigms & Human–AI Co-Control)** on an indie developer's Day-Planning App PRD (*Dayweave*).

## 1. Quick Start

Double-click `start_demo.bat` or run:

```bash
python server.py 8765
```

Then open `http://localhost:8765` in Chrome or Edge (recommended for Web Speech API voice input).

## 2. Connecting Your GPT-6 API

1. Click the top-right **Simulation / API Settings** button.
2. Check **Use Live GPT-6 API**, enter your **Base URL** and **API Key**.
3. Choose `/v1/responses` (recommended) or `/v1/chat/completions`.
   - **State Inference Model**: `gpt-6-luna` (fast cognitive-state & signal detection)
   - **Main Generation Model**: `gpt-6-sol` (or `gpt-6-astra`)
4. Click **Test API Connection**, then **Save Settings**.
   *(All requests go through `server.py` locally, so custom API gateways won't fail due to browser CORS.)*

*(Without an API key, built-in **Simulation Mode** stays active so every interaction and walkthrough checkpoint works offline.)*

## 3. Suggested 2.5-Minute Portfolio Video Script

1. **Diverge (0:00–0:35)**: Start from `0 · Blank Slate` or `1 · Diverge`. Tap the microphone to speak a raw frustration about rigid calendar time-blocking, then attach the **Whiteboard Sketch**. Point out that ideas stay as loose cards rather than premature prose.
2. **Co-Controlled Shift → Side-trip (0:35–1:10)**: Ask a technical question (*"What does Google Calendar OAuth verification require vs reading local ICS?"*). Point out the top **Suggested Shift → Side-trip** banner explaining *why* it proposes isolating the tangent. Confirm the shift, inspect the isolated drawer, and click **Bring Back Takeaway →** so only the 1-sentence conclusion returns to the main workspace.
3. **Converge → Lock Shared Commitment (1:10–1:45)**: Switch to **Converge** on the Calendar Sync open issue. Compare the two architecture cards side-by-side and click **Commit to This Option & Update PRD**. Highlight the newly locked green **Commitment** in the right **Shared State** panel.
4. **Refine with Commitment Guardrails (1:45–2:15)**: Confirm the shift to **Refine**. Select a sentence inside `§2 Core Interaction Model` (notice surrounding sections dim and the selection scope badge appears in the dock). Speak or type *"Make this crisper and more concrete"*, inspect the inline diff + guardrail check against Locked Commitments, and click **Accept Edit**.
5. **Overview & Co-Control Controls (2:15–2:35)**: Switch to **Overview** to show the section readiness map + unresolved issue audit, and demonstrate **Lock View**, **Undo Shift**, and direct editing of **Shared State** commitments.
