# Shared context
## Now  (rewrite this section each time; keep it under 30 lines)
- 2026-12-06 T-018 remediation, second pass on `feat/T-018-remediation`, PR #35. Both advisor and fresh
  reviewer returned **change** on `58aad2d`; fixes are applied in the working tree and awaiting commit/delta review.
- Fixed: CR-018 records TH-05 path A and owner scope; `test_security_probe.py` now records request headers and
  has an allow-everything must-fail control; `test_log_hygiene.py` globs all `web/src/**/*.ts(x)` + `seed/*.mjs`
  and has a positive control; `security_probe` requires the anon key and guards invalid Bearer; CSP dual-host
  allowance is explicit (R-008); T-019 AC now owns deployed headers, per-env CSP, 12 h session expiry, 1-year
  audit retention and the invite actor/date; NFR link corrected to NFR-006; T-017a status corrected.
- Evidence: `make check` green (26 pytest / 135 vitest); `make security-probe` live 4/4 401 + 1 editor;
  `views-probe` authenticated 200; build + `headers-dist-check` green.
- Door: one-way (auth-adjacent + accepted residual R-007/R-008) → owner approval required before merge.
- Question for delta review: are the new tests now able to fail for the claimed property, and is the CR-018
  scope sufficient to mark T-018 done?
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
