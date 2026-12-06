"""T-019a: the preview deploy must refuse the production branch.

The guard is checked by the shell script before it reads `.env` or builds, so
this runs on a clean checkout without credentials.
"""

from __future__ import annotations

import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "web" / "scripts" / "deploy-preview.sh"


def _check(branch: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        ["bash", str(SCRIPT), "--check-branch", branch],
        cwd=ROOT,
        text=True,
        capture_output=True,
        check=False,
    )


def test_production_branch_is_refused() -> None:
    result = _check("master")
    assert result.returncode == 2
    assert "refusing production branch" in result.stderr
    assert "T-019b" in result.stderr


def test_preview_branch_is_accepted() -> None:
    result = _check("preview")
    assert result.returncode == 0
    assert "branch guard ok: preview" in result.stdout
