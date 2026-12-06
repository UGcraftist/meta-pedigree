"""T-018: no client/probe log statement interpolates a credential.

This is a static guard, not a claim about Supabase's server logs: server-side
logs need a Management API token that this repo deliberately does not hold.
"""

from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FILES = [
    *sorted((ROOT / "seed").glob("*.mjs")),
    ROOT / "web" / "src" / "auth" / "AuthProvider.tsx",
    ROOT / "web" / "src" / "features" / "auth" / "LoginScreen.tsx",
    ROOT / "web" / "src" / "lib" / "supabase.ts",
]

# A credential interpolated into console.log/error/warn. Environment-variable
# NAMES in messages are allowed; their values are not.
LOG_CREDENTIAL = re.compile(
    r"console\.(?:log|error|warn)\([^\n]*\$\{\s*"
    r"(?:password|access_token|accessToken|refresh_token|refreshToken|"
    r"anon|anonKey|service|serviceKey|authorization|apikey)\b",
    re.IGNORECASE,
)


def test_no_log_statement_interpolates_a_credential() -> None:
    hits: list[str] = []
    for path in FILES:
        if not path.exists():
            continue
        for number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
            if LOG_CREDENTIAL.search(line):
                hits.append(f"{path.relative_to(ROOT)}:{number}: {line.strip()}")
    assert not hits, "credential interpolated into a log statement:\n" + "\n".join(hits)
