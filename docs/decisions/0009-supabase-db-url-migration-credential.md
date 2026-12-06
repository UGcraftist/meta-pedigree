# DR-0009 `SUPABASE_DB_URL` 登记为迁移应用的第二凭据（默认仍是 SQL 编辑器）

Status: accepted（默认路线由 DR-0010 修订；CI/前端不读取不变，本机 apply 脚本可按 DR-0010 读取）
Date: 2026-12-05
Category: operations, security, migration
Reversibility: easy（删掉本机变量并重置 DB 密码即可）
Decided by: UGcraftist（2026-12-05 提供 `SUPABASE_DB_URL` 并授权应用 `0014`）
Related: DR-0006, DR-0008, T-017a, T-023, security.md

## Context

DR-0006 的默认路线是 SQL 编辑器粘贴并保存命名查询，并明确**取消 `DATABASE_URL`**（`0006:23`）。
2026-12-05 应用 `0014` 时 Supabase Dashboard 在本机浏览器未登录；owner 提供 `SUPABASE_DB_URL`
（dev pooler，postgres 角色）并明确授权，`0014` 通过 psycopg 在事务中应用，probes/seed 全绿。

这不是无记录的一次性操作：`SUPABASE_DB_URL` 现在**存在于本机 `.env`**，而它是能 DDL、能读
`auth` schema 的凭据；DR-0006 的 revisit trigger 1/2/3 都已触发（14 份迁移、CI 已存在、T-023 的
dev↔prod diff），`0006:46` 要求新开决策记录并把 `DATABASE_URL` 作为第二个凭据登记。

## Decision

- **登记 `SUPABASE_DB_URL` 为迁移应用的第二凭据**：只在本机 git-ignored `.env`，只由 UGcraftist 持有，
  只用于迁移应用（不用于日常查询、种子导入或探针）。
- **默认路线不变**：能用 SQL 编辑器时仍走 DR-0006（粘贴 + 命名查询）；2026-12-05 的 `0014` 是有记录的
  例外，不构成“以后都可以绕过 SQL 编辑器”的先例。
- **T-023 接管**：prod 重放与 dev/prod 迁移历史用 `supabase` CLI，凭据仍是 owner 本机；脚本/CI/前端
  永远不读 `SUPABASE_DB_URL`。
- **吊销**：重置 Supabase DB 密码即可；不轮换 `service_role`（两者独立）。
- **安全登记**：`security.md` 的 Credentials 表与 `.env.example` 各增加一行；值不写入仓库、日志或对话。

## Consequences

- 好：迁移在 Dashboard 不可用时仍可执行；凭据面被写清，而不是藏在 `.env` 里。
- 坏：多了一个能 DDL/读 `auth` 的凭据；泄露爆炸半径高于 `service_role`。
- 约束：下一次 DDL 先确认路线（SQL 编辑器优先）；T-023 前不得把该变量用于 prod 之外的新用途。

## Revisit when

- T-023 的 CLI 历史落地，或 owner 决定退休该凭据；
- `SUPABASE_DB_URL` 需要进入 CI/自动化（那会触发新的安全评审，不沿用本条）。
