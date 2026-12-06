# Shared context
## Now  (rewrite this section each time; keep it under 30 lines)
- 2026-12-06 advisor verdict on migration anti-repaste plan: **change**. A/B/C cover file-content
  defects only; add a scripted exact-bytes apply with a hash receipt, generated schema report,
  and PGlite platform baseline. Owner must pick the DR-0010 route and the T-018 timeout path.
- Stage 5, migration-process decision before T-018 remediation / T-019 / T-023.
- Current: manual SQL Editor pastes; recurring defects (grants, enum casts, runtime PL/pgSQL,
  view redefinition, default privileges, multi-env drift). No migration history or local gate.
- Proposal for review: (A) generated local schema snapshot (`make schema-snapshot`, gitignored,
  refreshed after every apply) read before writing SQL; (B) `make sql-check` replaying
  `0001…current` + new migration in PGlite, plus app-role/anon probes; (C) a migration checklist
  beside the ledger in `data-model.md`, linked from `implementation/SKILL.md:57`; ledger stays the
  only authority for numbers/receipts, with file hash + dev receipt.
- Question: is A+B+C+ledger enough to guarantee no repaste class errors in R1, or should T-023's
  Supabase CLI migration history move earlier and replace manual paste? What is the minimum
  PGlite harness (auth/roles/extensions stubs) that is honest, and what must stay a manual
  receipt? Priority/order and exact stop conditions.
- Evidence: data-model.md Migrations, changes.md CR-006/0012/T-017a logs, 0004/0012/0014.
- Open: avoid snapshot rot and a second source of truth; no new docs folder allowed.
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
