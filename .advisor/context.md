# Shared context
## Now  (rewrite this section each time; keep it under 30 lines)
- 2026-12-06 Stage 5. T-023a implemented on `feat/T-023a-exact-bytes-migrations` (PR #42); independent
  review returned **change** on two blocking test gaps; both are now fixed, `make check` green.
- Fixed B1: `sqlcheck/replay.mjs` now asserts direct `has_table_privilege` ACLs for every public
  table/view — authenticated SELECT-only, anon no privileges — instead of relying on RLS-masked 42501.
  Can-fail proven by a scratch `0099` migration granting `insert on orgs`; the replay exits 1.
- Fixed B2: extracted `migrate.execute_bytes()` (one `execute` + separate BEGIN/COMMIT, server error
  `failed_after`, `rolled_back`, nullable `sha256_applied`); `schema_drift` now exercises that exact path
  on dev: unwrapped success (`wrapped=true`, equal hashes), unwrapped failure (rolled back + failed_after),
  own-tx mid-file (rolled back), own-tx after commit (`rolled_back=false`, partial apply). Unit tests cover
  `failure_details` and `rollback_state`; `sha256_applied` is null when BEGIN fails before a send.
- First real receipt: `0015_role_timeout` (`wrapped=false`, both hashes equal, `pooler=true`); live
  `schema-drift` clean. `0014` remains `unproven` by hash but catalog-equal.
- Open: CR-020 owner approval (DR-0010 measured rollback + PG16 pin + scoped dirty guard);
  CR-021 T-019a/b split; duplicate transaction detector in replay.mjs (non-blocking).
- Ask: none right now; merge after re-review and green CI.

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
- 2026-12-06 T-023a review #42 → change (ACL assertions RLS-masked; applier wrapped/failure path untested) → fixed; re-review pending.
