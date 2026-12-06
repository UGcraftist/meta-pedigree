# Architecture
Audience: engineers · Last updated: 2026-12-06 by UGcraftist
Sources: DR-0005 (Supabase + Cloudflare; supersedes DR-0002/DR-0004 runtime+deploy), DR-0008 (dev test / prod party), DR-0003 (data model), requirements.md (NFR-001…), ux.md

## Shape

**无应用服务器（DR-0005）**：静态 SPA（Cloudflare Pages）直接调 Supabase（PostgREST + Auth + RLS）。

```
浏览器 SPA ──HTTPS──> Cloudflare Pages（静态托管）
     │
     └──HTTPS + JWT──> Supabase: PostgREST ──> PostgreSQL 16
                        Auth（邀请制）
                        RLS（R1 关闭 anon 读；R2 打开 published 只读）
```

R1 无后台任务、无缓存层、无自建进程；业务校验在 SQL 函数/触发器里（`submit_fact` 等 RPC），
展示逻辑（树布局、时间轴刻度、SVG）在客户端。PNG 导出在前端完成，不经过服务器。

## Context

```mermaid
C4Context
  Person(readers, "谱系读者 P1-P3", "查谱系、时间轴、关系网")
  Person(editor, "数据编辑 P4", "录入/核验/发布事实")
  System(mp, "Meta Pedigree", "谱系与来源数据库 + 三视图")
  System_Ext(sources, "外部来源", "书籍、档案、新闻网页")

  Rel(readers, mp, "浏览、筛选、分享链接", "HTTPS")
  Rel(editor, mp, "录入与发布", "HTTPS")
  Rel(editor, sources, "阅读并摘录", "人工")
  Rel(mp, sources, "引用链接（不抓取）", "链接")
```

## Containers

```mermaid
C4Container
  Container(web, "web", "React 19 + Vite + TS on Cloudflare Pages", "三视图、详情、录入台；D3/SVG")
  Container(pgr, "Supabase PostgREST", "托管 API", "读=视图，写=RPC 函数")
  ContainerDb(pg, "PostgreSQL 16 (Supabase)", "单库", "org/person/fact/source + 注册表")
  Container(auth, "Supabase Auth", "托管鉴权", "邮箱+密码，JWT 角色");

  Rel(web, pgr, "JSON over HTTPS + JWT")
  Rel(pgr, pg, "SQL + 递归 CTE")
  Rel(web, auth, "登录/刷新 token", "HTTPS")
```

| Container | 职责 | 关键约束 |
|---|---|---|
| `web/` | S-01…S-10；URL 状态；SVG 导出 PNG；布局与交互逻辑 | NFR-001（首屏 ≤3s）、NFR-004（放大不重叠）、NFR-002（无硬编码颜色） |
| Supabase PostgREST | 读=视图（`tree_nodes`/`tree_edges`/`org_detail`/`person_detail`/…；时间轴由 `tree_nodes`+`tree_edges` 客户端派生，CR-013），写=RPC（`submit_fact`/`upsert_stance`/`merge_source`）+ RLS | NFR-003（≤200ms/事实）；RLS 是唯一防线（DR-0005） |
| PostgreSQL | 唯一事实源；递归 CTE 出树；约束+触发器承担校验 | 迁移只向前（DR-0003） |
| 契约 `api.md` | PostgREST/RPC 面的唯一契约来源（非容器）；OpenAPI 由 PostgREST 运行时生成、不提交（DR-0007） | web 手写类型（T-004） |

## 关键流程

- 树：读走 PostgREST 视图 `tree_nodes`/`tree_edges`（递归 CTE，`relation_type.implied_parent` 决定方向）→ 前端 D3 布局（US-004）。
- 冲突并列：一个 (subject,predicate,object) 多行 → API 分组返回 → S-08 并列显示，可分别引用（US-009）。
- 无来源：fact 无 source 行 → API 返回 `has_source:false` → S-07 画虚线 + `无来源` 标签（FR-001）。
- 发布：RPC `submit_fact` 单事务完成"校验（来源或显式无来源 + 时间精度非空）→ 关旧修订 → 插新修订 → 写 audit_log"（TH-02）。

## NFR 追溯

| NFR | 设计回应 |
|---|---|
| NFR-001 首屏 ≤3s | 单页 + 树一次性取 ≤100 组织；SVG 布局在客户端；无外部字体阻塞 |
| NFR-002 无硬编码颜色 | D1 token 在 `tokens.css`，组件只引用变量 |
| NFR-003 点开事实 ≤200ms | 详情接口单查询带 sources；索引在 data-model.md |
| NFR-004 字放大不重叠 | 字体相对单位 + 树节点最小间距可配；ux.md 验收 |
| 审计 | fact 修订链 + audit_log 行（编辑者、时间、摘要） |

## 仓库布局（DR-0005 取代 DR-0004 的 `api/` + `web/`）

```
supabase/migrations/   纯 SQL 迁移（唯一 schema 来源；数字文件名排序；文件自己持有事务）
supabase/tests/        SQL 冒烟检查（T-004 起：视图与 RPC 的负向用例）
seed/                  Python 种子导入器 + 数据包 seed/data/*.json（service_role → PostgREST）
web/                   React 19 + Vite + TS SPA（Cloudflare Pages 产物）
docs/                  工作流文档（见 docs/structure.yml）
```

`api/`（FastAPI 进程）按 DR-0005 取消，T-002 移除；`make dev` 不再存在，前端用 `npm run dev`。

## 部署（R1）

| 环境 | 前端 | 数据/API | 说明 |
|---|---|---|---|
| 本地 | `npm run dev`（Vite，127.0.0.1:5173） | Supabase 云 **dev** 项目（本机无 Docker，不用 `supabase start`） | `.env.local`：`VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY` |
| 分支预览 | `make deploy-preview` 直接上传到 Pages 项目 `meta-pedigree` 的 `preview` 分支 | 同上，**dev** 项目 | 用 `web/.env.local` 构建 dev 产物；`web/headers/_headers.dev`；生产分支 `master` 被脚本拒绝 |
| 生产 | Cloudflare Pages `meta-pedigree`（Production，分支 `master`） | Supabase **prod** 项目（政党产品数据集） | T-019b 才部署；用 `web/.env.prod.local` 构建；T-023b 已重放 schema（2026-12-06），**数据仍为空**，等政党数据集（DR-0008）；自定义域名待定 |

**Supabase 项目命名与创建时机**

- 组织 `meta-pedigree`，项目名用连字符：`meta-pedigree-dev`、`meta-pedigree-prod`（Supabase 项目名按 slug 处理，下划线不稳妥；仓库名 `meta-pedigree` 保持一致）。
- dev 已于 2026-11-15 创建并接上 T-002，按 DR-0008 是**测试环境**（机器人 + 政党两套夹具）；prod 也已创建（2026-11-15，用户操作），是**真实政党/派系产品数据集**，在 T-023 全量重放前不写入、不部署。
- 区域：创建时选就近；本项目 dev/prod 实际在 `us-east-1`（2026-12-06 核对；prod session pooler `aws-1-us-east-1`），创建后不可改，只能迁移。
- 免费层每组织 2 个项目、无活跃自动暂停——dev 暂停可恢复，不影响数据。
- 密钥只存本地 `.env`/`.env.local`/`.env.prod.local`（gitignore）；`VITE_*` 在构建时内联，所以不用 Pages 控制台环境变量选择 Supabase。`CLOUDFLARE_API_TOKEN`/`ACCOUNT_ID` 也在本地 `.env`。仓库里只有 `.env.example` 占位。

**迁移应用与凭据（DR-0006）**

| 环境 | 迁移如何应用 | 人读记录 |
|---|---|---|
| dev | `make migrate FILE=... ENV=dev`（DR-0010；文件原始字节 + 回执）；Dashboard 不可用时回退 SQL 编辑器 | `supabase/receipts/dev.jsonl` + 命名查询（回退时） |
| prod | T-023b 从空库按序重放 `0001…0015`（真实平台；之前不写入） | `supabase/receipts/prod.jsonl` + CLI 历史 |

凭据：`VITE_SUPABASE_ANON_KEY`（公开；RLS 兜底）、`SUPABASE_SERVICE_ROLE_KEY`（仅本机种子导入与 `make probe`），以及 owner-held 的 dev `SUPABASE_DB_URL` / prod `SUPABASE_PROD_DB_URL`（仅本机 git-ignored env，用于 `make migrate`、`schema-drift` 与 T-023b 重放）。
R1 迁移默认走本机脚本（DR-0010），SQL 编辑器只是回退；CI/前端永不读取这些 DB URL。T-023b 已重放 prod schema（2026-12-06；14 个 `ok` 回执，`schema-drift` clean），数据仍为空。`make probe` 用 REST 证明 anon 被拒、service_role 可写。
