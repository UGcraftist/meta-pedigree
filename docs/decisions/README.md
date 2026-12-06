# Decisions

One record per decision, in `0001-<title>.md` and cited as `DR-0001`. Records are never edited after acceptance, only superseded by a new record.

| Record | Title | Category | Status | Reversibility | Reviews | Superseded by |
|---|---|---|---|---|---|---|
| [DR-0001](0001-wireframes-in-ux-instead-of-figma.md) | Screens specified in ux.md until a Figma file exists | design process | accepted | easy | product owner | — |
| [DR-0002](0002-stack-and-system-shape.md) | 模块化单体 + React SPA + PostgreSQL | stack / system-shape | superseded (runtime/layout) | one-way | BE ✓ FE ✓ SEC ✓ OPS ✓ | DR-0004 → DR-0005 → DR-0007 |
| [DR-0003](0003-data-model-time-extensibility.md) | 事实表 + 注册表扩展 + 五档时间精度 | data model | accepted | one-way | BE ✓ SEC ✓ | — |
| [DR-0004](0004-python-fastapi-backend.md) | 后端运行时：Python 3.12 + FastAPI（`api/` + `web/`） | backend-runtime / code-organization | superseded (runtime) | one-way | BE ✓ SEC ✓ OPS ✓ | DR-0005 |
| [DR-0005](0005-supabase-cloudflare-platform.md) | 数据与 API 走 Supabase，前端部署走 Cloudflare Pages；R1 不设应用服务器 | platform / data / deployment | accepted | hard | BE ✓ SEC ✓ OPS ✓ | — |
| [DR-0006](0006-migrations-via-sql-editor-service-role-only.md) | 迁移用 SQL 编辑器逐个应用；唯一特权密钥是 service_role | operations / security / migration | accepted | easy | BE ✓ SEC ✓ OPS ✓ | — |
| [DR-0007](0007-retire-committed-openapi.md) | 退役提交的 OpenAPI；契约唯一来源是 `api.md` | api / design-process | accepted | easy | BE ✓ SEC ✓ | — |
| [DR-0008](0008-two-supabase-projects-dev-test-prod-party.md) | dev 双夹具测试 / prod 政党产品；prod 在 T-023 前不贴迁移 | deployment / operations / data | accepted | one-way | BE ✓ FE ✓ SEC ✓ OPS ✓ Product ✓ | — |
| [DR-0009](0009-supabase-db-url-migration-credential.md) | 登记 `SUPABASE_DB_URL` 为迁移第二凭据；默认仍 SQL 编辑器 | operations / security / migration | accepted | easy | SEC ✓ OPS ✓ | — |
| [DR-0010](0010-migrations-exact-bytes-script.md) | 迁移默认按文件精确字节脚本应用；SQL 编辑器回退 | operations / security / migration | accepted | easy | SEC ✓ OPS ✓ | — |
