"""Local dev & backend LLM gateway for the RQ2 Adaptive Workspace Demo.

Reads API credentials strictly from ./demo/.env on the server side so no API keys,
URLs, or configuration forms ever appear in the web UI.
Also persists full end-to-end interaction traces (user input -> LLM prompt ->
raw model response -> parsed & applied UI changes + UI events) into SQLite at
./demo/data/traces.db for debugging and research analysis.
"""

from __future__ import annotations

import json
import os
import sqlite3
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from datetime import datetime, timezone
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent
PUBLIC_DIR = ROOT_DIR / "public"
ENV_PATH = ROOT_DIR / ".env"
DATA_DIR = ROOT_DIR / "data"
DB_PATH = DATA_DIR / "traces.db"
DEFAULT_PORT = int(os.environ.get("PORT", "8765"))

_DB_LOCK = threading.Lock()
_DB_CONN: sqlite3.Connection | None = None


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="milliseconds")


def _to_json(val: object) -> str | None:
    if val is None:
        return None
    if isinstance(val, str):
        return val
    return json.dumps(val, ensure_ascii=False)


def _from_json(raw: str | None) -> object:
    if raw is None or raw == "":
        return None
    try:
        return json.loads(raw)
    except Exception:
        return raw


def init_db() -> sqlite3.Connection:
    global _DB_CONN
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    with _DB_LOCK:
        conn.executescript(
            """
            PRAGMA journal_mode=WAL;

            CREATE TABLE IF NOT EXISTS llm_traces (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                trace_id TEXT UNIQUE NOT NULL,
                session_id TEXT,
                created_at TEXT NOT NULL,
                mode TEXT NOT NULL DEFAULT 'live',
                model TEXT,
                endpoint_mode TEXT,
                duration_ms INTEGER,
                status TEXT NOT NULL DEFAULT 'ok',
                input_source TEXT,
                user_input TEXT,
                has_image INTEGER NOT NULL DEFAULT 0,
                before_state_json TEXT,
                system_prompt TEXT,
                user_prompt TEXT,
                raw_response_json TEXT,
                extracted_text TEXT,
                parsed_result_json TEXT,
                applied_changes_json TEXT,
                after_state_json TEXT
            );

            CREATE INDEX IF NOT EXISTS idx_llm_traces_created ON llm_traces(created_at DESC);
            CREATE INDEX IF NOT EXISTS idx_llm_traces_session ON llm_traces(session_id);

            CREATE TABLE IF NOT EXISTS ui_events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                session_id TEXT,
                trace_id TEXT,
                created_at TEXT NOT NULL,
                event_type TEXT NOT NULL,
                payload_json TEXT
            );

            CREATE INDEX IF NOT EXISTS idx_ui_events_created ON ui_events(created_at DESC);
            CREATE INDEX IF NOT EXISTS idx_ui_events_session ON ui_events(session_id);

            CREATE TABLE IF NOT EXISTS workspaces (
                workspace_id TEXT PRIMARY KEY,
                task_title TEXT NOT NULL,
                task_goal TEXT,
                cognitive_state TEXT NOT NULL DEFAULT 'diverge',
                cards_count INTEGER NOT NULL DEFAULT 0,
                commitments_count INTEGER NOT NULL DEFAULT 0,
                links_count INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                state_json TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_workspaces_updated ON workspaces(updated_at DESC);
            """
        )
        conn.commit()
    _DB_CONN = conn
    return conn


def get_db() -> sqlite3.Connection:
    if _DB_CONN is None:
        return init_db()
    return _DB_CONN


def record_llm_exchange(
    *,
    trace_id: str,
    session_id: str | None,
    mode: str,
    model: str,
    endpoint_mode: str,
    duration_ms: int,
    status: str,
    input_source: str | None,
    user_input: str | None,
    has_image: bool,
    before_state: object,
    system_prompt: str,
    user_prompt: str,
    raw_response: object,
) -> None:
    conn = get_db()
    with _DB_LOCK:
        conn.execute(
            """
            INSERT INTO llm_traces (
                trace_id, session_id, created_at, mode, model, endpoint_mode,
                duration_ms, status, input_source, user_input, has_image,
                before_state_json, system_prompt, user_prompt, raw_response_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(trace_id) DO UPDATE SET
                mode = excluded.mode,
                model = excluded.model,
                endpoint_mode = excluded.endpoint_mode,
                duration_ms = excluded.duration_ms,
                status = excluded.status,
                system_prompt = excluded.system_prompt,
                user_prompt = excluded.user_prompt,
                raw_response_json = excluded.raw_response_json
            """,
            (
                trace_id,
                session_id,
                _utc_now_iso(),
                mode,
                model,
                endpoint_mode,
                duration_ms,
                status,
                input_source,
                user_input,
                1 if has_image else 0,
                _to_json(before_state),
                system_prompt,
                user_prompt,
                _to_json(raw_response),
            ),
        )
        conn.commit()


def commit_trace_application(body: dict) -> str:
    trace_id = (body.get("traceId") or "").strip() or f"tr-{uuid.uuid4().hex[:12]}"
    conn = get_db()
    with _DB_LOCK:
        existing = conn.execute(
            "SELECT trace_id FROM llm_traces WHERE trace_id = ?",
            (trace_id,),
        ).fetchone()
        if existing:
            conn.execute(
                """
                UPDATE llm_traces SET
                    session_id = COALESCE(?, session_id),
                    input_source = COALESCE(?, input_source),
                    user_input = COALESCE(?, user_input),
                    has_image = CASE WHEN ? IS NOT NULL THEN ? ELSE has_image END,
                    before_state_json = COALESCE(?, before_state_json),
                    extracted_text = COALESCE(?, extracted_text),
                    parsed_result_json = ?,
                    applied_changes_json = ?,
                    after_state_json = ?,
                    status = COALESCE(?, status)
                WHERE trace_id = ?
                """,
                (
                    body.get("sessionId"),
                    body.get("inputSource"),
                    body.get("userInput"),
                    body.get("hasImage"),
                    1 if body.get("hasImage") else 0,
                    _to_json(body.get("beforeState")),
                    body.get("extractedText"),
                    _to_json(body.get("parsedResult")),
                    _to_json(body.get("appliedChanges")),
                    _to_json(body.get("afterState")),
                    body.get("status"),
                    trace_id,
                ),
            )
        else:
            conn.execute(
                """
                INSERT INTO llm_traces (
                    trace_id, session_id, created_at, mode, model, endpoint_mode,
                    duration_ms, status, input_source, user_input, has_image,
                    before_state_json, system_prompt, user_prompt, raw_response_json,
                    extracted_text, parsed_result_json, applied_changes_json, after_state_json
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    trace_id,
                    body.get("sessionId"),
                    _utc_now_iso(),
                    body.get("mode") or "simulation",
                    body.get("model") or "local-simulation",
                    body.get("endpointMode") or "simulation",
                    body.get("durationMs"),
                    body.get("status") or "ok",
                    body.get("inputSource"),
                    body.get("userInput"),
                    1 if body.get("hasImage") else 0,
                    _to_json(body.get("beforeState")),
                    body.get("systemPrompt"),
                    body.get("userPrompt"),
                    _to_json(body.get("rawResponse")),
                    body.get("extractedText"),
                    _to_json(body.get("parsedResult")),
                    _to_json(body.get("appliedChanges")),
                    _to_json(body.get("afterState")),
                ),
            )
        conn.commit()
    return trace_id


def record_ui_event(body: dict) -> None:
    event_type = (body.get("eventType") or "").strip()
    if not event_type:
        return
    conn = get_db()
    with _DB_LOCK:
        conn.execute(
            """
            INSERT INTO ui_events (session_id, trace_id, created_at, event_type, payload_json)
            VALUES (?, ?, ?, ?, ?)
            """,
            (
                body.get("sessionId"),
                body.get("traceId"),
                _utc_now_iso(),
                event_type,
                _to_json(body.get("payload")),
            ),
        )
        conn.commit()


def query_traces(limit: int = 50, session_id: str | None = None) -> dict:
    conn = get_db()
    safe_limit = max(1, min(int(limit), 500))
    with _DB_LOCK:
        if session_id:
            trace_rows = conn.execute(
                "SELECT * FROM llm_traces WHERE session_id = ? ORDER BY id DESC LIMIT ?",
                (session_id, safe_limit),
            ).fetchall()
            event_rows = conn.execute(
                "SELECT * FROM ui_events WHERE session_id = ? ORDER BY id DESC LIMIT ?",
                (session_id, safe_limit * 2),
            ).fetchall()
            total_traces = conn.execute(
                "SELECT COUNT(*) FROM llm_traces WHERE session_id = ?",
                (session_id,),
            ).fetchone()[0]
        else:
            trace_rows = conn.execute(
                "SELECT * FROM llm_traces ORDER BY id DESC LIMIT ?",
                (safe_limit,),
            ).fetchall()
            event_rows = conn.execute(
                "SELECT * FROM ui_events ORDER BY id DESC LIMIT ?",
                (safe_limit * 2),
            ).fetchall()
            total_traces = conn.execute("SELECT COUNT(*) FROM llm_traces").fetchone()[0]

    traces = []
    for r in trace_rows:
        traces.append(
            {
                "id": r["id"],
                "traceId": r["trace_id"],
                "sessionId": r["session_id"],
                "createdAt": r["created_at"],
                "mode": r["mode"],
                "model": r["model"],
                "endpointMode": r["endpoint_mode"],
                "durationMs": r["duration_ms"],
                "status": r["status"],
                "inputSource": r["input_source"],
                "userInput": r["user_input"],
                "hasImage": bool(r["has_image"]),
                "beforeState": _from_json(r["before_state_json"]),
                "systemPrompt": r["system_prompt"],
                "userPrompt": r["user_prompt"],
                "rawResponse": _from_json(r["raw_response_json"]),
                "extractedText": r["extracted_text"],
                "parsedResult": _from_json(r["parsed_result_json"]),
                "appliedChanges": _from_json(r["applied_changes_json"]),
                "afterState": _from_json(r["after_state_json"]),
            }
        )

    events = []
    for e in event_rows:
        events.append(
            {
                "id": e["id"],
                "sessionId": e["session_id"],
                "traceId": e["trace_id"],
                "createdAt": e["created_at"],
                "eventType": e["event_type"],
                "payload": _from_json(e["payload_json"]),
            }
        )

    return {
        "dbPath": str(DB_PATH),
        "totalTraces": total_traces,
        "traces": traces,
        "events": events,
    }


def save_workspace_snapshot(body: dict) -> dict:
    ws = body.get("workspace")
    if not isinstance(ws, dict):
        raise ValueError("Missing workspace object")
    ws_id = (body.get("workspaceId") or ws.get("workspaceId") or "").strip() or f"ws-{uuid.uuid4().hex[:10]}"
    ws["workspaceId"] = ws_id
    now = _utc_now_iso()
    title = (ws.get("taskTitle") or "Untitled Workspace").strip() or "Untitled Workspace"
    goal = (ws.get("taskGoal") or "").strip()
    cog_state = (ws.get("cognitiveState") or "diverge").strip()
    cards_count = len(ws.get("ideaCards") or [])
    commitments_count = len(ws.get("commitments") or [])
    links_count = len(ws.get("links") or [])
    serialized = json.dumps(ws, ensure_ascii=False)

    conn = get_db()
    with _DB_LOCK:
        conn.execute(
            """
            INSERT INTO workspaces (
                workspace_id, task_title, task_goal, cognitive_state,
                cards_count, commitments_count, links_count,
                created_at, updated_at, state_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(workspace_id) DO UPDATE SET
                task_title = excluded.task_title,
                task_goal = excluded.task_goal,
                cognitive_state = excluded.cognitive_state,
                cards_count = excluded.cards_count,
                commitments_count = excluded.commitments_count,
                links_count = excluded.links_count,
                updated_at = excluded.updated_at,
                state_json = excluded.state_json
            """,
            (
                ws_id,
                title,
                goal,
                cog_state,
                cards_count,
                commitments_count,
                links_count,
                now,
                now,
                serialized,
            ),
        )
        conn.commit()
    return {"workspaceId": ws_id, "updatedAt": now}


def list_saved_workspaces(limit: int = 50) -> list[dict]:
    conn = get_db()
    safe_limit = max(1, min(int(limit), 200))
    with _DB_LOCK:
        rows = conn.execute(
            """
            SELECT workspace_id, task_title, task_goal, cognitive_state,
                   cards_count, commitments_count, links_count, created_at, updated_at
            FROM workspaces
            ORDER BY updated_at DESC
            LIMIT ?
            """,
            (safe_limit,),
        ).fetchall()
    return [
        {
            "workspaceId": r["workspace_id"],
            "taskTitle": r["task_title"],
            "taskGoal": r["task_goal"] or "",
            "cognitiveState": r["cognitive_state"],
            "cardsCount": r["cards_count"],
            "commitmentsCount": r["commitments_count"],
            "linksCount": r["links_count"],
            "createdAt": r["created_at"],
            "updatedAt": r["updated_at"],
        }
        for r in rows
    ]


def get_saved_workspace(workspace_id: str) -> dict | None:
    conn = get_db()
    with _DB_LOCK:
        row = conn.execute(
            "SELECT workspace_id, updated_at, state_json FROM workspaces WHERE workspace_id = ?",
            (workspace_id,),
        ).fetchone()
    if not row:
        return None
    return {
        "workspaceId": row["workspace_id"],
        "updatedAt": row["updated_at"],
        "workspace": _from_json(row["state_json"]),
    }


def delete_saved_workspace(workspace_id: str) -> bool:
    conn = get_db()
    with _DB_LOCK:
        cur = conn.execute("DELETE FROM workspaces WHERE workspace_id = ?", (workspace_id,))
        conn.commit()
        return cur.rowcount > 0


def load_env_config() -> dict[str, str]:
    cfg: dict[str, str] = {}
    if ENV_PATH.exists():
        for raw_line in ENV_PATH.read_text(encoding="utf-8", errors="replace").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, val = line.split("=", 1)
            cfg[key.strip()] = val.strip().strip('"').strip("'")

    return {
        "base_url": (cfg.get("OPENAI_BASE_URL") or os.environ.get("OPENAI_BASE_URL") or "https://api.openai.com/v1").rstrip("/"),
        "api_key": (cfg.get("OPENAI_API_KEY") or os.environ.get("OPENAI_API_KEY") or "").strip(),
        "endpoint_mode": (cfg.get("OPENAI_ENDPOINT_MODE") or os.environ.get("OPENAI_ENDPOINT_MODE") or "responses").strip().lower(),
        "reasoning_effort": (cfg.get("REASONING_EFFORT") or os.environ.get("REASONING_EFFORT") or "low").strip(),
        "model": (cfg.get("OPENAI_MODEL") or os.environ.get("OPENAI_MODEL") or "gpt-6-sol").strip(),
    }


class DemoHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(PUBLIC_DIR), **kwargs)

    def log_message(self, fmt: str, *args) -> None:
        sys.stdout.write(f"[server] {self.address_string()} - {fmt % args}\n")
        sys.stdout.flush()

    def _send_json(self, status: int, payload: dict, extra_headers: dict[str, str] | None = None) -> None:
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        if extra_headers:
            for k, v in extra_headers.items():
                self.send_header(k, v)
        self.end_headers()
        self.wfile.write(raw)

    def _read_json_body(self) -> dict:
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0:
            return {}
        return json.loads(self.rfile.read(length).decode("utf-8"))

    def do_GET(self) -> None:
        parsed_url = urllib.parse.urlsplit(self.path)
        path = parsed_url.path
        qs = urllib.parse.parse_qs(parsed_url.query)

        if path == "/api/status":
            cfg = load_env_config()
            self._send_json(
                200,
                {
                    "liveEnabled": bool(cfg["api_key"]),
                    "model": cfg["model"],
                    "traceDbPath": str(DB_PATH),
                },
            )
            return

        if path == "/api/traces":
            limit = int(qs.get("limit", ["50"])[0] or "50")
            session_id = qs.get("sessionId", [None])[0]
            data = query_traces(limit=limit, session_id=session_id)
            self._send_json(200, {"ok": True, **data})
            return

        if path == "/api/traces/export":
            session_id = qs.get("sessionId", [None])[0]
            data = query_traces(limit=500, session_id=session_id)
            stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
            filename = f"tempo_traces_{stamp}.json"
            self._send_json(
                200,
                {"exportedAt": _utc_now_iso(), **data},
                extra_headers={"Content-Disposition": f'attachment; filename="{filename}"'},
            )
            return

        if path == "/api/workspaces":
            limit = int(qs.get("limit", ["50"])[0] or "50")
            self._send_json(200, {"ok": True, "workspaces": list_saved_workspaces(limit=limit)})
            return

        if path.startswith("/api/workspaces/"):
            ws_id = urllib.parse.unquote(path[len("/api/workspaces/"):]).strip("/")
            found = get_saved_workspace(ws_id)
            if not found:
                self._send_json(404, {"ok": False, "error": "Workspace not found"})
                return
            self._send_json(200, {"ok": True, **found})
            return

        super().do_GET()

    def do_POST(self) -> None:
        if self.path == "/api/llm":
            self._handle_llm_call()
        elif self.path == "/api/traces/commit":
            self._handle_trace_commit()
        elif self.path == "/api/events":
            self._handle_ui_event()
        elif self.path == "/api/workspaces/save":
            self._handle_workspace_save()
        else:
            self._send_json(404, {"error": f"Unknown endpoint: {self.path}"})

    def do_DELETE(self) -> None:
        parsed_url = urllib.parse.urlsplit(self.path)
        path = parsed_url.path
        if path.startswith("/api/workspaces/"):
            ws_id = urllib.parse.unquote(path[len("/api/workspaces/"):]).strip("/")
            deleted = delete_saved_workspace(ws_id)
            self._send_json(200 if deleted else 404, {"ok": deleted, "workspaceId": ws_id})
            return
        self._send_json(404, {"error": f"Unknown endpoint: {self.path}"})

    def _handle_workspace_save(self) -> None:
        try:
            body = self._read_json_body()
            res = save_workspace_snapshot(body)
            self._send_json(200, {"ok": True, **res})
        except Exception as exc:
            self._send_json(400, {"ok": False, "error": str(exc)})

    def _handle_trace_commit(self) -> None:
        try:
            body = self._read_json_body()
            trace_id = commit_trace_application(body)
            self._send_json(200, {"ok": True, "traceId": trace_id})
        except Exception as exc:
            self._send_json(400, {"ok": False, "error": str(exc)})

    def _handle_ui_event(self) -> None:
        try:
            body = self._read_json_body()
            record_ui_event(body)
            self._send_json(200, {"ok": True})
        except Exception as exc:
            self._send_json(400, {"ok": False, "error": str(exc)})

    def _handle_llm_call(self) -> None:
        cfg = load_env_config()
        if not cfg["api_key"]:
            self._send_json(400, {"ok": False, "error": "OPENAI_API_KEY is empty in .env"})
            return

        try:
            body = self._read_json_body()
        except Exception as exc:
            self._send_json(400, {"ok": False, "error": f"Invalid JSON request body: {exc}"})
            return

        trace_id = (body.get("traceId") or "").strip() or f"tr-{uuid.uuid4().hex[:12]}"
        session_id = body.get("sessionId")
        meta = body.get("meta") if isinstance(body.get("meta"), dict) else {}

        model = cfg["model"]
        system_prompt = body.get("systemPrompt") or ""
        user_prompt = body.get("userPrompt") or ""
        image_data_url = body.get("imageDataUrl")
        include_reasoning = body.get("includeReasoning", True)

        mode = cfg["endpoint_mode"]
        effort = cfg["reasoning_effort"]
        base_url = cfg["base_url"]

        if mode == "responses":
            endpoint_path = "/responses"
            user_content = [{"type": "input_text", "text": user_prompt}]
            if image_data_url:
                user_content.append({"type": "input_image", "image_url": image_data_url})
            payload: dict = {
                "model": model,
                "input": [
                    {"role": "system", "content": [{"type": "input_text", "text": system_prompt}]},
                    {"role": "user", "content": user_content},
                ],
            }
            if include_reasoning and effort:
                payload["reasoning"] = {"effort": effort}
        else:
            endpoint_path = "/chat/completions"
            user_content_chat = (
                [
                    {"type": "text", "text": user_prompt},
                    {"type": "image_url", "image_url": {"url": image_data_url}},
                ]
                if image_data_url
                else user_prompt
            )
            payload = {
                "model": model,
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_content_chat},
                ],
            }
            if include_reasoning and effort:
                payload["reasoning_effort"] = effort

        target_url = f"{base_url}{endpoint_path}"
        req_bytes = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        req = urllib.request.Request(
            target_url,
            data=req_bytes,
            method="POST",
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {cfg['api_key']}",
                "Accept": "application/json",
                "User-Agent": "Tempo-RQ2-Prototype/1.0",
            },
        )

        started = time.perf_counter()
        try:
            with urllib.request.urlopen(req, timeout=90) as resp:
                resp_text = resp.read().decode("utf-8", errors="replace")
                duration_ms = int((time.perf_counter() - started) * 1000)
                try:
                    parsed = json.loads(resp_text)
                except json.JSONDecodeError:
                    parsed = {"raw_text": resp_text}
                record_llm_exchange(
                    trace_id=trace_id,
                    session_id=session_id,
                    mode="live",
                    model=model,
                    endpoint_mode=mode,
                    duration_ms=duration_ms,
                    status="ok",
                    input_source=meta.get("inputSource"),
                    user_input=meta.get("userInput"),
                    has_image=bool(image_data_url or meta.get("hasImage")),
                    before_state=meta.get("beforeState"),
                    system_prompt=system_prompt,
                    user_prompt=user_prompt,
                    raw_response=parsed,
                )
                self._send_json(resp.status, {"ok": True, "traceId": trace_id, "data": parsed})
        except urllib.error.HTTPError as http_err:
            duration_ms = int((time.perf_counter() - started) * 1000)
            err_body = http_err.read().decode("utf-8", errors="replace")
            try:
                err_json = json.loads(err_body)
            except json.JSONDecodeError:
                err_json = {"message": err_body}
            record_llm_exchange(
                trace_id=trace_id,
                session_id=session_id,
                mode="live",
                model=model,
                endpoint_mode=mode,
                duration_ms=duration_ms,
                status=f"http_{http_err.code}",
                input_source=meta.get("inputSource"),
                user_input=meta.get("userInput"),
                has_image=bool(image_data_url or meta.get("hasImage")),
                before_state=meta.get("beforeState"),
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                raw_response=err_json,
            )
            self._send_json(http_err.code, {"ok": False, "traceId": trace_id, "status": http_err.code, "error": err_json})
        except Exception as exc:
            duration_ms = int((time.perf_counter() - started) * 1000)
            record_llm_exchange(
                trace_id=trace_id,
                session_id=session_id,
                mode="live",
                model=model,
                endpoint_mode=mode,
                duration_ms=duration_ms,
                status="error",
                input_source=meta.get("inputSource"),
                user_input=meta.get("userInput"),
                has_image=bool(image_data_url or meta.get("hasImage")),
                before_state=meta.get("beforeState"),
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                raw_response={"error": str(exc)},
            )
            self._send_json(502, {"ok": False, "traceId": trace_id, "error": str(exc)})


def main() -> None:
    PUBLIC_DIR.mkdir(parents=True, exist_ok=True)
    init_db()
    port = DEFAULT_PORT
    if len(sys.argv) > 1:
        port = int(sys.argv[1])
    server = ThreadingHTTPServer(("127.0.0.1", port), DemoHandler)
    print(f"RQ2 Adaptive Workspace Demo running at http://localhost:{port}")
    print(f"Trace database ready at {DB_PATH}")
    sys.stdout.flush()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down server.")
        server.server_close()


if __name__ == "__main__":
    main()
