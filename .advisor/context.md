# Shared context
## Now  (rewrite this section each time; keep it under 30 lines)
- Stage 5; next T-017. CR-017 decided and DR-0008 accepted on 2026-12-05:
  - dev = test environment with **both** fixtures (robots + party); prod = real party/faction dataset;
    no third Supabase project. **prod stays empty until T-023** replays `0001…0014` (owner chose this).
  - `economic` replaces `left_right`; `china`/`us` stay; non-party faction axes are later.
  - Party rows count toward the dev 100-org cap; US minor parties need ≥1 state-legislature/Congress seat
    in the coding era (official records); registration alone is not enough.
  - `0014_party_provenance` planned: `org_kind=party`, `sources.licence`, `stance_sources`,
    `upsert_stance(sources[])`, S-10 stance tab shows sources (same PR); ledger row added before file.
  - A quick capture = publish-on-capture (R2); B bulk import = R2; no drafts; T-015 is the only R1 Should.
  - prod backup/restore + idle-pause runbook move into T-019; T-023 depends on T-017.
- Docs changed: DR-0008 + index; DR-0005/0006 status amended; CR-017 + change log; plan T-017/T-019/T-022/T-023
  + ACs + capacity; requirements FR-011/FR-010 note/NFR-008 + scope; stories BUG-004; data-model ledger 0014;
  api/architecture/security/ux environment notes; risks R-006; STATE.
- Open: T-017 data collection (party sources, 100 total), then `0014` owner paste, S-10 stance source display,
  write/views probes; T-023 only after T-017 (owner-held DB password).

## Journal  (append one line per step, newest last; never edit old lines)
- 2026-12-04 T-014 plan → advisor: **change** (B1–B6) → CR-016; split T-014a/b; T-014a implemented; 0012 pending.
- 2026-12-04 T-014a decisions + merge ask → advisor: **agree** on a–c, **block** on merge until exit criteria; applied probe/audit/security fixes.
- 2026-12-04 T-014b + T-016 merged (no log entry; not advisor-asked in this journal) — reconstructed after accidental context rewrite.
- 2026-12-05 T-017 US party fixture encoding → advisor: **change** (B1 stance has no source link; B2 china/us dropped; B3 Pareto blocked; B4 |z| sign-blind; B5 budget/kind/tree_nodes) → owner answered 1B/2B/3/4; party work deferred to CR-017.
- 2026-12-05 env split + A/B feature → advisor call below.
- 2026-12-05 env split + A/B → advisor: **change**, blocked E2 (prod before T-023) and A1 (draft) → owner chose
  prod-waits-T-023, dev both fixtures, publish-on-capture, both R2, stance screen; applied DR-0008 + CR-017 and doc edits.
