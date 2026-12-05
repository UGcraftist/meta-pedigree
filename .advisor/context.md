# Shared context
## Now  (rewrite this section each time; keep it under 30 lines)
- Stage 5, T-017a **applied and verified on dev** (2026-12-05); next T-017b.
- **Execution-route deviation:** the Supabase Dashboard was not signed in; after the owner supplied the credential,
  `0014` was applied through `SUPABASE_DB_URL`/psycopg, not the SQL editor. DR-0006 route bypassed; no named query;
  the file remains the SQL-editor form. Owner authorized the credential; recorded in `data-model.md` and
  `changes.md` (T-017a implementation log). This is the review question.
- Receipts: `org_kind=party`; `sources.licence`; `stance_sources` + RLS/authenticated SELECT only; `left_right`
  deleted; published-without-source rejected 23514; seed 30 orgs/46 facts/41 sources/12 stances/12 links;
  views-probe + write-probe green; S-10 立場 tab shows china -1 / economic -1 with platform source.
- `make check` green (18 pytest, 135 vitest). Docs PR #28 open; feature branch `feat/T-017-seed-expansion` pushed.
- Open: T-017b still needs ~57 US/EU orgs + the five parked demos; T-023 after T-017a for prod replay.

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
- 2026-12-05 T-017a executed → **deviation**: applied 0014 via `SUPABASE_DB_URL`/psycopg because the dashboard
  was not signed in; owner authorized credential; probes/seed green; advisor asked to review the route + next step.
