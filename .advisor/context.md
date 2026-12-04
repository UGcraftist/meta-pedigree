# Shared context
## Now  (rewrite this section each time; keep it under 30 lines)
- Stage and skill step: stage 5 complete for T-010 (merged, PR #9) and T-022 (merged, PR #10); next planned task per CR-010 route ii is **T-024** (person detail + two-stint fixture, reusing `facts_for`), then T-017.
- T-010 verified end-to-end on dev: 0008 applied, seed 33 facts, views-probe green (3-row conflict group with no_source, range, dual source, anon 401 incl. rpc/facts_for), role_table_grants receipt (anon none / authenticated SELECT-only), 1024 px browser pass.
- T-022 live: workflow `check` green on master pushes; **owner step outstanding** — repo admin must add the `check` job as a required status check on `master`; T-022 stays todo until then.
- Remaining open item for T-010: the 380 px drawer at 1440 px lays the 3-row group in cramped 2×159.5 px columns (cosmetic; recorded as follow-up, not blocking).
- Next decision to bring to the advisor: T-024 implementation plan (person fixture, role fields, reuse of `facts_for`, S-07 person variant scope) before coding.

## Journal  (append one line per step, newest last; never edit old lines)
- 2026-11-15 stage 5 step 8: proposed proceeding to T-007 while T-006 was self-reviewed only → advisor: not asked
- 2026-11-15 advisor plumbing: Claude Code reads OK, writes denied under `dontAsk` → fixed with user-level `permissions.allow: ["Write(.advisor/**)","Edit(.advisor/**)"]`; Edit append to `.advisor/log.md` verified; log.md is Claude-Code-owned, context.md executor-owned
- 2026-11-15 stage 5 step 8 debt + T-007 plan → advisor: **change** (review scope S-03 wrong; 0003_write_rpc collides; `make write-probe` absent; second non-editor user needed; search_path + merge_source normalization undefined; CR missing from changes.md) → all applied in ee667cd + 135744d; CR-004 raised; fresh-reviewer branch review started (also flags T-013's 0004_search collision → 0006_search)
- 2026-11-19 CR-008: proposed then **decided** — UGcraftist accepted all four items (timeline scale -> T-011 AC; RPC negatives/rollback stay in write-probe with CI gap noted; contract shape in views-probe; Depends on T-005/T-006)
- 2026-11-19 T-008 plan → advisor: **change** (layout tests already exist — strengthen, don't duplicate; DR-0007:48 contract-shape obligation unhomed; `make check` fails on clean checkout before `make venv`; CR-008 needs 4 items incl. T-011 AC + Depends on) → all applied on `feat/T-008-test-ladder`; CR-008 proposed to UGcraftist; PR opened
- 2026-11-15 fix plan (openapi retire / migration numbering / org_detail sides / shades AC) → advisor: **change** — shades AC is an overclaim (ux.md:92 带 = verb), don't build; don't assign migration numbers in 3 files (ledger only); DR-0007 must stay proposed + name DR-0002/0004 supersession; org_detail needs visibility gating + SQL-side names + full triple; bugs go to stories.md as BUG- items; STATE overclaim must go. Applied: STATE/plan in review statuses, T-005 AC corrected (this commit); open DR-0007 + CR-004/005/006 await UGcraftist
- 2026-11-25 T-009 plan → advisor: **change** (CR-009 for the ux.md hash route; t/f/view notices not silent; injected HistoryPort so read→subscribe→write is testable; view=table not a URL view; copy from canonical state, keep hash, getAll for duplicates, no manual decode, compare sanitise) → all applied; PR opened
- 2026-11-25 T-009 review round 1 → reviewer: **change** (StrictMode port subscription, plan decision column, door label) → all fixed with tests + live re-check; round-2 review requested
- 2026-11-25 CR-009 decided by UGcraftist (all five items); T-009 PR waits only on the round-2 review
- 2026-11-25 T-009 review round 2 → reviewer: **agree** (no blocking; nits: stale notices after write, port test cannot catch a leaking stop(), network notice T-011, docs citations) → nit-fix branch opened
- 2026-11-25 T-009 merged via PR #7 (merge commit a84e41b); STATE updated on master (1776c54)
- 2026-11-25 T-010 plan → advisor: **change** (0008 not 0007; conflict_key from raw triple; no revision_of; privileges re-issued; as_of ≠ coalesce; S-02→S-07 + DR fix; fixture; FR-004 authoring; probe assertions) → CR-010 raised with a person-path choice; migration blocked on the owner
- 2026-11-25 T-010 CR-010 route ii accepted; implementation branch opened with 0008 + fixture + drawer; probe awaits the paste
