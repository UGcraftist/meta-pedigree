# Shared context
## Now  (rewrite this section each time; keep it under 30 lines)
- 2026-12-06 Stage 3 architecture (route amendment) + Stage 5 T-023a plan. Owner chose **A**: scripted apply
  of exact file bytes + hash receipt, replacing SQL-editor paste as the default migration route.
- Current task: record DR-0010 (amends DR-0006:22 and DR-0009:24); split T-023 into T-023a (dev, two-way:
  script/CLI apply + hash receipt + history + `sql-check` + generated schema report/drift) and T-023b
  (prod replay, owner, one-way). No code or DDL applied yet.
- Plan for review:
  1. DR-0010: default route = a `make migrate FILE=...` script using `SUPABASE_DB_URL`, one transaction,
     exact file bytes, `sha256` before/after, refuse dirty tree/CRLF/BOM; record
     `{version,file,sha256_file,sha256_applied,env,applied_at,route}` as the receipt; SQL Editor remains a
     documented fallback with the same receipt; no new credential.
  2. T-023a: `seed/migrate.py` (psycopg 3.3.9 is installed in `.venv` but undeclared; no `psql`),
     `make sql-check` PGlite with `supabase/sqlcheck/00_platform.sql`, committed generated
     `supabase/schema-report.txt`, `make schema-drift`; dev-only, CI secret-free.
  3. T-023b unchanged: prod empty-DB replay + runbook, owner, one-way.
- Options considered: A vs B; owner chose A. B (paste + hash receipt) still cannot prove the bytes the server
  ran; A closes the transport class but cannot prove Supabase's real privilege/extension/JWT behaviour, so
  T-023b's real-platform replay stays.
- Evidence: `.advisor/log.md` 2026-12-06 migration entry B2/B3/B5/B6/B7; `docs/decisions/0006:22`,
  `0009:24`; `docs/project/plan.md:44`; `docs/design/data-model.md:98-128`; `docs/STATE.md`.
- Open questions: receipt format/location (generated JSON vs ledger row); declare `psycopg` in
  `seed/requirements.txt` or a separate tools file; does T-023a need its own CR or is a plan-row split
  enough; PGlite dependency home (`web/devDependencies` per advisor B6).
- Ask: review the DR-0010 text and the T-023a/b split/scope; flag deviations from the previous verdict or
  the gate rule.
## Journal  (append one line per step, newest last; never edit old lines)
- 2026-12-04 T-014 plan → advisor: **change** (B1–B6) → CR-016; split T-014a/b; T-014a implemented; 0012 pending.
- 2026-12-04 T-014a decisions + merge ask → advisor: **agree** on a–c, **block** on merge until exit criteria; applied probe/audit/security fixes.
- 2026-12-04 T-014b + T-016 merged (no log entry; not advisor-asked in this journal) — reconstructed after accidental context rewrite.
- 2026-12-05 T-017 US party fixture encoding → advisor: **change** (B1 stance has no source link; B2 china/us dropped; B3 Pareto blocked; B4 |z| sign-blind; B5 budget/kind/tree_nodes) → owner answered 1B/2B/3/4; party work deferred to CR-017.
- 2026-12-05 env split + A/B feature → advisor call below.
- 2026-12-05 env split + A/B → advisor: **change**, blocked E2 (prod before T-023) and A1 (draft) → owner chose
  prod-waits-T-023, dev both fixtures, publish-on-capture, both R2, stance screen; applied DR-0008 + CR-017 and doc edits.
- 2026-12-05 T-017 plan → advisor: **change**, six blocks B1–B6 (us axis referent; stance source path; CSV
  scope/sources; missing parked deferrals; missing `parent_end`; 2.5 d estimate) → owner calls `us` + split pending.
- 2026-12-05 T-017a plan → owner calls resolved (`us` null, split a/b, US/EU) → 0014 + importer + fixture + S-10
  list implemented; `make check` green; awaiting the one-way 0014 paste before seed/probes.
- 2026-12-05 T-017b data step → 3 persons + 2 non-pedigree relations + Figure conflict group; gap band visible;
  stale-role demo blocked on honest source age; official-source verification remains.

- 2026-12-05 T-017b review delta → change (stale PR body; Ambi year, 6 residual dead URLs, counts, CSV/CR-012
  wording) → fixing data/docs; no new option needed.

- 2026-12-05 T-017b merged (#30); T-018 started — no advisor call needed (security headers + existing probes).

- 2026-12-05 T-018 post-merge review: **change** (AC evidence, TH-05, CSP wildcard, weak header test); remediation next.

- 2026-12-05 migration anti-repaste A/B/C plan → advisor: pending.

- 2026-12-06 migration anti-repaste plan → advisor: **change** (transport/route missing; A snapshot should be generated report + drift; PGlite needs platform baseline; DR-0010 owner route; T-018 timeout owner choice).
- 2026-12-06 T-018 remediation implemented (PR #35) → advisor review pending; A path for TH-05, R-007 recorded.
- 2026-12-06 T-018 remediation advisor + fresh reviewer both **change** on 58aad2d → fixes applied (CR-018, probe/log tests, TH/NFR/CSP/T-019 scope).
- 2026-12-06 T-018 delta 2 → advisor **change** (C1 limit claim, C2 owner attribution) → fixed; final delta review running.
- 2026-12-06 owner chose A (scripted exact-bytes apply + hash receipt) → drafting DR-0010 + T-023a/b split; advisor: pending.
- 2026-12-06 DR-0010/T-023a plan → advisor: **change** (C1 transaction authority; C2 security/ops + CI ban; C3 receipt fields; C4 unproven 0014; C5 gate wiring; C6 PG17/PG16 + pg_trgm; C7 CR-019 split; C8 deps; C9 prod guard + 0015) → correcting docs.
