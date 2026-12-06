# Plan: Meta Pedigree

Estimate scale: **days, 1 day ≈ 6 h of focused work** (chosen for one developer; capacity is tracked in the same unit below).

Milestones follow the release slices in requirements.md. M1 is the walking skeleton plus the internal preview (2026-11-18); M2 delivers full Must scope for R1 (2026-12-13, CR-001 option B).

## Milestones

| ID | Goal | Includes | Target date | Status |
|---|---|---|---|---|
| M1 | Walking skeleton + internal preview: tree view over 20 seed orgs, URL state, runnable locally | T-001…T-006 | 2026-11-19 | done (T-001–T-006 merged into master via PR #1–#4) |
| M2 | R1: all Must scope — timeline, focus/provenance, search/filter, missing markers, entry & verify station, party fixture | T-010…T-024 | 2026-12-13 | planned |

## Tasks

| ID | Task | Milestone | Assignee | Requirement | Design (S-/API/TH-) | decision record | Estimate | Depends on | Status |
|---|---|---|---|---|---|---|---|---|---|
| T-001 | Scaffold repo per code organization: `api/` (FastAPI, `/healthz`, pytest), `web/` (Vite/React skeleton), venv bootstrap, README run/test; `db/`+`seed/` land in T-002, CI in T-022 (CR-002) | M1 | UGcraftist | NFR-07 | — | DR-0002, DR-0004 | 0.5 | — | done |
| T-002 | `supabase/migrations/*.sql` core schema (orgs, persons, facts, sources, fact_sources, relation_types, stance_axes, stances, audit_log, app_users) + RLS; Python seed importer via service_role → PostgREST（DR-0006）; `api/` removed | M1 | none | FR-003,009,010,011,014 | data-model.md | DR-0003, DR-0005, DR-0006 | 0.75 | T-001 | done |
| T-003 | Research + seed 20 orgs (tree skeleton for preview) from sources into seed JSON; validation script. **Done:** 24 orgs (20 target + DLR/MIT/Midea/Hyundai as pedigree parents), 29 sourced facts, 27 sources; `make seed` imported | M1 | none | FR-024 | — | — | 0.5 | T-002 | done |
| T-004 | Read views per `api.md`: `tree_nodes`/`tree_edges`, `org_detail` (facts+sources JSON); `api.md` 改写为 PostgREST 契约（OpenAPI 由 PostgREST 自动生成，不提交）; migration `0002_read_model` | M1 | none | — | api.md | DR-0005 | 0.5 | T-002 | done |
| T-005 | S-01 tree screen: SVG/D3 render, expand/collapse, view switcher stub, per-edge predicate text label (visual encoding + legend is T-012). **In review (round 2: approve on the shared commit, PR #3 open; CR-005 decided):** login gate (email/password), component-packed D3 layout, year labels, multi-parent badge, table view, light/dark theme toggle; verified in a real browser (screenshots under `build/preview/`, not committed) | M1 | none | FR-013,025,026 | S-01 | DR-0001 | 0.75 | T-004 | done (merged via PR #3) |
| T-006 | S-07 minimal detail drawer + URL state (node focus in address bar, copyable). **In review (round 2 approved by the reviewer on 9b4a969; person approval pending after 0005 + views-probe):** `org_detail` drawer (facts/sources/`无来源`), `?focus=` deep link restores on reload, Esc clears, unknown id banner, copy link, focused-node highlight | M1 | none | FR-023(partial) | S-01, S-07 | DR-0001 | 0.25 | T-005 | done (merged via PR #4) |
| T-007 | Write path: RPC `upsert_fact`（内嵌 `sources[]` 同事务写来源）、`submit_fact`（源或显式无源 → 旧修订 superseded → published → 一条 audit 记 old→new + actor）、`upsert_stance`、`merge_source`（归一化 URL 相等才合并）；`ensure_app_user` 保证审计 FK 可写；全部 `security definer` + pinned `search_path`，execute 只给 authenticated；migration `write_rpc`（编号见 data-model.md 台账）; 新增 `make write-probe` | M1 | none | FR-006,007,008,009,017 | data-model.md, TH-02 | DR-0003, DR-0005 | 1.0 | T-002 | done |
| T-008 | Test ladder: lint（ESLint 9 flat，0 error；Prettier 已配置但未进 gate，待独立 `chore(format)` 提交后启用）+ typecheck（`tsc -b`，与 `npm run build` 共用）+ vitest（树布局/D3 布局/URL 状态/api 去重）+ pytest 种子校验；`make setup && make check` 从干净 checkout 通过且无需凭据；契约形状由 `views-probe` 对真实响应断言（DR-0007:48），RPC 负例与回滚在 `write-probe`（DR-0005:25）。**Deviations:** lint/typecheck 是 DR-0002:39 已有的要求、不需 CR；时间轴刻度测试移交 T-011（CR-008） | M1 | none | NFR-07 | — | DR-0002, DR-0005, DR-0007 | 0.5 | T-005, T-006 | done |
| T-009 | Shared URL-state hook：`?view=&focus=&t=&f=&compare=` 走查询串（单路由，哈希不动）；纯解析/序列化 + 注入 `HistoryPort`，读 → 订阅（popstate）→ 写回（`replaceState`，串未变不写）可单测；未实现的 `t`/`f`/`view=timeline\|network` 原样保留并提示，无法解析的参数连键带原值丢弃；`view` 仅 tree\|timeline\|network（表格是同一视图的替代渲染，不进 URL） | M1 | none | FR-023, FR-027 | S-01 | DR-0002 + ux.md § URL state | 0.5 | T-005, T-006 | done |
| T-010 | S-07 object detail (orgs): migration `detail_contract`（按台账编号）给 `org_detail` 增加 `status`/`conflict_key`/事实源的四字段 `author`/`page`/`published_at`/`accessed_at`，并把 fact JSON 抽到 `facts_for(uuid)` 供 T-024 复用；抽屉按 `conflict_key` 分组、disputed 并列（无主列、按 `start_date nulls last, id`）、一行式引文（author · title · page · locator · url 的降级顺序）、`无来源` 无引文按钮、年份用纯函数 `precisionSpan` 显示区间；夹具（disputed 对、无源、作者/页码/访问日期）同 PR | M2 | none | FR-001,002,003,004,005 | S-07 | DR-0003, DR-0007 | 1.5 | T-006 | done |
| T-024 | S-07 person detail + role timeline: 人物详情屏读 `person_detail`（`facts_for` 同一成型表达式，`facts_for` 增出 `attrs`），角色按 `conflict_key` 分组后按时间排列、职位取自 `attrs.role`、最新角色附最近确认日期与过期标（FR-017/FR-019）；person fixture（1 人 2 段角色，Marc Raibert: MIT 1986–1992 → Boston Dynamics 1992–2022）同 PR；屏幕上的真实缺口演示移交 T-017（CR-012） | M2 | none | FR-017, FR-019 | S-07 | DR-0003, DR-0007 | 2.0 | T-010 | done (merged via PR #12) |
| T-011 | S-03 timeline screen: episodes grouped, anchor years, year-band rendering, stable enter from S-01/S-04 | M2 | none | FR-003,025 | S-03 | DR-0001 | 1.5 | T-005 | done (merged via PR #14) |
| T-012 | S-04 focus view: chain highlight + dim rest, restore previous view on Esc, relation legend | M2 | none | FR-009,012,013,021,025 | S-04 | DR-0001 | 2.0 | T-011 | done (merged via PR #16) |
| T-013a | S-06 filters over `tree_nodes`: time/region/kind combined, `f` in the URL (author order preserved), missing counts, zero-result + reset, filters flow to every rendering (tree/table/timeline/network) | M2 | none | FR-005 (screen half),023 | S-06 | DR-0001 | 1.0 | T-010 | done (merged via PR #18) |
| T-013b | S-05 search + fact-derived filters: `0011_search` (`search_entities` over orgs/persons/aliases-as-sourced-facts), confidence/source axes, `pushState` history (FR-024), alias-hit and person-vs-org groups | M2 | none | FR-005,023,024 | S-05 | DR-0001 | 1.5 | T-013a | done (merged via PR #20) |
| T-014a | S-10 entry station (overlay): `entry_rpc` (registry `parent_end`, `upsert_org/person/relation_type/source`, `set_fact_status`, facts audit trigger), org/person/relation/source/registry forms, dangling-id + human error mapping, per-object history; calls T-007 RPCs | M2 | one-way (`entry_rpc`) | FR-006,007,008,009 | S-10 | DR-0003, DR-0005, CR-016 | 1.00 | T-007 | done (merged via PR #22) |
| T-014b | S-10 follow-up: **prefilled edit forms for org/person** (revision chain), registry-editor no-deploy demo (registry `parent_end` in `relation_edges`, registry labels for edges), same-name candidates + merge decision, stance axes, global audit tab | M2 | one-way | FR-009,014,013,006 | S-10 | DR-0003, CR-016 | 1.25 | T-014a | done (merged via PR #24) |
| T-015 | Share/export: URL snapshot + PNG/SVG export with source appendix, CSV/JSON subset export (Should — build only after Must is green) | M2 | none | FR-027,028 (Should) | S-06 | DR-0001 | 1.0 | T-012 | todo |
| T-016 | 状态清单空/错误态（空树、无结果、保存失败） | M2 | none | — | — (states checklist) | DR-0001 | 0.5 | T-013b | done (merged via PR #26) |
| T-017a | Party provenance + fixture (CR-017): `0014_party_provenance` (`org_kind=party`, `sources.licence`, `stance_sources` + RLS/grants, deferred published-needs-source constraint, `upsert_stance(sources[])` same signature); importer `sources[]`/licence + explicit `parent_end`; 6 US parties (china/economic; `us` null) with official sources; S-10 立场 list with sources; probes | M2 | one-way (`0014`) | FR-001,002,010,011 | S-10 | DR-0003, DR-0008, CR-017 | 1.0 | T-014b | done (0014 applied 2026-12-05; fixture in PR #30) |
| T-017b | dev test set to 100 orgs total (98 US/EU + 2 pedigree parents, party rows included) + persons + relations; the parked demos with owner-approved limitations (coverage gap, focused conflict; non-focused conflict/party seat deferred to T-021), a real multi-type relation, real-data search/person group, FR-026 100-org evidence; data quality run | M2 | none | FR-010,011,017,019,024,026 | — | DR-0003, DR-0008, CR-012, CR-013 | 2.0 | T-017a | done (merged via PR #30) |
| T-018 | Security: Supabase Auth single-editor account (invite itself is an owner dashboard action), RLS editor policies + negative tests (anon denied), audit actor from JWT, headers per TH-01…TH-05, log hygiene | M2 | one-way (auth-adjacent) | NFR-006 | TH-01…TH-05 | DR-0005, CR-018 | 0.5 | T-007 | done (merged via PR #35; owner approved 2026-12-06) |
| T-019a | Pages hosting: two build artifacts (dev/prod), per-env `_headers`, production branch guard, dev-backed preview deploy + deployed six-header proof; no prod | M2 | none | NFR-011 | TH-04 | DR-0005, DR-0008, CR-018, CR-021 | 0.5 | T-018 | done (merged via PR #45; preview `preview.meta-pedigree.pages.dev`) |
| T-019b | Prod deploy + proofs after T-023b: prod-only CSP, prod deploy, `security-probe`, 12 h session, 1-year audit, provisioning actor/date, manual backup residual + restore ≤1 h, idle-pause runbook; one-way | M2 | UGcraftist | NFR-005, NFR-006, NFR-011 | TH-01…TH-05 | DR-0005, DR-0008, CR-018, CR-021, CR-023, CR-024, CR-025 | 0.5 | T-019a, T-023b | done (PR #49; deployed `https://meta-pedigree.pages.dev`; editor provisioned 2026-12-06; 12 h session proven; audit A recorded; probe green; backup B recorded) |
| T-020 | NFR validation: perf at 100 orgs (pan/zoom ≥30 fps), WCAG AA contrast, target browsers | M2 | none | NFR-02…06, FR-026 | — | — | 0.5 | T-017b | paused by owner (2026-12-06; not started) |
| T-021 | Review passes (stage 6 on two walkthroughs: first-time visitor, data editor) + fixes | M2 | none | — | — | — | 2.0 | T-020 | todo |
| T-022 | CI pipeline (GitHub Actions: build, typecheck, `make check`); also needed for Cloudflare Pages Git integration; remote exists now (`github.com/UGcraftist/meta-pedigree`, PR #1–#4) so CR-004/T-022 are unblocked | M1 | none | NFR-011, NFR-006 | — | DR-0004, DR-0005 | 0.25 | T-001 | done (merged via PR #10; ruleset 28713786 active) |
| T-023a | Dev migration transport (CR-006 phase 2a): `make migrate` exact-byte apply + `supabase/receipts/dev.jsonl`; ordered replay, PGlite `make sql-check`, generated `schema-report.txt`, `make schema-drift`; first real receipt `0015_role_timeout` (R-007); no prod | M2 | agent | NFR-005, NFR-011 | — | DR-0010, CR-019 | 1.0 | T-017a, T-022 | done (merged via PR #42; 37 pytest / 135 vitest / sql-check 14 / drift clean) |
| T-023b | Prod migration replay (CR-006 phase 2b): fresh empty DB `0001…0015` on the real Supabase platform, single ordered file history, prod receipts; one-way | M2 | UGcraftist | NFR-005, NFR-011 | — | DR-0008, DR-0010, CR-019, CR-022 | 0.75 | T-023a | done (PR #48; replay 2026-12-06, 14 receipts, schema-drift clean) |

### T-001 acceptance criteria (rescoped by CR-002)
- `api/`, `web/` exist per DR-0004 code layout; `GET /healthz` returns 200 + version; `make test` green; `make venv` works from a clean checkout (self-bootstraps pip).
- `web/` compiles (`npm run build`).
- Root `README.md` has run, build, test and deploy steps that a stranger can follow.
- `db/` + `seed/` are T-002; CI is T-022 (remote now exists).

### T-002 acceptance criteria
- dev 空库从 SQL 编辑器应用 `0001_init.sql` 后 `make probe` 全绿（anon 写被拒、service_role 自建自删）；ER 与 `data-model.md` 一致。
- 种子导入器拒绝悬空 id 并点名（FR-006 规则）；导入器从 JSON 运行、只需 service_role、不需要部署。

### T-003 acceptance criteria
- 20 orgs with at least one sourced fact each load; every fact carries source + as-of or is explicitly `无来源`.

### T-004 acceptance criteria
- PostgREST 视图 `tree_nodes`/`tree_edges` 与 `org_detail` 返回关系类型、时间带、事实、来源、关系；与 `api.md` 一致（DR-0007）。
- 视图只向普通读者返回已发布行（R1 由 RLS 控制；R2 打开 anon 只读）。

### T-005 acceptance criteria
- Tree renders 20+ orgs with expand/collapse; each node carries its founded year + precision badge (`ux.md` S-01: "每个日期带 precision badge" — 带 is the verb "carries", not a date-band shade; FR-003's year-only band belongs to T-010/T-011); click a node → focus; URL updates (T-006).

### T-006 acceptance criteria
- Reload with a node id in the URL restores that focus; address bar state is copyable and pasteable.
- 抽屉把每条事实渲染成 `subject · 谓词 · object`：**始终 subject 在前**，查看对象端（如 Boston Dynamics 的 `controlled_by`）也不反转；无 object 的事实（`founded`）只渲染 subject 与谓词，不追加隐藏对象尾巴；被 visibility 过滤的一端显示显式占位且不可导航；person 端当时不可导航（S-07 的人物屏由 T-024 补齐；本任务已随之反转为可导航，`triple.test.ts` 同步改断言，见 T-024）。
- `triple.test.ts` 覆盖：对象端查看、无 object、隐藏对象、隐藏 subject、person 端可导航（T-024 反转，断言同步改；person 屏未做时曾断言不可导航）。

### T-007 acceptance criteria
- `upsert_fact` 在单事务里落库（校验注册表 `is_active`、subject/object kind 兼容、两端 id 必须存在并命名悬空 id、日期/精度配对、amount 只属于 `controlled_by`；payload 内嵌 `sources[]` 时同事务写 `sources` + `fact_sources`，按 `normalize_url` 去重）。
- `submit_fact`：要求"来源或显式无来源"，否则拒绝且不留半写；通过则旧修订置 `superseded`、本行 `published`、写一条 audit（`from_status`/`to_status` + actor id/email），失败全部回滚（TH-02）。R1 折叠 `in_review`（FR-031 属 R2，见 `api.md`）。
- RLS 负例：anon 与只读用户写操作被拒；只有 `app_metadata.role='editor'` 可写。`make write-probe` 用**第二个非 editor 测试账号**验证（anon 拒 ≠ 只读用户拒），接受 403/42501 或 404，并在每次拒绝后断言行数未变。
- FR-008：发布后用 editor JWT 重读 `org_detail`，断言新事实可见（`views_probe` 的 authenticated 路径即漂移探测器）。
- `merge_source` 归一化正例（相同 → 合并）与负例（路径不同 → 拒绝、不删行）各有测试，按 `api.md` 的归一化规则；合并是单次审计的 one-way 操作。

### T-008 acceptance criteria
- `make setup && make check` 在干净 checkout 通过、不需要任何密钥：structure check + pytest（种子校验）+ ESLint（0 error）+ `tsc -b` + vitest（树布局/D3 布局/URL 状态/api 去重）。
- 契约形状由 `make views-probe` 断言真实响应（`tree_nodes`/`tree_edges`/`org_detail` 的字段与可空性），而不是提交的手写 OpenAPI（DR-0007:48）。
- SQL 层负例与回滚由 `make write-probe` 断言（DR-0005:25：pytest 只保留种子校验；`db/verify.sql` 已不存在）。**已知缺口**：该探针需要 service_role 与账号，进不了 CI（DR-0006:38），T-023 前不得声称 CI 覆盖回滚。

### T-009 acceptance criteria
- 视图/聚焦/时间窗/筛选/对比组写进 URL（查询串、单路由）；canonical 序列化固定参数顺序、省略默认值；复制链接复制 canonical 串而不是原始地址栏；哈希原样保留（FR-023/FR-027）。
- 未知 id 或无法解析的参数不崩溃、不猜测：连键带原值丢弃并提示；`t`/`f` 与 `view=timeline|network` 属于尚未实现的控件时原样保留并提示（FR-023；原 NFR-05 引用有误，见 CR-009）。
- 读 → 订阅（popstate）→ 写回（`replaceState`，串未变则不写）通过注入的 `HistoryPort` 单测覆盖；浏览器内手测记录在 PR 与 changes.md 的 implementation log。

### T-010 acceptance criteria
- 每条事实显示来源（author/page/published_at/accessed_at 四字段分别标注"出版/访问"）+ locator，或显式 `无来源`；复制引文粘贴为一行（author · title · page · locator · url 的降级顺序，无空括号、无换行），`quote` 不进入引文（NFR-008）。
- 冲突：同一 `conflict_key` 的多行事实并列显示，**无主列**、无"主来源"样式，各自带值/来源/`无来源`；组内按 `start_date nulls last, id`；组标题复用 `triple.ts` 的 subject-first 渲染；disputed 组来自真实夹具（`founded` 三行：published 1992 + disputed 1993 有来源 + disputed 1991 `无来源`；另有 1992–2004 的年度范围事实）。
- 年/月精度按 `precisionSpan(date, precision) → {from, to}` 显示为区间（如 1998 全年），不出现静默按日的点；组织自身的 `founded_date` 同样处理。
- 设计状态覆盖 `ux.md` S-07 的 sourced / no source / conflicting values / missing fields 四态，外加 loading/error/长内容/1024px；3 行冲突组在 1024px 不溢出。
- `views-probe` 断言至少一条非空 `author`/`locator`/`accessed_at`、一条 `status='disputed'`、一个大小 3 的 `conflict_key` 组、组内一条 disputed+`no_source`、一条 `end_date` 年度范围（断言必须能失败）。

### T-024 acceptance criteria
- 人物详情列出全部角色（职位/组织/起止/精度/来源），按时间排序；屏幕上每个日期显示精度标记（Y/M/D）；同一 `conflict_key` 的争议角色是一个时段（不并列成两段），组内取各行跨度的并集、不选胜者（FR-004）；职位取自 `attrs.role`，不把 `qualifier`（时间确定性枚举）当职位；只认 person→org 方向，注册表谓词允许反向时也不把 org→person 渲染成角色。
- 最新角色附"最近确认 YYYY-MM-DD"（取该角色来源里最新的 `accessed_at`，缺失则写"无来源访问日期"）；超过一年（严格大于 365 天）加"过期"标（FR-019）。**限制（CR-012）**：种子数据的 `accessed_at` 都在一年内，页面上无法触发"过期"状态；阈值与边界（正好 365 天不算过期、366 天算）由单测覆盖，真实过期行的演示见 T-017。
- 缺口带（`本库无记录`）规则：按开始排序后维护“已覆盖到的最后一天”的滚动最大值，仅当次日仍早于下一段 `start.from` 时出现，半开区间 `[已覆盖最后一天+1, 下一段 start.from)`（长段覆盖后期短段时不出带）；存在时间未知的角色、开放端之后、精度不可判定时都不画带。**限制（CR-012）**：夹具的两段首尾相接，屏幕上不出现缺口；上述情形由 `roleTimeline` 单测覆盖，真实缺口的可视化演示见 T-017。
- 人物屏与组织详情共用同一 fact JSON（`facts_for`），不重复解析；`无来源`/冲突规则与 T-010 一致；不属于角色的已发布事实在"其他事实"里保留，不丢失。
- 设计状态覆盖 `ux.md` S-07 的 sourced / no source / conflicting values / missing fields 四态，外加 loading / error（网络错误不得显示成"不可见"）/ 部分数据（时间未知的角色单列）/ 长内容 / 1024px。**限制（CR-012）**：种子里 Raibert 的两段角色都有日期，没有「时间未知的角色」行可演示该单列状态；无来源 / 冲突并列由 T-010 的组织屏（同一 S-07 组件）演示。
- `?focus=<person uuid>` 打开人物屏；未知 id 只提示并清空焦点，不猜测（与 T-006 一致）；人物端在组织抽屉里可导航（T-006 的"person 不可导航"随本任务反转）。
- `views-probe` 断言 `attrs` 列存在、至少一条非空 `attrs.role`、`person_detail` 里有一条人物带 ≥2 条有日期的 `worked_at` 事实；anon 对 `person_detail` 401/403；authenticated 可读。

### T-011 acceptance criteria
- 时间轴由 `tree_nodes`（成立年 + 精度）与 `tree_edges`（关系 + 日期）客户端派生（CR-013；不建 `timeline_events` 视图）：**episode** = 无向连通分量，≥2 组织的分量画成分组通道；没有关系边的组织进入 `无谱系` 条带并同样可聚焦——从树屏带 `?focus=` 进入时间轴，同一组织高亮且滚动可见（孤立组织也有用例），Esc 清除（FR-025）。
- **锚点年份** = 窗口内该组织首个/末个有日期的事件（成立年或关系日期），驱动组织带、分组标题与年份轴；只有年份精度的日期画成整年带、不画点（FR-003）；跨年事件画成带；月/日精度在年轴粒度下同样画成整年带，由精度字母（Y/M/D）区分。`orgBandYears` / `orgBandLabel` 由 vitest 断言（年份带与年份标签，T-008/CR-008 移交）。
- 时间窗 `t=YYYY` / `t=YYYY-YYYY`：只渲染窗口内有事件（成立年或关系日期）的组织与关系；窗口内无事件时显示“该时段没有记录”（S-03 empty period）；解析失败仍按 T-009 规则丢弃并提示（`t` 不再提示“由 T-011 应用”，CR-013）。
- S-03 四态：year-only bands / ranges / conflicts / empty period。conflicts 只对**聚焦组织**来自 `org_detail`（与抽屉同一事实，不选主）；**限制（CR-013）**：非聚焦组织用 `tree_nodes` 的单一成立年，全量 conflicts 态留 T-017。无日期组织单列“时间未知”，不编造位置。1024px 无横向溢出。
- 100 组织合成夹具在真实浏览器中检查：滚动不重算布局（`buildTimeline` 只依赖数据与时间窗，滚动无监听；实测滚动前后 band 位置不变），操作期间保持交互；真实数据规模跑留 T-017（FR-026 的 100-org 验收同步留 T-017）。
- `?focus=` 与 `view=timeline` 可组合；`view=timeline` 不再提示“属 T-011”（CR-013）；`view=network` 仍提示属 T-012。

### T-012 acceptance criteria
- 关系网视图（S-04，第三个 tab，`view=network`）读 `relation_edges`（`0010_relation_edges`，CR-014）：每条边是已发布 public org→org 关系，聚合按 `(pair, predicate)` 且保留 `fact_id` 列表；图例由注册表驱动（`code`/`label_zh`/`implied_parent`），未知 code 用通用样式 + 原码（FR-009/FR-013）；`tree/layout.ts` 的硬编码映射退役（`parent_of`/`subsidiary_of`/`spin_out_of` 不是注册表 code）。
- 点击组织 → 血缘链（祖先 ∪ 后代 ∪ 自身，仅沿 `implied_parent` 边、按 0003 的极性）高亮，其余变暗；非谱系边（allied_with/related_to 等）渲染但不传递链（FR-012）。hover 邻域变暗，布局不重跑。
- 布局是纯函数：d3-force 以固定 seed + 同步 tick 预算后冻结，同一 (数据, seed) 位置一致（vitest）；"paused layout" 是默认态，`重排` 用下一个临时 seed，不进 URL。
- Esc 恢复聚焦前的完整视图：快照 `{UrlState, transform}`（树与关系网都适用）；无焦点时 Esc 不动作、不得重置缩放；深链焦点清除但不伪造“上一视图”；聚焦期间 pan/zoom 后 Esc 按“exact previous view”回退。filters 由 T-013a 提供，快照已包含，届时无需改 T-012。
- `?focus=` 为人物时关系网按“非组织”处理（链/变暗忽略，PersonDrawer 保留）；`t` 保留但不应用，提示“只在时间轴视图生效”（FR-025 保留状态）。
- 状态：S-04 的 1,500 关系加载与 paused layout、hover-neighbourhood；40 关系与 1,500 关系用 dev 合成夹具；真实多类型演示留 T-017（种子无 merged_into/renamed_from/allied_with 实例）；FR-026 的验收仍由 T-020 判定，本任务只报告证据。
- 键盘路径：Tab 到画布、Enter/Space 聚焦节点、Esc 退出（与树一致；方向键导航尚未实现，见 T-020 的无障碍检查）；1024px 无横向溢出。
- 注：`ux.md:124` 的返回键历史改为 FR-024/T-013b（CR-014）；本任务不实现 pushState 历史。

### T-013a acceptance criteria
- S-06 filters combine over `tree_nodes`: time (founding-year overlap), region (`country_code`), kind; the `f` value is written through the URL controller and survives reload; author order is preserved, never sorted; duplicates are deduped in place; unknown axes/values are dropped with a notice naming the raw text (vocabulary validation lives in the feature, `FILTER_RE` stays syntactic).
- The filtered dataset sits upstream of every rendering: the tree canvas, the NFR-009 table (same filters), the timeline and the network all show the same subset; focusing from the filtered set keeps the zoom transform unchanged ("without losing scroll position" = no reset).
- Missing values are reported as "缺失：N" for time/region/kind, always including 0 — missing is never conflated with zero and never hidden when zero (FR-005's screen half; the export half is T-015).
- Zero-result shows a plain-language message and a reset; reset clears `f`; 1024 px no horizontal overflow; the table remains the accessible alternative and respects the filters.
- **筛选后的集合是视图，不是存在性判断（CR-015）**：聚焦对象被筛掉时仍保留其抽屉（组织/人物由全量数据判断），不得把“被筛选隐藏”误报为“不存在”并清掉焦点；表格的父组织列同样读全量数据（表头写明“全部”）而不是把隐藏的父组织显示成“根节点”。
- Keyboard: `/` is reserved for the T-013b search box; Esc keeps its current meaning (exit focus) and must not swallow `/` typed inside an input.

### T-013b acceptance criteria
- S-05 search over `search_entities` (migration `0011_search`, pg_trgm confirmed schema + pinned `search_path`): orgs and persons by name/alias, alias-as-sourced-fact (`also_known_as`), ILIKE substring primary (exact prefix is only the rank-4 case, alias 3, contains 2, fuzzy 1) with trigram fuzzy fallback, explicit LIMIT, CJK short-string behaviour stated; results grouped org/person with alias-hit labelling; anon denied, authenticated 200 (probe shape + a known seed hit, assertions that can fail).
- Fact-derived filters: confidence = the schema enum `facts.certainty`（exact/circa/before/after/between/unknown；面板显示 确切/约/早于/晚于/区间/未知）; source = `facts.no_source` (none vs some); relation type is not an org filter (network/edge surface later, CR-015). The fact data comes from the documented `facts` read surface (`subject_id, certainty, no_source`), one paged request, no per-org fetch and no embed; `org_facets` is not built.
- FR-024: selecting a result focuses it with `pushState`; browser Back returns to the pre-focus view; Esc restores the T-012 snapshot and does not push; `urlState`'s stale history citation is fixed; `f` stays author-ordered.
- Empty/zero/person-group states: the person group and alias hit are now demonstrable on the seed (Marc Raibert; MIT alias “M.I.T.”) and the probe asserts the alias hit; the broader real-data demo stays T-017. T-016 keeps its no-results screen; T-013b ships no-result and zero-result for its own surfaces.
- 1024 px browser evidence: two filters combined, reload round-trip, zero-result + reset, search → focus with the zoom transform unchanged, Back returning to the pre-focus view.

### T-014a acceptance criteria
- The overlay opens from the tree for editors only; the five forms (org/person/relation/source/registry) build payloads in a pure model with tests; every RPC is editor-only SECURITY DEFINER with a pinned path and `revoke` from public/anon before granting authenticated.
- Save a relation to a non-existent org → rejected and the dangling id named in a human message; a non-editor JWT → 403/editor message; errors never leak raw SQL only.
- An org save with a founding year and source writes **both** the `founded` fact and `orgs.founded_date` in one transaction (one writer, FR-008); a founding year without a source (and without `no_source`) is refused.
- **Mark one of two conflicting facts `disputed` through the drawer** (published ↔ disputed, `set_fact_status`) and it survives reload; the per-object history lists editor, time and `{field:{from,to}}` (FR-007).
- Register a new predicate through the station (FR-009): `parent_end` decides the pedigree direction; the tree renders/filters it after refresh with no rebuild or deploy. The demo type is `electoral_alliance` (implied_parent=false) and the polarity change is exercised by a `parent_end='object'` predicate.
- Write-probe negatives: anon and non-editor calls are denied; the probe can only run locally until T-023 (DR-0006:38) — stated, not hidden.
- 1024 px: overlay usable without horizontal scroll; loading/empty/error/permission states present.

### T-014b acceptance criteria
- **S-10's edit half:** org and person get prefilled edit forms (loading an existing row, presence-based save, no blind overwrite); the revise path supersedes-and-inserts (`revision_of`) instead of mutating a published fact, and clears `fact_sources` when `no_source=true`; T-014a deliberately ships create + RPC-level revise only.
- Registry editor de-hardcodes the three remaining client sites: polarity (`parent_end`), labels (`relation_types`) and classes (known codes keep their presentational class; unknown codes get a neutral class — no registry-driven class derivation). Unknown codes render their code + registry label safely; the no-deploy demo is repeated end-to-end.
- Same-name orgs show candidate suggestions and record a decision (`audit_log` action `merge`, `summary={decision, candidates[], source_id}`) **without** merging rows; the limitation is written in the AC (CR-016).
- Stance axes can be created/attached through the station (`upsert_stance` path); the global audit tab lists recent entries.

### T-015 acceptance criteria
- Exported PNG contains the attribution appendix; CSV round-trips (export → import gives the same records).

### T-016 acceptance criteria
- Empty tree, no-results filter, failed save each show a plain-language message with a next action.

### T-017a acceptance criteria
- `0014` is applied to dev: `org_kind` has `party`; `sources.licence` exists and new sources fill it (S-10 source form captures it); `stance_sources` has RLS enabled, editor-read only (`anon` 401, `authenticated` 200) and no anon/write grants.
- The deferred constraint can fail: a published stance with no `stance_sources` row is rejected at commit; deleting the last source from a published stance is rejected. `upsert_stance` keeps `(jsonb)` and writes `sources[]` in the same transaction; the importer writes draft → links → publishes.
- `000-vocabulary.json` and `relation_type_rows` carry explicit `parent_end`; the validator refuses a missing/invalid value. A dry-run proves `split_from`/`controlled_by`/`merged_into` = `object`, `acquired` = `subject`, and the tree does not flip them.
- 6 US party orgs (`org_kind=party`, official sources) and their `china`/`economic` stances; `us` stays null (no US domestic referent). The client kind labels include `party`, and S-06's kind filter offers it.
- S-10 立场 tab lists each stance with its source(s), axis, value and status; the list has loading/empty/error states. `write-probe`/`views-probe` green; 1024 px checked.

### T-017b acceptance criteria
- dev loads 100 orgs total (98 US/EU + 2 pedigree parents; party rows included) / ≤500 persons / ≤1500 relations; enterprise fixture (party fields null) and party fixture (FR-011 fields filled) both validate and render; data-as-of per fact recorded.
- The parked demos are demonstrated on real data: a library-coverage gap band (`本库无记录`) on Gill Pratt, the focused conflict state on Boston Dynamics, a real non-pedigree relation type, real-data search/person group, and the FR-026 100-org evidence. The gap is labelled a coverage gap, not a career break: the cited source also documents Olin/DARPA inside the uncovered window. The non-focused conflict state stays deferred to T-021 because T-011 renders conflicts only for the focused org; no fake UI or fixture is added. The >1-year stale role is **deferred, not faked**: no source in the bundle has `accessed_at` older than 365 days, and backdating is forbidden by CR-012. Owner accepted these limitations on 2026-12-05 (recorded in `changes.md`, T-017b log).
- Person coverage exists beyond Marc Raibert (the row names persons), with sourced roles and the same `person_detail` shape.
- US party inclusion: the 6 party rows carry era/dissolution and official platform sources; a state-legislature/Congress seat fact is **deferred to T-021**, not fabricated (no official election record was added in T-017b). Registration and fusion-only arrangements remain insufficient.
- Party stances are sourced from official platform/election texts only; no personal voting or social-media records (NFR-007).

### T-018 acceptance criteria
- Requests without `apikey`/`Authorization` → **401** on `tree_nodes` and `rpc/facts_for`, and an invalid Bearer does not fall back to data. `make security-probe` is the live proof; `test_security_probe.py` records the mock's request headers (so a regression that sends a key fails), runs the same probe against a local mock in `make check`, and has an allow-everything control that must make the probe exit non-zero.
- Credential hygiene is evidenced for the client/probes: `test_log_hygiene.py` rejects credential interpolation in `console.*`, and the mock run asserts the given anon/service key never appears in probe stdout/stderr. **Not claimed:** Supabase server-side logs (needs a Management API token this repo does not hold).
- The refusal is paired with a positive control: `make views-probe` shows the authenticated path returns 200 (a refusal-only probe would also pass against a paused project).
- Audit rows carry actor + timestamp (existing `write-probe` assertion).
- **NFR-006 deferred clauses:** session expiry (12 h) and audit-log retention (1 year) are **not** implemented in T-018; T-019b configures and proves them. T-018 does not claim them.
- TH-01…TH-05 are defined in `security.md` with evidence. TH-05's only enforced bound is recursion `depth < 20`; `limit=200` is a probe convention and the Web tree read is unbounded. The absent database `statement_timeout` and the unbounded client read are **R-007**, not claimed as controls.
- Headers: `test_security_headers.py` parses both committed templates, exact CSP (one explicit Supabase host per env, no wildcard), HSTS lifetime and every directive; CI runs `make headers-dist-check ENV=dev` after the build so `dist/_headers` is byte-identical to `_headers.dev`. The single-file dual-host allowlist is replaced by per-environment generation in T-019a (CR-018, CR-021).
- Auth inventory: with the service role, the probe requires exactly one editor account (counts only). The provisioning event itself is an owner dashboard action; T-019b records its actor/date in `changes.md` (CR-024: **provisioning**, not invite; no email). Deployed-response headers are T-019a (preview) and T-019b (prod).

### T-019a acceptance criteria (hosting + dev preview; CR-021)
- `web/headers/_headers.dev` and `_headers.prod` are the only committed header sources; each starts with `# env: dev|prod` and its CSP `connect-src` names **only** that environment's Supabase host (HTTPS + WSS). `web/public/_headers` is removed, not git-ignored.
- `npm run build` (dev) and `npm run build:prod` (`vite build --mode prod`) generate `web/dist/_headers` from the matching template after Vite; `make headers-dist-check ENV=dev|prod` fails loudly when `ENV` is missing or the bytes differ. CI runs `make headers-dist-check ENV=dev`; `test_security_headers.py` parses both templates and fails if either contains the other env's host (shown failing once).
- `make deploy-preview` builds with `web/.env.local` (dev), asserts `web/dist/assets/*.js` contains the dev project ref and **not** the prod ref, asserts the single `connect-src` host matches, and deploys `web/dist` to Pages project `meta-pedigree` branch `preview` with a pinned `wrangler@4.171.0`; it refuses the production branch `master`. No prod **Supabase** credential is read and no production-branch deploy is made; the same account-scoped Pages:Edit token can deploy prod, so the branch guard and the prod-alias tripwire are the controls.
- The deployed response at `https://preview.meta-pedigree.pages.dev` is `curl -I`-checked: all six headers match, CSP `connect-src` names only the dev host, and `https://meta-pedigree.pages.dev` is unchanged/absent. The preview URL is publicly reachable; the controls are the login gate, RLS and revoked anon grants (R-009).
- `make check` remains credential-free on a clean checkout; no `.wrangler/`, env file or token is committed.

### T-019b acceptance criteria (prod deploy + proofs; CR-021, one-way)
- After T-023b, `make deploy-prod` builds from `web/.env.prod.local` with `vite build --mode prod`, requires the prod-only headers, deploys the production branch, and proves via `curl -I` that all six headers and the prod-only `connect-src` are served; dev host absent.
- NFR-006: Auth session expiry is 12 h and `audit_log` retention is 1 year. The 12 h session is proven (2026-12-06: `expires_in=43200`, JWT `exp-iat=43200`); the audit-retention portion is proven against the chosen interpretation (CR-025: **A = `audit_log` table**; append-only trigger, no TTL/purge, prod 0 rows, structural retention ≥1 year; Supabase platform logs are not claimed).
- The Auth **provisioning** actor/date is recorded in `changes.md` (CR-024; no invite email required); `make security-probe` against prod reports exactly one editor.
- **Owner-accepted backup residual (CR-023, option B):** Free has no automatic daily backups; `make backup-prod` (dockerized `pg_dump` 17) is the documented manual daily run, RPO 24 h **only when the operator runs it** (R-010). A restore rehearsal from the 2026-12-06 backup completed in 1 s (empty schema: 11 tables / 5 views / 0 rows) ≤ 1 h; repeat with real party data. The runbook covers the manual schedule, restore and Free-tier idle-pause recovery (R-004).
- This is the one-way gate: owner approval before the production-branch deploy; no prod paste before T-023b.

### T-020 acceptance criteria
- 100-org tree pan/zoom ≥ 30 fps measured; key text ≥ 4.5:1 contrast; current Chrome/Firefox/Safari pass the two walkthroughs.

### T-021 acceptance criteria
- Two walkthroughs completed with UGcraftist: first-time visitor finds the lineage chain in < 5 actions; data editor completes one edit without instructions; defects found are fixed or logged.

### T-022 acceptance criteria
- `.github/workflows/ci.yml` runs on `push` and `pull_request` to `master`, job name `check`: `make setup && make check` (structure + pytest + eslint + tsc + vitest + `sql-check`) followed by `npm --prefix web run build` and `make headers-dist-check ENV=dev`. It runs **no** TH probe (DR-0006:23), no `format:check` (parked per T-008), no `npm audit` (known vitest 2.1.9 advisories) and no OpenAPI drift check (DR-0007:47).
- The workflow uses **no `secrets.*`**, does not deploy, declares `permissions: contents: read`, pins action majors (`checkout@v4`, `setup-node@v4`, `setup-python@v5`), sets `timeout-minutes`, and cancels concurrent `pull_request` runs only.
- `make setup && make check` passes on a clean checkout **without `.env`/`.env.local`**: `web/.env.test` supplies non-secret placeholders so Vitest importing `supabase.ts` does not fail only in CI.
- The gate can fail: a scratch commit with a broken import turns `check` red (not an assertion that can never fail).
- Repository admin marks the job **`check`** as a required status check on `master`; T-022 is not `done` until that is on (owner step recorded in `changes.md`).
- README states what CI runs and what it deliberately leaves out.

### T-023a acceptance criteria (dev transport; CR-019)
- `make migrate FILE=... ENV=dev` applies a committed file from HEAD, refuses dirty/untracked/CRLF/BOM, sends the exact bytes once, and never edits or splits the file. A file without `begin/commit` gets a **separate `BEGIN`/`COMMIT` statement on the same connection**; its bytes stay one parameter-less `execute()`, `sha256_applied` covers only those bytes, and `wrapped: true` is recorded with the two hashes **equal**. A file with its own transaction is executed verbatim. A mid-file failure records `failed_after` and `rolled_back`, does not auto-retry; `0001`–`0004` are replayed first by T-023b because prod starts empty, not because they are partial-commit risks.
- `supabase/receipts/dev.jsonl` records the DR-0010 fields; `sha256_applied` is nullable, `status` is `ok|failed|unproven`, and a script-route mismatch refuses success. `0014`'s `unproven` backfill lives in the `data-model.md` ledger only; `dev.jsonl` starts at the first script apply and is never hand-edited. `ENV=prod` is refused until T-023b; a CI environment variable makes the script refuse. The intentional `0007` gap is handled by numeric sort, not contiguous numbering.
- `make sql-check` replays `0001…0015` from an empty PGlite database with `supabase/sqlcheck/00_platform.sql` (roles, auth stubs, real `pg_trgm`, Supabase default privileges issued for the same role that runs the replay), fails (never skips) on any statement failure, and proves: enum-in-same-transaction rejection, `42P07` re-run, anon `42501`, authenticated SELECT-only, pinned `search_path`, `security_invoker`, and ACL preservation across `create or replace function`.
- `supabase/schema-report.txt` is generated and committed, carries the exact PGlite version and PostgreSQL major in its header (pin PG 16 if that line carries `pg_trgm`, else record why PG 17), and `make sql-check` fails if regeneration differs. `make schema-drift` compares live `pg_catalog` to the report; a `diff` becomes a named numbered repair migration, never a note. The gate can fail: a scratch broken migration turns it red, and an edited buffer handed to the applier is refused.
- Every dev ledger row has a receipt or an explicit `unproven` marker (starting with `0014`); prod stays `—`.
- `psycopg[binary]` is pinned in `seed/requirements.txt` and PGlite in `web/devDependencies`; a fresh checkout passes `make setup && make check`. `make check` is extended with `sql-check` + report diff; README documents apply/check/drift commands.

### T-023b acceptance criteria (prod replay; CR-019)
- `supabase/migrations` is the single ordered history for prod: `0001…0015` in numeric order, the `0007` gap kept, no orphan grants; prod is replayed with `make migrate ENV=prod CONFIRM_PROD=<prod-ref>` from an **empty** database (DR-0010; adopting the Supabase CLI remains its revisit trigger, not a second migration table).
- Each prod receipt is recorded in `data-model.md` and `supabase/receipts/prod.jsonl`; rows are `—` until the replay, never assumed.
- Fresh prod DB: `role_table_grants` receipts match the files, `pg_trgm`/`search_entities` work, and anon is refused on every view/RPC.
- The owner-held DB password exists only in a local git-ignored env; no `DATABASE_URL` in the repo or CI; the runbook covers rotate/recover. This is the one-way gate; no prod paste before it.
- Backup/restore ≤1 h and Free-tier idle-pause recovery are **T-019b**, after this replay; T-023b only proves the empty-DB replay and prod receipts.

## Spikes

| ID | Question to answer | Time box | Assignee | Result | Done by |
|---|---|---|---|---|---|
| SP-001 | Which tree layout handles 100 orgs at 30 fps — D3 hierarchy vs custom SVG layout? | 0.25 day | none | — | — |
| SP-002 | Seed collection method: which sources, how to extract and validate 100 orgs without burning the month | 0.25 day | none | — | — |

## Critical path

T-001 → T-002 → T-004 → T-005 → T-011 → T-014 → T-017a → T-017b → T-020 → T-021

Preview path (M1): T-001 → T-002 → T-003 → T-004 → T-005 → T-006 (2026-11-18).
Prod path: T-017a (0014) → T-023a dev transport → T-023b fresh prod replay → prod seed; no prod paste before T-023b (DR-0008).

## Capacity

| Person | Available (days ≈ 6 h) | Assigned (days) |
|---|---|---|
| UGcraftist | ≈ 26 (≈160 h over 4 weeks at ~40 h/week, 2026-11-16 → 2026-12-11) | 20.0 (task rows 18.0 + 2.0 buffer) + 0.5 spikes = 20.5, ≈123 h |

任务行合计 18.0 d（Must 16.0 + T-015 1.0；T-017a 1.0 + T-017b 2.0 = 3.0 per CR-017 拆分、T-019 0.75 → 1.0 = T-019a 0.5 + T-019b 0.5（CR-021）、T-023 1.0 → T-023a 1.0 + T-023b 0.75 = +0.75 per CR-019）；余下 2.0 d 为里程碑/集成与评审缓冲（CR-010 之前即存在），故 Assigned = 18.0 + 2.0 + 0.5 spikes = 20.5。

Result: ≈5.75 days (≈35 h) of buffer reserved for review passes (T-021), rework and data-collection surprises. Fits without cutting Must scope. Stretch (Should) work T-015 is scheduled only after Must is green.

## Change log

- 2026-11-14: CR-003（DR-0005）平台切换为 Supabase + Cloudflare Pages，取消应用服务器。
  T-002/T-004/T-007/T-014/T-018/T-019 范围相应改写；补上原先缺号的 T-007…T-009 任务与验收标准（计划表曾引用它们却没有行）；T-022 同时是 Pages Git 集成的依赖。
