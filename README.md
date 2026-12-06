# Meta Pedigree

谱系图工具：组织、人物、关系、时间与来源（见 [docs/STATE.md](docs/STATE.md)）。

## Run

数据在 **Supabase**（PostgreSQL + PostgREST + Auth），前端是静态 SPA；没有本地后端进程。

```bash
cp .env.example .env          # 填 SUPABASE_URL + service role key（种子导入/RLS 探针）
cp web/.env.local.example web/.env.local   # 或手写 VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY
make setup                    # 建 .venv + `npm --prefix web ci`（Node 版本见 web/.nvmrc）
cd web && npm run dev         # http://127.0.0.1:5173
```

## Schema and seed

```bash
make migrate FILE=supabase/migrations/0015_role_timeout.sql ENV=dev   # 文件原始字节 + 回执（DR-0010）
make migrate FILE=... ENV=prod CONFIRM_PROD=uuujfqygazlmtmiyxnkc        # prod 重放（需 SUPABASE_PROD_DB_URL）
make sql-check                         # PGlite 空库重放 + schema-report 差异（无凭据）
make schema-report                     # 重放后重写 supabase/schema-report.txt
make schema-drift ENV=dev              # live dev 目录对比报告 + 真实服务器回滚探针
make schema-drift ENV=prod             # 只读目录对比（T-023b 迁移前后）
make prod-probe                        # T-023b：回执/空数据/真实角色/回滚搜索检查
make seed-dry                         # 校验 seed/data/*.json，不连数据库
make seed                             # 经 PostgREST 导入（service_role，可重复执行）
make probe                            # 证明 RLS：anon 被拒、service_role 可写
```

## Test

```bash
make test      # 只跑 seed 校验器 pytest（不需要数据库）
make check     # 干净 checkout 的质量门禁，无凭据：structure + pytest + eslint + tsc + vitest + sql-check
make security-probe   # T-018：无 token 请求必须 401；需要 SUPABASE_URL + SUPABASE_ANON_KEY（service 可选）
make headers-dist-check ENV=dev   # 构建后：dist/_headers 必须与 web/headers/_headers.dev 逐字节一致
```

从零开始：`make setup && make check`。`make sql-check` 不需要数据库或凭据，已进入 `check`；`make schema-drift` 需要本机 `.env` 的 `SUPABASE_DB_URL`（`ENV=dev`）或 `SUPABASE_PROD_DB_URL`（`ENV=prod`），故意不在 `check` 里；dev 额外测量真实服务器的回滚语义，prod 只做只读目录对比。TH 探针（`make probe` / `views-probe` / `write-probe` / `security-probe`）同样需要 Supabase 凭据；`test_security_probe.py` 用本地 mock 在 `check` 内覆盖同一请求形状。

`make migrate` 只接受 HEAD 中、与工作区一致、无 CRLF/BOM 的 `supabase/migrations/NNNN_name.sql`。dev 用 `SUPABASE_DB_URL`；prod 用 `SUPABASE_PROD_DB_URL` 且必须同时给 `CONFIRM_PROD=<prod-ref>`，没有跨变量回退。`supabase/receipts/<env>.jsonl` 只由脚本追加，`0014` 的历史 `unproven` 只在 `data-model.md` 台账里，不手工补机器回执。prod 重放的停止规则：任何非 `ok` 回执立即停止，不改迁移文件；修复必须是新编号迁移，先在 dev 应用并重生成报告。

## CI

`.github/workflows/ci.yml` 在 push / PR 到 `master` 时跑 job `check`：`make setup && make check`，然后
`npm --prefix web run build`，然后 `make headers-dist-check ENV=dev`。它不使用任何 `secrets.*`、不部署；TH 探针、
`format:check`（T-008 遗留）、`npm audit`（已知 vitest 2.1.9 告警）和 OpenAPI drift 检查都**故意不在** CI 里。
`make check` 内的 `test_security_probe.py` 用本地 mock 跑 tokenless 401，不需要凭据。

CI 最终取决于仓库设置：`master` 分支保护必须把名为 `check` 的 job 设为 **required status check**（仓库管理员手工开启；
开启前 T-022 不算完成，见 `changes.md`）。干净 checkout 上 `make setup && make check` 能通过，`web/.env.test`
只放非敏感占位。

## Deploy

**Preview (T-019a, dev-backed):**

```bash
make deploy-preview
```

It builds with `web/.env.local` (dev), copies `web/headers/_headers.dev` to `web/dist/_headers`,
asserts the bundle contains the dev Supabase ref and not the prod ref, deploys only branch `preview`
to Pages project `meta-pedigree` with pinned `wrangler@4.171.0`, and verifies the six deployed
headers at `https://preview.meta-pedigree.pages.dev`. The production branch `master` is refused;
`https://meta-pedigree.pages.dev` stays untouched until T-019b.

Header source of truth: `web/headers/_headers.dev` / `_headers.prod`. After a build, check the
artifact with `make headers-dist-check ENV=dev|prod` (requires `ENV`). The preview URL is public;
R1 is protected by the login gate, RLS and revoked anon grants, not by obscurity (R-009).

**Production (T-019b, after T-023b; owner-approved one-way):** create the git-ignored
`web/.env.prod.local` with both `VITE_SUPABASE_URL=https://uuujfqygazlmtmiyxnkc.supabase.co` and
`VITE_SUPABASE_ANON_KEY` from the prod project, then run:

```bash
make deploy-prod
make security-probe ENV=prod   # needs SUPABASE_PROD_URL / _ANON_KEY / _SERVICE_ROLE_KEY
```

`deploy-prod` builds with `build:prod`, requires the prod-only headers and a bundle containing only
the prod ref, deploys branch `master`, and verifies the six headers plus `connect-src` at
`https://meta-pedigree.pages.dev`. The task PR is the one-way approval record; do not run this before
T-023b and the owner approval.

**Manual prod backup (Free plan, CR-023 / R-010).** Free has no automatic daily backups. While prod
holds data, run this at least once a day from the repo root:

```bash
make backup-prod
# → backups/meta-pedigree-prod-<UTC>.dump  (git-ignored, 0600)
```

It uses a pinned `postgres:17` container and `SUPABASE_PROD_DB_URL` from the local `.env`; no URL
or password is printed. The backup is a custom-format `pg_dump`, not an automatic service.

Restore rehearsal (scratch PostgreSQL 17; use `--schema=public` and never point this at prod):

```bash
docker run -d --rm --name mp-restore -e POSTGRES_PASSWORD=probe -e POSTGRES_DB=restore postgres:17
# create roles anon/authenticated/service_role + schemas auth/extensions, then:
docker run --rm --network container:mp-restore -i -e PGPASSWORD=probe postgres:17 \
  pg_restore --host 127.0.0.1 --username postgres --dbname restore \
  --no-owner --no-privileges --schema=public < backups/meta-pedigree-prod-<UTC>.dump
```

2026-12-06 rehearsal: **1 s**, 11 public tables / 5 views / 0 rows. Repeat it after party data is
loaded. RPO is 24 h only if the manual run happens; that residual is recorded in `security.md` and
`risks.md` R-010.

**Free-tier idle-pause recovery (R-004).** If the project is paused, open the Supabase dashboard,
resume `meta-pedigree-prod`, then verify `make schema-drift ENV=prod` and `make prod-probe`; the
project ref and `.env` URLs do not change. A paused project makes the site unavailable but does not
delete the schema; restore from the latest manual backup only if data is actually lost. Run a fresh
`make backup-prod` after recovery.
