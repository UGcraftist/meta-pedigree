# Security
Audience: engineers, operator · Last updated: 2026-12-06 by UGcraftist (DR-0010 route)
Sources: DR-0002, DR-0003, DR-0008, api.md, rules/security.md

R1 是单编辑器工具，部署在 Supabase + Cloudflare Pages（DR-0005）：无公开写入口、无用户上传。
安全边界由 **RLS + Auth JWT** 承担，而不是自建 API 的中间件；安全设计按"泄露会怎样"排序。

## Trust boundaries

```mermaid
flowchart LR
  B[浏览器] -->|HTTPS + Supabase JWT| P[PostgREST / RPC]
  V[浏览器访客] -->|R1 关闭匿名读| P
  P -->|RLS 判定| DB[(PostgreSQL)]
  B -->|链接文本，不抓取| S[外部来源]
```

- 边界 1：浏览器 ↔ PostgREST。所有授权在数据库里判定（RLS + `SECURITY DEFINER` RPC），
  前端隐藏按钮不构成控制；JWT 由 Supabase Auth 签名。
- 边界 2：PostgREST ↔ DB。应用角色只有 `authenticated`；写路径不开放表级 INSERT/UPDATE，
  只走校验过的 RPC（T-007）。`service_role` 仅本机种子导入与 `make probe` 使用。
  所有 `SECURITY DEFINER` 函数显式 `SET search_path = pg_catalog, public, pg_temp`，
  防止函数内对象解析被 schema 劫持（T-007 起对每个函数生效）。
- 边界 3：API ↔ 外部来源。R1 只存链接文本，**不抓取、不渲染远程 HTML**，故无 SSRF/远程执行面。

## STRIDE（R1）

| 威胁 | 场景 | 评级 | 处置 |
|---|---|---|---|
| Spoofing | 伪造编辑者身份写事实 | 中 | Supabase Auth（邮箱+密码，邀请制）+ JWT 里的 `app_metadata.role` + 审计行（actor_id）；R2 换 SSO（DR 待开） |
| Tampering | 直接改表绕过校验 | 低 | 表级写权限已收回，写只走 RPC；审计 append-only 触发器；迁移脚本评审 |
| Repudiation | 否认改过某条事实 | 中 | 修订链保留旧行 + audit_log |
| Information disclosure | 受限对象（hidden）被公开站索引 | 中 | visibility 在查询层过滤；R2 公开站只导出 public 快照 |
| DoS | 递归树查询拖垮 DB | 低 | 递归 walk 上限 `depth < 20` 是唯一强制边界；`limit=200` 只是 `views-probe` 的取数约定，Web 端 `tree_nodes` 读取目前**没有** `.limit()`；**没有** `statement_timeout=5s`。这些都登记为 R-007，不再声称有数据库或客户端上限 |
| Elevation of privilege | 访客调编辑接口 | 中 | 服务端逐路由校验 role=editor（不依赖前端） |

### Threat control map (TH-01…TH-05)

DR-0005 still cites `TH-01…TH-08`; this repository defines only TH-01…TH-05, and T-018 makes no claim about TH-06…TH-08.

| ID | Threat | Control | Evidence |
|---|---|---|---|
| TH-01 | Spoofing / downgrade | Supabase Auth JWT + `app_metadata.role`; HSTS on the Pages host | `write-probe` (editor vs readonly), HSTS assertions in `test_security_headers.py` |
| TH-02 | Tampering | RLS + RPC-only writes; `audit_log` append-only trigger; migration review | `write-probe` rollback/denial; 0006/0012/0013 migrations |
| TH-03 | Repudiation | `audit_log` rows carry actor id, actor email and `at`; revision chain keeps the old row | `write-probe` audit assertion |
| TH-04 | Information disclosure / injection | CSP, `nosniff`, `DENY`, referrer and permissions policies | `test_security_headers.py` parses the `_headers` block and the CI `headers-dist-check` compares `dist` |
| TH-05 | DoS | bounded recursion `depth < 20` (enforced); `limit=200` is a probe convention only; the Web tree read is unbounded; **no** database `statement_timeout` | `security-probe` proves the auth boundary only; the boundedness/timeout gaps are R-007 |

## Roles

R1 角色是 Supabase Auth 用户元数据：`app_metadata.role = 'editor'`。Anon 角色无任何数据权限
（R1 站点必须登录；R2 才为 published 事实打开 anon 只读）。

| Role | Capabilities | Holder |
|---|---|---|
| anon | 无（R1） | — |
| editor（0012 起 `is_editor()` 同时接受 admin） | 读种子/事实/审计；经 RPC 建、改、提交、发布；该函数也是 0001 RLS 策略的谓词，所以 admin 同样获得 RLS 读写 | UGcraftist |
| authenticated（非 editor） | 只读被 RLS 拦成 0 行；写 RPC 一律 42501 | 测试账号（Supabase Auth，R1 由 UGcraftist 建） |
| admin (Supabase owner) | 邀请用户、设 `app_metadata.role`、跑迁移 | UGcraftist（单一持有人 —— 见风险 R-001） |

gate 检查要求每个管理角色两名具名持有人；R1 只有一人，**记为已知例外**（UGcraftist 2026-11-14 接受）：R2 前补第二持有人
（或明确"单人运维"接受书）。

## Credentials

| Name | Used by | Owner | Stored where |
|---|---|---|---|
| `VITE_SUPABASE_ANON_KEY` | web | UGcraftist | `web/.env.local` / Pages 环境变量；**可公开**，安全靠 RLS |
| `SUPABASE_SERVICE_ROLE_KEY` | 种子导入、`make probe`、`make security-probe`（仅 Auth 用户计数） | UGcraftist | 本机 `.env`；**绝不进前端、CI、仓库**；绕过 RLS 读写暴露表，但**不能 DDL**；PostgREST 不暴露 `auth` schema，但 service key 可调 Auth admin API（T-018 探针只用它列用户数）；控制台可单独 rotate |
| `SUPABASE_EDITOR_EMAIL` / `SUPABASE_EDITOR_PASSWORD` | `make views-probe` / `make write-probe` 的 authenticated 读写 | UGcraftist | 本机 `.env`；账号在 Supabase Auth（`app_metadata.role='editor'`），密码不进仓库 |
| `SUPABASE_READONLY_EMAIL` / `SUPABASE_READONLY_PASSWORD` | `make write-probe` 的非 editor 拒写断言 | UGcraftist | 本机 `.env`；Supabase Auth 另建一个普通 authenticated 账号 |
| `GEMINI_API_KEY`（可选，仅设计稿） | 图像生成 | UGcraftist | 用户本机配置，不进仓库 |
| `SUPABASE_DB_URL`（dev pooler；仅迁移） | `make migrate ENV=dev`（DR-0010）、`make schema-drift ENV=dev` | UGcraftist | 仅本机 git-ignored `.env`；**不进仓库、CI、前端**；postgres 角色能 DDL、读 `auth` schema；吊销 = 重置 dev DB 密码；只用于迁移应用，不用于日常查询 |
| `SUPABASE_PROD_DB_URL`（prod session pooler；仅迁移/探针） | `make migrate ENV=prod CONFIRM_PROD=uuujfqygazlmtmiyxnkc`、`make schema-drift ENV=prod`、`make prod-probe` | UGcraftist | 同一把 owner-held prod postgres 密码的独立本机变量；仅本机 git-ignored `.env`；**不进仓库、CI、前端**；吊销 = 重置 prod DB 密码；只用于 T-023b 重放和只读目录/回滚夹具证明 |
| `SUPABASE_PROD_ANON_KEY` | prod Vite build、`make security-probe ENV=prod` | UGcraftist | `web/.env.prod.local` 与 root `.env`；**可公开**，安全靠 RLS；不进 CI；值不进聊天/仓库 |
| `SUPABASE_PROD_SERVICE_ROLE_KEY` | `make security-probe ENV=prod` 的 Auth 用户计数（只打印数量） | UGcraftist | 仅本机 git-ignored `.env`；**绝不进前端、CI、仓库**；绕过 RLS，但不能改 schema；只用于 T-019b 的 editor 计数 |
| `CLOUDFLARE_API_TOKEN` | `make deploy-preview`（T-019a）、T-019b prod deploy | UGcraftist | 仅本机 git-ignored `.env`；账户级 token，scope = 该账户 **Cloudflare Pages: Edit**；不进仓库、CI、前端；在 Cloudflare Dashboard 轮换/吊销 |
| `CLOUDFLARE_ACCOUNT_ID` | `make deploy-preview`（T-019a）、T-019b prod deploy | UGcraftist | 仅本机 git-ignored `.env`；账户标识，不是秘密，但仍不写死进仓库或前端 |

迁移默认走 `make migrate`（DR-0010）：按 `ENV` 选择本机 `SUPABASE_DB_URL`（dev）或 `SUPABASE_PROD_DB_URL`（prod）、文件原始字节、单次无参数 `execute`，迁移文件自己持有事务；无事务文件由脚本用独立 `BEGIN`/`COMMIT` 包裹。回执写 `supabase/receipts/<env>.jsonl`，只含 `project_ref`/`pooler`，不含 URL 或密码；`rolled_back` 记录失败是否已回滚。脚本拒绝 CI 环境变量、不是 HEAD blob 的目标、CRLF/BOM、项目 ref 不匹配和 transaction-mode pooler；`ENV=prod` 另要求 `CONFIRM_PROD=<prod-ref>`，没有跨变量回退。SQL 编辑器粘贴（DR-0006）保留为 Dashboard 不可用时的回退，但必须记录 `sha256_applied`，否则标 `unproven`。CI 与前端永不读取这些 URL。T-023b 用 `schema-drift --env prod` 做迁移前后的目录证明，`make prod-probe` 只补报告无法承载的真实角色/空数据检查。

**轮换/恢复（T-023b）**：prod 密码在 Supabase → `meta-pedigree-prod` → Settings → Database 重置后，从 Connect 重新复制 **session pooler**（5432；本项目为 `aws-1-us-east-1`）到 `.env` 的 `SUPABASE_PROD_DB_URL`，再跑 `make schema-drift ENV=prod` 和 `make prod-probe` 确认（后者含一个回滚夹具事务，不保留行）；若直连可用，`db.<prod-ref>.supabase.co:5432` 是后备，仍禁止 6543。dev 同理用 `SUPABASE_DB_URL`。轮换只重置密码，不重放迁移；已应用的 `prod.jsonl` 回执不变。

## Rules

- 来源 URL 只允许 `http(s)`，存文本，点击时 `rel="noopener noreferrer"`，不嵌入 iframe。
- 所有输入按 UTF-8 文本转义；前端不用 `dangerouslySetInnerHTML`。
- 依赖锁定 + `npm ci`（lockfile 变更随 PR 提交）进 CI；`npm audit` **故意不进**门禁（已知 vitest 2.1.9 子树的告警，作为后续升级项跟踪）；R1 不引入运行时远程脚本。
- 日志不写 token、不写完整 URL 查询串。`seed/tests/test_log_hygiene.py` 静态检查客户端/探针没有把
  `password`/`access_token`/`apikey` 等插值进 `console.*`；`test_security_probe.py` 用本地 mock 捕获探针输出，
  断言给出的 anon/service key 不出现在 stdout/stderr。这是**客户端与探针**的证据，不是 Supabase 服务端日志的证明
  （服务端日志需要 Management API token，本仓库不持有）。
- `anon` 的表权限已整体收回，故 anon 请求直接 401/403；若未来只靠策略过滤，UPDATE/DELETE 会返回 **200 + 0 行**（不是报错），`make probe` 两种都按拒绝处理，防止把静默无操作误判为放行。RPC 探针同理：**403/42501 或 404 都算拒绝**（没有 EXECUTE 权限时 PostgREST 可能两者之一），且每次拒绝后都要断言相关表行数未变。

## Accepted risks

- R-001 单人持有全部凭据与知识 → 已记入 risks.md，接受直到 R2 扩员。
- 本地 R1 无 TLS（跑在 localhost）→ 不对外暴露；部署时强制 HTTPS（stage 7 检查项）。
- R-007：TH-05 无数据库 `statement_timeout`，且 Web 端 `tree_nodes` 读取无 `.limit()`；当前只靠 `depth < 20`。
  2026-12-06 owner accepted（CR-018 item 1）。
- R-008：单一 `_headers` 同时允许 dev/prod host。**T-019a** 改为 per-environment 模板；**T-019b** 2026-12-06 用部署响应证明 prod `connect-src` 只含 prod host（dev 预览只含 dev host），且 `check-dist-env` 拒绝交叉构建。**R-008 closed for R1**；2026-12-06 owner accepted（CR-018 item 4）。
- R-009（T-019a 预览暴露面）：`https://preview.meta-pedigree.pages.dev` 对任何拿到 URL 的人可达；R1 仍是登录工具，控制是登录门 + RLS + anon 权限已收回，不把“URL 不公开”当控制。记录于 CR-021 的 T-019a（owner 2026-12-06 批准拆分；公开预览暴露面随两向预览一起记录）；未加 Cloudflare Access，R2 公开站前重评。
- R-010（CR-023，Free 计划备份）：Supabase Free **没有自动每日备份**；owner 2026-12-06 选择 B，接受“手动备份”残余。操作者至少每日跑 `make backup-prod`（dockerized `pg_dump` 17，输出到 git-ignored `backups/`，0600）；RPO 24 h 仅在手动运行发生时成立。2026-12-06 的恢复演练从该备份恢复到临时 PostgreSQL 17 容器耗时 1 s（public schema 11 表 / 5 视图 / 0 行）；真实政党数据导入后必须重演。运行步骤在 `README.md` 的 Production 段。

## Auth boundary evidence (T-018)

- **No token → 401:** `seed/security_probe.mjs` sends no `apikey` and no `Authorization` to `tree_nodes` and
  `rpc/facts_for`; both must be 401. It also checks anon-key-without-Bearer and an invalid Bearer, and, **where a
  credential is actually presented**, asserts the response body does not echo it. `make security-probe` is the live run; `test_security_probe.py`
  runs the same script against a local mock inside `make check`.
- **Auth inventory:** with `SUPABASE_SERVICE_ROLE_KEY`, the probe lists users and requires exactly one
  `app_metadata.role='editor'`. It prints counts only, never emails or ids. The provisioning event itself is an owner
  action in the Supabase dashboard and is not auditable from this repository; its actor/date is recorded in
  `changes.md` (CR-024: UGcraftist provisioned the prod editor on 2026-12-06; no invite mail was sent).
- **Audit retention (NFR-006, CR-025):** the owner chose the `audit_log` table, not Supabase
  platform logs. The table is append-only (`audit_log_no_update` trigger and
  `audit_log_append_only()`, `0001_init.sql:282,290`), RLS restricts reads to editors, and there
  is no TTL/purge/truncate job: prod catalog check on 2026-12-06 found 0 rows, the trigger
  enabled, `pg_cron` absent, and no procedure deleting/truncating it. Retention is therefore
  **indefinite (≥1 year)** by non-deletion; a direct platform-superuser action is outside this
  control. This is structural evidence, not a one-year elapsed test. Free platform logs retain
  ~1 day and are **not** claimed as the 1-year control.
- **Positive control:** a refusal-only probe would also pass against a paused project, so T-018 pairs
  `security-probe` with `views-probe`'s authenticated 200. The mock test also runs an allow-everything mode that
  must make the probe exit non-zero.
- **Headers:** see below. The dev server does not emulate Cloudflare, so only `dist/_headers` + the Pages host can
  prove deployed behavior; T-019a owns the preview check, T-019b the prod check.

## Response headers (T-018 / T-019a)

The committed sources are `web/headers/_headers.dev` and `_headers.prod`. Each is stamped `# env: <env>` and
contains **one** Supabase host. Vite builds `web/dist`, then `web/scripts/generate-headers.mjs` copies the selected
template to `web/dist/_headers`; there is no `web/public/_headers`. The local Vite dev server does not emulate
Cloudflare, so this is a deployment control, not a client-side claim.

| Header | Value | Threat |
|---|---|---|
| `Content-Security-Policy` | `default-src 'self'`; scripts self only; styles self + inline (d3); `connect-src` self + **that environment's** Supabase host (HTTPS/WSS); `frame-ancestors 'none'`; `base-uri 'self'`; `form-action 'self'` | TH-04 information disclosure / script injection |
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains` | TH-01 spoofing / downgrade |
| `X-Content-Type-Options` | `nosniff` | TH-04 MIME confusion |
| `X-Frame-Options` | `DENY` | TH-04 clickjacking |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | TH-04 referrer leakage |
| `Permissions-Policy` | camera, microphone, geolocation disabled | TH-04 capability leakage |

CSP deliberately does **not** allow `unsafe-eval`; `style-src 'unsafe-inline'` is retained because `TimelineScreen`
uses inline React styles (the tree/network use SVG attributes). `connect-src` names only the environment's project
(dev `gwjyptxnlhbzzzqbpwbg`, prod `uuujfqygazlmtmiyxnkc`), HTTPS and WSS; there is **no** `*.supabase.co` wildcard.
The dev preview artifact cannot connect to prod and vice versa. `web/scripts/check-dist-env.mjs` asserts the JS
bundle contains the matching ref and not the other one. **R-008 closed 2026-12-06:** the deployed prod response
(`https://meta-pedigree.pages.dev`) carries only the prod host in `connect-src`, and T-019a's preview carries only
the dev host.

Tests: `seed/tests/test_security_headers.py` parses both templates (stamp, path, two-space indentation, duplicate
headers, exact CSP, HSTS lifetime, no cross-env host); `seed/tests/test_deploy_guard.py` proves the preview deploy
refuses `master`. CI runs `make headers-dist-check ENV=dev` after the build; this proves the template reached
`dist`, not the deployed response — T-019a/b prove that with `curl -I`/HEAD at the Pages host.
