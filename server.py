"""Local dev & API proxy server for the RQ2 Adaptive Workspace Demo.

Serves static files from ./public and proxies LLM / transcription calls to
OpenAI-compatible endpoints (/v1/responses, /v1/chat/completions, /v1/audio/transcriptions)
without browser CORS issues.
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
DEFAULT_PORT = int(os.environ.get("PORT", "8765"))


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
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(raw)

    def do_POST(self) -> None:
        if self.path == "/api/proxy":
            self._handle_llm_proxy()
        else:
            self._send_json(404, {"error": f"Unknown endpoint: {self.path}"})

    def _handle_llm_proxy(self) -> None:
        try:
            length = int(self.headers.get("Content-Length", "0"))
            body = json.loads(self.rfile.read(length).decode("utf-8"))
        except Exception as exc:
            self._send_json(400, {"error": f"Invalid JSON request body: {exc}"})
            return

        base_url = (body.get("baseUrl") or "https://api.openai.com/v1").rstrip("/")
        api_key = (body.get("apiKey") or os.environ.get("OPENAI_API_KEY") or "").strip()
        endpoint_path = (body.get("endpointPath") or "/responses").strip()
        payload = body.get("payload") or {}

        if not api_key:
            self._send_json(400, {"error": "Missing API key. Open API Settings to configure your key or enable Simulation mode."})
            return

        if not endpoint_path.startswith("/"):
            endpoint_path = "/" + endpoint_path

        # Avoid duplicate /v1 if base_url already ends with /v1 and endpoint_path starts with /v1/
        if base_url.endswith("/v1") and endpoint_path.startswith("/v1/"):
            endpoint_path = endpoint_path[3:]

        target_url = f"{base_url}{endpoint_path}"
        req_bytes = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        req = urllib.request.Request(
            target_url,
            data=req_bytes,
            method="POST",
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {api_key}",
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
                self._send_json(resp.status, {"ok": True, "targetUrl": target_url, "data": parsed})
        except urllib.error.HTTPError as http_err:
            err_body = http_err.read().decode("utf-8", errors="replace")
            try:
                err_json = json.loads(err_body)
            except json.JSONDecodeError:
                err_json = {"message": err_body}
            self._send_json(
                http_err.code,
                {
                    "ok": False,
                    "targetUrl": target_url,
                    "status": http_err.code,
                    "error": err_json,
                },
            )
        except Exception as exc:
            self._send_json(502, {"ok": False, "targetUrl": target_url, "error": str(exc)})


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
