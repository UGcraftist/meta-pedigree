# Risks

| ID | Risk or assumption | Source (US/FR/TH/DR) | Likelihood | Impact | Response | Owner | Status |
|---|---|---|---|---|---|---|---|
| R-001 | 单人持有全部知识与凭据；生病/离开即停摆 | DR-0005, security.md | 中 | 高 | 文档为唯一事实源（本仓库）；R2 前补第二名 admin 持有人 | UGcraftist | open |
| R-002 | 无第二人评审架构与 API 契约，错误成本单人承担 | DR-0005 评审表 | 中 | 中 | R1 后用外部评审补一次；契约先写便于事后审 | UGcraftist | open |
| R-003 | 政党域字段（对华/对美立场）在真实数据里可能需要多目标/多事件粒度，当前 stance 单主体单轴 | DR-0003, Q9 | 低 | 中 | stance 已带 target 与时间；若需事件级，加 fact 行不改表 | UGcraftist | open |
| R-004 | Supabase/Cloudflare 免费层限制（项目空闲暂停、Pages 构建分钟数） | DR-0005 | 中 | 低 | R2 前测一次空闲恢复；构建只在合并时触发 | UGcraftist | open |
| R-005 | RLS 策略一旦写错即泄漏或锁死；无第二人复核 | DR-0005, TH-04 | 中 | 高 | RLS 负例测试纳入 T-008/T-018；R2 公开前外部复核 | UGcraftist | open |
| R-006 | prod 承载真实政党数据后，误贴迁移、误删或免费层暂停会造成产品数据丢失 | DR-0008, NFR-005 | 中 | 高 | T-023b 前不贴 prod；每日备份 + 恢复演练进 T-019b；prod 不做实验性迁移 | UGcraftist | open |
| R-007 | TH-05 的数据库 `statement_timeout` 已由 `0015_role_timeout` 显式设为 5s；Web 端 `tree_nodes` 读取仍没有 `.limit()`，唯一强制边界是递归 `depth < 20`，`limit=200` 只是探针约定 | TH-05 | 低 | 低 | T-018 如实记录；`0015` 经 `make migrate` 于 2026-12-06 应用到 dev（首个脚本回执，`drift=clean`）；客户端 limit 仍在 T-020 评估 | UGcraftist | open (server side done; client limit T-020) |
| R-008 | prod 构建若误配 dev URL，CSP 不会阻止连接；T-019a 已按环境拆模板，但 prod 构建的 bundle 仍可能带 dev URL | CR-018, TH-04 | 低 | 中 | **Closed for R1 2026-12-06:** `check-dist-env.mjs` 断言 bundle 的 ref 与 `_headers` 一致且不含另一环境；生产部署的 `connect-src` 只含 prod host，dev 预览只含 dev host（T-019b 响应检查） | UGcraftist | closed (R1) 2026-12-06 |
| R-009 | `preview.meta-pedigree.pages.dev` 对任何拿到 URL 的人可达；R1 仍按内部预览设计 | DR-0005, CR-021, TH-04 | 中 | 低 | 登录门 + RLS + anon 权限已收回；不把 URL 保密当控制；未加 Cloudflare Access，R2 公开站前重评 | UGcraftist | open (T-019a preview) |
| R-010 | Free 计划无自动每日备份；prod 数据丢失时 RPO 取决于操作者是否手动跑 `make backup-prod` | NFR-005, CR-023 | 中 | 高 | 操作者至少每日跑 `make backup-prod`（dockerized `pg_dump` 17，备份到 git-ignored `backups/`）；restore 演练 2026-12-06 空库 1s；真实数据导入后重演；owner 2026-12-06 接受 B 方案残余 | UGcraftist | accepted residual |
