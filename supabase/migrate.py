"""Apply one committed migration file byte-for-byte (DR-0010).

The file is the transaction authority.  The script never rewrites, reformats,
splits or concatenates the bytes.  A file without its own transaction gets a
separate BEGIN/COMMIT on the same connection; the file's bytes are still sent
once, unchanged, and the receipt's two hashes stay equal.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import subprocess
import sys
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import unquote, urlsplit

import psycopg

ROOT = Path(__file__).resolve().parents[1]
MIGRATIONS = ROOT / "supabase" / "migrations"
RECEIPTS = ROOT / "supabase" / "receipts"
ENVIRONMENTS = ROOT / "supabase" / "environments.json"
FILENAME = re.compile(r"^(?P<version>\d{4})_(?P<name>[a-z0-9_]+)\.sql$")
DB_URL_VARS = {
    "dev": "SUPABASE_DB_URL",
    "prod": "SUPABASE_PROD_DB_URL",
}
CI_VARS = (
    "CI",
    "GITHUB_ACTIONS",
    "GITLAB_CI",
    "BUILDKITE",
    "CONTINUOUS_INTEGRATION",
    "TF_BUILD",
)
BOM = b"\xef\xbb\xbf"


class MigrationError(RuntimeError):
    """A guard refused the apply, or the target cannot be used."""


def read_dotenv(path: Path = ROOT / ".env") -> dict[str, str]:
    values: dict[str, str] = {}
    if not path.exists():
        return values
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        values[key.strip()] = value.strip()
    return values


def env_value(key: str, dotenv: dict[str, str]) -> str | None:
    return os.environ.get(key) or dotenv.get(key)


def db_url_for_env(env: str, dotenv: dict[str, str]) -> str:
    """Select the environment-specific URL; never fall back across environments."""
    key = DB_URL_VARS[env]
    url = env_value(key, dotenv)
    if not url:
        raise MigrationError(f"{key} is not set (local .env only)")
    return url


def check_prod_confirmation(env: str, confirmation: str | None, expected: dict[str, dict[str, str]]) -> None:
    """Prod is a one-way door: require the project ref typed explicitly."""
    if env != "prod":
        return
    project_ref = expected.get("prod", {}).get("project_ref")
    if confirmation != project_ref:
        raise MigrationError(
            "ENV=prod requires --confirm-prod <prod project-ref> "
            f"({project_ref}); got {confirmation!r}"
        )


def git(*args: str) -> bytes:
    result = subprocess.run(
        ["git", *args], cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.PIPE
    )
    if result.returncode != 0:
        detail = result.stderr.decode("utf-8", "replace").strip().splitlines()
        raise MigrationError(detail[-1] if detail else f"git {' '.join(args)} failed")
    return result.stdout


def git_text(*args: str) -> str:
    return git(*args).decode("utf-8").strip()


def project_ref_from_db_url(url: str) -> str:
    parsed = urlsplit(url)
    host = parsed.hostname or ""
    user = unquote(parsed.username or "")
    match = re.fullmatch(r"postgres\.([a-z0-9]+)", user)
    if match:
        return match.group(1)
    match = re.fullmatch(r"db\.([a-z0-9]+)\.supabase\.co", host)
    if match:
        return match.group(1)
    match = re.fullmatch(r"([a-z0-9]+)\.supabase\.co", host)
    if match:
        return match.group(1)
    raise MigrationError("database URL does not name a Supabase project ref")


def connection_info(url: str) -> tuple[str, bool]:
    """Return (project_ref, pooler) and refuse transaction-mode pooling."""
    parsed = urlsplit(url)
    host = parsed.hostname or ""
    port = parsed.port or 5432
    ref = project_ref_from_db_url(url)
    if host.endswith(".pooler.supabase.com"):
        if port == 6543:
            raise MigrationError(
                "database URL is the transaction-mode pooler (port 6543); "
                "use the session-mode pooler or the direct connection"
            )
        return ref, True
    if re.fullmatch(r"db\.[a-z0-9]+\.supabase\.co", host):
        return ref, False
    if host in {"localhost", "127.0.0.1", "::1"}:
        return ref, False
    raise MigrationError(
        "database URL must use the direct Supabase host or the session-mode pooler"
    )


def _skip_quoted(sql: str, index: int) -> int:
    """Return the index just past a string/identifier/dollar-quoted token."""
    quote = sql[index]
    if quote in {"'", '"'}:
        index += 1
        while index < len(sql):
            if sql[index] == quote:
                if index + 1 < len(sql) and sql[index + 1] == quote:
                    index += 2
                    continue
                return index + 1
            index += 1
        return index
    # Dollar-quoted string: $tag$ ... $tag$ (tag may be empty).
    match = re.match(r"\$[A-Za-z_][A-Za-z0-9_]*\$|\$\$", sql[index:])
    if not match:
        return index + 1
    tag = match.group(0)
    end = sql.find(tag, index + len(tag))
    return len(sql) if end < 0 else end + len(tag)


def split_statements(sql: str) -> list[str]:
    """Split on top-level semicolons, ignoring comments and quoted bodies."""
    statements: list[str] = []
    start = 0
    index = 0
    while index < len(sql):
        if sql.startswith("--", index):
            end = sql.find("\n", index)
            index = len(sql) if end < 0 else end + 1
            continue
        if sql.startswith("/*", index):
            end = sql.find("*/", index + 2)
            index = len(sql) if end < 0 else end + 2
            continue
        char = sql[index]
        if char in {"'", '"', "$"}:
            index = _skip_quoted(sql, index)
            continue
        if char == ";":
            statements.append(sql[start:index])
            start = index + 1
        index += 1
    statements.append(sql[start:])
    return statements


def _first_words(statement: str) -> list[str]:
    clean = statement.lstrip()
    while True:
        if clean.startswith("--"):
            newline = clean.find("\n")
            clean = "" if newline < 0 else clean[newline + 1 :].lstrip()
            continue
        if clean.startswith("/*"):
            end = clean.find("*/", 2)
            clean = "" if end < 0 else clean[end + 2 :].lstrip()
            continue
        break
    return re.findall(r"[A-Za-z_]+", clean.upper())[:3]


def has_own_transaction(sql: str) -> bool:
    """True when the file itself opens and closes a transaction block."""
    opened = False
    closed = False
    for statement in split_statements(sql):
        words = _first_words(statement)
        if not words:
            continue
        if words[0] == "ROLLBACK":
            raise MigrationError("migration files must not contain ROLLBACK")
        if words[0] == "BEGIN" or words[:2] == ["START", "TRANSACTION"]:
            opened = True
        elif words[0] in {"COMMIT", "END"}:
            closed = True
    if opened != closed:
        raise MigrationError("migration opens a transaction without closing it (or vice versa)")
    return opened


def check_bytes(raw: bytes, head_raw: bytes, relpath: str) -> None:
    """Refuse anything that is not the committed, LF-only, BOM-free file."""
    if raw != head_raw:
        raise MigrationError(f"{relpath} differs from its HEAD blob")
    if raw.startswith(BOM):
        raise MigrationError(f"{relpath} starts with a UTF-8 BOM")
    if b"\r" in raw:
        raise MigrationError(f"{relpath} contains CR/LF bytes")
    try:
        raw.decode("utf-8")
    except UnicodeDecodeError as error:
        raise MigrationError(f"{relpath} is not valid UTF-8") from error


def target_metadata(path: Path) -> dict[str, object]:
    resolved = path.resolve()
    try:
        relative = resolved.relative_to(MIGRATIONS.resolve())
    except ValueError as error:
        raise MigrationError("the file must live under supabase/migrations") from error
    match = FILENAME.fullmatch(relative.name)
    if not match:
        raise MigrationError("migration filename must be NNNN_name.sql")
    relpath = f"supabase/migrations/{relative.name}"
    git("ls-files", "--error-unmatch", relpath)
    head_raw = git("show", f"HEAD:{relpath}")
    raw = resolved.read_bytes()
    check_bytes(raw, head_raw, relpath)
    dirty_migrations = git("status", "--porcelain", "--", "supabase/migrations")
    if dirty_migrations.strip():
        raise MigrationError("supabase/migrations has uncommitted or untracked files")
    status_lines = [line for line in git_text("status", "--porcelain").splitlines() if line]
    dirty_outside = sum(1 for line in status_lines if not line[3:].startswith("supabase/"))
    return {
        "version": match.group("version"),
        "name": match.group("name"),
        "relpath": relpath,
        "raw": raw,
        "sha256_file": hashlib.sha256(raw).hexdigest(),
        "git_blob_sha": git_text("rev-parse", f"HEAD:{relpath}"),
        "git_commit": git_text("rev-parse", "HEAD"),
        "tree_dirty": bool(status_lines),
        "dirty_outside_supabase": dirty_outside,
    }


def failure_details(error: psycopg.Error, sql: str) -> dict[str, object]:
    """Server-reported failure fields; no client-side statement parsing."""
    position_raw = getattr(error.diag, "statement_position", None)
    position = int(position_raw) if position_raw not in (None, "") else None
    line = column = position_bytes = None
    if position is not None and 0 < position <= len(sql) + 1:
        prefix = sql[: position - 1]
        line = prefix.count("\n") + 1
        column = len(prefix.rsplit("\n", 1)[-1]) + 1
        position_bytes = len(prefix.encode("utf-8"))
    return {
        "sqlstate": error.sqlstate,
        "position_chars": position,
        "position_bytes": position_bytes,
        "line": line,
        "column": column,
        "message": (error.diag.message_primary or str(error).splitlines()[0])[:500],
    }


def rollback_state(conn: psycopg.Connection, own_transaction: bool) -> bool | None:
    try:
        status = conn.info.transaction_status
    except Exception:
        return None
    if status == psycopg.pq.TransactionStatus.IDLE:
        # A file with its own transaction may already have committed work
        # before the failing statement; an implicit multi-statement query is
        # rolled back by the server as one block.
        return False if own_transaction else True
    try:
        conn.execute("ROLLBACK")
        return True
    except Exception:
        return None


@dataclass
class ApplyOutcome:
    status: str
    wrapped: bool
    sha256_applied: str | None
    failed_after: dict[str, object] | None
    rolled_back: bool | None


def execute_bytes(conn: psycopg.Connection, raw: bytes, own_transaction: bool) -> ApplyOutcome:
    """Send the file bytes once; the only path used by the applier and probe."""
    sent = False
    try:
        if not own_transaction:
            conn.execute("BEGIN")
        sent = True
        conn.execute(raw)
        if not own_transaction:
            conn.execute("COMMIT")
        return ApplyOutcome(
            status="ok",
            wrapped=not own_transaction,
            sha256_applied=hashlib.sha256(raw).hexdigest(),
            failed_after=None,
            rolled_back=False,
        )
    except psycopg.Error as error:
        return ApplyOutcome(
            status="failed",
            wrapped=not own_transaction,
            sha256_applied=hashlib.sha256(raw).hexdigest() if sent else None,
            failed_after=failure_details(error, raw.decode("utf-8", "replace")),
            rolled_back=rollback_state(conn, own_transaction),
        )


def append_receipt(receipt: dict[str, object]) -> None:
    RECEIPTS.mkdir(parents=True, exist_ok=True)
    path = RECEIPTS / f"{receipt['env']}.jsonl"
    with path.open("a", encoding="utf-8") as handle:
        handle.write(json.dumps(receipt, ensure_ascii=False, sort_keys=True) + "\n")
        handle.flush()
        os.fsync(handle.fileno())


def build_receipt(meta: dict[str, object], env: str, ref: str, pooler: bool) -> dict[str, object]:
    return {
        "version": meta["version"],
        "name": meta["name"],
        "hash": meta["sha256_file"],
        "git_blob_sha": meta["git_blob_sha"],
        "git_commit": meta["git_commit"],
        "sha256_file": meta["sha256_file"],
        "sha256_applied": None,
        "wrapped": None,
        "env": env,
        "project_ref": ref,
        "pooler": pooler,
        "applied_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "actor": git_text("config", "user.name") or git_text("config", "user.email") or "unknown",
        "route": "script",
        "status": "failed",
        "failed_after": None,
        "rolled_back": None,
        "tree_dirty": meta["tree_dirty"],
        "dirty_outside_supabase": meta["dirty_outside_supabase"],
        "drift": None,
    }


def apply_file(path: Path, env: str, confirm_prod: str | None = None) -> int:
    for name in CI_VARS:
        if os.environ.get(name):
            raise MigrationError(f"refusing to apply from a CI environment ({name} is set)")
    dotenv = read_dotenv()
    url = db_url_for_env(env, dotenv)
    expected = json.loads(ENVIRONMENTS.read_text(encoding="utf-8"))
    check_prod_confirmation(env, confirm_prod, expected)
    ref, pooler = connection_info(url)
    if env not in expected or ref != expected[env]["project_ref"]:
        raise MigrationError(f"{DB_URL_VARS[env]} does not match ENV={env}")
    meta = target_metadata(path)
    sql = meta["raw"].decode("utf-8")  # type: ignore[union-attr]
    own_transaction = has_own_transaction(sql)
    receipt = build_receipt(meta, env, ref, pooler)
    try:
        with psycopg.connect(url, autocommit=True, connect_timeout=10) as conn:
            outcome = execute_bytes(conn, meta["raw"], own_transaction)  # type: ignore[arg-type]
            receipt["status"] = outcome.status
            receipt["wrapped"] = outcome.wrapped
            receipt["sha256_applied"] = outcome.sha256_applied
            receipt["failed_after"] = outcome.failed_after
            receipt["rolled_back"] = outcome.rolled_back
    except psycopg.Error as error:
        receipt["status"] = "failed"
        receipt["wrapped"] = not own_transaction
        receipt["failed_after"] = {
            "sqlstate": error.sqlstate,
            "position_chars": None,
            "position_bytes": None,
            "line": None,
            "column": None,
            "message": "connection failed",
        }
        receipt["rolled_back"] = None
    append_receipt(receipt)
    if receipt["status"] != "ok":
        print(f"failed {meta['version']}_{meta['name']} (receipt appended)")
        return 1
    print(
        f"ok {meta['version']}_{meta['name']} wrapped={receipt['wrapped']} "
        f"sha256={receipt['sha256_file']}"
    )
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--file", required=True, type=Path)
    parser.add_argument("--env", required=True, choices=["dev", "prod"])
    parser.add_argument("--confirm-prod", default=None)
    args = parser.parse_args(argv)
    try:
        return apply_file(args.file, args.env, args.confirm_prod)
    except MigrationError as error:
        print(f"refused: {error}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
