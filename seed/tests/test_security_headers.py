"""T-018: Cloudflare Pages security headers must be present in the build input."""

from __future__ import annotations

from pathlib import Path

HEADERS = Path(__file__).resolve().parents[2] / "web" / "public" / "_headers"


def test_security_headers_are_declared() -> None:
    text = HEADERS.read_text(encoding="utf-8")
    required = [
        "Content-Security-Policy:",
        "Strict-Transport-Security:",
        "X-Content-Type-Options: nosniff",
        "X-Frame-Options: DENY",
        "Referrer-Policy: strict-origin-when-cross-origin",
        "Permissions-Policy: camera=(), microphone=(), geolocation=()",
    ]
    for line in required:
        assert line in text, f"missing security header: {line}"


def test_csp_blocks_framing_and_remote_script() -> None:
    text = HEADERS.read_text(encoding="utf-8")
    csp = next(line for line in text.splitlines() if line.strip().startswith("Content-Security-Policy:"))
    assert "frame-ancestors 'none'" in csp
    assert "default-src 'self'" in csp
    assert "script-src 'self'" in csp
    assert "connect-src 'self' https://*.supabase.co wss://*.supabase.co" in csp
    assert "'unsafe-eval'" not in csp


def test_csp_allows_supabase_auth_and_realtime() -> None:
    csp = next(
        line
        for line in HEADERS.read_text(encoding="utf-8").splitlines()
        if line.strip().startswith("Content-Security-Policy:")
    )
    assert "https://*.supabase.co" in csp  # auth/PostgREST
    assert "wss://*.supabase.co" in csp  # realtime
