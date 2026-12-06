# Shared context
## Now  (rewrite this section each time; keep it under 30 lines)
- 2026-12-06 Stage 5. Owner chose route **A**; DR-0010 + CR-019 are recorded and merged (PR #39).
  T-018 remediation is merged (PR #35); T-023a is the Next task. No code/DDL applied yet.
- T-023a scope: `seed/migrate.py` exact-byte apply + `supabase/receipts/dev.jsonl`; `make sql-check`
  PGlite with `supabase/sqlcheck/00_platform.sql`; committed `supabase/schema-report.txt`;
  `make schema-drift`; wire `sql-check` into `make check`; backfill `0014` as `unproven`.
  T-023b (prod replay, owner, one-way) stays later.
- New: **[sql-lessons.md](sql-lessons.md)** consolidates the recurring SQL defects (transport vs file,
  `0014` stripped transaction, `0012` PGlite blockers, default-privilege/ACL inference, PG17 model,
  `make check` blind to SQL) so advisor can review the rules before implementation.
- Evidence: `.advisor/log.md` 2026-12-06 entries (B1–B9, C1–C9); `docs/decisions/0010`, `docs/design/
  data-model.md:98-138`, `changes.md` CR-019; `docs/STATE.md`.
- Open questions: whether `sql-check` can use PGlite + real `pg_trgm` without Docker; receipt fields
  implementation; `0015` as first real customer (`statement_timeout`).
- Ask: review `sql-lessons.md` and flag any rule that is still stronger than the evidence or missing
  from T-023a's AC.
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
