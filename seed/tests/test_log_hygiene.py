"""T-018: no client/probe log statement prints a credential.

This is a static guard, not a claim about Supabase's server logs: server-side
logs need a Management API token that this repo deliberately does not hold.
The guard has a positive control so it cannot silently pass because it scans
no files or no longer matches anything.
"""

from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CREDENTIAL = (
    "password|access_token|accessToken|refresh_token|refreshToken|"
    "anon|anonKey|service|serviceKey|authorization|apikey|session\\.access_token"
)
# Only an interpolated credential or a bare identifier in argument position:
# a message that merely contains the word "password" is not a leak.
CRED_RE = rf"(?<!\w)(?:{CREDENTIAL})(?!\w)"
LOG_INTERPOLATED = re.compile(
    rf"console\.(?:log|error|warn|debug|info)\([^\n]*\$\{{[^}}]*{CRED_RE}[^}}]*\}}",
    re.IGNORECASE,
)
LOG_FIRST_ARG = re.compile(
    rf"console\.(?:log|error|warn|debug|info)\(\s*{CRED_RE}\s*[,)]",
    re.IGNORECASE,
)
LOG_LATER_ARG = re.compile(
    rf"console\.(?:log|error|warn|debug|info)\([^)\n]*,\s*{CRED_RE}\s*[,)]",
    re.IGNORECASE,
)



def source_files() -> list[Path]:
    files = [*sorted((ROOT / "seed").glob("*.mjs"))]
    files.extend(sorted((ROOT / "web" / "src").rglob("*.ts")))
    files.extend(sorted((ROOT / "web" / "src").rglob("*.tsx")))
    return files


def hits_in(paths: list[Path]) -> list[str]:
    hits: list[str] = []
    for path in paths:
        for number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
            if any(p.search(line) for p in (LOG_INTERPOLATED, LOG_FIRST_ARG, LOG_LATER_ARG)):
                shown = path.relative_to(ROOT) if path.is_relative_to(ROOT) else path
                hits.append(f"{shown}:{number}: {line.strip()}")
    return hits


def test_guard_scans_the_real_sources_and_has_a_positive_control() -> None:
    files = source_files()
    assert files, "log-hygiene guard found no source files"
    assert ROOT / "web" / "src" / "features" / "entry" / "model.ts" in files
    assert hits_in(files) == []


def test_guard_can_fail(tmp_path: Path) -> None:
    sample = tmp_path / "leak.ts"
    sample.write_text("console.log(`${session.access_token}`);\nconsole.error(password);\n", encoding="utf-8")
    assert len(hits_in([sample])) == 2
