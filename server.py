"""Local dev & backend LLM gateway for the RQ2 Adaptive Workspace Demo.

Reads API credentials strictly from ./demo/.env on the server side so no API keys,
URLs, or configuration forms ever appear in the web UI.
"""

from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent
PUBLIC_DIR = ROOT_DIR / "public"
ENV_PATH = ROOT_DIR / ".env"
DEFAULT_PORT = int(os.environ.get("PORT", "8765"))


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
        "fast_model": (cfg.get("FAST_MODEL") or os.environ.get("FAST_MODEL") or "gpt-6-luna").strip(),
        "main_model": (cfg.get("MAIN_MODEL") or os.environ.get("MAIN_MODEL") or "gpt-6-sol").strip(),
    }


class DemoHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(PUBLIC_DIR), **kwargs)

    def log_message(self, fmt: str, *args) -> None:
        sys.stdout.write(f"[server] {self.address_string()} - {fmt % args}\n")
        sys.stdout.flush()

    def _send_json(self, status: int, payload: dict) -> None:
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(raw.__len__()))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self) -> None:
        if self.path.startswith("/api/status"):
            cfg = load_env_config()
            self._send_json(
                200,
                {
                    "liveEnabled": bool(cfg["api_key"]),
                    "fastModel": cfg["fast_model"],
                    "mainModel": cfg["main_model"],
                },
            )
            return
        super().do_GET()

    def do_POST(self) -> None:
        if self.path == "/api/llm":
            self._handle_llm_call()
        else:
            self._send_json(404, {"error": f"Unknown endpoint: {self.path}"})

    def _handle_llm_call(self) -> None:
        cfg = load_env_config()
        if not cfg["api_key"]:
            self._send_json(400, {"ok": False, "error": "OPENAI_API_KEY is empty in .env"})
            return

        try:
            length = int(self.headers.get("Content-Length", "0"))
            body = json.loads(self.rfile.read(length).decode("utf-8"))
        except Exception as exc:
            self._send_json(400, {"ok": False, "error": f"Invalid JSON request body: {exc}"})
            return

        tier = body.get("tier") or "main"  # "fast" | "main"
        model = cfg["fast_model"] if tier == "fast" else cfg["main_model"]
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

        try:
            with urllib.request.urlopen(req, timeout=90) as resp:
                resp_text = resp.read().decode("utf-8", errors="replace")
                try:
                    parsed = json.loads(resp_text)
                except json.JSONDecodeError:
                    parsed = {"raw_text": resp_text}
                self._send_json(resp.status, {"ok": True, "data": parsed})
        except urllib.error.HTTPError as http_err:
            err_body = http_err.read().decode("utf-8", errors="replace")
            try:
                err_json = json.loads(err_body)
            except json.JSONDecodeError:
                err_json = {"message": err_body}
            self._send_json(http_err.code, {"ok": False, "status": http_err.code, "error": err_json})
        except Exception as exc:
            self._send_json(502, {"ok": False, "error": str(exc)})


def main() -> None:
    PUBLIC_DIR.mkdir(parents=True, exist_ok=True)
    port = DEFAULT_PORT
    if len(sys.argv) > 1:
        port = int(sys.argv[1])
    server = ThreadingHTTPServer(("127.0.0.1", port), DemoHandler)
    print(f"RQ2 Adaptive Workspace Demo running at http://localhost:{port}")
    sys.stdout.flush()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down server.")
        server.server_close()


if __name__ == "__main__":
    main()
