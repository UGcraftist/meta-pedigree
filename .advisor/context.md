# Shared context
## Now  (rewrite this section each time; keep it under 30 lines)
- Stage 5, **T-017a in progress** on `feat/T-017-seed-expansion`; docs commit `9de765c` needs its own PR.
- Owner calls resolved: `us` not coded for the all-US party fixture; T-017 split a/b with a first; test set stays US/EU.
- T-017a implemented but **not applied**: `0014_party_provenance.sql` (enum `party`, `sources.licence`,
  `stance_sources` + RLS/grants, deferred published-needs-source constraint, `upsert_stance(sources[])`,
  `upsert_source(licence)`, `left_right` retirement); importer supports stance sources/licence/parent_end;
  `000-vocabulary.json` has explicit `parent_end` + `economic`; 6-US-party fixture `seed/data/050-party-fixture.json`
  (china/economic, `us` null); S-10 立场 list with sources; `make check` green (18 pytest, 135 vitest).
- Open: owner must paste `0014` in the dev SQL editor (one-way stop); then `make seed`, probes, 1024 px check.
  T-017b still needs ~57 US/EU orgs (candidate CSV parks 57 outside scope) + the five parked demos.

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
