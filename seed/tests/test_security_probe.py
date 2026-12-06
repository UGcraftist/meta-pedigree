"""T-018: the tokenless 401 probe must fail closed and must not log a credential.

The mock records request headers, so it proves the first `tree_nodes` request
really had no `apikey`/`Authorization` (not merely that a 401 came back). A
second, allow-everything mode proves the probe fails on a 200.
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
PROBE = ROOT / "seed" / "security_probe.mjs"
ANON_KEY = "test-anon-key-must-not-be-logged"
SERVICE_KEY = "test-service-role-key-must-not-be-logged"


class Server:
    def __init__(self, mode: str) -> None:
        self.mode = mode
        self.requests: list[dict[str, object]] = []
        outer = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *_args) -> None:
                pass

            def _record(self) -> None:
                outer.requests.append(
                    {"method": self.command, "path": self.path, "headers": dict(self.headers)}
                )

            def _reply(self, status: int, payload: object) -> None:
                body = json.dumps(payload).encode()
                self.send_response(status)
                self.send_header("content-type", "application/json")
                self.send_header("content-length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)

            def do_GET(self) -> None:
                self._record()
                if self.path.startswith("/auth/v1/admin/users"):
                    self._reply(200, {"users": [{"app_metadata": {"role": "editor"}}]})
                elif outer.mode == "allow":
                    self._reply(200, [{"id": "row"}])
                else:
                    self._reply(401, {"message": "No API key found in request"})

            def do_POST(self) -> None:
                self._record()
                if outer.mode == "allow":
                    self._reply(200, [])
                else:
                    self._reply(401, {"message": "No API key found in request"})

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def run(self, probe_env: str = "dev") -> subprocess.CompletedProcess[str]:
        env = {
            key: value
            for key, value in os.environ.items()
            if not key.startswith("SUPABASE_")
        }
        prefix = "SUPABASE_PROD_" if probe_env == "prod" else "SUPABASE_"
        env.update(
            {
                "PROBE_ENV": probe_env,
                "PROBE_ALLOW_LOOPBACK": "1",
                f"{prefix}URL": f"http://127.0.0.1:{self.server.server_port}",
                f"{prefix}ANON_KEY": ANON_KEY,
                f"{prefix}SERVICE_ROLE_KEY": SERVICE_KEY,
            }
        )
        return subprocess.run(
            [shutil.which("node") or "node", str(PROBE)],
            cwd=ROOT,
            env=env,
            text=True,
            capture_output=True,
            timeout=30,
        )

    def close(self) -> None:
        self.server.shutdown()
        self.server.server_close()


def test_probe_sends_no_credential_and_passes_on_401() -> None:
    assert shutil.which("node"), "node is required for the T-018 security probe test"
    server = Server("deny")
    try:
        result = server.run()
    finally:
        server.close()

    output = result.stdout + result.stderr
    assert result.returncode == 0, output
    assert "tokenless GET tree_nodes: HTTP 401" in output
    assert "tokenless POST rpc/facts_for: HTTP 401" in output
    assert "invalid Bearer: HTTP 401" in output
    assert "presented credentials are not echoed" in output
    assert ANON_KEY not in output
    assert SERVICE_KEY not in output

    for method, path in (
        ("GET", "/rest/v1/tree_nodes?select=id&limit=1"),
        ("POST", "/rest/v1/rpc/facts_for"),
    ):
        request = next(r for r in server.requests if r["method"] == method and r["path"] == path)
        headers = {k.lower() for k in request["headers"]}  # type: ignore[union-attr]
        assert "apikey" not in headers, f"{method} {path} leaked apikey"
        assert "authorization" not in headers, f"{method} {path} leaked authorization"


def test_probe_fails_when_tokenless_request_returns_200() -> None:
    assert shutil.which("node"), "node is required for the T-018 security probe test"
    server = Server("allow")
    try:
        result = server.run()
    finally:
        server.close()

    output = result.stdout + result.stderr
    assert result.returncode != 0, output
    assert "tokenless GET tree_nodes: expected 401" in output
    assert "security-probe failed" in output


def test_probe_can_select_prod_variables() -> None:
    assert shutil.which("node"), "node is required for the T-018 security probe test"
    server = Server("deny")
    try:
        result = server.run("prod")
    finally:
        server.close()

    output = result.stdout + result.stderr
    assert result.returncode == 0, output
    assert "security probe: prod" in output
    assert server.requests
    assert any("/rest/v1/tree_nodes" in str(r["path"]) for r in server.requests)
    assert ANON_KEY not in output
    assert SERVICE_KEY not in output


def test_probe_rejects_a_non_prod_url_in_prod_mode() -> None:
    assert shutil.which("node"), "node is required for the T-018 security probe test"
    env = {
        key: value
        for key, value in os.environ.items()
        if not key.startswith("SUPABASE_")
    }
    env.pop("PROBE_ALLOW_LOOPBACK", None)
    env.update(
        {
            "PROBE_ENV": "prod",
            "SUPABASE_PROD_URL": "https://gwjyptxnlhbzzzqbpwbg.supabase.co",
            "SUPABASE_PROD_ANON_KEY": "fake-anon",
        }
    )
    result = subprocess.run(
        [shutil.which("node") or "node", str(PROBE)],
        cwd=ROOT,
        env=env,
        text=True,
        capture_output=True,
        timeout=30,
    )
    output = result.stdout + result.stderr
    assert result.returncode == 2, output
    assert "PROBE_ENV=prod must target uuujfqygazlmtmiyxnkc.supabase.co" in output


def test_probe_rejects_loopback_in_prod_mode_without_the_mock_flag() -> None:
    assert shutil.which("node"), "node is required for the T-018 security probe test"
    env = {
        key: value
        for key, value in os.environ.items()
        if not key.startswith("SUPABASE_")
    }
    env.pop("PROBE_ALLOW_LOOPBACK", None)
    env.update(
        {
            "PROBE_ENV": "prod",
            "SUPABASE_PROD_URL": "http://127.0.0.1:1",
            "SUPABASE_PROD_ANON_KEY": "fake-anon",
        }
    )
    result = subprocess.run(
        [shutil.which("node") or "node", str(PROBE)],
        cwd=ROOT,
        env=env,
        text=True,
        capture_output=True,
        timeout=30,
    )
    output = result.stdout + result.stderr
    assert result.returncode == 2, output
    assert "PROBE_ENV=prod must target uuujfqygazlmtmiyxnkc.supabase.co (got 127.0.0.1)" in output
