# Changes

## Change requests

| ID | Raised by | Date | Description | Affects stage | Decision | Status |
|---|---|---|---|---|---|---|
| CR-024 | Agent (T-019b editor provisioning) | 2026-12-06 | T-019b's AC says "invite actor/date", but the actual Auth account is a directly-created confirmed email user: `invited_at` and `confirmation_sent_at` are null, and no mail was sent. Calling it an invite would be false. | 4 plan, 5 implementation | Record the actual route as **provisioning actor/date**, not invite. Prod editor `editor@meta-pedigree.dev` was provisioned by owner UGcraftist on 2026-12-06T23:23:37Z (18:23:37 EST), confirmed 28 ms later; the agent set `app_metadata.role='editor'`. Reword the T-019b row and its AC bullet; no auth-model, code or permission change. No mailbox is required. | **Decided 2026-12-06 (UGcraftist: "操作人是我", matching the account timestamp)** |
| CR-025 | Agent (T-019b audit interpretation) | 2026-12-06 | T-019b requires "1-year audit" but does not say whether that means the `audit_log` table or Supabase platform logs; Free platform logs retain only ~1 day. | 4 plan, 5 implementation | **Owner chose A**: "1-year audit" means the `audit_log` table, not platform logs. The table is append-only with no TTL/purge job; retention is indefinite (≥1 year). Correct `data-model.md` from "2 年" to "≥1 年（无自动删除）"; do not claim platform-log retention. No Pro upgrade or residual. | **Decided 2026-12-06 (UGcraftist: "A")** |
| CR-023 | Agent (T-019b backup choice; owner chose B) | 2026-12-06 | Supabase Free has **no automatic daily backups**; the T-019b AC requires a configured daily backup. | 4 plan, 5 implementation | **Owner chose B**: keep Free, accept the manual-backup residual (R-010), provide `make backup-prod` (dockerized `pg_dump` 17), document the daily operator run + restore + idle-pause runbook, and amend T-019b's backup bullet. No automatic-backup claim. | **Decided 2026-12-06 (UGcraftist: "B")** |
| CR-022 | Agent (advisor T-023b review; owner approved 2026-12-06) | 2026-12-06 | T-023b needs a separate prod DB URL. DR-0010:55 and `security.md:73` register only `SUPABASE_DB_URL`; `plan.md:221` says "CLI-tracked history" while T-023b uses `make migrate`. A hand-written probe would duplicate the existing catalog/ACL proof. | 3 architecture, 4 plan, 5 implementation | Per-environment credential variables: **dev `SUPABASE_DB_URL`, prod `SUPABASE_PROD_DB_URL`**, same owner-held prod postgres password (no new secret), register row with no value; add `--confirm-prod <prod-ref>`; T-023b AC reworded to **single ordered file history** replayed with `make migrate` (the Supabase CLI stays DR-0010's revisit trigger, no second migration table); `schema-drift --env prod` is the pre/post catalog proof; `prod-probe` is scoped to runtime-role and rolled-back search checks. | **Decided 2026-12-06 (UGcraftist approved CR-022; T-023b continues)** |
| CR-021 | Agent (advisor review of the T-019a plan) | 2026-12-06 | T-019's single row/AC is circular with T-023b: its prod headers, prod security-probe, 12 h session, 1-year audit and restore rehearsal all need the prod schema T-023b creates. Direct Pages upload also cannot use per-environment dashboard variables because Vite inlines `VITE_*` at build time. | 4 plan, 5 implementation | Split **T-019a** (Pages hosting, two build artifacts, per-env `_headers`, dev-backed preview, deployed header proof; two-way, 0.5 d) and **T-019b** (prod deploy/proofs after T-023b: prod-only CSP, prod security-probe, 12 h session, 1-year audit, backup/restore, idle-pause runbook, invite actor; one-way, 0.5 d). `T-023b ← T-023a` only; `T-019b ← T-023b, T-019a`. No new DR. | **Decided 2026-12-06 (UGcraftist: "批准")** |
| CR-020 | Agent (T-023a measurement) | 2026-12-06 | DR-0010:33–34 claims a mid-file failure in an unwrapped file leaves committed DDL; the dev probe shows the implicit multi-statement block (and the explicit wrap) rolls back the whole file. DR-0010:72 says PGlite is PG 17, but the pinned 0.2.17 is PG 16.4 with real `pg_trgm` 1.6. | 3 architecture | **Decided correction:** replace :33–34 with the measured rule (partial commit only after a file-owned `commit;`; `rolled_back` records it); replace :72 with the 0.2.17 / PG 16.4 pin; narrow :35–36's global dirty-tree refusal to the target file + `supabase/migrations/`, and record other dirt in the receipt. No route change. | **Decided 2026-12-06 (UGcraftist: "批准")** |
| CR-019 | Agent (advisor review of DR-0010 route) | 2026-12-06 | Owner chose route A (exact-byte scripted apply); T-023 was still one row with mixed dev/prod acceptance and a 1.0 d estimate. | 3 architecture, 4 plan | **DR-0010 accepted**; split T-023 into T-023a (dev transport, 1.0 d, two-way) and T-023b (prod replay, 0.75 d, owner one-way); map the four old AC bullets; add 0.75 d capacity. | **Decided 2026-12-06 (owner chose A; advisor reviewed)** |
| CR-018 | Agent (advisor + fresh review of PR #35) | 2026-12-06 | T-018 remediation over-claimed the log test and the probe guard; TH-05 claimed a `limit=200` the Web client does not have; prod CSP allows the dev host; AC rewrote NFR-006 clauses without a CR. | 4 plan, 5 implementation, 6 quality-review | TH-05 path A (no timeout, R-007); client/probe log scope; R-008 dual-host CSP accepted for R1; T-019 owns deployed headers/per-env CSP/12h session/1-year audit/invite record; NFR-006 link; TH erratum. | **Decided 2026-12-06 (owner approved PR #35; items 1–7 accepted)** |
| CR-017 | Agent (advisor review of the environment + A/B plan) | 2026-12-05 | 测试集/产品目标已在需求里分开，但 DR-0005 仍写“一个项目”；prod 要提前承载政党数据；另要求“随时录入”（快速采集 + 批量导入）。 | 2 requirements, 3 architecture, 4 plan, 5 implementation | **DR-0008 accepted**（dev 双夹具 / prod 政党，prod 等 T-023）；`economic` 取代 `left_right`，china/us 保留；政党计入 100；`0014` = `org_kind` + `sources.licence` + `stance_sources`；A=发布式采集、B=批量导入，均 R2。 | **decided 2026-12-05 (UGcraftist)** |
| CR-002 | UGcraftist (from T-001 round-1 review) | 2026-11-14 | T-001 implemented Python/FastAPI in `api/` while DR-0002 fixed Node 22 + Fastify + `apps/` monorepo; T-001 also dropped `db/`, `seed/` and CI from its acceptance criteria. | 3 architecture, 4 plan, 5 implementation | **DR-0004 supersedes DR-0002's runtime and repo layout (Python 3.12 + FastAPI, `api/` + `web/`); T-001 rescoped: `db/`+`seed/` move to T-002, CI becomes T-022 (blocked on a git remote).** | decided 2026-11-14 |
| CR-001 | UGcraftist | 2026-11-14 | Solo developer with fixed dates (preview 2026-11-18, R1 2026-11-22/23). The stage-1 Must scope (20 FRs, 12 screens, incl. curation UI and three graph views) is roughly twice the realistic single-developer effort, so R1 must be re-cut. | 2 requirements, 4 plan | **B — keep the full Must scope; R1 target moves to ≈ 2026-12-13** (preview stays internal) | decided 2026-11-14 |
| CR-004 | Agent (per advisor verdict, T-006 review prep) | 2026-11-15 | No git remote: step 8 of `implementation/SKILL.md` cannot open a PR, so its PR review has nothing to comment on; T-022 (CI in `plan.md`) is blocked on the same cause. | 5 implementation, 6 quality-review | **Superseded by reality**: the remote was provided the same day (`UGcraftist/meta-pedigree`, pushed 2026-11-15) — the PR step is restored; branch review is kept only for the current round already in flight. T-022 unblocked. | decided 2026-11-15 (remote provided) |
| CR-005 | Agent (fresh-reviewer finding, T-005 round 1) | 2026-11-15 | T-005 acceptance said "sibling date bands render with shades", but `ux.md` S-01 means each **date carries a precision badge** (带 = carries; already shipped, TreeScreen.tsx:320-324). FR-003's year-only band is owned by T-010/T-011, and the T-005 row also claimed 'diff shade' that no requirement asks for. | 4 plan, 5 implementation | **Correct the AC, do not build the shade**: plan.md:59 reworded to the precision badge; T-005 scope clause drops 'diff shade', names the per-edge predicate text label (encoding + legend stays T-012). | **Decided 2026-11-15 (UGcraftist): corrected in place; no shade built.** |
| CR-006 | Agent (fresh-reviewer finding, round 1) | 2026-11-15 | DR-0006 **trigger 1, second half** fired ("daily schema edits during T-004/T-007"): 0002/0003/0004 applied 2026-11-15 and 0005 next; trigger 2 (CI) is not fired. Advisor review found **live drift**: `0003` drops `tree_edges`/`tree_nodes` with no grant in the file, `0004` re-grants `tree_nodes` only (`:54`), yet the app reads `tree_edges` as `authenticated` — so the dev DB holds a grant no committed file contains, invisible because `views_probe` runs as service_role. | 5 implementation | **Advisor (Claude Code, 2026-11-15) recommends staging, not a binary**: Phase 1 stay on the SQL editor for 0005 + `0006_write_rpc` (this week); Phase 2 move to CLI-tracked migrations as its own M2 task after T-022 and before any prod paste, via **DR-0008** (needs an owner-held DB password). Before 0005: run the `role_table_grants` drift query, commit 0005 (done, `54088d5`), any missing grant becomes its own repair migration; `make views-probe` must assert as `authenticated` + anon-denied on all three views; hidden-visibility fixture for 0005 gating. | **decided 2026-11-15 (UGcraftist): staged route accepted** — Phase 1 stays on the SQL editor (0005, `0006_write_rpc`); Phase 2 moves to CLI-tracked migrations as a new M2 task after T-022, via DR-0008 and an owner-held DB password. `role_table_grants` receipt: anon SELECT+write on all three views and authenticated ALL on views, from Supabase default privileges (not hand grants); 0005 revokes anon and leaves authenticated SELECT-only. **Landed 2026-11-19**: PR #4 merged into master; dev `make views-probe` green (24/5/24, 34 sourced facts, anon 401 on all three views); T-023 added to `plan.md` for the CLI-tracked phase 2. |
| CR-012 | Agent (advisor review round 2 of the T-024 plan, 2026-12-04) | 2026-12-04 | 第二轮 T-024 方案用一个"真实空档"夹具来满足 AC：Gill Pratt 的 2015-08→2016-01 缺口，而其来源（2015-09-05 丰田新闻稿）正是宣布他加入 Toyota Motor Corporation 的记录，方案一边引用、一边把这条角色排除在外；Olin 的 2002–2010 也被说成"无日期"。另外 FR-019 的"过期标"在现有种子上无行可触发（`accessed_at` 全在一年内），且"树不受影响"是错的（当时方案要新增 2 个组织，`tree_nodes` 24→26）。 | 4 plan, 5 implementation | **路线 1（推迟可视化演示）**：T-024 的夹具改为 Marc Raibert（MIT 1986–1992 → Boston Dynamics 1992–2022，两段首尾相接、均有来源），不新增组织，`tree_nodes` 保持 24；缺口带规则（分离/相接/重叠/开放端/精度不可判定）由 `roleTimeline` 单测覆盖；屏幕上"真实缺口"的演示移交 T-017（数据扩容后），AC 与 STATE 如实写明限制。FR-019 同样：阈值与边界单测覆盖，页面上的"过期"状态在 T-017 数据老化前不可达。`person_detail` 迁移编号按台账为 `0009`，`facts_for` 增出 `attrs`（改函数用 `create or replace`，不得 drop）。 | **decided 2026-12-04 (UGcraftist): 选路线 1** |
| CR-011 | Agent | 2026-11-25 | T-022 merged (PR #10) but `master` had no required status check, and the fine-grained `gh` token lacked Administration: write, so the agent could not create the ruleset itself. | 5 implementation | **Solved**: owner granted Administration: RW; agent created ruleset **28713786** (`master: require check`, enforcement active) requiring context `check` on `refs/heads/master` with deletion + non-fast-forward protection. T-022 moved to done. **Consequence**: direct pushes to `master` are rejected (GH013, required check), so `docs/STATE.md` and other doc commits now travel via a small PR too — the AGENTS "commit directly" rule yields to repo enforcement; owner may later add a bypass actor if desired. | decided 2026-11-25 |
| CR-010 | Agent (advisor review of the T-010 plan, 2026-11-25) | 2026-11-25 | T-010 计划与契约/决策记录冲突：迁移编号按"下一个空闲"会撞 `0007_search`（data-model.md:107 已预留）；冲突分组键取 (predicate, counterpart)，与 DR-0003:33 的定向三元组冲突，且被 0005 对隐藏端置空 `object_id` 击穿；`as_of` 用 coalesce 把"出版日期"和"访问日期"混成一个字段；以"S-02 没有人物屏"为由把 Must 的 FR-017 移去 T-017，但对象详情是 S-07（ux.md:66），T-017 是数据任务；band 被推给 T-011，而抽屉本身需要"精度区间"表示。另缺：可触发五条 AC 的夹具、FR-004 的录入路径、非平凡形状断言。 | 4 plan, 5 implementation | 迁移编号只用 `0008`（按名字 `detail_contract` 引用，由台账分配）；冲突键由视图在可见性过滤前用**原始 id** 计算为不透明 `conflict_key`，客户端只按它分组；`status` 入视图，不加 `revision_of`；`author/page/published_at/accessed_at` 四字段分别暴露并各自标注；T-006/T-010 的 `S-02→S-07`、决策列 `DR-0001→DR-0003+DR-0007` 一并更正；T-010 用纯函数 `precisionSpan(date, precision)→{from,to}` 表达精度区间（不建时间轴组件）；夹具与人物路径见下，**人物路径需你二选一**。 | **decided 2026-11-25 (UGcraftist): 选路线 ii** — 插入 T-024 紧随 T-010，FR-017 与其 AC 移入 T-024；视图用 `facts_for(uuid)` 一次成型，人物屏复用；其余条目按 CR 执行。 |
| CR-008 | Agent (advisor review of the T-008 plan, 2026-11-19) | 2026-11-19 | T-008 的验收标准有三处与现实冲突：`timeline scale` 属 M2 的 T-011；"pytest RPC 负例"与 DR-0005:25（pytest 只保留种子校验）冲突，且该行引用的 `db/verify.sql` 已不存在；"至少一个测试断言 SQL 回滚"只能在需要凭据的 `write-probe` 里跑，进不了 CI（DR-0006:38）。另外 T-008 的 `Depends on` 写成 T-004，但它测试的树屏/抽屉实际落在 T-005/T-006。 | 4 plan, 5 implementation | **修正 AC，不新建能力**：时间轴刻度移入 T-011 AC（不是删除）；RPC 负例与回滚保留在 `write-probe`，并在 T-008 AC 注明 CI 缺口（T-023 前不得声称覆盖）；T-008 补 DR-0007:48 的契约形状断言（`views-probe` 对真实响应）；`Depends on` 改为 T-005, T-006。lint/typecheck 不算偏离（DR-0002:39 已要求），仅在 PR 的 Deviations 说明。 | **decided 2026-11-19 (UGcraftist): 四项全部接受** — 时间轴刻度进 T-011 AC；RPC 负例/回滚留在 `write-probe` 并注明 CI 缺口；T-008 补契约形状断言；`Depends on` 改为 T-005, T-006。 |

### CR-001 detail — R1 re-cut options

**Inputs.** One developer, part-time; ~9 calendar days to R1. Realistic focused effort available: **≈40–50 h** (assumption: evenings + weekend; if it is less, even option A is tight). Curating 100 orgs is itself ~15–20 h (A-01), so the seed for the preview is 40 orgs.

**Effort model by item (solo, includes review + fix time):**

| Item | FRs | Hours |
|---|---|---|
| Repo scaffold, data loading, deploy | FR-031 | 5 |
| Tree view (focus, branch, five relations) | FR-005, FR-006, FR-012 | 10 |
| Detail panel, sources, citation copy | FR-001–004 | 5 |
| Timeline (time brush, precision bands, ranges) | FR-012–014 | 8 |
| Search + filters | FR-016, FR-025 | 6 |
| Relation network view | FR-007, FR-011 | 8 |
| Comparison | FR-008, FR-009 | 6 |
| Export (PNG/SVG, CSV/JSON, citation appendix) | FR-019, FR-020 | 6 |
| Curator UI incl. registry and audit trail | FR-015, FR-021, FR-022 | 15 |
| States, empty/error, a11y fallback tables | FR-023, FR-030 | 6 |
| Seed 40 orgs (data curation counts as effort) | — | 12 |
| Review, fixes, deploy | — | 6 |

**Options:**

| Option | R1 content | Hours (est.) | R1 date |
|---|---|---|---|
| **A (recommended)** | Tree + timeline + focus + detail/source + missing markers + search/filter + share URL + PNG export + deploy; seed 40 orgs. Defer to R2: network view (S-04), comparison polish (S-08), curator UI (S-10 → data edited as JSON/YAML in R1), SVG/CSV/JSON export. | ≈50–55 | 2026-11-22/23 |
| B | Full stage-1 Must scope as written (3 views + curator UI + export) | ≈90–100 | needs ~2026-12-13 |
| C | Tree view only (fastest; drops timeline, which contradicts Q3) | ≈30–35 | 2026-11-22 |

**Consequences if A is chosen:** Q3 ("three views in v1") is amended — the network view becomes an R2 view, recorded here as the amendment; S-10 curator UI moves to R2 and R1 editing is file-based; S-08 comparison keeps only the basic two-object mode. Preview 2026-11-18 would show tree view + 40 seed orgs, read-only, with detail and sources working.

**Q9 dependency:** the party field list is still open. Under A and B the party slots ship empty in R1 regardless (FR-024), so Q9 can land during stage 3 without blocking implementation.

**Decision 2026-11-14 (UGcraftist): Option B.** Rationale: the owner is available ≈40 h/week and time is no longer the binding constraint, so no Must item is cut — the network view (S-04, Q3) and the curation UI (S-10) stay in R1. Consequence: R1 target moves to ≈ 2026-12-13; the 2026-11-18 preview is an internal demo (tree view + seed orgs, read-only), not a public release. Option A stays here as the fallback if the time budget turns out lower than confirmed.

**Q9 dependency for B:** none blocking; party slots stay empty in R1.

## Change log

- 2026-11-14: project initialized with the team workflow.
- 2026-11-14: CR-001 raised (solo-developer schedule vs. Must scope).
- 2026-11-14: CR-001 decided by UGcraftist — option B, full scope, R1 ≈ 2026-12-13; preview 2026-11-18 internal.
- 2026-11-14: **CR-003 raised and decided** by UGcraftist — platform switch: data/API on Supabase (PostgreSQL + PostgREST + Auth + RLS), frontend on Cloudflare Pages; **no application server in R1**. Recorded in DR-0005 (supersedes DR-0002/DR-0004 runtime and deploy sections). Trigger: no local PostgreSQL/Docker, solo maintainer.

## Affected docs
- docs/decisions/0005-supabase-cloudflare-platform.md — new
- docs/decisions/0002-stack-and-system-shape.md, 0004-python-fastapi-backend.md — status updated (superseded in part / wholly)
- docs/design/architecture.md — containers and flows rewritten
- docs/project/plan.md — T-002/T-004/T-007/T-014/T-018/T-019 rescoped; missing T-007…T-009 rows added
- 2026-11-15: **CR-004 resolved** — remote `UGcraftist/meta-pedigree` provided and pushed; PR step restored (branch review kept for the round already running). T-022 unblocked.
- 2026-11-15: **DR-0007 accepted by UGcraftist** — committed OpenAPI retired; `api.md` is the single contract source, PostgREST generates the document at runtime; openapi.yaml removed, structure.yml rendered.
- 2026-11-19: **0005 applied, views-probe green** — `0005_org_detail_subject` pasted to `meta-pedigree-dev`; probe: tree_nodes 24 / tree_edges 5 / org_detail 24, Boston Dynamics `controlled_by` ends resolved, `founded` object null, anon 401 on all three views. Probe hardening: anon check queries `?limit=1` (tree_edges has no `id` column), optional authenticated sign-in via `SUPABASE_EDITOR_EMAIL/PASSWORD`, authenticated read asserted for all three views when creds are present.
- 2026-11-15: **CR-005 decided** — UGcraftist accepted the corrected T-005 AC; the shade is not built (the AC change is in the plan already).
- 2026-11-15: **CR-006 raised** — DR-0006 trigger #2 fired (0002/0003/0004 applied same day, 0005 next); migration route awaits UGcraftist.
- 2026-11-15: **CR-004 raised** — no git remote → step 8 PR review substituted by fresh-reviewer branch review; notes stored as `docs(review):` commits on the branch; T-022 (CI) stays blocked until a remote exists. Awaiting UGcraftist.
- 2026-11-15: found deviation recorded (history not rewritten): T-005 was committed on `feat/T-004-read-model` rather than its own branch (one-branch-per-task rule broken at the time).
- 2026-11-15: migration numbering corrected — T-007 uses `0006_write_rpc`, T-013 uses `0007_search` (`0003_tree_direction` / `0004_tree_nodes_dedup` already exist; DR-0006's >5-migration revisit trigger fires after T-007).
- 2026-11-15: T-002 in progress — `supabase/migrations/0001_init.sql`, `seed/` importer + validation, `api/` (FastAPI) removed per DR-0005; docs (architecture layout, data-model table names/keys, security RLS) updated in the same branch. Supabase **dev** project connected (URL + anon key); **prod** project also created by the owner on 2026-11-15 but stays unused until stage 7.
- 2026-12-05: **CR-017 decided / DR-0008 accepted** — dev = test environment with both fixtures, prod = party dataset, no third project; prod stays empty until T-023 replays `0001…0014`; `economic` replaces `left_right`; party rows count toward the 100-org test set; `0014_party_provenance` ledger row added (planned); A/B move to R2. T-017 split into T-017a 1.0 + T-017b 2.0; T-019 0.5→0.75; T-022 plan status corrected to done.

## Implementation log (stage 5)
- 2026-11-25: **T-010 applied and verified on dev** — `0008_detail_contract` pasted (named query `meta-pedigree-dev:0008_detail_contract`); `make seed` → 33 facts / 28 sources / 32 links; `make views-probe` green: `org_detail` 24 orgs, 37 URL-sourced facts, conflict group **3 rows** for one `conflict_key` (incl. disputed+`无来源`), range `related_to 1992-01-01–2004-01-01`, multi-source `founded (2)`, provenance on 5 sources, anon 401 on the three views **and** `rpc/facts_for`, authenticated 200. Browser check at 1024 px (real Chromium, ego-browser, signed-in dev editor): BD drawer at `?focus=…`, 6 facts, "两说并存" group of 3 (1991 `无来源`+争议, 1992 Wikipedia + company page with two 复制引文 buttons, 1993 争议), labels 出版/访问, no horizontal overflow (scrollWidth 1009 ≤ 1024). At 1440 px the 380 px drawer lays the group out in 2×159.5 px columns (cramped but no overflow); ≤1100 px becomes one full-width column. Clipboard read-back still impossible headless; citation button state was exercised via DOM only. `role_table_grants` receipt recorded (`0008` ledger): anon has zero grants, authenticated has SELECT only on the three views; 380 px cramped columns noted as a cosmetic follow-up, not a blocker.
- 2026-11-25: **T-022 CI plan** (advisor: change, applied) — workflow job `check` = `make setup && make check` + `npm --prefix web run build`; no secrets/probes/deploy; `web/.env.test` non-secret placeholders so Vitest does not depend on a local `.env.local`; `make typecheck` now passes `--force` (T-008 follow-up: the T-009 stale-import incident was local, not CI); plan row requirement fixed `NFR-07 → NFR-011, NFR-006`; T-022 AC written (the row had none). **Owner step:** turn the `check` job into a required status check on `master`; T-022 is not done until it is on. DR-0006 revisit trigger #2 deliberately does not fire here (migration CI is T-023/DR-0008); DR-0005's "no remote" line is superseded by CR-004.

- 2026-11-25: **T-009 manual browser check** (written record, implementation/SKILL:49; StrictMode fix re-checked) — Chromium (ego-browser) against vite :5173, signed in as the dev editor via a Supabase password grant (session injected, password never typed into the page). Verified: `?view=timeline&t=2015-2024&f=region:eu` renders the tree with three notices (view → T-011, t → T-011, f → T-013) and the params preserved; clicking Franka Emika wrote `?view=timeline&focus=<uuid>&t=2015-2024&f=region:eu&compare=bad` (canonical order, readable `f=`); the notices survived the focus write; Esc cleared focus and kept view/t/f **and** the `#section` hash; `?focus=does-not-exist` showed "链接里的对象 does-not-exist …" and rewrote the URL without it; `?focus=a&focus=b&compare=x,y,z,w` showed the duplicate-key and compare-cap notices; the table toggle changed no URL parameter. The clipboard itself cannot be read in this headless Chromium (`readText` never settles), so `writeText` was temporarily replaced in the page: it received `http://localhost:5173/?focus=<uuid>` and the button switched to `已复制`. StrictMode re-check after the review fix: a synthetic `popstate` (replaceState to another focus + dispatch) moved the drawer from Franka Emika to Boston Dynamics, so the hook keeps its port subscription through the double mount.
- 2026-11-15: **CR-006 decided (staged)** — owner accepted Phase 1 SQL editor + Phase 2 CLI task (DR-0008); `role_table_grants` showed Supabase default privileges had given anon SELECT/write on all three views and authenticated ALL, so 0005 now revokes anon and grants authenticated SELECT-only.
- 2026-11-15: **T-006 round-1 fixes** — `supabase/migrations/0005_org_detail_subject.sql` (both fact ends resolved server-side and gated on the counterpart's visibility; grant + comment re-issued); drawer renders the full `subject · predicate · object` triple (`web/src/features/tree/triple.ts`, 7 vitest cases; round-2 review added the object-side regression); TreeScreen zoom effect dropped on unmount (`on('.zoom', null)`); the ResizeObserver effect now re-subscribes on `[table]`; `seed/views_probe.mjs` asserts the seeded `Boston Dynamics · controlled_by · Hyundai Motor Group` ends plus a no-object `founded` fact, and anon 401. **Not yet applied** — UGcraftist must paste it to the Supabase SQL editor, then `make views-probe` runs.

- 2026-11-19: **T-007 review rounds 2–4** — rollback probe moved after a source insert (the old assertion could
  never fail); counts via Content-Range; registry-end rule documented and covered both ways; sources store the
  normalized URL, and 0006 backfills pre-existing raw-URL rows (seed importer stores URLs verbatim — follow-up:
  normalize in `seed/importer.py`, T-014's path or a small task).
- 2026-11-19: **T-007 plan corrected** (advisor: change) — `ensure_app_user()` added (nothing else provisions
  `app_users`, so the audit FK would fail on the first real call); `upsert_fact` nests `sources[]` and dedupes
  by `normalize_url` (the schema had no source write path); predicate validation now checks
  `relation_types.is_active` + `subject_kinds`/`object_kinds` instead of repeating table CHECKs; `attrs` vs
  `attrs_schema` deferral stated; denial assertions accept 403/42501/404 **and** assert row counts unchanged;
  credentials docs extended with editor/readonly accounts; CR-007 raised for the plan AC wording.

## CR-010 — T-010 plan against the contract and the decision records (proposed 2026-11-25)

**Raised by:** agent, after the advisor's review of the T-010 plan. Owner: UGcraftist.

**Why it cannot land silently.** The advisor's verdict is *change* and one item needs the owner's choice
(the person path), because it decides the shape of the shared fact view. Nothing may be written to the
database before this CR is decided.

### What is settled (no choice needed)

1. **Migration `0008_detail_contract`**, not 0007: `data-model.md:107` reserves `0007_search` for T-013, and
   the ledger's own rule says numbers are assigned only there. Reference it by name elsewhere.
2. **Conflicts need an opaque `conflict_key`** computed by the view from the *raw* oriented triple
   (DR-0003:33: subject_kind, subject_id, predicate_code, object_kind, object_id) **before** the visibility
   gate nulls the counterpart id, e.g. `md5(subject_kind||subject_id||predicate||object_kind||object_id)`.
   `org_detail` also emits `status`; no `revision_of` (revision history is FR-007/T-014, and exposing a
   pointer to rows the client is filtered from would be a dangling contract).
3. **Privileges re-issued in the same file** (drop/create re-triggers Supabase default grants; 0005 precedent),
   `role_table_grants` receipt re-run, anon-401 kept in `views-probe`, and a person approves the PR before merge
   (one-way door: view + data).
4. **`as_of` is not one column**: expose `author`, `page`, `published_at`, `accessed_at` as four keys with
   distinct labels (出版 / 访问). If FR-001 truly means a per-*fact* as-of, the schema has a gap — recorded here
   as an item for T-014 (data-as-of per fact) and T-017 (data task), not invented by a `coalesce`.
5. **Design labels fixed**: T-006 and T-010 rows say `S-02`, but object detail is **S-07** (`ux.md:66`; S-02 is
   the tree view). Decision column `DR-0001 → DR-0003 + DR-0007`. T-006's "person 端不可导航（S-02 没有人物屏）"
   sentence is reworded to cite S-07.
6. **Precision interval inside T-010**: a year-only value renders as the interval it denotes (1998 → 1998 全年),
   implemented as the pure function `precisionSpan(date, precision) → {from, to}`; no timeline component here.
7. **Fixture is part of T-010** (all 29 seed facts are `published`, no source has author/locator/accessed_at,
   no persons exist): a disputed pair of `founded` years with one source each, one `no_source` fact, one
   year-precision fact, one range fact, and sources with author/locator/accessed_at filled. `importer.py`
   already accepts the fields.
8. **Grouping and rendering rules**: no winner (FR-004), order by `start_date nulls last, id`; group headers go
   through `triple.ts` (subject-first; `label_zh` is active voice); a disputed `无来源` value shows `无来源`
   with no citation button; citation degradation order defined (author · title · page · locator · url → `无来源`), no empty
   parentheses, no embedded newlines, `quote` stays out (NFR-008).
9. **`views-probe` shape assertions must be able to fail**: at least one row with non-null `author`, `locator`,
   `accessed_at`; one `status='disputed'`; one `conflict_key` group of size 2.
10. **Canvas/drawer divergence recorded in `api.md`**: `tree_edges` keeps `status='published'`, so a disputed
    relation appears in the drawer only (R1 known limitation; the provenance chip is unowned).
11. **FR-004 authoring path**: `disputed` appears nowhere in `write_rpc`; either T-014's AC gains "mark one of
    two facts disputed" or `api.md` states that R1 conflicts are seed-only. (BUG-002/BUG-003 already record the
    T-003 AC and importer gaps.)
12. **Estimate re-cut** in `plan.md` for T-010 (migration + fixture + grouping + citation + as-of + interval).
13. **`implementation/SKILL.md`**: apply the migration DoD bullet the advisor suggested on 2026-11-15
    (privileges destroyed by `drop` re-issued in the same file; ledger receipt; probe as the app's role) and add
    the "AC must be demonstrable" step.

### The choice you own — person path

- **(i) T-010 ships the person path now**, over a small person fixture (one person, two roles with dates).
- **(ii) Recommended: insert T-024 "S-07 person detail + role timeline" directly after T-010**, move FR-017 and
  its AC bullet there, and have T-010's view expose `object_detail` with a `kind` column over
  `orgs ∪ persons` from the start (one fact-shaping expression both screens share), so the person screen lands
  without a fifth redefinition of `org_detail`.

Either way FR-017 (Must) stays in M2 and T-017 keeps only the data scale-up.

**Status:** **decided 2026-11-25 (UGcraftist) — route (ii).** T-024 inserted after T-010 with FR-017; the fact JSON moves into `facts_for(uuid)` so the person screen reuses it without redefining `org_detail`; the rest as listed.

## CR-009 — ux.md's URL-state sketch contradicts its own route decision (decided 2026-11-25)

**Raised by:** agent (advisor review of the T-009 plan), owner of the affected doc: UGcraftist (stage-2 gate approved, `STATE.md`).

**Problem.** `ux.md` S-09 shows `#/org/ORG-eu-012?view=tree&...` while the same section decides
"every screen stays on one route, no per-screen routing"; `ORG-eu-012` is a human-readable id no requirement
asks for (FR-004 is about conflicting values), and it is the string S-09's copy button is defined to copy.
The T-009 AC also cited NFR-005 (availability) where it meant FR-023.

**Decision (proposed).** One CR carrying all five corrections:

1. hash route → query string on the single route (canonical `/?focus=<uuid>&t=…&f=…&compare=<uuid>`; `view` only for timeline/network);
2. `ORG-eu-012` → object UUIDs for focus and compare;
3. delete "Stable human-readable IDs (FR-004)" — no FR asks for readable ids;
4. record the history rule: `replaceState`, no history entry in M1 (back-button view history is M2, FR-024/T-012),
   and `view` is `tree|timeline|network` only (the table is NFR-009's alternative rendering, not a view);
5. `plan.md` T-009 AC: NFR-005 → FR-023/FR-027, and the T-009 row's decision-record
   column DR-0001 → DR-0002 + `ux.md` § URL state (the URL-state decision lives there,
   not in the wireframes-instead-of-Figma record).

**Status:** **decided 2026-11-25 (UGcraftist)** — all five corrections accepted; the T-009 PR (#7) carries the
`ux.md`/`plan.md` wording and can merge once the round-2 review returns agree.

## CR-007 — T-007 acceptance wording drifts from the corrected write contract (decided 2026-11-19)

**Why.** The advisor review of the T-007 plan (`0006_write_rpc`) found the plan's acceptance criteria
(`plan.md` §T-007) no longer match what the corrected contract does, and that one requirement row is
attributed to the wrong task. Both came from files the plan already cited; this is a plan-text defect,
not a new requirement.

1. **AC bullet 1** says `submit_fact` does “关闭旧修订 → 插入新修订 → 写 audit_log”. The implementation
   inserts the new revision in `upsert_fact` (a draft must exist before anyone can publish it) and
   `submit_fact` then requires a source or `no_source`, supersedes the old revision, publishes, and writes
   one audit row with `from_status`/`to_status`. Proposed wording is in the PR.
2. **AC bullet 1 / `api.md`** imply `in_review` in R1. FR-031 is *Won't (R1) · R2* (`requirements.md`), so
   R1 collapses the state: `submit_fact` publishes directly; `in_review` stays in the schema for R2.
   Recorded in `api.md` and the audit summary already.
3. **Requirement row**: `T-007` lists FR-014 (same-name orgs stay separate until a curator decides), but
   nothing in T-007 creates orgs — `merge_source` dedupes *sources*. FR-014 belongs to T-014 (S-10 UI),
   which already lists it. Proposed: drop FR-014 from the T-007 row.

**Recommendation.** Accept all three: reword AC bullet 1 as above, note the R1 `in_review` collapse, and
remove FR-014 from the T-007 row (T-014 keeps it). The code already follows the corrected contract.

**Status:** accepted by UGcraftist 2026-11-19 (all three); `plan.md` T-007 row and AC now carry the corrected
wording, FR-014 stays only on T-014. `api.md`/`data-model.md`/`security.md` were already updated with the
corrected contract in the same PR, so plan and contract now agree. PR #5 may merge only after the
stage-5 step-8 review is clean and UGcraftist approves the merge (one-way door).

## CR-012 — T-024 "real gap" fixture was fabricated; FR-019 unreachable (proposed 2026-12-04)

**Raised by:** agent, after the advisor's round-2 review of the T-024 plan. Owner: UGcraftist.

**Why it cannot land silently.** The AC asks for "时间缺口可见" on a real person, and the round-2 plan
produced that gap by omitting a documented role whose press release the plan itself cited. A gap band
reading `本库无记录` over a window that the PR's own evidence fills inverts the point of FR-001/US-009
AC-3. The same round claimed "tree unaffected" while adding two orgs, and left FR-019's stale flag with no
row able to reach it.

**Decision (owner, 2026-12-04): route 1 — defer the visual demonstration to T-017.**

1. **Fixture is Marc Raibert**, two contiguous dated roles (MIT 1986–1992 → Boston Dynamics 1992–2022),
   both `worked_at` person → org, both sourced, `attrs.role` filled. No org is added, so `tree_nodes`
   stays 24 and `tree_edges` stays 5; the two worked_at facts do appear in MIT's and Boston Dynamics'
   `org_detail` payloads (additive). Verified on dev 2026-12-04: 35 unique facts; org_detail payloads carry
   42 fact rows, 39 of them with a URL source (the earlier "36" estimate ignored the fact that a
   multi-org fact appears once per payload).
2. **What the screen shows**: role timeline with org links, `attrs.role` titles, per-source provenance,
   "最近确认" for the latest role, and the gap-band machinery. The gap band is **not** rendered for this
   fixture (the two stints touch); it is exercised by `roleTimeline` unit tests for five cases: separated,
   contiguous, overlapping, open-ended, undecidable precision.
3. **What is deferred to T-017**: a screen on which a genuinely undocumented period is visible, plus a
   stale row. T-017 is the data task and already owns "data quality run"; its AC gains both items (recorded
   there, not invented here). [Superseded 2026-12-04 — see the Amendment below.] The deferral also covered
   the person screen's "time-unknown role" row: the seed fixture has two dated roles, so that column has no
   row to render; `no source` and `conflicting values` are demonstrated on the org screen (T-010) with the
   same S-07 components.
4. **Honest words in the AC** (plan.md T-024): the limitation is part of the acceptance text — not a
   silently dropped clause. `STATE.md` repeats it.
5. **`facts_for` gains `attrs`** and `person_detail` is created in `0009_person_detail`: `create or replace`
   keeps the execute grants (a drop would break `org_detail` and the grants); the new view re-triggers
   default privileges, so the migration re-issues revoke-anon / select-authenticated and the probe asserts
   both anon 401 and authenticated 200. Migration number comes from `data-model.md`'s ledger.
6. **Door**: one-way (new view + data), so UGcraftist approves the PR before merge; the PR carries the
   `role_table_grants` receipt after `0009` is applied to dev.

**Amendment (2026-12-04, per UGcraftist).** Point 3's "time-unknown role" sentence is **superseded**,
not deleted: the owner asked to revert that promise on 2026-12-04, and T-017's AC no longer carries it
(`plan.md:122`); T-024's AC states only that the seed has no such row (`plan.md:97`). No follow-up
demonstration of the undated-role column is promised by this CR. The gap-band and stale-row
demonstrations still move to T-017 as point 3 says, and the `no source` / `conflicting values` org-screen
demos stand.

**Amendment (2026-12-05, per UGcraftist).** The `>1-year stale role` half of the T-017 demo is **accepted as
unreachable/deferred** (owner option A): the bundle has no `accessed_at` older than 365 days and backdating it is
forbidden by CR-012. T-017b's AC now carries the limitation explicitly; no row is forged to make the badge render.

**Implementation (2026-12-04).** `0009_person_detail` applied to dev (first paste committed; a second paste
failed harmlessly at `create view` and rolled back inside the `begin … commit`). `make seed` → 35 facts /
1 person; `make views-probe` green: tree_nodes 24, tree_edges 5, org_detail 24, person_detail 1, two dated
`worked_at` roles resolving MIT and Boston Dynamics, `attrs.role` non-empty, anon 401 on the four views and on
`facts_for`, authenticated 200 on all four. Real-browser pass at 1024 px (drawer stacks under the tree, no
horizontal overflow, precision letters, sources and 最近确认 shown); loading state captured during the request;
network failure driven through CDP interception shows `读取 person_detail 失败 … 重试` and **not** the
"已忽略该焦点" banner (postgrest-js retries network errors three times before surfacing, so the error appears
after ~7 s — that is the client's retry policy, not a stuck spinner). Independent review (deepseek-flash,
fresh context): agree-with-changes; the AC-evidence item stays open only for the `role_table_grants` receipt.
Fixed in `ccb172e` + `6eba02c`: running-coverage gap bands (a long earlier role hides later holes), no band
while an undated role exists, person→org orientation guard, day-granular FR-019 boundary, `onLoaded` clears a
stale ignored-focus banner, precision letters, gap label no longer overstates a covered day, probe pins the
1992–2004 org→org range, ledger row order, deferred-state wording in plan/CR.

## CR-013 — T-011 timeline derives client-side; `timeline_events` retired

**Context.** T-011 (S-03 timeline) was planned around a `timeline_events` read view. The advisor review of the
plan (2026-12-04) found: (a) the view is not needed — `tree_nodes` (founding year + precision) and
`tree_edges` (relation, date, precision) are already fetched for the tree, so the timeline can derive from the
same payload, and a new view would be a one-way door with an owner SQL paste; (b) `t` is already promised to
T-011 in shipped URL-state text and `ux.md` S-03, so it cannot be silently left to T-013; (c) "episode" and
"anchor years" are undefined in every document, and a "≥2 orgs" filter would make 21 of the 24 current orgs
unreachable from the tree; (d) S-03's declared `conflicts` state is structurally unavailable from
`tree_nodes` (one pre-picked `founded_date`), so the timeline would contradict the drawer for Boston Dynamics.

**Decision (UGcraftist, 2026-12-04).**
1. **Retire `timeline_events`**: the S-03 timeline derives on the client from `tree_nodes` + `tree_edges`.
   `api.md` and `architecture.md` are amended; `DR-0005` keeps its accepted text and gains a pointer to this
   CR (an accepted decision record is not rewritten in place).
2. **Episode** = a connected component of the undirected org graph (relation edges only). Every org appears:
   components of two or more orgs get a lane group; orgs with no relation edge render in a separate
   `无谱系` strip, still focusable — so FR-025's "same object focused in every view" holds for all orgs.
   **Anchor years** = each org's first and last dated event (founding year, or the date on its relations) in
   the displayed window; a year-precision date is a band, never a point (FR-003).
3. **`t` is applied in T-011**: a minimal year window (`t=YYYY` or `t=YYYY-YYYY`) filters which orgs and
   relation events render (an event is in the window when its year is); the "由 T-011 应用" notice is retired,
   and `view=timeline` stops being reported as unbuilt. `view=network` keeps its T-012 notice.
4. **Conflicts (S-03 state)**: the focused org's disputed facts come from the already-available
   `org_detail` fetch and are shown beside the timeline; orgs that are not focused use `tree_nodes`' single
   founding value, and the T-011 AC carries a **限制（CR-013）** line: the full conflicts state for every org
   needs per-org detail (or a new view) and moves to T-017. This keeps the two surfaces from contradicting
   each other on screen.
5. **Door**: two-way (no schema, no data, no migration); the 100-org check is a real-browser check on a
   synthetic fixture, with the real-data run deferred to T-017.

**Implementation (2026-12-04).** Timeline derived from `tree_nodes` + `tree_edges` (`features/timeline/model.ts`,
`TimelineScreen.tsx`), 83 vitest green. The independent review found two blocking defects, both fixed in the
same PR: anchor years were founding-only (a 2021 relation fell beyond a 1990-founded axis; now min/max over
the founding span and relation dates, window-filtered), and the tree's d3 zoom never re-armed after returning
from the timeline (`view` added to the zoom/resize effect deps). Also fixed: `t` reports "只在时间轴视图生效"
on other views (T-009's preserved-but-not-applied rule), the focused-org conflict fetch resets on focus change
and shows error + 重试, `view=network` selects the 谱系树 tab it actually renders, `无谱系` is worded as
"当前没有可显示的关系边", the synthetic fixture carries a dated range so the S-03 `ranges` state has a live
case, event bands carry aria-labels, and DR-0005 keeps its accepted text with a pointer note instead of a
rewrite. Deferred: the timeline and the drawer both fetch `org_detail` for the focused org; the Prettier-only
churn in `TreeScreen.tsx` waits for the repo-wide format pass.

## CR-014 — S-04 network: widen the read model; registry-driven five-relation encodings

**Context.** T-012 (S-04 network) was planned as "five relation encodings + legend" over the existing
`tree_edges`. The advisor read found `0003_tree_direction.sql:40-46` filters that view to `rt.implied_parent`:
`renamed_from`, `allied_with` and `related_to` are structurally absent, `acquired` is in but the AC did not
name it, and the five-code list was copied from prose instead of the registry (FR-009 requires a new type to
render without a code change). `ux.md:120` also promises the back-button history to FR-024/T-012 while
`plan.md` assigns FR-024 to T-013. The seed has 7 org→org facts across 4 codes and zero
`merged_into`/`renamed_from`/`allied_with` instances, so a multi-type screen demo is not possible today.

**Decision (UGcraftist, 2026-12-04).**
1. **Route A — widen the read model.** New view `relation_edges` (migration `0010_relation_edges`, number from
   the ledger): every published, public org→org relation with its raw `subject_id`/`object_id`,
   `predicate_code`, registry `label_zh`/`label_en`, `implied_parent` flag, dates and qualifier. Grants are
   re-issued in the same file (anon revoked, authenticated SELECT-only, `security_invoker`); `views-probe`
   asserts shape + anon 401 + authenticated 200. One-way door: the owner approves the PR **and pastes 0010**
   in the SQL editor before merge.
2. **Aggregation is per `(pair, predicate)`**, never per pair alone: each aggregated edge keeps its `fact_id`
   list (provenance chip). This preserves FR-013's per-type encoding.
3. **Legend is registry-driven** (`code`, `label_zh`, `implied_parent` from the view/registry); an unknown code
   gets a generic style and its raw code as the label (FR-009/FR-013). `tree/layout.ts`'s hardcoded
   `parent_of`/`subsidiary_of`/`spin_out_of` map is retired (they are not registry codes).
4. **Chain is directional** (FR-012): `chain(v) = ancestors(v) ∪ descendants(v) ∪ {v}`, traversing only
   `implied_parent` edges (orientation as in `0003`: split_from/controlled_by/merged_into are object→subject);
   non-lineage edges render but never propagate, so an `allied_with` edge cannot drag a stranger into the chain.
5. **Layout is a pure, seeded function**: d3-force with `.randomSource(randomLcg(seed))`, a synchronous tick
   budget, then `stop()` — same data + seed → identical positions (unit-tested). The view is frozen by default
   ("paused layout" is the state, not an affordance); `重排` uses the next ephemeral seed, not the URL (the URL
   set is fixed at view/focus/t/f/compare).
6. **Esc restores the previous view** from a snapshot `{ UrlState, transform }` captured when focus is set (tree
   and network); no-focus Esc is a no-op and must never reset zoom; a deep-link focus clears without inventing a
   previous view; pan/zoom while focused is reverted (the AC says "exact previous view"). Filters are part of
   the snapshot, so when T-013 adds `f` no T-012 code changes.
7. **Person focus** is not an org in the network: the chain/dim path ignores it and `PersonDrawer` keeps it.
8. **`t` is preserved but not applied** by the network (FR-025 preserves it; an agreed semantics is missing) —
   the existing "只在时间轴视图生效" notice stays truthful; the AC says so.
9. **AC honesty**: the multi-type on-screen demo moves to T-017 (CR-012 precedent); unit tests cover all styles
   and the unknown-code fallback; the 40-relation and 1,500-relation states use the dev synthetic fixture;
   FR-026's acceptance stays T-020 (build to it, report evidence, do not claim it).
10. **FR-024 → T-013**: `ux.md:120` corrected (back-button history is T-013); T-012 does not own `pushState`.
11. **Plan row**: Requirement column gains FR-025 (and FR-009 via the registry legend); estimate 1.0 → 2.0.
12. **Door**: one-way (new view + migration + owner paste); owner approves the PR before merge.

## CR-015 — S-05/S-06: alias as sourced facts, filter semantics, split T-013

**Context.** The T-013 plan assumed (a) orgs have aliases, (b) `replaceState` is enough for FR-024, (c) the
six filter axes have agreed meanings, and (d) `org_facets` is needed. The advisor read found: `orgs` has no
`aliases` column (`0001_init.sql:95-117`; only persons do), the seed has one person with no aliases, an
unsourced alias column would open a second unsourced-claim surface, `replaceState` contradicts FR-024's
"back navigation intact", confidence/source/relation-type are undefined or edge-level, and the facet data is
already reachable from `facts`/`sources`/`fact_sources` with 1–2 requests. `0007` is also out of order (0008–0010
are applied), which would trip T-023's CLI history adoption.

**Decision (UGcraftist, 2026-12-04).**
1. **Aliases are sourced facts, not a column (route B).** A registry predicate `also_known_as` (subject
   org/person, `object_kinds: []`, attrs schema `{alias}`) carries one alias per fact with its sources; the
   seed gains real, sourced alias facts. Search joins those facts. No `alter table orgs`, so the one-way door
   stays "function + extension + indexes".
2. **Filter axes (S-06):** `time` = founding-year overlap; `region` = `country_code`; `kind` = org kind;
   `confidence` = the schema enum `facts.certainty` (exact/circa/before/after/between/unknown — not a guessed exact/approximate pair); `source` = `facts.no_source` (has none / has some),
   not a source-kind rollup; **relation type is not an org filter** (it would orphan children); it belongs to
   the network/edge surfaces later.
3. **Split T-013:** **T-013a** (two-way) = the `tree_nodes` axes (time/region/kind), `f` parsing, missing
   counts, zero-result, reset, and filters flowing to every rendering; **T-013b** (one-way) = search over
   orgs/persons/aliases, the confidence/source axes (paged `facts` surface, no embed), `pushState` history, and migration
   **`0011_search`** (renumbered from the reserved `0007`). Both acceptances are written in `plan.md`.
4. **FR-024 history is T-013b's:** the `HistoryPort` gains a push mode; search→focus pushes, Esc restores the
   snapshot without pushing. `urlState.ts`'s stale "FR-024/T-012" citation is corrected.
5. **`org_facets` is dropped:** region/kind/time come from `tree_nodes`; confidence/source use the already
   documented `facts` read surface (`subject_id, certainty, no_source`; editor session), not 24 per-org fetches.
6. **`f` is not sorted:** the parser keeps author order (T-009 contract); duplicates are deduped in place.
   Vocabulary validation lives in the feature model, not `urlState`; the sanitised value is written back.
7. **`pg_trgm`:** before writing `0011_search`, confirm the extension's schema on the dev project and set the
   function's pinned `search_path` accordingly (Supabase often installs it in `extensions`); otherwise the
   operator will not resolve at paste time. The function grants follow `0006`: revoke from public/anon, grant
   authenticated; `search_entities` replaces the `search_orgs` name (a plan sketch, not a shipped contract).
8. **AC honesty:** the person group has one seed person and aliases only arrive with the new facts; the
   real-data multi-result/alias demo is stated where it is on-screen vs unit-test-only; T-016 keeps the
   no-results/zero-result screens. Estimate T-013a 1.0 + T-013b 1.5 (was 0.5).
9. **Door:** T-013a two-way (no schema); T-013b one-way (extension + function + indexes + owner paste + PR approval).
10. **Filtered set is a view, not an existence test:** a focused object hidden by a filter keeps its drawer
    (org/person decided from the full data), and the table's parent column reads the full graph (header says
    “全部”) instead of reporting a hidden parent as “根节点”. Written into the T-013a AC and ux.md.

## CR-016 — S-10 entry station: registry polarity, disputed path, audit, split T-014

**Context.** The T-014 plan (advisor read) treated `upsert_relation_type` as enough for FR-009, but the pedigree
polarity was a hardcoded list in `0003_tree_direction.sql` (and the client repeated it), `disputed` had no write
path, `upsert_fact` wrote no audit row (FR-007), `0006` explicitly deferred `attrs` validation to T-014, sources
had no write RPC, and an org's founding year had two writers (column vs fact). `0006:177-179` assigns the attrs
work to T-014 by name.

**Decision (advisor + executor, 2026-12-04; owner approves the one-way paste/merge).**
1. **Registry polarity:** add `relation_types.parent_end` (`subject|object`) and redefine `tree_edges`/`tree_nodes`
   from it; the three client sites fall back to `label_zh` + a neutral class for unknown codes. Demo: register
   FR-009's own new type in the station and see it render/filter with no deploy. This is a table change → the
   first since `0001`; ledger row `entry_rpc` (number 0012 only in `data-model.md`), owner pastes, one-way.
2. **Disputed:** `set_fact_status(p_fact, p_status, p_reason)` — published ↔ disputed only, one audit row.
3. **Audit (FR-007):** a `facts` audit trigger records editor changes as `{field:{from,to}}`; seeding (no JWT) is
   not audited. The drawer renders the per-object history from the existing `audit_log` read contract
   (`GET audit_log?entity=eq.fact&entity_id=in.(…)`); the summary shape is documented in `api.md`.
4. **Attrs/roles/events/relations:** the station's forms map FR-006's nouns: orgs/persons via `upsert_org` /
   `upsert_person`; roles/events/relations as facts over registry predicates; sources via `upsert_source`.
   `attrs` validation stays in the pure payload builder (R1: no pg_jsonschema).
5. **One founding writer:** the org form takes year + precision + source, writes the sourced `founded` fact and
   `upsert_org` sets the column from it in the same transaction; no alias field (CR-015: aliases are facts).
6. **Merge decision only (owner Q1):** same-name orgs stay separate; the decision is recorded as an `audit_log`
   row with the existing `merge` action and `summary = {decision, candidates[], source_id}` pointing at a real
   source — no destructive merge in R1 (FR-014's "suggestions rather than auto-merging"). Limitation in the AC.
7. **Split (owner Q2):** **T-014a** = `entry_rpc` + org/person/relation/source/registry forms + dangling-id and
   error mapping + per-object history + `set_fact_status`; **T-014b** = registry-editor no-deploy demo
   (the three de-hardcodings) + same-name candidates/decision + stance axes + audit tab. Stance axes are not
   dropped by omission; they are T-014b's.
8. **Overlay, no URL view (owner Q3):** CR-009 pins `view`; the station is a modal overlay, documented in the S-10
   notes, with loading/empty/error/permission states.
9. **Grants/probe:** revoke public/anon before granting authenticated (the `0011` lesson); `write-probe` negatives
   cannot run in CI before T-023 (DR-0006), stated in the AC.
10. **Roles/audit details:** `is_editor()` accepts `editor` and `admin` (the UI gate already did; recorded in
    `security.md`). The facts audit trigger records **updates only** (`{field:{from,to}}`); creation is represented
    by the existing publish/merge rows. This keeps one publish = one audit row (`write_probe.mjs` contract).
11. **Edit forms are T-014b:** T-014a ships create + RPC-level revise only. The station's ID field was removed
    after review found a blind-overwrite hazard; T-014b adds prefilled edit forms (loading the row, presence-based
    save). The SQL revise is presence-based today, so the API cannot blind-overwrite either.
12. **Source pre-check (implemented):** the "changed founded year needs a source" RPC requires at least one
    element with a non-empty `url` (`exists … url <> ''`), so `sources:[{}]`/`[{"title":…}]` are refused and the
    fact is left untouched. What remains for T-014b is URL *format/identity* handling (normalisation edge cases)
    and removing stale `fact_sources` when a revise sets `no_source=true`.
13. **In-place revise limitation (T-014b):** `upsert_org` updates an existing published `founded` fact in place,
    while 0006 deliberately refuses in-place edits after draft/in_review and `security.md` answers Repudiation with
    the revision chain. Not UI-reachable in T-014a; T-014b's edit form must supersede-and-insert (`revision_of`) and
    must clear `fact_sources` when `no_source=true`.
14. **Registry history:** `upsert_relation_type` audits from/to for `parent_end`, `implied_parent`, `is_active` and
    the kind arrays, plus `code` in every summary; no-op saves write nothing. The PK is text, so history is read with
    `entity=eq.relation_type` + `summary.code` (api.md).

### T-014a implementation log (2026-12-04)

Applied `0012_entry_rpc` to dev after several re-pastes (the SQL editor served a cached copy once; a probe inserted a
draft fact and found no audit row to confirm the new trigger). The final applied version is the presence-based
revise (blind-edit fix). `make write-probe` → "write path ok";
`make views-probe` → 24 tree_nodes, 5 edges, anon 401, search alias hit. Live checks: UI-created org (25/25) had a
published `founded` fact and an org `create` audit; `electoral_alliance` registered/read/deleted with
`parent_end`; disputed toggle published→disputed→published with `{status:{from,to}}` rows; relation form rejects a
bad UUID/predicate/object/source with a list. 1024 px: station 760 px, `scrollWidth 1009`, Escape closes.
`is_editor` admin widening is recorded in `security.md`. No-permission state is R2-only (`ux.md:137`); the station
is editor-gated before it renders.

### T-014b implementation log (2026-12-04)

Scope from plan/CR-016: the S-10 edit half, registry de-hardcoding, same-name decisions, stance axes, global audit tab.
`0013_revision_chain` (`create or replace`; owner pastes) adds `relation_edges.parent_end`, turns `upsert_org`'s
founded fact into a revision chain (old row `superseded`, new row `revision_of`; `no_source` drops `fact_sources`),
and adds `record_merge_decision` + `upsert_stance_axis`. Client: the station gains prefilled org/person load (touched-key
save, so an untouched blank year cannot supersede anything), same-name candidates with an
`audit_log` `merge` decision (no destructive merge, FR-014), a stance tab (axis + draft stance), and a global audit
tab. `network/model.orient` now reads `parent_end` from `relation_edges` with no client fallback; tree edge labels come
from `relation_types`; `edgeStyle` keeps its small presentational map and gives unknown codes a neutral class (no
registry-driven class derivation).
`0013` was applied to dev on 2026-12-04 (owner paste). Live: `write-probe` green including the 0013 block
(revision chain + audit, decision + audit contents, stance axis, `parent_end`, anon/readonly denials, relation_edges
grants), `views-probe` green; a hidden org's date change kept the new fact hidden (proves the post-fix function);
browser 1024 px: prefilled load → name-only save kept kind/country/year and the published founded fact. Browser
paths still unverified in the browser: same-name candidates/decision, stance, and the global audit tab (they are
covered by the live write-probe). The no-deploy demo is browser-checked: a `t_demo_link` type created in 词语表 made
the tree edge render 「演示关系」 without a deploy (cleaned up). The PGlite replay 0001→0013 was re-run against the
final file (revision/conflict/source cases); the live probes are the deployed-function evidence.

## CR-017 — 政党/派系数据与环境隔离；快速采集/批量导入放 R2

**Raised by:** agent, 2026-12-05 (after the advisor review of the environment + feature plan). Owner: UGcraftist.
**Status:** **decided 2026-12-05** — owner answered the five options (prod waits T-023; dev holds both fixtures;
A = publish-on-capture; A/B = R2; `stance_sources` ships with an observable screen) and approved the two-project
model recorded in [DR-0008](../decisions/0008-two-supabase-projects-dev-test-prod-party.md).

**Context.** The requirements already split the **test set** (US/EU embodied-AI, ≤100 orgs) from the
**production target** (political parties), with party slots empty in the test set (FR-010/FR-011). The repo now has
12 migrations, a dev project and an empty prod project; DR-0005 still says "one project", and DR-0006's revisit
triggers 1/3 have fired. The owner wants prod to become the real party/faction dataset, while keeping the robot
fixture for regression. A separate request added "capture new data at any time" (quick capture + bulk import).

**Decision.**

1. **Environment model = DR-0008.** Two Supabase projects only: **dev = test environment with both fixtures**
   (robots + party), **prod = real party/faction dataset**. No third project (Free plan allows 2 active projects).
   The frontend is one codebase with two builds; local `:5173` stays on dev.
2. **prod stays empty until T-023.** T-023 replays `0001…0014` from an empty DB, records every prod receipt in
   `data-model.md` and runs a dev↔prod diff; no prod paste or seed before that. This supersedes the earlier idea of
   "paste prod now and overwrite dev later".
3. **Axes:** `economic` replaces `left_right`; `china` stays. For the **US party fixture**, `us` (对美态度 = toward the
   US as a foreign power) is **not coded** — it has no referent for a domestic US party; the axis stays defined and
   reserved for non-US objects. Faction/non-party-faction axes are a later addition (data, not a migration). No party
   field is invented outside FR-011.
4. **Budget, scope and inclusion:** in the dev test set the party fixture **counts toward the 100-org cap** (non-party
   additions are reduced by the number of party rows). The test set stays **US/EU** (gate-approved); candidates outside
   US/EU are parked, not imported. prod has its own R1 budget ≤100 (NFR-013), with the schema holding 10×. Minor-party
   inclusion criterion (owner, 2026-12-05): a US party qualifies when it held **at least one state-legislature or
   Congress seat during the coding era**, evidenced by official election records; historical parties are coded to their
   era and dissolution; registration without a seat and fusion-only arrangements are not enough.
5. **Party fields route:** faction, alliance, election contest, legal status, membership and cross-party role are
   registry-backed facts/attrs (A-03: the party field list is modeled as registry rows); ideology positions use
   `stances`/`stance_axes`. `org_kind` gains **`party`**; a `faction` kind is deferred (an additive enum value later).
6. **Migration `0014_party_provenance`** (ledger row added before the file; table change, one-way):
   `org_kind` + `party`; `sources.licence` (NFR-008/BUG-004); `stance_sources` (stance→source, unique) with its own
   `enable row level security` + editor-read policy + `revoke all from anon` / `grant select to authenticated`; a
   **DB-level deferred constraint** that a published stance has at least one source (and the symmetric delete guard);
   `upsert_stance` keeps the **same `(jsonb)` signature** and accepts `sources[]` (same transaction), refusing a
   published stance without one. `stance_sources` is framed as the **FR-001/FR-002 provenance fix for all stances**
   (`stances` had no source FK), not a party-only field — this is the named FR-010 deviation in `requirements.md`.
   `create or replace` only, `add value if not exists`; the file must not use the new enum value in the same transaction.
   The importer writes a stance **draft, then links, then publishes** so the deferred constraint can pass; the ~28
   existing sources are backfilled with `licence='unknown'`.
7. **Observable path (E5):** the same PR that applies `0014` updates the S-10 立场 tab to list each stance with its
   source(s); otherwise the table ships into no screen and is held.
8. **Sensitive-content rule:** prod records official platform/election texts only; no personal voting records, social
   posts or private-life data (NFR-007). Every published stance is sourced.
9. **Quick capture = A (R2), publish-on-capture.** A global `＋` is a **state of S-10**, not a new screen; it writes
   through `submit_fact` (source-first, published immediately). No draft-only capture: `facts_pending` was never
   built, views emit published+disputed only, and draft→review→publish is FR-031 (R2). The R2 work also registers
   this state in `ux.md`.
10. **Bulk import = B (R2), not R1.** Explicit **editor-owned key** (`uuid5(namespace + key)`, never the name:
    `orgs` has no unique name and FR-014 forbids name-dedupe); dry-run classifies every row **create | update
    `<name>` | refuse** and refuses `id exists under a different name`; **one validator home** (the RPC/schema rules;
    the browser importer does shape checks only and `importer.py` stays seed-only);
    per-row reporting with **non-atomic** semantics and re-run-is-a-no-op in the AC; caps derived from
    NFR-003/NFR-013 per entity type; no `service_role` in the browser. B depends on BUG-004 (`sources.licence`)
    landing first.
11. **R1/R2 call:** A and B are **R2**; they do not take R1 capacity and get no R1 plan row. T-015 remains the only
    Should in R1; nothing is cut. The R2 backlog entry is this section (no invented milestone).
12. **Backup/restore:** once prod holds real data, NFR-005 applies to it; T-019 owns the daily backup, the ≤1 h
    restore rehearsal and the idle-pause runbook (E6).

13. **`parent_end` on every registry row (T-017a):** `000-vocabulary.json` and `relation_type_rows` carry an explicit
    `parent_end`; the validator refuses a missing/invalid value. Without it a fresh-DB seed lands every type as
    `'subject'` and T-023's replay draws Hyundai→BD, Agile→Franka, Franka→DLR upside down.
14. **`sources.licence` values:** a closed list (`official`, `party`, `government`, `academic`, `news`, `other`,
    `unknown`) or a free-text licence name; the importer requires a value for **new** sources and permits `unknown`
    for the backfilled pre-T-017 rows.


**Task consequences.**

| Task/doc | Change |
|---|---|
| T-017a | `0014` + importer/`parent_end` + 6-party fixture + S-10 stance list + probes; 1.0 d (one-way paste) |
| T-017b | 100 orgs (98 US/EU + 2 parents) incl. party rows + persons/relations + the parked demos (owner-approved limitations); 2.0 d |
| T-019 | prod daily backup + restore rehearsal + idle-pause runbook; estimate 0.5 → 0.75 |
| T-023 | depends on T-017a; fresh replay `0001…0014`, prod receipts, dev↔prod diff, CLI history |
| T-022 | plan status corrected to **done** (STATE already said done; PR #10, ruleset 28713786) |
| `data-model.md` | ledger row `0014_party_provenance` added; SQL file written, not applied |
| `requirements.md` | FR-011 acceptance gains the stance-source display; FR-010 deviation named; NFR-008 names `sources.licence` |
| `stories.md` | BUG-004 (`sources.licence` missing) added |
| DR-0008 | opened; DR-0005's "one project" and DR-0006's prod-replay clause amended in its status line |

**Verification gates.** `0014` is applied to dev (one-off, DR-0009) and still needs T-023's fresh replay on prod;
`role_table_grants` + anon 401 receipts per environment; S-10 stance tab shows the source; `write-probe`/`views-probe`
green; no prod paste before T-023. The R2 A/B items are not implemented by this CR.

### T-017a implementation log (2026-12-05)

`0014_party_provenance` was applied to dev on 2026-12-05. **Execution-route deviation (recorded, not hidden):**
the Supabase Dashboard was not signed in in the agent browser, so after the owner supplied the credential the file
was applied through `SUPABASE_DB_URL` with `psycopg` (transaction body; `begin/commit` stripped) instead of the SQL
editor. DR-0006's SQL-editor route was therefore **not** used for this one migration and **no named query
`meta-pedigree-dev:0014_party_provenance` exists**; the ledger receipt says so. The file itself remains the SQL-editor
form for a fresh replay; because the body was applied without `begin/commit`, the committed file as written has
**no clean-apply receipt on any database** — T-023's fresh-DB replay is the test for that, not this one-off apply. Owner authorized using the provided credential; this is registered as **DR-0009** (second migration credential,
default route unchanged). Do not treat it as a precedent for bypassing the SQL editor — the next DDL goes back
through the recorded route (or T-023's CLI history).

Receipts on dev after apply: `org_kind` has `party`; `sources.licence` exists; `stance_sources` exists with RLS and
only `authenticated SELECT`; `left_right` was unused and deleted; axes are `china`/`us` (the `economic` row arrives
with the seed); the deferred constraint **fails** on a published stance without a source (`23514`, verified in a
rolled-back transaction). `make seed` then imported 30 orgs / 46 facts / 41 sources / 12 stances / 12 stance_sources
(6 party orgs, china 6 + economic 6, 0 published without a source; 6 `party` + 6 `reference` + 34 backfilled
`unknown` licences). `make views-probe` and `make write-probe` are green (30/5/30, 30 orgs with facts, anon 401,
authenticated 200; entry/write/merge/revision/stance blocks pass). The S-10 立場 tab lists Democratic Party stances
with `china -1`, `economic -1` and their platform source via the real browser.

### T-017b implementation log (merged via PR #30, 2026-12-05)

- Candidate set: 157 CSV rows = 24 existing + 70 new + 6 status/HQ-ambiguous + 57 outside US/EU. The test set is
  100 orgs = 98 US/EU + 2 pedigree parents (Midea CN, Hyundai KR).
  The 6 party orgs are a separate fixture (`050-party-fixture`), not CSV candidates. The candidate CSV rows for
  Kassow Robots and TUM Robotics were added and the duplicate Agile/Neura candidate rows removed, so the 70 new
  orgs reconcile. `seed/data/060-expansion.json` adds 70 orgs + 70 `founded` facts.
- Dev seed after the quality fixes: **100 orgs / 122 facts / 116 sources / 121 fact_sources / 12 stances /
  12 stance_sources / 3 persons**; `tree_nodes` 100 rows, `tree_edges` 5, `relation_edges` 9, `person_detail` 3.
  `views-probe` is green (anon 401, authenticated 200). `org_detail` is capped at 50 by the probe, not by the view.
- Added 2 persons (Gill Pratt, Daniela Rus; 6 sourced `worked_at` roles total) and 2 non-pedigree relations
  (`allied_with` Figure↔OpenAI, `related_to` MIT CSAIL↔MIT). Daniela Rus's MIT start is **2003** (MIT News), not
  the unsourced 2004. Gill's MIT(1990–1999)→TRI(2015–) pair leaves a 2000–2014 `本库无记录` band; the TRI/Olin
  sources also document Olin and DARPA inside that window, so this is a **library-coverage gap**, not a claim that
  his career had a break. The UI already says it is not a career break.
- **Owner decision 2026-12-05 — honest limitations, option A:** (a) no `>1-year stale role` demo is built — no
  source is older than 365 days and backdating `accessed_at` would violate CR-012; (b) the gap is recorded as a
  coverage gap; (c) the non-focused full-conflict state is deferred to T-021 because T-011 renders conflicts only
  for the focused org; (d) party-seat evidence is deferred to T-021, not fabricated. `plan.md` T-017b AC and this log now say this explicitly; CR-012's 2026-12-05 amendment
  covers only the stale-role half.
- **Fabricated Figure conflict removed:** the 080 demo's `disputed 2023` cited the same Wikipedia page that says
  "Founded 2022", and its 2024 row was an explicit no-source. Both rows and the file were deleted. T-017b now has
  one **real** conflict group (Boston Dynamics: published + disputed + no-source, 3 rows) and no second synthetic
  group. The `views-probe` assertion remains pinned to that real group.
- **Source repair:** the 24 dead Wikipedia URLs were replaced with live official/CB Insights/University/BA pages
  (Fetch, Kassow, Sereact, OnRobot, GRASP, IRIM, Labelbox, Locus, Path, RightHand, Robust.AI, Simbe, Viam, Ambi,
  OSARO, Kodiak, Landing AI, Machina, Bright Machines, Elementary, RIOS, Scallog, Balyo, Cruise). Years that the
  new source contradicts were corrected: RightHand 2014→2015, OSARO 2016→2015, IRIM 2006→2013, Scallog 2014→2013,
  Balyo 2009→2006. The bundle now has 27 Wikipedia + 43 official/credible sources for the 70 new orgs; a URL check
  returned 111/116 HTTP 200. The 5 non-200 are Reuters 401, Tesla 403, Stanford TLS-chain, micropsi timeout and
  ai.meta.com 400/200 (flaky bot block); all are recorded for T-021, not hidden.
- **Orphans/backfill:** deleted the 5 unreferenced sources (`example.com/t014a-ui`, `x.test/blind`,
  `example.com/t014b-ui`, stale Neura/Agile Wikipedia); 26 older sources received `accessed_at=2026-12-05`.
  The data-quality run now shows 0 orphan `fact_sources`/`sources`, 0 duplicate URLs, 1 intentional published `no_source` fixture (the 无来源 drawer state; no *sourced* fact is missing its link), 0 inverted ranges, 1 real conflict group, 12 sourced stances, 3 persons and 100 unique org names.
- **FR-026 evidence (real dev data, not the synthetic fixture):** headless Chromium 156 signed in as the dev editor;
  100/100 orgs, 5/5 pedigree edges, `tree_nodes` 100. At 1024 px `scrollWidth == innerWidth == 1024` (SVG 961 px),
  at 1440 px `scrollWidth == 1440` (SVG 956 px) — no horizontal overflow. Wheel zoom (60 events/1 s, scale 1→2.2)
  measured **60.5 fps** (121 frames / 2.00 s); a 120 px drag moved the canvas transform. The 1024 px auto-fit is 0.4,
  so the whole 100-node set is visible but labels are tiny at that scale; readability is T-020's WCAG/perf check.
- **Real-data search/person group:** `rpc/search_entities` as the editor returned `Gill` → person, `Raibert` →
  person with the alias hit, and `MIT` → two orgs (`MIT`, `MIT CSAIL`), so the S-05 group is exercised on the
  expanded data, not only on the earlier 24-org set.
- **Source verification:** all 70 new orgs have a live citation in the refreshed set (full-bundle health and the five non-200 cases are
  above); 27 cite Wikipedia and 43 cite an official/credible page. The party stances all have
  `stance_sources`; official-election seat evidence is **not** in this fixture and is deferred to T-021.

### T-018 implementation log (merged 2026-12-05; post-merge review change)

- **Response headers:** added `web/public/_headers` for Cloudflare Pages with CSP (`default-src 'self'`,
  `script-src 'self'`, Supabase HTTPS/WSS only, `frame-ancestors 'none'`), HSTS, `X-Content-Type-Options`,
  `X-Frame-Options: DENY`, `Referrer-Policy` and a camera/microphone/geolocation-disabled Permissions-Policy.
  Vite copies it to `dist/_headers`; the dev server does not emulate Cloudflare, so this is a deployment control.
- **Tests:** `seed/tests/test_security_headers.py` (3 tests) asserts every required header, no `unsafe-eval`, and
  the Supabase auth/realtime origins. `make check` now includes them.
- **Existing controls re-verified:** `views-probe` shows anon 401 on all five views + `facts_for` + `search_entities`,
  authenticated 200; `write-probe` now asserts the audit row carries the editor `actor_id`, `actor_email`, action and
  `at` timestamp, and that anon/readonly are refused. No token/password values are logged (probe failure text names the
  env var, not its value).
- **Post-merge review 2026-12-05 (fresh reviewer): change.** Findings: (1) the T-018 AC is not fully met — no
  tokenless-request assertion (probes use the anon JWT), no log-capture test for "missing token in logs absent",
  and no deployed-response/Auth-invite evidence; (2) the TH-05 claim is not true as documented — the walk cap is
  `depth < 20`, there is no 5s `statement_timeout`, and `limit=200` is client/probe-only; TH IDs are undefined;
  (3) CSP `connect-src` is a Supabase wildcard while `security.md` says "project host" — accept or generate per
  environment; (4) the header test is substring-only and passes unindented headers, `/only`, HSTS `max-age=0`,
  no `style-src`, and a remote script host; (5) T-017b/T-018 status prose is stale. Audit actor/timestamp is real
  and `write-probe` green; `views-probe` green; `dist/_headers` is byte-identical to the source. Remediation is
  the next task; T-018 is not done.

- **T-018 remediation 2026-12-06 (branch `feat/T-018-remediation`).** CR-018 item 1 records the owner decision:
  TH-05 path A (no new migration, no false `statement_timeout` claim; the gap is R-007). Owner approved
  items 1–7 on PR #35 (2026-12-06).
  - `seed/security_probe.mjs` + `make security-probe`: no `apikey`/`Authorization` → 401 on `tree_nodes` and
    `rpc/facts_for`; anon-key-without-Bearer → 401; invalid Bearer → 401; where a credential is presented, the
    response does not echo it. Live dev run: 4/4 401, auth inventory `2 user(s), 1 editor(s)`; paired positive
    control `views-probe` green (100 nodes, authenticated 200).
  - `test_security_probe.py` records the mock's request headers (a regression that sends a key fails), runs the
    real Node probe against a local mock inside `make check`, and has an allow-everything control that must make
    the probe exit non-zero. It also asserts the anon/service keys never appear in stdout/stderr. Node is required,
    not skipped; the positive control is paired with `views-probe`'s authenticated 200.
  - `test_log_hygiene.py` scans all `web/src/**/*.ts(x)` and `seed/*.mjs`, rejects interpolated and bare-argument
    credentials (including `${session.access_token}`), fails if it has no files, and has a positive control. This is
    a client/probe guard only; Supabase server-side logs remain out of scope (no Management API token).
  - `test_security_headers.py` now parses the single `/*` block (two-space indentation, no duplicates, exact
    directives); CSP `connect-src` names the dev + prod Supabase hosts, no `*.supabase.co`; HSTS is pinned.
    CI runs `make headers-dist-check` after the build (cmp source vs `dist/_headers`). The dual-host allowlist
    is accepted in CR-018/R-008; T-019 generates per-environment headers.
  - `security.md` gains the TH-01…TH-05 control map, auth-boundary evidence and the honest TH-05/R-007 wording;
    `plan.md` T-018 AC is rewritten to what is actually testable; `risks.md` adds R-007/R-008.
  - Final review delta: restored the audit actor/timestamp AC bullet, marked T-018's Door one-way, and made
    `views-probe`'s authenticated path fail closed unless `--allow-auth-skip` is passed (a skipped 200 control
    would have re-opened the refusal-only hole).
  - Not claimed: deployed-response headers (T-019 owns the Pages host check) and the Auth invite actor/date
    (owner dashboard action; the probe only proves one editor account exists; T-019 must record it). `make check`
    green (26 pytest, 135 vitest); `npm run build` + `headers-dist-check` green.

## CR-018 — T-018 remediation scope: TH-05 path A, evidence boundaries, dual-host CSP (decided 2026-12-06)

**Raised by:** agent, after the advisor's review of PR #35. Owner: UGcraftist.

**Status.** Owner-approved 2026-12-06 on PR #35: items 1–7 are accepted. Item 1 was answered by the
instruction "按你的顺序来"; the PR approval covers items 2–7.

**Why it cannot land silently.** T-018's original AC (`plan.md:173`) said "TH-01…TH-05 mitigations present",
but TH-05 (DoS) claimed a 5 s `statement_timeout` that does not exist. The remediation also had to decide
what "missing token in logs absent" means when the repo holds no Supabase Management API token, and how a
single static `_headers` file can serve both dev and prod.

**Decision (owner, 2026-12-06; items 1–7 accepted):**

1. **TH-05 = path A.** Do not add a migration. The only enforced bound is recursion (`depth < 20`);
   `limit=200` is a probe convention, and the Web tree read is unbounded. The absent database
   `statement_timeout` and unbounded client read are R-007, not claimed mitigations. A future role-level
   timeout waits for DR-0010.
2. **Log evidence is scoped.** `test_log_hygiene.py` + the mocked probe output prove the client/probes do
   not print credentials. Supabase server-side logs are **not** claimed: they need a Management API token
   the repo does not hold. The AC says this explicitly.
3. **Auth invite is an owner action.** The live probe proves exactly one editor account; the invite event's
   actor/date is not repo-auditable and must be recorded by the owner in **T-019b**.
4. **Dual-host CSP is accepted for R1 only until T-019a.** The current single `_headers` file allowlists both
   Supabase hosts; R-008 records the prod-misconfiguration risk. **T-019a** generates per-environment headers
   (dev host only in the preview artifact) and **T-019b** asserts the deployed prod `connect-src` contains only
   the prod host.
5. **TH scope is TH-01…TH-05.** DR-0005 still cites TH-01…TH-08, but only TH-01…TH-05 are defined here;
   T-018 makes no claim about TH-06…TH-08. R-005's `TH-11` reference is corrected to TH-04.
6. **No false positive-only gate.** `security-probe` is paired with `views-probe`'s authenticated 200; the
   offline mock records request headers and has an allow-everything control that must make the probe fail.
7. **NFR-006 link corrected.** T-018 is NFR-006 (security), not NFR-008 (compliance). The two clauses T-018
   does not implement — 12 h session expiry and 1-year audit retention — move explicitly to **T-019b**;
   T-018 does not claim them.

## CR-019 — 迁移路线 A 与 T-023 拆分（decided 2026-12-06）

**Raised by:** agent, after owner chose **A** ("脚本按文件精确字节应用 + hash 回执") in response to the
advisor's migration anti-repaste plan. Owner: UGcraftist.

**Why.** T-023's single row mixed two different risks: the dev transport (two-way, local credential) and
the prod fresh replay/runbook (one-way, owner). Route A changes the default application path, so
DR-0006/DR-0009 are amended by DR-0010; the plan must name the two halves and their separate AC.

**Decision.**
- **T-023a** (agent, two-way, 1.0 d): `make migrate` exact-byte apply + `supabase/receipts/dev.jsonl`;
  PGlite `make sql-check` + committed `schema-report.txt` + `make schema-drift`; no prod.
- **T-023b** (owner, one-way, 0.75 d): prod empty-DB replay on the real Supabase platform, CLI history,
  backup/restore + idle-pause runbook.
- The old four AC bullets map: CLI clause → T-023b; dev receipts → T-023a; fresh replay → T-023b;
  password/runbook → T-023b with a dev clause in T-023a.
- Capacity: T-023 1.0 → 1.75, so Assigned 19.5 → 20.25 d; T-015 remains the Should cut if needed.


## CR-021 — T-019 split: hosting now, prod proofs after T-023b (decided 2026-12-06)

**Raised by:** agent, after the advisor review of the T-019a plan. Owner: UGcraftist.

**Why.** T-019's single row makes T-023b depend on T-019 (`plan.md:45`) while four of T-019's five
AC bullets need the prod schema only T-023b creates. Direct Pages upload also cannot use Pages
environment variables to select Supabase: Vite inlines `VITE_*` at build time, so the artifact must
be built twice from two local env files (`DR-0008:48-49`).

**Decision (owner, 2026-12-06: "批准").**
- **T-019a** (agent, two-way, 0.5 d): Pages project `meta-pedigree`, production branch `master`;
  two build artifacts (`vite build` / `vite build --mode prod`); committed `web/headers/_headers.dev`
  and `_headers.prod`; `make headers-dist-check ENV=dev|prod`; `make deploy-preview` deploys only the
  dev-backed build to branch `preview` and proves the six deployed headers and the dev-only
  `connect-src`; no prod credentials, no prod deploy.
- **T-019b** (owner, one-way, 0.5 d): after T-023b, build from `web/.env.prod.local`, deploy the
  production branch, prove prod-only CSP, run prod `security-probe` (exactly one editor), configure/
  prove 12 h session and 1-year audit retention, record the Auth invite actor/date, configure daily
  backup + restore rehearsal ≤1 h with RPO 24 h, and write the idle-pause recovery runbook.
- **Dependencies:** `T-023b ← T-023a` only; `T-019b ← T-023b, T-019a`. `T-019a` starts after T-018.
- **CR-018 references:** item 3 (invite actor/date) → T-019b; item 4 (per-env headers) → T-019a
  generation, T-019b deployed prod-only assertion; item 7 (12 h / 1-year) → T-019b.
- **Capacity:** T-019 0.75 → 1.0 d (0.5 + 0.5); task rows 17.75 → 18.0; Assigned 20.25 → 20.5 d.
  T-015 remains the Should cut if needed.

## CR-020 — DR-0010 factual corrections after the T-023a measurement (decided 2026-12-06)

**Raised by:** agent, after the T-023a implementation measured the actual
transaction semantics and verified the PGlite pin. Owner: UGcraftist.

**Measured on dev (2026-12-06, scratch schema, dropped afterwards):**

| Route | Result |
|---|---|
| One parameter-less `execute()` with `create …; select 1/0;` | whole string rolled back |
| Separate `BEGIN` + file bytes + `COMMIT` | whole string rolled back |
| File-owned `BEGIN … SELECT 1/0 … COMMIT` | whole string rolled back |
| File-owned `BEGIN … COMMIT; SELECT 1/0` | **DDL before the commit stayed**; `rolled_back=false` |

So DR-0010:33–34's "unwrapped mid-file failure leaves committed DDL" is false
for the default route; the exception is a file that commits mid-file. The
receipt now records `rolled_back: true|false|null` (null = connection lost),
and `failed_after` is the server error object, not a statement ordinal.

**PGlite pin:** `@electric-sql/pglite@0.2.17` is PostgreSQL 16.4 with the real
bundled `pg_trgm` 1.6; `supabase/schema-report.txt` prints the package version,
`select version()` and `extversion`. DR-0010:72 says PGlite is PostgreSQL 17,
which is superseded by this pin.

**Decision (owner, 2026-12-06: "批准").** All three edits are approved and applied to DR-0010 with a
dated `Amended` line; the route does not change.

- DR-0010:33–34 → the measured rule above; keep the explicit `BEGIN`/`COMMIT`
  wrap for unwrapped files.
- DR-0010:72 → `PGlite 0.2.17 是 PostgreSQL 16.4（带真实 pg_trgm 1.6），
  目标平台也是 16；报告是模型而不是平台证明。`
- DR-0010:35–36 → the hard dirty-tree refusal is scoped to the target file and
  `supabase/migrations/`; other dirt is recorded as `tree_dirty` +
  `dirty_outside_supabase`, matching `supabase/migrate.py:224-238`.

**Not a route change:** DR-0010's decision A, the file-as-transaction-authority
rule, the receipts, and T-023b's real-platform replay all stay.

## T-023a — exact-byte dev transport, receipts, sql-check (2026-12-06)

**Implemented:** `supabase/migrate.py` (HEAD blob, dirty-target/CRLF/BOM/CI,
`ENV=prod`, project-ref and session-pooler guards; one parameter-less
`execute()`; separate `BEGIN`/`COMMIT` for files without their own transaction;
append-only `supabase/receipts/dev.jsonl`; server-error `failed_after` and
`rolled_back`); `supabase/sqlcheck/` (PGlite 0.2.17 + real `pg_trgm`, platform
baseline, replay `0001…0015`, enum/42P07/anon-42501/authenticated-SELECT-only/
pinned-search_path/security_invoker/ACL-preservation/default-privilege
assertions, deterministic `schema-report.txt` diff); `supabase/schema_drift.py`
(live `pg_catalog` diff + real-server rollback probe); Make targets and docs.

**First real receipt:** `0015_role_timeout` was added because the live dev
catalog carried `anon=3s` / `authenticated=8s` role settings that no migration
owned (R-007). It was applied with
`make migrate FILE=supabase/migrations/0015_role_timeout.sql ENV=dev`:
`wrapped=false`, `sha256_file=sha256_applied`, status `ok`, `pooler=true`.
`make schema-drift` is clean and prints the four transaction-probe results;
`0014` remains `unproven` by hash but its live catalog matches the replay.

**Evidence:** `make check` green (37 pytest / 135 vitest / `sql-check` 14
migrations); scratch broken migration turns `sql-check` red; edited buffer,
CRLF/BOM and pooler/ref parsing are unit-tested; the CI and `ENV=prod` guards
are enforced in the script and verified through the CLI.

**Review:** independent delta review at `071ce1d` (2026-12-06) returned **agree**;
no blocking defect against the T-023a AC. The reviewer re-ran `make check`
(37 pytest / 135 vitest / sql-check 14) and `make schema-drift` (clean, four
rollback probes), reproduced the scratch `0099` grant failures
(`authenticated` INSERT and `anon` SELECT both exit 1), and verified the `0015`
receipt hashes/commit/time. Non-blocking should-fix items carried forward:
the ACL query has no non-vacuity guard; the `0099` can-fail run is not a
committed fixture; the outcome→receipt mapping and `failed_after` sqlstate are
under-asserted. Nits: the authenticated-INSERT probe is still RLS-masked and
should be relabelled; `replay.mjs` and `migrate.py` use different transaction
detectors; `dirty_outside_supabase` does not count dirt under `supabase/` other
than migrations. The reviewer's "34 pytest" note refers to the PR body; the
gate itself is 37.

## T-019a — Pages hosting + dev-backed preview (2026-12-06)

**Implemented:** replaced `web/public/_headers` with `web/headers/_headers.dev` and
`_headers.prod` (each stamped `# env:` and allowlisting one Supabase host);
`web/scripts/generate-headers.mjs` copies the selected template to
`web/dist/_headers` after Vite; `npm run build` is dev, `build:prod` is
`vite build --mode prod`; `make headers-dist-check ENV=dev|prod` requires
`ENV` and byte-compares the template; `web/scripts/check-dist-env.mjs`
asserts the bundle's ref matches the headers and not the other env;
`web/scripts/deploy-preview.sh` builds dev, refuses production branch
`master`, deploys branch `preview` with pinned `wrangler@4.171.0`, verifies
the deployed six headers, and asserts the production alias is not 200.
`test_deploy_guard.py` tests the branch refusal; `test_security_headers.py`
parses both templates.

**Evidence:** `make check` green (46 pytest / 135 vitest / sql-check 14);
header can-fail reproduced by adding the prod host to the dev template
(3 tests red) and reverted; `make headers-dist-check` with no `ENV` exits 2,
with `ENV=prod` against the dev dist exits 2; a temporary `.env.prod.local`
built the prod variant (`check-dist-env prod` passed) and was removed;
`make deploy-preview` deployed `https://preview.meta-pedigree.pages.dev`
(6 headers; CSP `connect-src` only `gwjyptxnlhbzzzqbpwbg.supabase.co`) and
left `https://meta-pedigree.pages.dev` at 404 (from 522, never 200).

**Project record:** Cloudflare Pages project `meta-pedigree`, production
branch `master`, preview alias `preview.meta-pedigree.pages.dev`. R-008 is
narrowed to the prod build (T-019b proves the deployed prod response); R-009
records that the preview URL is publicly reachable and the controls are the
login gate, RLS and revoked anon grants. No prod **Supabase** credential was
read and no production-branch deploy was made; the Cloudflare token is
account-scoped Pages:Edit and could deploy prod, so the branch guard and the
prod-alias tripwire are the controls.

**Review:** independent review at `a5bd8d2` (2026-12-06) returned **agree**; no
blocking finding. The reviewer re-ran `make check` (46 pytest / 135 vitest /
sql-check 14), `headers-dist-check` (`ENV` missing / `ENV=prod` mismatch both
exit 2), the dist-env guard, a `/tmp` copy of the header can-fail (3 red) and
the two-artifact build, `curl -I` on preview (six headers, dev-only CSP) and
prod (404), and the branch guard (`master` exit 2, `preview` exit 0). Should-fix
items applied before merge: the stale README command, the "no prod credential"
wording (the Cloudflare token is account-scoped Pages:Edit), the token export
moved to the `wrangler` command only, the prod-alias status check made
fail-closed, and R-009's attribution narrowed to CR-021. Nit: the verifier
reads the branch alias, not the deployment id; every preview build is dev-backed.

## CR-022 — per-environment DB URL and the T-023b proof (decided 2026-12-06)

**Raised by:** agent, after the advisor review of the T-023b plan. **Owner:** UGcraftist
(approved CR-022 and the prod replay on 2026-12-06).

**What changes.** `SUPABASE_DB_URL` remains the dev migration URL; `SUPABASE_PROD_DB_URL` is
the prod one. They are two local names for the same owner-held postgres credential, not a new
secret. `security.md` registers both (name/holder/scope/revocation, no value). `make migrate`
selects the variable by `ENV` and additionally requires
`CONFIRM_PROD=<prod project-ref>` for `ENV=prod`; there is no cross-variable fallback, the CI
refusal stays, and the project-ref/pooler guards remain. `plan.md` T-023b now says the
migration directory is the **single ordered history** (numeric order, `0007` gap) replayed
with `make migrate`; adopting the Supabase CLI remains DR-0010's revisit trigger, and no
second migration table is created. `make schema-drift ENV=prod` is the catalog proof; the
`prod-probe` is limited to what that report cannot carry.

**Why.** The two-environment replay is a one-way door; a single URL that has to be edited
before each prod run is one mistake away from applying dev DDL to prod. The separate name
makes the target explicit and keeps dev commands pointing at dev. The catalog report already
contains the file hashes and `relacl`/`proacl`, so `schema-drift` — not a second hand-written
ACL list — is the complete structural comparison.

**Stop rule (written before the first prod apply).** Any non-`ok` receipt stops the replay:
do not re-run the file and do not edit a committed migration to make prod accept it. Report
the receipt to the owner. A repair is a **new numbered migration applied to dev first** (with
its dev receipt and a regenerated `schema-report.txt`), then to prod. A half-replayed prod is
reported as a state; T-023b adds no migration file and must leave `schema-report.txt` and
`sql-check` untouched.

## T-023b — prod empty-DB replay (2026-12-06)

**Implemented:** `migrate.py` chooses `SUPABASE_DB_URL`/`SUPABASE_PROD_DB_URL` by `ENV`, never
falls back across environments, and requires `CONFIRM_PROD=<prod-ref>` for `ENV=prod`.
`schema_drift.py` gained `--env dev|prod`; prod runs the read-only catalog comparison and skips
the dev-only write/rollback probe. `prod_probe.py` + `make prod-probe` cover only what the
report cannot carry: 14 receipts, empty data/`auth.users`, real `anon`/`authenticated` SQL
roles, and a rolled-back search fixture that asserts both the ILIKE and trigram paths.
`schema-report.txt` and the migration files were not touched.

**Replay evidence:** 14 files, numeric order, `0001_init` through `0015_role_timeout`; every
receipt `status=ok`, `env=prod`, `sha256_file=sha256_applied`, `project_ref=uuujfqygazlmtmiyxnkc`;
`wrapped=true` only for the four files without their own transaction. The stop rule was not
triggered. `prod.jsonl` has 14 lines and no `failed_after`.

**Catalog proof:** `make schema-drift ENV=prod` before the replay exited non-zero with a
4,167-line diff against the empty database (canary); after the replay it printed
`schema-drift: clean (prod project uuujfqygazlmtmiyxnkc, pooler=true)` and skipped the
transaction probe as intended. This is the first server to run `0012`/`0014` as committed; it
closes `0014`'s schema-level question, not its data/trigger behaviour (still PGlite-only).

Verbatim boundaries (the full command log is 4,178 lines including pip/make output; the diff
body after the `--- schema-report.txt` marker is 4,167 lines):

```text
# before
--- schema-report.txt
+++ live-prod
@@ -1,4160 +1,35 @@
...
-                "statement_timeout=5s"
+                "statement_timeout=8s"

# after
schema-drift: clean (prod project uuujfqygazlmtmiyxnkc, pooler=true)
transaction-probe: skipped on prod (read-only catalog comparison)
```

**Runtime proof:** `make prod-probe` printed 14 receipts ok, 11 tables / 5 views, `pg_trgm`
1.6, 0 data rows, 0 `auth.users`, anon denied on all 5 views and both RPCs, authenticated
SELECT ok, authenticated/anon `INSERT` on `orgs` denied with 42501 (catalog grant absent), the ILIKE + trigram
search hit from a rolled-back transaction, and a **post-scratch** re-check that all 11 tables
and `auth.users` are still 0 rows. It also prints what it cannot test: the
PostgREST/JWT-level anon 401 needs a prod anon key/Auth user, which is T-019b.

**Pooler correction (no values):** the owner-supplied prod session-pooler host used
`aws-0-us-east-1`, which returned `tenant/user not found`; `aws-1-us-east-1` is the working
region for this project. Tenant routing is by the `postgres.<ref>` username, so the
project-ref guard still protects a host edit. Port 5432 was confirmed; 6543 is still refused.

**Post-conditions:** prod public has 11 tables, 5 views, all data tables 0, `auth.users` 0.
No prod seed was run. `docs/design/data-model.md` records all 14 prod rows and the pre/post
drift counts; `security.md` registers the per-env credential. **Review:** independent review at
`be376d5` returned **change** (B1 wrong README ref; B2 conflicting drift count; N1–N7); both
blocking items and the non-blocking items were fixed at `8c56645`. The delta review at `8c56645`
returned **change** on the CI-env test and the dynamic view-count proof; the test was fixed at
`a20fa1f` (verified with `CI=1 make check`) and the view count at `75ee9ef`. The final delta at
`75ee9ef` returned **agree** with no blocking findings. CI `check` green at `75ee9ef`.

## CR-024 — prod editor provisioning, not invite (decided 2026-12-06)

**Raised by:** agent at T-019b closeout. **Owner:** UGcraftist.

**Why.** T-019b's AC says "invite actor/date", but the prod Auth account was created as an
already-confirmed email user. The Auth admin view shows:

- one user, `app_metadata.role='editor'`;
- created `2026-12-06T23:23:37.838Z`, `email_confirmed_at` `2026-12-06T23:23:37.866Z` (+28 ms);
- `invited_at = null`, `confirmation_sent_at = null`, provider `email`.

That is the same mechanism dev used. It is not an Auth invite: no mail is sent, and the account
can sign in immediately. The owner reported "operator is me" at `2026-12-06 18:23:37 EST`, which
matches the creation timestamp exactly.

**Decision.**
- Record **provisioning actor/date** in T-019b: UGcraftist, 2026-12-06.
- Keep one editor and the same auth model; no code or permission change.
- `make security-probe ENV=prod` re-run: all four tokenless/invalid-token checks 401, auth
  inventory `1 user(s), 1 editor(s)` — green.
- Operational note: a future password recovery needs a real inbox; this account has none. That
  is acceptable for R1 and does not block the deploy.

## CR-025 — "1-year audit" means the `audit_log` table (decided 2026-12-06)

**Raised by:** agent at T-019b closeout. **Owner:** UGcraftist.

**Why.** T-019b's NFR-006 clause says "audit log retained 1 year", but "audit" could mean the
append-only `audit_log` table or the Supabase platform logs. The Free plan retains platform logs
for only about one day, so the two interpretations have very different evidence and cost.

**Decision (owner, 2026-12-06: "A").**
- **A = the `audit_log` table**, not Supabase platform logs.
- The table is append-only (`audit_log_no_update` trigger → `audit_log_append_only()`), has RLS
  with editor-only SELECT, and has no TTL, purge or truncate job in the schema. Prod catalog check
  on 2026-12-06: 0 rows, trigger enabled, `pg_cron` absent, no procedure deleting/truncating it.
- Retention is therefore **indefinite (≥1 year)**; the requirement is met by non-deletion, not by
  a timed expiry. This is structural evidence, not a one-year elapsed test.
- `data-model.md`'s "2 年" row is corrected to "≥1 年（无自动删除）"; the 2-year number was never a
  requirement.
- Supabase platform-log retention is **not claimed**. No Pro upgrade and no residual are needed.

## CR-023 — Free-plan manual backup residual (decided 2026-12-06)

**Raised by:** agent at the T-019b backup decision. **Owner:** UGcraftist.

**Why.** Supabase Free has no automatic daily backups. The T-019b AC as approved required a
configured daily backup, so keeping Free needs an explicit owner residual, not an implicit
silence.

**Decision (owner, 2026-12-06: "B").**
- Keep the prod project on Free.
- Add `make backup-prod` (`supabase/backup_prod.sh`): a dockerized `pg_dump` 17 custom-format
  backup of `SUPABASE_PROD_DB_URL`, written to the git-ignored `backups/` directory, 0600.
- The operator runs it at least daily while prod holds data; RPO is **24 h only if the manual
  run happens**, so this is recorded as accepted residual R-010, not as "daily backup configured".
- Backup run on 2026-12-06: `make backup-prod` wrote a 523,543-byte custom-format dump of prod
  (schema; 0 data rows) to the git-ignored `backups/` directory.
- Restore rehearsal on 2026-12-06: the empty prod dump restored to a scratch PostgreSQL 17
  container in **1 s** (11 public tables / 5 views / 0 rows), using `--no-owner --no-privileges
  --schema=public`; the full dump's Vault/auth objects are platform-owned and are not restored
  into the scratch container. The rehearsal is repeated once real party data exists.
- The runbook (README) covers the manual schedule, the restore command, and Free-tier idle-pause
  recovery (R-004).

## T-019b — prod deployment and closeout (2026-12-06)

**Owner approval:** UGcraftist approved T-019b on 2026-12-06 ("批准19"); this is the one-way
prod-deploy gate.

**Deployed:** `make deploy-prod` built from `web/.env.prod.local` (prod ref
`uuujfqygazlmtmiyxnkc`), `check-dist-env` passed, and `wrangler@4.171.0 pages deploy` uploaded the
build to Pages project `meta-pedigree`, branch `master`. The production alias
`https://meta-pedigree.pages.dev` went **404 → 200**, and `verify-deployed-headers.mjs` accepted
all six headers. Deployed CSP `connect-src` contains only the prod Supabase host (no dev host).

**Probes:** tokenless GET/POST, anon-without-Bearer and invalid-Bearer are all 401. After the
owner provisioned `editor@meta-pedigree.dev` on 2026-12-06T23:23:37Z, the agent set
`app_metadata.role='editor'` and re-ran `make security-probe ENV=prod`: all four 401 checks pass,
auth inventory is **1 user / 1 editor**. No invite mail was sent (`invited_at=null`); CR-024
records this as **provisioning actor/date** instead of an invite.

**Session proof (2026-12-06):** the agent used the Admin API to generate a magic link for the
editor (no email sent), verified the returned token, and observed `expires_in=43200` and a JWT
`exp-iat=43200`, `role=authenticated`. A `tree_nodes` read with that token returned **200 / 0
rows** (positive control), then logout returned 204. This proves the 12 h session without a
password or mailbox.

**Audit decision (2026-12-06):** the owner chose **A**, the `audit_log` table (CR-025). Prod
catalog check: 0 rows, append-only trigger `audit_log_no_update` enabled, `pg_cron` absent, no
procedure deleting/truncating `audit_log`; retention is indefinite (≥1 year). Supabase platform
logs are not claimed.

**Closeout:** all T-019b proofs are green (deploy + headers, prod probe, 12 h session, audit
interpretation, provisioning actor/date, backup residual B + 1 s restore rehearsal); PR #49.

**Review (2026-12-06, `6a1fae1`):** independent review returned **agree-with-changes**, no
blocking findings. Fixes applied: R-008 is now closed in `risks.md` (not only in `security.md`);
`deploy-prod.sh` refuses a non-`master` branch and a dirty tree (with guard tests); the prod probe
requires the prod ref host in prod mode (loopback is gated by `PROBE_ALLOW_LOOPBACK=1` and used
only by the mock); probe tests clear inherited
`SUPABASE_*` variables and assert the mock was actually called; T-020 is marked paused and the
T-019b section/STATE wording is current. The review separately reproduced the green `make check`,
prod headers, prod probe, audit catalog state, and backup/list metadata.
