"""T-018: the tokenless 401 probe must fail closed and not log the credential.

Runs the real Node probe against a local HTTP server, so `make check` covers the
request-shape logic without Supabase credentials. The server answers 401 to
every `/rest/v1/*` request and returns one editor for the optional Auth
inventory.
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import threading

import pytest

ROOT = Path(__file__).resolve().parents[2]
PROBE = ROOT / "seed" / "security_probe.mjs"
ANON_KEY = "test-anon-key-must-not-be-logged"


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_args) -> None:
        pass

    def _reply(self, status: int, payload: dict) -> None:
        body = json.dumps(payload).encode()
        self.send_response(status)
        self.send_header("content-type", "application/json")
        self.send_header("content-length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:
        if self.path.startswith("/auth/v1/admin/users"):
            self._reply(200, {"users": [{"app_metadata": {"role": "editor"}}]})
        else:
            self._reply(401, {"message": "No API key found in request"})

    def do_POST(self) -> None:
        self._reply(401, {"message": "No API key found in request"})


def test_security_probe_tokenless_and_log_hygiene() -> None:
    node = shutil.which("node")
    if not node:
        pytest.skip("node is not available")

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        env = os.environ.copy()
        env.update(
            {
                "SUPABASE_URL": f"http://127.0.0.1:{server.server_port}",
                "SUPABASE_ANON_KEY": ANON_KEY,
                "SUPABASE_SERVICE_ROLE_KEY": "test-service-role-key",
            }
        )
        result = subprocess.run(
            [node, str(PROBE)],
            cwd=ROOT,
            env=env,
            text=True,
            capture_output=True,
            timeout=30,
        )
    finally:
        server.shutdown()
        server.server_close()

    output = result.stdout + result.stderr
    assert result.returncode == 0, output
    assert "tokenless GET tree_nodes: HTTP 401" in output
    assert "tokenless POST rpc/facts_for: HTTP 401" in output
    assert "invalid Bearer: HTTP 401" in output
    assert "no credential is echoed" in output
    # The probe must not print the anon or service key it was given.
    assert ANON_KEY not in output
    assert "test-service-role-key" not in output
