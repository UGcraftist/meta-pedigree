# T-017 party fixture — pointers (superseded proposal)

**Status: superseded 2026-12-05.** The rules live in CR-017 (`docs/project/changes.md`) and the task
acceptance criteria (T-017a/T-017b in `docs/project/plan.md`); this file only points at them.

- Scope: **US-only** party fixture, 6 orgs, `org_kind='party'` (0014). UK/DE parties are out.
- Axes: `china` + `economic`; `us` is **not coded** for US domestic parties (no referent).
- Inclusion: at least one state-legislature/Congress seat during the coding era, official election
  records; historical parties coded to their era/dissolution; registration and fusion-only are not enough.
- Every published stance carries a `stance_sources` row; the importer writes draft → links → publish.
- No person-level inference; official platform/election text only (NFR-007).
- The actual fixture is `seed/data/050-party-fixture.json`; the old 2 US / 2 UK / 2 DE proposal is dead.
