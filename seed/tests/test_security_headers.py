"""T-018/T-019a: per-environment Cloudflare Pages security headers.

The committed sources are `web/headers/_headers.dev` and `_headers.prod`.
The build copies the selected template to `web/dist/_headers`; Vite no longer
copies a `web/public/_headers` file. These tests parse both templates so a
clean checkout can run `make check` without a build or an env file.
"""

from __future__ import annotations

from pathlib import Path

import pytest

HEADERS_DIR = Path(__file__).resolve().parents[2] / "web" / "headers"
HOSTS = {
    "dev": "gwjyptxnlhbzzzqbpwbg.supabase.co",
    "prod": "uuujfqygazlmtmiyxnkc.supabase.co",
}
OTHER = {"dev": "prod", "prod": "dev"}
ENVIRONMENTS = ("dev", "prod")

CSP = (
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
    "img-src 'self' data:; font-src 'self'; "
    "connect-src 'self' "
    "https://{host} wss://{host}; "
    "frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
)


def parse_headers(env: str) -> dict[str, str]:
    path = HEADERS_DIR / f"_headers.{env}"
    lines = path.read_text(encoding="utf-8").splitlines()
    assert lines and lines[0] == f"# env: {env}", (
        f"{path.name} must start with the environment stamp '# env: {env}'"
    )
    assert lines[1].strip() == "/*", "second line must be the /* path block"
    headers: dict[str, str] = {}
    for line in lines[2:]:
        assert line.startswith("  ") and not line.startswith("   "), (
            f"header line must be indented by exactly two spaces: {line!r}"
        )
        key, sep, value = line[2:].partition(":")
        assert sep and key and value.strip(), f"malformed header line: {line!r}"
        assert key not in headers, f"duplicate header: {key}"
        headers[key] = value.strip()
    return headers


def expected_csp(env: str) -> str:
    return CSP.format(host=HOSTS[env])


@pytest.mark.parametrize("env", ENVIRONMENTS)
def test_each_environment_is_one_valid_cloudflare_block(env: str) -> None:
    headers = parse_headers(env)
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


@pytest.mark.parametrize("env", ENVIRONMENTS)
def test_hsts_is_long_lived(env: str) -> None:
    hsts = parse_headers(env)["Strict-Transport-Security"]
    assert hsts == "max-age=31536000; includeSubDomains"
    assert "max-age=0" not in hsts


@pytest.mark.parametrize("env", ENVIRONMENTS)
def test_csp_is_exact_and_has_no_wildcards_or_remote_script(env: str) -> None:
    csp = parse_headers(env)["Content-Security-Policy"]
    assert "*" not in csp
    assert "'unsafe-eval'" not in csp
    assert "http://" not in csp
    assert csp == expected_csp(env)


@pytest.mark.parametrize("env", ENVIRONMENTS)
def test_csp_directives_are_not_weakened(env: str) -> None:
    csp = parse_headers(env)["Content-Security-Policy"]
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
    assert directives["connect-src"] == [
        "'self'",
        f"https://{HOSTS[env]}",
        f"wss://{HOSTS[env]}",
    ]


@pytest.mark.parametrize("env", ENVIRONMENTS)
def test_each_environment_cannot_connect_to_the_other_supabase_project(env: str) -> None:
    csp = parse_headers(env)["Content-Security-Policy"]
    assert HOSTS[env] in csp
    assert HOSTS[OTHER[env]] not in csp


def test_non_csp_headers_are_identical_across_environments() -> None:
    dev = parse_headers("dev")
    prod = parse_headers("prod")
    dev.pop("Content-Security-Policy")
    prod.pop("Content-Security-Policy")
    assert dev == prod
