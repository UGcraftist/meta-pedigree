"""T-019a: the preview deploy must refuse the production branch.

The guard is checked by the shell script before it reads `.env` or builds, so
this runs on a clean checkout without credentials.
"""

from __future__ import annotations

import os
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


PROD_SCRIPT = ROOT / "web" / "scripts" / "deploy-prod.sh"


def _prod_check(env_file: Path) -> subprocess.CompletedProcess[str]:
    env = os.environ.copy()
    env.update(
        {
            "CLOUDFLARE_API_TOKEN": "test-token",
            "CLOUDFLARE_ACCOUNT_ID": "test-account",
            "PROD_ENV_FILE": str(env_file),
        }
    )
    return subprocess.run(
        ["bash", str(PROD_SCRIPT), "--check-config"],
        cwd=ROOT,
        env=env,
        text=True,
        capture_output=True,
        check=False,
    )


def _prod_branch_check(branch: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        ["bash", str(PROD_SCRIPT), "--check-branch", branch],
        cwd=ROOT,
        text=True,
        capture_output=True,
        check=False,
    )


def test_prod_branch_accepts_master() -> None:
    result = _prod_branch_check("master")
    assert result.returncode == 0
    assert "branch guard ok: master" in result.stdout


def test_prod_branch_refuses_feature_branch() -> None:
    result = _prod_branch_check("feat/T-019b-prod-deploy")
    assert result.returncode == 2
    assert "refusing to deploy from branch" in result.stderr
    assert "merge first" in result.stderr


def test_prod_config_rejects_missing_prod_env(tmp_path: Path) -> None:
    result = _prod_check(tmp_path / "missing.env")
    assert result.returncode == 2
    assert "web/.env.prod.local is missing" in result.stderr


def test_prod_config_rejects_dev_project(tmp_path: Path) -> None:
    env_file = tmp_path / "prod.env"
    env_file.write_text(
        "VITE_SUPABASE_URL=https://gwjyptxnlhbzzzqbpwbg.supabase.co\n"
        "VITE_SUPABASE_ANON_KEY=fake\n"
    )
    result = _prod_check(env_file)
    assert result.returncode == 2
    assert "must point at the prod Supabase project" in result.stderr


def test_prod_config_accepts_prod_project(tmp_path: Path) -> None:
    env_file = tmp_path / "prod.env"
    env_file.write_text(
        "VITE_SUPABASE_URL=https://uuujfqygazlmtmiyxnkc.supabase.co\n"
        "VITE_SUPABASE_ANON_KEY=fake\n"
    )
    result = _prod_check(env_file)
    assert result.returncode == 0, result.stderr
    assert "prod deploy config ok" in result.stdout
