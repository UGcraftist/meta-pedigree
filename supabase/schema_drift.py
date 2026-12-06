"""Compare the live dev catalog with supabase/schema-report.txt (T-023a).

Credential-bound and deliberately outside `make check`: the credential-free
gate proves the committed files in PGlite; this command proves the live dev
catalog and measures the applier's transaction semantics on the real server.
Any catalog difference is drift and must become a numbered repair migration,
never a note.
"""

from __future__ import annotations

import argparse
import difflib
import hashlib
import json
import os
import sys
import uuid
from pathlib import Path

import psycopg

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from supabase import migrate  # noqa: E402

ROOT = migrate.ROOT
REPORT = ROOT / "supabase" / "schema-report.txt"
REPORT_SQL = ROOT / "supabase" / "sqlcheck" / "schema_report.sql"


class DriftError(RuntimeError):
    """Live catalog or applier semantics do not match the committed model."""


def report_body(path: Path) -> str:
    lines = path.read_text(encoding="utf-8").splitlines()
    body = [line for line in lines if not line.startswith("#")]
    return "\n".join(body).strip() + "\n"


def check_target(
    env: str, url: str, expected: dict[str, dict[str, str]]
) -> tuple[str, bool]:
    ref, pooler = migrate.connection_info(url)
    if ref != expected[env]["project_ref"]:
        raise DriftError(f"{migrate.DB_URL_VARS[env]} is not the {env} project")
    return ref, pooler


def exists_schema(conn: psycopg.Connection, schema: str) -> bool:
    with conn.cursor() as cursor:
        cursor.execute(
            "select exists(select 1 from pg_namespace where nspname = %s)", (schema,)
        )
        return cursor.fetchone()[0]


def drop_schema(conn: psycopg.Connection, schema: str) -> None:
    conn.execute(f"drop schema if exists {schema} cascade")


def probe_transaction_semantics(conn: psycopg.Connection) -> list[str]:
    """Exercise the applier's own execute path, not a parallel implementation."""
    results: list[str] = []
    schema = f"mp_tx_probe_{uuid.uuid4().hex[:8]}"

    def expect(label: str, condition: bool, detail: str) -> None:
        if not condition:
            raise DriftError(f"{label}: {detail}")

    try:
        raw = f"create schema {schema}; create table {schema}.t(id int);".encode()
        outcome = migrate.execute_bytes(conn, raw, own_transaction=False)
        expect("unwrap success", outcome.status == "ok", "did not succeed")
        expect("unwrap success", outcome.wrapped is True, "wrapped was not true")
        expect(
            "unwrap success",
            outcome.sha256_applied == hashlib.sha256(raw).hexdigest(),
            "sha256_applied differs from the sent bytes",
        )
        expect("unwrap success", exists_schema(conn, schema), "schema is missing")
        results.append("unwrap-success: ok, wrapped=true, hashes equal")
        drop_schema(conn, schema)

        broken = f"create schema {schema}; create table {schema}.t(id int); select 1/0;".encode()
        outcome = migrate.execute_bytes(conn, broken, own_transaction=False)
        expect("unwrap failure", outcome.status == "failed", "did not fail")
        expect("unwrap failure", outcome.failed_after is not None, "no failed_after")
        expect(
            "unwrap failure",
            outcome.sha256_applied == hashlib.sha256(broken).hexdigest(),
            "sha256_applied differs from the sent bytes",
        )
        expect("unwrap failure", outcome.rolled_back is True, "rolled_back is not true")
        expect("unwrap failure", not exists_schema(conn, schema), "schema survived")
        results.append("unwrap-failure: failed, failed_after recorded, rolled back")
        drop_schema(conn, schema)

        mid = (
            f"begin; create schema {schema}; create table {schema}.t(id int); "
            "select 1/0; commit;"
        ).encode()
        outcome = migrate.execute_bytes(conn, mid, own_transaction=True)
        expect("own-tx mid", outcome.status == "failed", "did not fail")
        expect("own-tx mid", outcome.rolled_back is True, "rolled_back is not true")
        expect("own-tx mid", not exists_schema(conn, schema), "schema survived")
        results.append("own-tx-mid-file: failed, rolled back")
        drop_schema(conn, schema)

        after = (
            f"begin; create schema {schema}; create table {schema}.t(id int); "
            "commit; select 1/0;"
        ).encode()
        outcome = migrate.execute_bytes(conn, after, own_transaction=True)
        expect("own-tx after commit", outcome.status == "failed", "did not fail")
        expect("own-tx after commit", outcome.rolled_back is False, "rolled_back is not false")
        expect("own-tx after commit", exists_schema(conn, schema), "schema disappeared")
        results.append("own-tx-after-commit: failed, rolled_back=false (partial apply)")
    finally:
        try:
            drop_schema(conn, schema)
        except psycopg.Error:
            pass
    return results


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--env", choices=("dev", "prod"), default="dev")
    args = parser.parse_args(argv)
    env = args.env
    for name in migrate.CI_VARS:
        if os.environ.get(name):
            print(f"refused: refusing to read a database URL from CI ({name} is set)", file=sys.stderr)
            return 2
    url = migrate.db_url_for_env(env, migrate.read_dotenv())
    expected = json.loads(migrate.ENVIRONMENTS.read_text(encoding="utf-8"))
    try:
        ref, pooler = check_target(env, url, expected)
    except DriftError as error:
        print(f"refused: {error}", file=sys.stderr)
        return 2

    committed = report_body(REPORT)
    with psycopg.connect(url, autocommit=True, connect_timeout=10) as conn:
        with conn.cursor() as cursor:
            cursor.execute(REPORT_SQL.read_text(encoding="utf-8"))
            live = cursor.fetchone()[0] + "\n"

        # The write/rollback probe belongs to dev.  Prod is compared read-only;
        # creating a scratch schema there would defeat the one-way gate.
        probe = probe_transaction_semantics(conn) if env == "dev" else []

    if committed != live:
        print(f"schema-drift: live {env} catalog differs from supabase/schema-report.txt", file=sys.stderr)
        for line in difflib.unified_diff(
            committed.splitlines(),
            live.splitlines(),
            fromfile="schema-report.txt",
            tofile=f"live-{env}",
            lineterm="",
        ):
            print(line, file=sys.stderr)
        print(
            "schema-drift: allocate the next number in docs/design/data-model.md, "
            "write the repair migration, apply it with make migrate, and regenerate the report",
            file=sys.stderr,
        )
        return 1

    print(f"schema-drift: clean ({env} project {ref}, pooler={str(pooler).lower()})")
    if env == "dev":
        for line in probe:
            print(f"transaction-probe: {line}")
    else:
        print("transaction-probe: skipped on prod (read-only catalog comparison)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
