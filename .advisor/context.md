# Shared context
## Now  (rewrite this section each time; keep it under 30 lines)
- 2026-12-06 Stage 5. Owner chose route **A**; DR-0010 + CR-019 merged (PR #39); T-018 merged (#35).
  T-023a is Next; no code/DDL applied.
- `.advisor/sql-lessons.md` first review returned **change** (D1–D12). This delta applies all twelve:
  incident 3 re-sourced to T-014a reviews + probes (PGlite claim marked unreproducible); wrap defined
  as a separate `BEGIN`/`COMMIT` statement with equal hashes; count corrected to 4 unwrapped files
  (`0001`–`0004`); double hash limited to editor/history with `git_blob_sha` + drift as script-route
  evidence; non-clean drift → numbered repair migration; deps pinned; three grant mechanisms; PG
  version pinned in the report header; overclaims softened; `0014` backfill only in the ledger;
  migration-number collision added as incident 8; ADVISOR.md now names this file.
- T-023a AC in `plan.md` updated for wrap, partial apply, receipt schema, deps, ACL preservation,
  drift outcome and PG pin. T-023a remains Next, not implemented.
- Evidence: `.advisor/log.md` 2026-12-06 SQL-lessons entry (D1–D12); `docs/decisions/0010`;
  `docs/project/plan.md` T-023a; `docs/design/data-model.md` migrations.
- Open questions: PGlite line choice (PG 16 with `pg_trgm` vs 17), `0015` first real customer.
- Ask: none right now; delta is docs-only and T-023a starts after merge.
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
