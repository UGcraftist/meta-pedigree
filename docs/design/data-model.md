# Data model
Audience: engineers · Last updated: 2026-12-06 by UGcraftist
Sources: DR-0003 (schema), DR-0002 (storage), DR-0008 (environments), CR-017 (0014), requirements.md FR-001…FR-024

## Stores

| Store | Holds | Source of truth? | Decision record |
|---|---|---|---|
| PostgreSQL 16 | org, person, fact, source, relation_type, stance_axis, stance, audit_log, app_user | yes | DR-0002, DR-0003 |
| 无对象存储（R1） | — | — | 图片/附件留 R2 |

SQL 表名用复数（PostgREST 约定）：`orgs`、`persons`、`facts`、`sources`、`fact_sources`、
`relation_types`、`stance_axes`、`stances`、`audit_log`、`app_users`。下文实体名用单数。

## Entities

| Entity | Key fields | Owner module | Sensitivity | Retention | FRs |
|---|---|---|---|---|---|
| org | id uuid v7, name, kind, country_code, founded_*, dissolved_*, visibility | api/orgs | public (hidden 例外) | 永久 | FR-002, FR-011, FR-012 |
| person | id uuid v7, name, aliases[], birth_*, death_* | api/persons | public | 永久 | FR-002 |
| relation_type | code, label_zh/en, subject_kinds[], object_kinds[], implied_parent, attrs_schema | api/registry | public | 永久 | FR-015, US-024 |
| fact | id, subject_*, predicate_code, object_*, period_*, amount, attrs, certainty, status, visibility, revision_of, no_source | RPC (T-007) | public/hidden | 永久（修订链保留） | FR-013…FR-016 |
| source | id, fact_id, kind, title, author, url, page, quote, licence, accessed_at | api/facts | public | 永久 | FR-017…FR-019, NFR-008 |
| stance_axis | code, label, scale_min/max, anchors | api/registry | public | 永久 | FR-016, US-024 |
| stance | id, party_org_id, axis_code, value, target_*, period_*, status, visibility | api/stances | public/hidden | 永久 | US-024 |
| stance_source | stance_id, source_id, locator | api/stances | public/hidden | 永久 | FR-001, FR-002 (0014) |
| audit_log | id, actor_id, entity, entity_id, action, summary, at | api/audit | private | ≥1 年（无自动删除；实际无限期） | US-021, NFR |
| app_user | id (= auth.users.id), email, display_name；**role 在 Auth JWT `app_metadata.role`**（DR-0005），表里不重复存 | Supabase Auth | private | 在职期间 | security.md |

**人物数据只收公开职业记录（NFR-007）**：`persons` 存的是公开人物在公开来源里的机构、职位与任期，
不采集私人联系方式或家庭信息；出生/死亡日期不是必填，不为了填列而补（T-024 的夹具留空并保持精度 `unknown`）。
同名的两个人是两条记录，合并必须有人工决定（FR-020）。

关系类型的两端是注册表数据（US-024），`0006` 的写路径执行这条合同：

- `subject_kinds` 为空 = **任意主体种类**；非空 = 主体种类必须在列内。
- `object_kinds` 为空 = **该关系不允许 object**（`founded` 这类单端事实）；非空 = **必须带 object**，且种类在列内。

改谓词只改注册表行，不改代码（FR-009）；新增谓词时按上面的语义填数组。

## ER

```mermaid
erDiagram
  ORG ||--o{ FACT : subject
  ORG ||--o{ FACT : object
  PERSON ||--o{ FACT : subject_or_object
  RELATION_TYPE ||--o{ FACT : predicate
  FACT ||--o{ SOURCE : has
  FACT ||--o{ FACT : revision_of
  ORG ||--o{ STANCE : subject_party
  STANCE_AXIS ||--o{ STANCE : axis
  STANCE }o--|| ORG : target_party
  APP_USER ||--o{ FACT : edits
```

## Temporal columns (FR-014)

`start_date`, `start_precision` ∈ {day,month,year,unknown}, `end_date`, `end_precision`,
`qualifier` ∈ {exact,circa,before,after,between,unknown}。展示文案由 `web/` 的格式化模块统一生成（DR-0004）；后端只出结构化日期 + precision，不出文案。
CHECK：precision=unknown ⇒ date IS NULL；precision=year ⇒ date = date_trunc('year', date)。

## 立场轴（政党槽位）

| axis_code | label | 范围 | 锚点 |
|---|---|---|---|
| economic | 经济 | -2..+2 | 国家干预 -2，混合 0，市场自由 +2 |
| china | 对华态度 | -2..+2 | 敌对 -2，中立 0，友好 +2 |
| us | 对美态度 | -2..+2 | 敌对 -2，中立 0，友好 +2（保留给非美国对象；美国政党不编码） |

`left_right` 于 2026-12-05 退役（CR-017；无 stance 行引用时才删除），由 `economic` 取代。
`us` 的构念是“对美国这个外部力量的态度”，对国内美国政党没有指称，故美国政党夹具保持空值。
新增轴 = 插 `stance_axis` 行（US-024），不需迁移。企业数据集的行数为 0。

## Lifecycles

```mermaid
stateDiagram-v2
  [*] --> draft
  draft --> in_review: 提交核验
  in_review --> published: 发布(校验来源/时间)
  in_review --> draft: 退回(理由)
  published --> disputed: 发现冲突
  disputed --> published: 冲突解决(新修订)
  published --> superseded: 新修订取代
  superseded --> [*]
```

## Indexes

- fact(subject_id, predicate_code), fact(object_id), fact(status) partial where status='published'
- org(visibility, kind), source(fact_id), stance(party_org_id, axis_code)
- 树查询：fact(subject_id) include when relation_type.implied_parent and status='published'
- implied_parent 极性：由 `relation_types.parent_end`（0013）决定 object 还是 subject 是父；`split_from`/`controlled_by`/`merged_into` 的种子值是 `object`，其余为 `subject`（0003 的硬编码列表已被替换，保留为历史迁移）。`tree_edges` 与 `relation_edges` 都读这一列。

## Migrations

`supabase/migrations/NNNN_*.sql`，只向前；文件名数字排序，允许 `0007` 这样的历史空号。默认应用方式是
`make migrate FILE=... ENV=dev|prod`（[DR-0010](../decisions/0010-migrations-exact-bytes-script.md)）：脚本把
**文件原始字节**放进一次无参数 `execute()`，由迁移文件自己持有 `begin/commit`；无事务控制的旧文件由脚本
用**同一连接上的独立 `BEGIN`/`COMMIT` 语句**包裹，文件字节仍只执行一次，`sha256_applied` 只覆盖该字节，
回执记 `wrapped: true` 且两个 hash 相等。2026-12-06 在 dev 实测：无事务文件、显式包裹、自带事务中途失败都整段回滚；
只有自带事务在 `commit;` 之后失败才会留下已提交部分（回执 `rolled_back=false`）。失败记 `failed_after`，不自动重试。
脚本硬拒绝目标文件不是 HEAD blob、`supabase/migrations/` 有未提交/未跟踪文件、CRLF/BOM；其余仓库改动只记入回执。dev 读本机 `SUPABASE_DB_URL`，prod 读本机 `SUPABASE_PROD_DB_URL` 且必须同时给 `CONFIRM_PROD=<prod-ref>`；没有跨变量回退。`schema-drift --env prod` 是 prod 迁移前后的目录证明。
SQL 编辑器粘贴 + 命名查询 `meta-pedigree-dev:000N_<name>` 保留为 Dashboard 不可用时的回退，必须按同一
字段记录；没有 `sha256_applied` 的“已贴”不是回执。CI 与前端永不读取这些 DB URL。种子数据由
`seed/importer.py` 校验后经 PostgREST + service_role 导入，校验规则与本节 CHECK 一一对应
（`make seed-dry` 不需要网络）。

**回执字段（T-023a）**：`version`、`name`、`hash`（= `sha256_file`）、`git_blob_sha`、`git_commit`、
`sha256_file`、`sha256_applied`、`wrapped`、`env`、`project_ref`、`pooler`、`applied_at`、`actor`、
`route`、`status`、`failed_after`、`rolled_back`、`tree_dirty`、`dirty_outside_supabase`、`drift`。
`sha256_applied` 可为 null，`status` 为 `ok|failed|unproven`；两者不同只允许 `failed`。`failed_after`
是服务端错误对象（`sqlstate`、`position_chars`、`position_bytes`、`line`、`column`、`message`），不是语句序号；
`rolled_back` 为 `true|false|null`（null=未知，连接已断）。`tree_dirty` 只记录仓库其余改动，硬拒绝范围是
目标文件与 HEAD 一致、`supabase/migrations/` 无未提交/未跟踪文件，不再因 `.advisor/` 等无关文件阻塞。机器记录在 `supabase/receipts/<env>.jsonl`（追加式），本表只留人读摘要；`sha256_file` 与
`sha256_applied` 不同即不是成功回执。2026-12-06 以前的 dev 行按当时的命名查询回执或显式 `unproven`
记录，不追溯补 hash；`0014` 的 `unproven` 只进本表，`dev.jsonl` 从第一次脚本应用开始，不手工补写。

计划内的迁移（R1 → M2）。每行都要能回答"这个对象凭什么在库里"：

| 迁移 | 任务 | 内容 | 改表？ | 路由 | dev 回执 | prod | 权限变化 |
|---|---|---|---|---|---|---|---|
| `0001_init` | T-002 | 10 张表 + 枚举 + RLS + 审计触发器 | 建表（已应用 2026-11-15） | SQL editor | `meta-pedigree-dev:0001_init` | `ok` 2026-12-06（prod.jsonl） | `revoke all` 全部表 from anon/authenticated；select 给 authenticated |
| `0002_read_model` | T-004 | `tree_nodes`/`tree_edges`/`org_detail` 视图（PostgREST 不能执行递归 CTE） | 否，新增视图（已应用 2026-11-15） | SQL editor | `meta-pedigree-dev:0002_read_model` | `ok` 2026-12-06（prod.jsonl） | 新建视图触发 Supabase default privileges：anon/authenticated 各得 ALL（未预期，0005 收紧） |
| `0003_tree_direction` | T-004 | `split_from`/`controlled_by`/`merged_into` 的父子极性归一 | 否，视图重定义（已应用 2026-11-15） | SQL editor | `meta-pedigree-dev:0003_tree_direction` | `ok` 2026-12-06（prod.jsonl） | drop/create 视图 → default privileges 再次给 anon/authenticated ALL；文件自身无 grant |
| `0004_tree_nodes_dedup` | T-004 | 每个组织一行（min-depth 去重）+ 恢复 grants | 否，视图重定义（已应用 2026-11-15） | SQL editor | `meta-pedigree-dev:0004_tree_nodes_dedup` | `ok` 2026-12-06（prod.jsonl） | `grant select on tree_nodes to authenticated`（只补了 tree_nodes） |
| `0005_org_detail_subject` | T-006 fix | `org_detail` 增 subject 侧（按可见性过滤），供抽屉渲染完整三元组 | 否，视图重定义（已应用 2026-11-19） | SQL editor | `meta-pedigree-dev:0005_org_detail_subject`（已贴） | `ok` 2026-12-06（prod.jsonl） | `revoke all` 三个视图 from anon；authenticated 改为 SELECT-only；`views-probe` 三视图 anon 均 401 |
| `0006_write_rpc` | T-007 | `normalize_url`、`ensure_app_user`（补 app_users 行，jwt email 入审计）、`upsert_fact`（内嵌 sources[] 同事务；校验注册表 is_active + subject/object kind 兼容；悬空 id 命名）、`submit_fact`（源或显式无源、旧修订 superseded、审计 old→new + actor id/email）、`upsert_stance`、`merge_source`（归一化 URL 相等才合并） | 否，新增函数（已应用 2026-11-19） | SQL editor | `meta-pedigree-dev:0006_write_rpc`（已贴） | `ok` 2026-12-06（prod.jsonl） | 除 `normalize_url`（immutable，仅 pinned `search_path`、无 EXECUTE 授权）外每个函数 `security definer` + `set search_path`；`revoke execute from public, anon`（helper 连 authenticated 也不给）+ 写 RPC `grant execute to authenticated`；无表级写策略 |
| `0013_revision_chain`（由台账分配，T-014b） | T-014b | `relation_edges` 增加 `parent_end`；`upsert_org` founded 事实改为 revision chain（旧行 superseded + 新行 `revision_of`）；`record_merge_decision`、`upsert_stance_axis` | 否（函数 create or replace；视图重定义） | SQL editor | `meta-pedigree-dev:0013_revision_chain`（已贴 2026-12-04；`write-probe`/`views-probe` 绿） | `ok` 2026-12-06（prod.jsonl） | 视图 drop/create 后重发 anon 拒绝、authenticated 仅 SELECT；merge 决策只写 audit_log，不合并行 |
| `0012_entry_rpc`（计划里称 `entry_rpc`，编号只在台账） | T-014a | `relation_types.parent_end` + 重定义 `tree_edges`/`tree_nodes` + `upsert_org/person/relation_type/source` + `set_fact_status` + facts 审计触发器；函数 revoke public/anon 后 grant authenticated | 是，首次改表（`relation_types` 加列） | SQL editor | `meta-pedigree-dev:0012_entry_rpc`（最终版已贴 2026-12-04：presence-based 修订 + 触发器只记 update + `parent_end`；`write-probe`/`views-probe` 绿；dev 与文件一致） | `ok` 2026-12-06（prod.jsonl） | 改表 + 函数；重定义视图后必须重发 `tree_edges`/`tree_nodes` 的 SELECT（anon 拒绝、authenticated 仅 SELECT）；trigger 以 auth.uid() 判据跳过 seed |
| `0011_search`（由预留的 `0007` 重编号，应用顺序在 `0010` 之后） | T-013b | `pg_trgm` + `search_entities`（组织/人物名称与带来源别名）+ 检索索引 | 否，新增函数/索引（已应用 2026-12-04） | SQL editor | `meta-pedigree-dev:0011_search`（已贴 2026-12-04；重贴一次修正索引与 LIKE 转义，幂等；`views-probe`：anon rpc 401、authenticated 200 且命中 seed；扩展/函数/索引无表变更） | `ok` 2026-12-06（prod.jsonl） | 函数 execute 默认对 PUBLIC：先 revoke public/anon，再 grant authenticated；`set local search_path` 覆盖 `extensions`，pinned `search_path` 含 `public, extensions`；`text_pattern_ops` 前缀索引已删（ILIKE 用不上） |
| `0008_detail_contract` | T-010 | `facts_for(uuid)`（一次成型的 fact JSON：status、conflict_key、两端可见性门禁、来源 author/page/published_at/accessed_at/locator）+ `org_detail` 改为调用它；同时收 `disputed` | 否，新增函数 + 视图重定义（已应用 2026-11-25） | SQL editor | `meta-pedigree-dev:0008_detail_contract`（已贴；`role_table_grants`：authenticated 对三视图均仅 SELECT，anon 0 行） | `ok` 2026-12-06（prod.jsonl） | drop/create 视图与函数授权：revoke anon、authenticated SELECT-only；函数 execute 只给 authenticated/service_role；`views-probe` 继续断言 anon 401 |
| `0009_person_detail` | T-024 | `facts_for(uuid)` 增出 `attrs`（注册表类型字段，角色职位在 `attrs.role`）；`person_detail` 视图 = 1 个公开人物 + published/disputed fact JSON（与 `org_detail` 同一成型表达式） | 否，函数替换 + 新增视图（CR-012） | SQL editor | `meta-pedigree-dev:0009_person_detail`（已贴 2026-12-04；重复执行报 `42P07`，事务回滚，状态不变；`role_table_grants`：authenticated 对 `person_detail` 仅 SELECT、anon 0 行、两视图 `security_invoker=true`；`facts_for` ACL = postgres/authenticated/service_role，无 anon/PUBLIC） | `ok` 2026-12-06（prod.jsonl） | `create or replace function` 保留 execute 授权（不得 drop）；新视图触发 default privileges → revoke anon、authenticated SELECT-only；`views-probe` 断言 anon 401 + authenticated 200，并断言非空 `attrs.role` 与 ≥2 条有日期的 `worked_at` |
| `0010_relation_edges` | T-012 | 全部已发布、public 的 org→org 关系（含非谱系类型），保留原始 subject/object、注册表 `label_zh`/`label_en`/`implied_parent` 与日期（CR-014 路线 A） | 否，新增视图 | SQL editor | `meta-pedigree-dev:0010_relation_edges`（已贴 2026-12-04；`role_table_grants`：authenticated 仅 SELECT、anon 0 行、视图 `security_invoker=true`；postgres/service_role 为 owner/服务角色权限） | `ok` 2026-12-06（prod.jsonl） | 新视图触发 default privileges → 同文件 revoke anon、authenticated SELECT-only；`views-probe` 断言 anon 401 / authenticated 200、形状、行数 ≥ `tree_edges`、无重复 `fact_id`、至少一条非谱系行（当前种子 7 行）；`security_invoker` 保留基表 RLS |
| `0014_party_provenance`（文件已写 2026-12-05；dev 已应用但 `unproven`） | T-017a | `org_kind` 增 `party`；`sources.licence`（NFR-008/BUG-004，backfill `unknown`）；`stance_sources`（唯一约束 + RLS + 仅 authenticated SELECT）；deferred constraint“published stance 必须有来源”+ 删除最后来源的保护；`upsert_stance` 保持 `(jsonb)` 并同事务写 `sources[]`；`upsert_source` 接受 `licence`；`left_right` 无引用时删除 | 是（enum + 列 + 新表 + 触发器 + 函数替换） | psycopg one-off（dev）/ T-023b 全量重放（prod） | `unproven`：应用时 `begin/commit` 被剥，无干净回执（`changes.md` T-017a）；2026-12-06 的 live catalog 与 0001…0015 空库重放报告一致（目录等价，**不等于** hash 回执） | `ok` 2026-12-06（prod.jsonl） | 只能做 DDL，**不得在同一事务里使用新 enum 值**；新表 revoke anon/authenticated 后仅 grant authenticated SELECT；`stance_has_source` 只给 authenticated；函数 revoke public/anon 后 grant authenticated；`role_table_grants` 回执 + anon 401 + “无来源 published 立场被拒”可失败断言 |
| `0015_role_timeout`（T-023a） | T-023a | `anon`/`authenticated` 的 `statement_timeout=5s`；dev 原有平台值 3s/8s 无迁移文件拥有（R-007），由本文件显式化 | 否（角色级设置） | `make migrate`（DR-0010；T-023a 首个真实回执） | `ok` 2026-12-06：`wrapped=false`，两 hash 相等，`pooler=true`，`drift=clean`（separate `make schema-drift` run） | `ok` 2026-12-06（prod.jsonl） | 只改角色级设置；无表/视图/函数 ACL |

**2026-12-06 prod 重放（T-023b）**：14 份迁移按数字顺序在空库 `uuujfqygazlmtmiyxnkc` 上逐份应用，
`prod.jsonl` 全部 `status=ok` 且 `sha256_file=sha256_applied`；`make schema-drift ENV=prod` 在重放前
有 4,167 行差异（空库，canary 证明目标不是 dev）、重放后 **clean**。这是 `0012`/`0014` 第一次在
服务端按**提交字节**运行；`0014` 的 schema 级问题由这次目录等价关闭，其数据/触发器行为仍只由
PGlite 重放覆盖。prod 表仍为 0 行、`auth.users` 0 行，数据留给后续的政党种子。

**2026-11-15 漂移核查（CR-006）**：`role_table_grants` 显示 `anon` 对三个视图都有 SELECT 及写权限、
`authenticated` 对视图是 ALL——来源是 Supabase default privileges（`public` 新建对象默认全授权），
不是手工 grant。`0005` 用显式 `revoke` 收紧并把规则写进文件。**不变式：库里每个对象和每条授权，
都必须能在某个迁移文件里找到；`grant/revoke` 属于迁移内容，不是附注。**

**迁移编号只在本台账分配**；其他文档按名字引用（`write_rpc`、`search`），不写数字。
PGlite 的 `make sql-check` 从空库重放并生成提交版 `supabase/schema-report.txt`；`make schema-drift`
把线上 `pg_catalog` 与报告比对。已 pin `@electric-sql/pglite@0.2.17`（PostgreSQL 16.4，真实 `pg_trgm` 1.6），
报告头打印包版本、`select version()` 与 `pg_trgm.extversion`。报告是模型而不是平台证明；PG 17 的 `MAINTAIN`
与 `extensions.` 限定已在报告查询中归一化。
复核触发条件以 DR-0006 §Revisit triggers 为准；本文件不复述。

## Keys

主键默认 `public.uuidv7()`（48-bit 毫秒 + 随机尾，版本 7）：种子导入、RPC、视图都按创建时间可排序，
keyset 分页不需要额外索引。PostgreSQL 16 没有内置 `uuidv7()`，函数在 `0001_init.sql` 里定义并测试。
