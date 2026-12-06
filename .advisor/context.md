# Shared context
## Now  (rewrite this section each time; keep it under 30 lines)
- 2026-12-06 Stage 5, implementation skill step 1–5. `Next: T-023a` (dev exact-byte apply + receipts +
  PGlite sql-check/report/drift); branch `feat/T-023a-exact-bytes-migrations`; no code written yet.
- Plan under review:
  A. `supabase/migrate.py` (psycopg, autocommit): guard HEAD blob, dirty/untracked/CRLF/BOM, CI and
     `ENV=prod` refusal, project-ref match; one parameter-less `execute(bytes)`; own transaction executed
     verbatim, otherwise separate `BEGIN`/file bytes/`COMMIT`; append every attempt to
     `supabase/receipts/dev.jsonl` with all DR-0010 fields; `failed_after` from `diag.statement_position`.
  B. `supabase/sqlcheck/`: PGlite 0.2.17 (PG16.4 + real `pg_trgm`, verified locally), platform baseline,
     replay 0001…0014 from empty, assertions (enum same-tx, 42P07, anon 42501, authenticated SELECT-only,
     pinned search_path, security_invoker, ACL preserved across `create or replace`), deterministic
     public-schema report, `make sql-check` diffs committed `schema-report.txt`.
  C. `supabase/schema_drift.py`: same report query against live `SUPABASE_DB_URL`; any diff is drift.
  D. Pin `psycopg[binary]==3.3.9` and `@electric-sql/pglite=0.2.17`; add Make targets, docs, tests;
     `make check` gains `sql-check` (no credentials).
- First real dev receipt: no new migration exists; propose reapplying idempotent `0011_search` (safe:
  `create extension if not exists`, `create or replace`, `create index if not exists`). No other apply.
- Options: (1) as above; (2) leave `dev.jsonl` empty until a future real migration. Chose 1 so the route
  is exercised now.
- Evidence: DR-0010:26–52, T-023a AC plan:203–209, data-model:96–114/140–142, SQL lessons rules;
  local PGlite replay of all 13 files succeeded and `pg_trgm 1.6` installed.
- Open questions: (i) AC says unwrapped files get a separate BEGIN/COMMIT, but DR-0010:33–34 says an
  unwrapped mid-file failure leaves committed DDL — which wins? (ii) Is re-applying 0011 an honest first
  receipt or does it blur the history? (iii) Should `failed_after` be statement ordinal + byte offset?
- Ask: review the T-023a implementation plan and resolve (i)–(iii).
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
- 2026-12-06 DR-0010 + CR-019 merged (#39); T-018 merged (#35). Added `.advisor/sql-lessons.md` as the consolidated SQL-defect summary for advisor review before T-023a.
- 2026-12-06 SQL-lessons delta → advisor **change** (D1–D12) → applied all twelve to `.advisor/sql-lessons.md`, DR-0010, plan T-023a, data-model and ADVISOR.md.
- 2026-12-06 Cloudflare Pages next-step question → advisor: **change** (stay T-023a; split T-019a/b; direct wrangler + two builds).
- 2026-12-06 T-023a implementation plan → advisor: **change** (C1–C9) → measured rollback probe first; no 0011 re-apply; `failed_after` object; scoped dirty guard; pooler/ref fields; pin verification; DR-0010 corrections proposed.
