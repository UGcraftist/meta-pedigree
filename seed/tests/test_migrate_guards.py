"""T-023a guard tests: the applier refuses bytes it must not send."""

from __future__ import annotations

from pathlib import Path

import pytest

from supabase import migrate, schema_drift

ROOT = Path(__file__).resolve().parents[2]


def test_committed_bytes_are_accepted() -> None:
    raw = (ROOT / "supabase/migrations/0001_init.sql").read_bytes()
    migrate.check_bytes(raw, raw, "0001_init.sql")


def test_edited_buffer_is_refused() -> None:
    raw = (ROOT / "supabase/migrations/0011_search.sql").read_bytes()
    with pytest.raises(migrate.MigrationError, match="HEAD blob"):
        migrate.check_bytes(raw + b"\n-- edited", raw, "0011_search.sql")


def test_crlf_and_bom_are_refused() -> None:
    raw = (ROOT / "supabase/migrations/0011_search.sql").read_bytes()
    with pytest.raises(migrate.MigrationError, match="CR/LF"):
        migrate.check_bytes(raw.replace(b"\n", b"\r\n"), raw.replace(b"\n", b"\r\n"), "0011_search.sql")
    with pytest.raises(migrate.MigrationError, match="BOM"):
        migrate.check_bytes(b"\xef\xbb\xbf" + raw, b"\xef\xbb\xbf" + raw, "0011_search.sql")


def test_transaction_authority_is_detected_without_splitting_the_file() -> None:
    assert migrate.has_own_transaction(
        (ROOT / "supabase/migrations/0001_init.sql").read_text(encoding="utf-8")
    ) is False
    assert migrate.has_own_transaction(
        (ROOT / "supabase/migrations/0005_org_detail_subject.sql").read_text(encoding="utf-8")
    ) is True
    assert migrate.has_own_transaction("do $$ begin; perform 1; end $$;") is False
    assert migrate.has_own_transaction("begin; select 1; commit;") is True


def test_unbalanced_transaction_is_refused() -> None:
    with pytest.raises(migrate.MigrationError, match="without closing"):
        migrate.has_own_transaction("begin; select 1;")


def test_environment_specific_url_never_falls_back() -> None:
    dotenv = {
        "SUPABASE_DB_URL": "postgresql://dev.example/postgres",
        "SUPABASE_PROD_DB_URL": "postgresql://prod.example/postgres",
    }
    assert migrate.db_url_for_env("dev", dotenv) == dotenv["SUPABASE_DB_URL"]
    assert migrate.db_url_for_env("prod", dotenv) == dotenv["SUPABASE_PROD_DB_URL"]
    with pytest.raises(migrate.MigrationError, match="SUPABASE_PROD_DB_URL"):
        migrate.db_url_for_env("prod", {"SUPABASE_DB_URL": dotenv["SUPABASE_DB_URL"]})


def test_prod_url_must_match_the_environment_ref(monkeypatch) -> None:
    for name in migrate.CI_VARS:
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv(
        "SUPABASE_PROD_DB_URL",
        "postgresql://postgres.gwjyptxnlhbzzzqbpwbg:pw@"
        "aws-1-us-east-1.pooler.supabase.com:5432/postgres",
    )
    with pytest.raises(migrate.MigrationError, match="does not match"):
        migrate.apply_file(
            ROOT / "supabase/migrations/0015_role_timeout.sql",
            "prod",
            "uuujfqygazlmtmiyxnkc",
        )


def test_cli_passes_prod_confirmation_through(monkeypatch) -> None:
    captured: dict[str, object] = {}

    def fake_apply(path, env, confirm_prod=None):
        captured.update(path=path, env=env, confirm_prod=confirm_prod)
        return 0

    monkeypatch.setattr(migrate, "apply_file", fake_apply)
    code = migrate.main(
        [
            "--file",
            str(ROOT / "supabase/migrations/0015_role_timeout.sql"),
            "--env",
            "prod",
            "--confirm-prod",
            "uuujfqygazlmtmiyxnkc",
        ]
    )
    assert code == 0
    assert captured["env"] == "prod"
    assert captured["confirm_prod"] == "uuujfqygazlmtmiyxnkc"


def test_schema_drift_refuses_the_wrong_environment() -> None:
    expected = {"prod": {"project_ref": "uuujfqygazlmtmiyxnkc"}}
    with pytest.raises(schema_drift.DriftError, match="prod"):
        schema_drift.check_target(
            "prod",
            "postgresql://postgres.gwjyptxnlhbzzzqbpwbg:pw@"
            "aws-1-us-east-1.pooler.supabase.com:5432/postgres",
            expected,
        )


def test_prod_replay_is_refused_in_ci(monkeypatch) -> None:
    monkeypatch.setenv("CI", "1")
    with pytest.raises(migrate.MigrationError, match="CI"):
        migrate.apply_file(
            ROOT / "supabase/migrations/0015_role_timeout.sql",
            "prod",
            "uuujfqygazlmtmiyxnkc",
        )


def test_prod_requires_the_exact_project_ref_confirmation() -> None:
    expected = {"prod": {"project_ref": "uuujfqygazlmtmiyxnkc"}}
    migrate.check_prod_confirmation("prod", "uuujfqygazlmtmiyxnkc", expected)
    with pytest.raises(migrate.MigrationError, match="confirm-prod"):
        migrate.check_prod_confirmation("prod", None, expected)
    with pytest.raises(migrate.MigrationError, match="confirm-prod"):
        migrate.check_prod_confirmation("prod", "gwjyptxnlhbzzzqbpwbg", expected)
    migrate.check_prod_confirmation("dev", None, expected)


def test_project_ref_and_pooler_guard() -> None:
    ref = "gwjyptxnlhbzzzqbpwbg"
    assert migrate.project_ref_from_db_url(
        f"postgresql://postgres.{ref}:pw@aws-0-us-east-1.pooler.supabase.com:5432/postgres"
    ) == ref
    assert migrate.connection_info(
        f"postgresql://postgres.{ref}:pw@aws-0-us-east-1.pooler.supabase.com:5432/postgres"
    ) == (ref, True)
    with pytest.raises(migrate.MigrationError, match="transaction-mode pooler"):
        migrate.connection_info(
            f"postgresql://postgres.{ref}:pw@aws-0-us-east-1.pooler.supabase.com:6543/postgres"
        )


def test_failure_details_uses_server_position_not_a_statement_ordinal() -> None:
    class Diag:
        statement_position = "8"
        message_primary = "division by zero"

    class Error(Exception):
        diag = Diag()
        sqlstate = "22012"

    detail = migrate.failure_details(Error(), "select 1")
    assert detail == {
        "sqlstate": "22012",
        "position_chars": 8,
        "position_bytes": 7,
        "line": 1,
        "column": 8,
        "message": "division by zero",
    }


def test_rollback_state_reports_the_three_outcomes() -> None:
    import psycopg
    from types import SimpleNamespace

    class Conn:
        def __init__(self, status):
            self.info = SimpleNamespace(transaction_status=status)
            self.calls = []

        def execute(self, sql):
            self.calls.append(sql)

    assert migrate.rollback_state(Conn(psycopg.pq.TransactionStatus.IDLE), False) is True
    assert migrate.rollback_state(Conn(psycopg.pq.TransactionStatus.IDLE), True) is False
    in_error = Conn(psycopg.pq.TransactionStatus.INERROR)
    assert migrate.rollback_state(in_error, True) is True
    assert in_error.calls == ["ROLLBACK"]


def test_execute_bytes_does_not_claim_bytes_were_sent_when_begin_fails() -> None:
    import psycopg
    from types import SimpleNamespace

    class Conn:
        info = SimpleNamespace(transaction_status=psycopg.pq.TransactionStatus.IDLE)

        def execute(self, sql):
            raise psycopg.OperationalError("BEGIN failed")

    outcome = migrate.execute_bytes(Conn(), b"select 1", own_transaction=False)
    assert outcome.status == "failed"
    assert outcome.sha256_applied is None
    assert outcome.failed_after is not None
