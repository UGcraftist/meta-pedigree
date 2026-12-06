# DR-0010 迁移默认改为按文件精确字节脚本应用；SQL 编辑器保留为回退

Status: accepted（owner 2026-12-06 选择 A；Security/Operations 条件见下）
Date: 2026-12-06
Amended: 2026-12-06 by CR-020（部分应用规则、dirty guard 范围、PGlite 版本）and CR-022（按环境拆分 DB URL 变量）
Category: operations, security, migration
Reversibility: easy（回退到 DR-0006 的粘贴路线只需改 `make migrate` 与文档）
Decided by: UGcraftist（2026-12-06，选择 A）
Related: DR-0006, DR-0009, CR-019, T-023a, T-023b, security.md
Amends: DR-0006 §Decision 的“迁移应用”路由；DR-0009 §Decision 的“默认路线不变”与“脚本/CI/前端永不读取 `SUPABASE_DB_URL`”（CR-022：按环境拆成 dev `SUPABASE_DB_URL` / prod `SUPABASE_PROD_DB_URL`，同一把 owner-held 密码）

## Context

DR-0006 的默认路线是把迁移文件整份粘进 Supabase SQL 编辑器，并保存为命名查询；
DR-0009 登记了本机 `SUPABASE_DB_URL`，但明确“默认路线不变”。这两次实际故障都不是文件内容错，
而是文件到数据库的传输错：

- `0012` 因编辑器缓存旧版本，反复粘贴才到最终状态；
- `0014` 经 `SUPABASE_DB_URL` 应用时 `begin/commit` 被剥掉，提交的文件从未在任何一个库上完整应用，
  ledger 的 dev 回执与 prod 列都还是 `—`（现标为 `unproven`）。

粘贴 + 命名查询只能证明“人以为贴了哪一份”，不能证明服务端执行的字节。T-023 的 prod 重放是
one-way，必须先把 dev 的传输路线变成可检查的。

## Decision

- **默认路线**：`make migrate FILE=supabase/migrations/NNNN_*.sql ENV=dev|prod`。脚本用本机
  `SUPABASE_DB_URL`，`autocommit=True`，把文件**原始字节**放进一次无参数的 `execute()` 发送；
  **迁移文件本身是事务权威**，脚本绝不编辑、重排或拆分它。文件自带 `begin/commit` 时按原文执行；
  文件没有事务控制时，脚本用**同一连接上的独立 `BEGIN`/`COMMIT` 语句**开事务，文件的原始字节仍是
  一次无参数 `execute()`；`sha256_applied` 只覆盖这段字节，回执记 `wrapped: true` 且两个 hash
  **相等**。绝不把 `begin;`/`commit;` 拼进执行字符串，也绝不按拼接后的文本计算摘要——那正是
  `0014` 的成因而非修复。
- **部分应用**：`autocommit` 下，没有自带事务的文件由脚本用独立 `BEGIN`/`COMMIT` 包裹，文件字节
  仍在一次 `execute()` 中发送；**中途失败时 PostgreSQL 回滚整个字符串**（2026-12-06 dev 实测）。
  只有文件自己在中途 `commit;`、之后才失败，或在 SQL 编辑器回退路线，已提交部分才会留下。回执记
  `rolled_back: true|false|null`（null = 连接丢失）与 `failed_after`（服务端错误对象），脚本不自动
  重试。`0001`–`0004` 仍按序重放是因为 prod 从空库开始，不是因为存在部分提交风险。
- **前置条件**：目标文件必须已在 git 中且与 HEAD 一致（记录 `git_blob_sha` + `git_commit`）；
  `supabase/migrations/` 不得有未提交或未跟踪文件。其他工作区脏文件不阻塞，但回执记录
  `tree_dirty` 与 `dirty_outside_supabase`（`supabase/` 之外的脏路径数）；`supabase/` 内其他
  目录的脏文件由 `tree_dirty` 标出，不阻塞。`ENV=prod` 在 T-023b 完成前一律拒绝；`ENV` 必须与
  `SUPABASE_DB_URL` 指向的项目 ref 相符。
- **回执**：追加式 `supabase/receipts/<env>.jsonl`（脚本写）+ `data-model.md` 台账行（人读摘要）。
  字段：`version`、`name`、`hash`、`git_blob_sha`、`git_commit`、`sha256_file`、`sha256_applied`、
  `wrapped`、`env`、`project_ref`、`applied_at`、`actor`、`route`、`status`、`failed_after`、`drift`。
  `sha256_file` 是 HEAD 中的文件摘要，`sha256_applied` 是实际送进连接的字节摘要；`sha256_applied`
  可为 null，`status` 为 `ok|failed|unproven`，两者不同只允许记 `failed`，不允许记 `ok`。回执永不
  包含 URL 或密码。`0014` 的 `unproven` 补记只进 `data-model.md` 台账；`dev.jsonl` 从第一次脚本
  应用开始，不手工补写。
- **SQL 编辑器**：保留为 Dashboard 不可用时的回退，但必须按同一字段记录；没有
  `sha256_applied` 的“已贴”不再算回执。
- **环境**：T-023a 只做 dev（两向）；T-023b 才做 prod 空库重放与恢复 runbook（owner，one-way）。
  T-023b 之前 prod 不贴任何迁移（DR-0008 不变）。
- **凭据**：不新增秘密；同一把 owner-held postgres 密码按环境登记为 dev `SUPABASE_DB_URL` /
  prod `SUPABASE_PROD_DB_URL`（CR-022）。`ENV=prod` 另要求 `CONFIRM_PROD=<prod-ref>`，没有跨变量回退。
  CI 与前端永不读取；脚本在检测到 CI 环境变量时拒绝运行。该路线是 **T-023b 前的临时路线**，
  不是 CLI 历史的替代品；`supabase/migrations` 是唯一有序历史，不建第二张迁移表。
- **不建第二套迁移表**：脚本不创建 `schema_migrations` 或自己的版本表；版本与顺序仍以
  `supabase/migrations/` 文件名（数字排序，允许 0007 这样的历史空号）为唯一来源。

## Perspective review

单人项目，owner 同时是 Security/Operations 持有人。本条可逆（easy），但把 DB URL 从一次性例外
变成默认应用路径，故仍记录两个视角。

| Perspective | Reviewer | Verdict | Notes / conditions |
|---|---|---|---|
| Security | UGcraftist | agree | 不新增凭据；CI/前端禁止读取；脚本拒绝 CI 环境；回执不含 URL；prod 在 T-023b 前拒绝。 |
| Operations | UGcraftist | agree | 文件是事务权威；`wrapped` 显式记录；坏文件失败即停，不自动重试；T-023b 的真实平台重放仍是终点。 |

## Consequences

- 好：dev 的每次应用都有可复核的字节摘要与提交号；`0012`/`0014` 类传输错在应用时就暴露，
  而不是靠几天后的 probe 猜。
- 好：PGlite 的 `make sql-check` 能从空库重放文件并生成提交版 `supabase/schema-report.txt`，
  `make schema-drift` 再把线上 `pg_catalog` 与报告比对；两者都不需要新凭据。
- 坏：脚本仍不能证明 Supabase 真实的 default privileges、GoTrue/JWT 或 PostgREST 行为；
  这些只能由 T-023b 的真实平台重放和现有 `views-probe`/`write-probe` 证明。
- 坏：PGlite 0.2.17 是 PostgreSQL 16.4（带真实 `pg_trgm` 1.6），目标平台也是 16；`sql-check` 是
  模型，不是平台证明。
- 坏：多了一个 Python 依赖（`psycopg`）和一个 Node/PGlite 工具依赖；都只在本机/CI，不进入浏览器。

## Revisit when

- T-023b 完成：若 `supabase` CLI 的迁移历史能同时保存文件摘要，改用 CLI 并删除自定义回执；
- `SUPABASE_DB_URL` 被轮换或收回：先恢复凭据登记，再跑 `make schema-drift`；
- 迁移文件开始包含无法在单事务执行的操作（如 `create index concurrently`）：必须新开决策记录，
  不得由脚本静默拆分。
