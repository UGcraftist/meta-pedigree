"""T-018: Cloudflare Pages security headers must be structurally valid.

The previous version used substring checks, so an unindented header, a changed
path, HSTS max-age=0, a missing style-src or an added remote script host passed.
This parser checks the actual shape Cloudflare Pages applies.
"""

from __future__ import annotations

from pathlib import Path

HEADERS = Path(__file__).resolve().parents[2] / "web" / "public" / "_headers"

CSP = (
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
    "img-src 'self' data:; font-src 'self'; "
    "connect-src 'self' "
    "https://gwjyptxnlhbzzzqbpwbg.supabase.co wss://gwjyptxnlhbzzzqbpwbg.supabase.co "
    "https://uuujfqygazlmtmiyxnkc.supabase.co wss://uuujfqygazlmtmiyxnkc.supabase.co; "
    "frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
)


def parse_headers() -> dict[str, str]:
    lines = HEADERS.read_text(encoding="utf-8").splitlines()
    assert lines and lines[0].strip() == "/*", "first line must be the /* path block"
    headers: dict[str, str] = {}
    for line in lines[1:]:
        assert line.startswith("  ") and not line.startswith("   "), (
            f"header line must be indented by exactly two spaces: {line!r}"
        )
        key, sep, value = line[2:].partition(":")
        assert sep and key and value.strip(), f"malformed header line: {line!r}"
        assert key not in headers, f"duplicate header: {key}"
        headers[key] = value.strip()
    return headers


def test_headers_are_one_valid_cloudflare_block() -> None:
    headers = parse_headers()
    assert set(headers) == {
        "Content-Security-Policy",
        "Strict-Transport-Security",
        "X-Content-Type-Options",
        "X-Frame-Options",
        "Referrer-Policy",
        "Permissions-Policy",
    }
    assert headers["X-Content-Type-Options"] == "nosniff"
    assert headers["X-Frame-Options"] == "DENY"
    assert headers["Referrer-Policy"] == "strict-origin-when-cross-origin"
    assert headers["Permissions-Policy"] == "camera=(), microphone=(), geolocation=()"


def test_hsts_is_long_lived() -> None:
    hsts = parse_headers()["Strict-Transport-Security"]
    assert hsts == "max-age=31536000; includeSubDomains"
    assert "max-age=0" not in hsts


def test_csp_is_exact_and_has_no_wildcards_or_remote_script() -> None:
    csp = parse_headers()["Content-Security-Policy"]
    assert "*" not in csp
    assert "'unsafe-eval'" not in csp
    assert "http://" not in csp
    assert csp == CSP


def test_csp_directives_are_not_weakened() -> None:
    csp = parse_headers()["Content-Security-Policy"]
    directives: dict[str, list[str]] = {}
    for part in csp.split(";"):
        words = part.split()
        if words:
            directives[words[0]] = words[1:]
    assert directives["default-src"] == ["'self'"]
    assert directives["script-src"] == ["'self'"]
    assert directives["style-src"] == ["'self'", "'unsafe-inline'"]
    assert directives["img-src"] == ["'self'", "data:"]
    assert directives["font-src"] == ["'self'"]
    assert directives["frame-ancestors"] == ["'none'"]
    assert directives["base-uri"] == ["'self'"]
    assert directives["form-action"] == ["'self'"]
    # Only the two known Supabase projects (HTTPS + WSS each).
    assert directives["connect-src"] == [
        "'self'",
        "https://gwjyptxnlhbzzzqbpwbg.supabase.co",
        "wss://gwjyptxnlhbzzzqbpwbg.supabase.co",
        "https://uuujfqygazlmtmiyxnkc.supabase.co",
        "wss://uuujfqygazlmtmiyxnkc.supabase.co",
    ]
