# Shared context
## Now  (rewrite this section each time; keep it under 30 lines)
- Stage 5, **T-017a done** (dev applied 2026-12-05; probes/seed/S-10 verified). **T-017b in progress**.
- Advisor (2026-12-05) **agree with changes**: route acceptable as a one-off, T-017a can close, T-017b starts now.
  Applied repairs: `security.md` + `.env.example` register `SUPABASE_DB_URL`; **DR-0009** (second migration
  credential, default route unchanged); T-017a log adds the "no clean-apply receipt; T-023 owns fresh replay" caveat;
  no named query created; no re-paste; no password rotation.
- T-017b scope: 100 US/EU orgs total (24 existing + 19 valid + 57 to collect); persons/relations; five parked demos
  (real gap band/stale role, full conflicts, real multi-type relation, real-data search/person group, FR-026 evidence);
  data-quality run. No DDL in T-017b; next DDL (if any) is blocked on the route decision.
- Docs PR #28 **merged** (squash) to master; feature branch `feat/T-017-seed-expansion` pushed (T-017a + 100-org seed).
- T-017b: 100 orgs / 116 facts / 111 sources seeded on dev; `views-probe` green. Still open: persons beyond
  Marc Raibert, extra relations/types, five parked demos, official-source verification, data-quality run.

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
- 2026-12-05 T-017a route review → advisor: **agree with changes** → T-017a closed; DR-0009 + security/.env.example
  credential registration; caveat (no clean-apply receipt; T-023) recorded; T-017b started.
- 2026-12-05 T-017b started → 70 new US/EU orgs seeded (100 total) + docs PR #28 merged; persons/relations/five
  demos/source verification remain.
