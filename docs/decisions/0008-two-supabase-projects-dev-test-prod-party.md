# DR-0008 dev 是双夹具测试环境，prod 是政党产品数据集；prod 在 T-023 全量重放前不贴迁移

Status: accepted
Date: 2026-12-05
Category: deployment / operations / data
Reversibility: one-way（prod 一旦承载真实政党数据，环境语义和备份责任都随之改变）
Decided by: UGcraftist（2026-12-05 通过选项确认：dev 双夹具、prod 政党、prod 等 T-023）
Related: DR-0005, DR-0006, FR-010, FR-011, NFR-005, NFR-008, T-017, T-019, T-023, CR-017

## Context

需求从一开始就把**测试集**和**产品目标**分开写：测试集是 US/EU 具身智能公司（≤100 组织），
**production target is political parties**（`requirements.md:5`）；FR-010/FR-011 要求同一套 schema
能同时吃下企业样本和政党样本，而政党槽位在测试集里保持为空。

DR-0005 当时写的是“**一个** Supabase 项目”。现实是：dev 项目 `gwjyptxnlhbzzzqbpwbg` 承载测试集，
prod 项目 `uuujfqygazlmtmiyxnkc` 已创建但按计划保持空白到 stage 7。现在要把 prod 提前用作
政党/派系产品库，就必须把“一个项目”改成“两个环境各一个项目”，并回答：谁贴迁移、prod 何时贴、
备份谁负责、anon 策略、以及 dev 还留不留机器人夹具。

同时 DR-0006 的 revisit trigger 已经触发：迁移文件已 **12 份**（>5），且 stage 7 前需要
dev↔prod 的 schema diff。DR-0006 自己要求“出现任一条就新开决策记录”，`plan.md:43` 也预留了
**DR-0008** 给 T-023 的 CLI-tracked 路线。

## Options considered

| Option | Fits because | Does not fit because |
|---|---|---|
| A. 一个项目，导入前清空/换数据 | 零新增项目 | 每次切换都丢回归夹具；政党与机器人同库时树/网/搜索互相污染；备份无法按产品线区分 |
| **B. 两个项目：dev 测试 + prod 政党** | 不新增第三个项目（Free 计划上限 2 个活跃项目）；测试集保留；prod 从第一天就是真实产品数据 | 两套 Auth 用户、两次粘贴、两份备份 |
| C. 再开第三个项目专放政党 | 数据最干净 | 超出 Free 计划 2 个活跃项目；三套迁移/部署/备份，单人维护成本过高 |
| D. 同项目内分 schema | 一个项目 | Auth、RLS、备份、免费层暂停仍然耦合；不满足“分开 profile”的隔离诉求 |

## Decision

1. **只保留两个 Supabase 项目**：dev = **测试环境**，同时放机器人夹具和政党夹具（满足 FR-010/FR-011
   与 T-017 AC 的“同一库渲染两套”）；prod = **真实政党/派系产品数据集**。不新建第三个项目。
2. **prod 在 T-023 完成前保持空白**。T-023 从空库按序重放 `0001…0014`（含 T-017 的 `0014`），
   记录每条迁移的 prod 回执，并做一次 dev↔prod diff；在此之前**不向 prod 粘贴任何迁移或数据**。
   这是对 `plan.md:43`（“starts after T-022 and before any prod migration”）的执行，不是绕过。
3. **迁移路线**：dev 继续按 DR-0006 用 SQL 编辑器逐条粘贴并保存命名查询；T-023 把 dev 与 prod
   一起切到 `supabase` CLI 迁移历史（DR-0006 phase 2），凭据是**项目 owner 本机持有的 DB 密码**，
   只进本机 git-ignored env，不进仓库、不进 CI；`service_role` 仍只用于种子导入与探针。
4. **数据内容与导入**：prod 只收录**官方平台文本/选举记录**（纲领、公告、官方结果），不收录个人投票记录、
   社交发言或私生活；每条立场必须有来源（`stance_sources`，`0014`），否则不得发布。适用 NFR-007
   与 NFR-008。种子导入仍由 `seed/importer.py` + service_role 执行（DR-0006），按环境选择 `.env`；
   R2 的浏览器批量导入另议，届时明确 `importer.py` 只负责种子。
5. **前端**：同一套代码、两个构建产物。prod 构建使用 prod 的 `VITE_SUPABASE_URL/ANON_KEY`；
   本地 `:5173` 继续连 dev。领域词表（kind 标签、关系标签、产品名）不能自动继承机器人语义，
   在政党产品上线前作为独立配置项处理（CR-017 的后续项，不阻塞 T-017 数据任务）。
6. **备份/可用性**：prod 一旦有真实数据，NFR-005 的每日备份、≤1 h 恢复、RPO 24 h 由 T-019 落地并
   演练一次；Free 计划空闲暂停（R-004）的恢复步骤写进同一 runbook。dev 不承担产品备份责任。
7. **anon 策略**：R1 的 dev 与 prod 都关闭 anon 数据访问（站点必须登录）；R2 公开只读是另一次决策，
   不在本条提前打开。
8. **台账**：`data-model.md` 的迁移台账逐行记录 dev 与 prod 回执；prod 未贴时写 `—`，不得用
   “应该一样”代替回执。任何迁移对象与授权都必须能在某个文件里找到（DR-0006 的不变式）。
9. **对既有决策的修订**：DR-0005 的“一个 Supabase 项目”由本条改为“dev 测试 + prod 政党两个项目”；
   DR-0006 的“prod 在发布时按序重放”由 T-023 的 CLI 路线执行，手工粘贴仅保留给 dev。

## Perspective review

| Perspective | Reviewer | Verdict | Notes / conditions |
|---|---|---|---|
| Backend | Claude Code advisor | conditions | E1–E6 全部并入 CR-017；`stance_sources` 按 FR-001 来源溯源处理，不写成政党字段 |
| Frontend | Claude Code advisor | conditions | prod 前需要领域词表配置；A/B 均放 R2 |
| Security | Claude Code advisor | conditions | prod 真实数据后 NFR-005 生效；anon 关闭；DB 密码只在本机 |
| Operations | Claude Code advisor | conditions | T-023 前 prod 不贴；双份台账；备份演练进 T-019 |
| Product | UGcraftist | agree | 2026-12-05 选择：dev 双夹具 / prod 政党 / prod 等 T-023 |

Responses to objections:
- “为什么不直接用一个项目换数据？” → 换数据会丢回归夹具，且政党与机器人同库时树/网/搜索互相污染。
- “为什么不再开第三个项目？” → Free 计划只允许 2 个活跃项目；三套迁移/备份对单人维护不划算。
- “prod 现在就贴不是更快？” → 12 条迁移没有 prod 回执，`pg_trgm` 在 fresh DB 上未验证；先让 T-023 全量重放。

## Consequences

- Good：测试集保留；prod 从第一天就是真实政党数据；不新增第三个项目；anon 默认关闭。
- Bad / accepted trade-offs：两套 Auth 用户（dev 的 editor 不能登 prod）；每条迁移贴两次；prod 的
  备份/恢复和 Free 计划暂停风险从“以后”变成现在；前端仍是机器人词表，政党产品需要领域配置。
- What becomes harder later：prod 一旦有真实数据，schema 实验必须先 dev 验证再贴 prod；不能再
  “先上线再改表”。
- Follow-ups：CR-017（轴、预算、`0014`、A/B 放 R2）、T-017（双夹具 + `0014`）、T-019（prod 备份）、
  T-023（全量重放 + CLI）、BUG-004（`sources.licence`）。

## Revisit when

- prod 组织数超过 NFR-013 的 R1 规模（≤100）或需要 10× 扩展；
- R2 要打开 anon 只读或公开快照；
- Free 计划额度/暂停策略变化，或升级 Pro；
- 领域词表配置完成，机器人词表不再适用于 prod。
