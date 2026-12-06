"""Proof of the T-023b prod replay (DR-0010), read-only apart from one rolled-back fixture.

`schema-drift --env prod` owns the catalog/ACL comparison against the committed
schema report.  This probe covers what the report cannot carry: the real
`anon`/`authenticated` roles, the empty data set, and a rolled-back search
fixture that exercises both the ILIKE and trigram paths.

No row is kept and no migration is applied here.
"""

from __future__ import annotations

import hashlib
import json
import os
import sys
from pathlib import Path

import psycopg

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from supabase import migrate  # noqa: E402



class ProbeError(RuntimeError):
    """The live prod result does not prove the replay."""


def require(condition: bool, message: str) -> None:
    if not condition:
        raise ProbeError(message)


def migration_files() -> list[Path]:
    return sorted(migrate.MIGRATIONS.glob("*.sql"), key=lambda path: int(path.name[:4]))


def check_receipts(files: list[Path], project_ref: str) -> None:
    path = migrate.RECEIPTS / "prod.jsonl"
    require(path.exists(), "supabase/receipts/prod.jsonl is missing")
    receipts = [
        json.loads(line)
        for line in path.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    expected_versions = [file.name[:4] for file in files]
    actual_versions = [receipt.get("version") for receipt in receipts]
    require(
        actual_versions == expected_versions,
        f"receipt versions are {actual_versions!r}, expected {expected_versions!r}",
    )
    for file, receipt in zip(files, receipts):
        version = file.name[:4]
        name = file.stem[5:]
        digest = hashlib.sha256(file.read_bytes()).hexdigest()
        relative = file.relative_to(migrate.ROOT).as_posix()
        require(receipt.get("name") == name, f"{version}: receipt name mismatch")
        require(receipt.get("env") == "prod", f"{version}: receipt env is not prod")
        require(receipt.get("route") == "script", f"{version}: receipt route is not script")
        require(receipt.get("status") == "ok", f"{version}: receipt status is not ok")
        require(receipt.get("project_ref") == project_ref, f"{version}: receipt ref mismatch")
        require(receipt.get("wrapped") in (True, False), f"{version}: wrapped is not boolean")
        require(receipt.get("sha256_file") == digest, f"{version}: file hash mismatch")
        require(receipt.get("hash") == digest, f"{version}: receipt hash mismatch")
        require(
            receipt.get("sha256_applied") == digest,
            f"{version}: applied hash differs from the committed file",
        )
        require(receipt.get("failed_after") is None, f"{version}: failed_after is set")
        require(receipt.get("rolled_back") is False, f"{version}: rolled_back is not false")
        require(
            receipt.get("git_blob_sha") == migrate.git_text("rev-parse", f"HEAD:{relative}"),
            f"{version}: git blob differs from HEAD",
        )
    print(f"receipts: {len(receipts)} ok (prod {project_ref})")


def check_empty(conn: psycopg.Connection) -> None:
    """Assert every public table and auth.users is empty."""
    tables = [
        row[0]
        for row in conn.execute(
            "select tablename from pg_tables where schemaname = 'public' order by 1"
        )
    ]
    for table in tables:
        count = conn.execute(f"select count(*) from public.{table}").fetchone()[0]
        require(count == 0, f"public.{table} has {count} rows; prod must stay unseeded")
    auth_users = conn.execute("select count(*) from auth.users").fetchone()[0]
    require(auth_users == 0, f"auth.users has {auth_users} rows; prod must stay empty")
    print(f"empty: {len(tables)} public tables and auth.users have 0 rows")


def check_schema(conn: psycopg.Connection) -> None:
    tables = {
        row[0]
        for row in conn.execute(
            "select tablename from pg_tables where schemaname = 'public'"
        )
    }
    views = {
        row[0] for row in conn.execute("select viewname from pg_views where schemaname = 'public'")
    }
    extension = conn.execute(
        "select extversion, n.nspname "
        "from pg_extension e join pg_namespace n on n.oid = e.extnamespace "
        "where e.extname = 'pg_trgm'"
    ).fetchone()
    require(extension is not None and extension[1] == "extensions", "pg_trgm is not in extensions")
    similarity = conn.execute("select extensions.similarity('a', 'ab')").fetchone()[0]
    require(similarity > 0, "pg_trgm similarity() is not functional")
    print(
        "schema: "
        f"{len(tables)} tables, {len(views)} views, pg_trgm {extension[0]} in {extension[1]}"
    )
    check_empty(conn)


def as_role(conn: psycopg.Connection, role: str, sql: str, *, allowed: bool) -> None:
    """Run one statement as a request role and assert the expected outcome."""
    try:
        with conn.transaction():
            conn.execute(f"set local role {role}")
            conn.execute("savepoint role_probe")
            try:
                conn.execute(sql)
            except psycopg.errors.InsufficientPrivilege:
                conn.execute("rollback to savepoint role_probe")
                if allowed:
                    raise ProbeError(f"{role} was denied but should be allowed: {sql}") from None
                return
            if not allowed:
                raise ProbeError(f"{role} was allowed but should be denied: {sql}")
    except psycopg.errors.InsufficientPrivilege as error:
        raise ProbeError(f"could not assume role {role}: {error}") from error


def check_runtime_acl(conn: psycopg.Connection) -> None:
    views = [
        row[0]
        for row in conn.execute("select viewname from pg_views where schemaname = 'public'")
    ]
    require(views, "public has no views; the replay did not run")
    for view in sorted(views):
        as_role(conn, "anon", f"select count(*) from public.{view}", allowed=False)
        as_role(conn, "authenticated", f"select count(*) from public.{view}", allowed=True)
    as_role(
        conn,
        "anon",
        "select * from public.search_entities('__prod_probe__')",
        allowed=False,
    )
    as_role(
        conn,
        "authenticated",
        "select * from public.search_entities('__prod_probe__')",
        allowed=True,
    )
    as_role(
        conn,
        "anon",
        "select public.facts_for('00000000-0000-0000-0000-000000000000'::uuid)",
        allowed=False,
    )
    as_role(
        conn,
        "authenticated",
        "select public.facts_for('00000000-0000-0000-0000-000000000000'::uuid)",
        allowed=True,
    )
    print(f"roles: anon denied on {len(views)} views + 2 RPCs; authenticated SELECT ok")


def check_insert_denied(url: str) -> None:
    """Prove INSERT 42501 on a throw-away connection; never commit a row."""
    for role in ("authenticated", "anon"):
        conn = psycopg.connect(url, autocommit=False, connect_timeout=20)
        try:
            require(
                not conn.execute(
                    "select has_table_privilege(%s, 'public.orgs', 'insert')", (role,)
                ).fetchone()[0],
                f"{role} has INSERT on public.orgs in the catalog",
            )
            with conn.transaction():
                conn.execute(f"set local role {role}")
                conn.execute("savepoint insert_probe")
                try:
                    conn.execute("insert into public.orgs(name) values ('__prod_probe_org__')")
                except psycopg.errors.InsufficientPrivilege:
                    conn.execute("rollback to savepoint insert_probe")
                    continue
                raise ProbeError(f"{role} could insert into public.orgs")
        finally:
            conn.rollback()
            conn.close()
    print("roles: authenticated/anon INSERT on orgs denied with 42501 (catalog grant absent)")


def check_search_path(url: str) -> None:
    """Exercise ILIKE and trigram on a scratch fixture, then roll it back."""
    conn = psycopg.connect(url, autocommit=False, connect_timeout=20)
    try:
        conn.execute(
            "insert into public.relation_types(code, label_zh, label_en) "
            "values ('also_known_as', '别名', 'also known as') "
            "on conflict (code) do nothing"
        )
        org_id = conn.execute(
            "insert into public.orgs(name, kind, country_code, visibility) "
            "values ('__prod_probe_org__', 'company', 'US', 'public') returning id"
        ).fetchone()[0]
        conn.execute(
            """
            insert into public.facts
              (subject_kind, subject_id, predicate_code, attrs,
               status, visibility, no_source, certainty, qualifier)
            values
              ('org', %s, 'also_known_as', %s,
               'published', 'public', true, 'exact', 'exact')
            """,
            (org_id, json.dumps({"alias": "Beta Robotics"})),
        )
        exact = conn.execute(
            "select entity_kind, entity_id, name, matched_alias "
            "from public.search_entities('Beta Robotics')"
        ).fetchall()
        fuzzy = conn.execute(
            "select entity_kind, entity_id, name, matched_alias "
            "from public.search_entities('Beta Robotix')"
        ).fetchall()
        require(
            any(row[1] == org_id and row[3] == "Beta Robotics" for row in exact),
            "search_entities missed the ILIKE alias hit",
        )
        require(
            any(row[1] == org_id for row in fuzzy),
            "search_entities missed the trigram fallback hit",
        )
        print("search_entities: ILIKE + trigram fallback hit (transaction rolled back)")
    finally:
        conn.rollback()
        conn.close()


def main() -> int:
    for name in migrate.CI_VARS:
        if os.environ.get(name):
            print(f"refused: refusing to probe prod from CI ({name} is set)", file=sys.stderr)
            return 2
    try:
        url = migrate.db_url_for_env("prod", migrate.read_dotenv())
        expected = json.loads(migrate.ENVIRONMENTS.read_text(encoding="utf-8"))
        project_ref, pooler = migrate.connection_info(url)
        require(
            project_ref == expected["prod"]["project_ref"],
            f"SUPABASE_PROD_DB_URL points at {project_ref}, not the prod project",
        )
        files = migration_files()
        check_receipts(files, project_ref)
        with psycopg.connect(url, autocommit=True, connect_timeout=20) as conn:
            conn.execute("set session characteristics as transaction read only")
            check_schema(conn)
            check_runtime_acl(conn)
        check_insert_denied(url)
        check_search_path(url)
        with psycopg.connect(url, autocommit=True, connect_timeout=20) as conn:
            conn.execute("set session characteristics as transaction read only")
            check_empty(conn)
    except (ProbeError, migrate.MigrationError, psycopg.Error) as error:
        print(f"prod-probe: FAIL: {error}", file=sys.stderr)
        return 1
    print(f"prod-probe: ok (project {project_ref}, pooler={str(pooler).lower()})")
    print("not tested: PostgREST/JWT anon 401 (no prod anon key/Auth user yet; T-019b)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
