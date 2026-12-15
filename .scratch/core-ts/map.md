<!-- DSH-FORMAT: md-v1 -->
<!-- DSH-TITLE: 金蝶内核 TypeScript 重写（Kingdee-knowledge-core-ts） -->
<!-- DSH-STATUS: closed -->
<!-- DSH-LABELS: wayfinder:map -->
<!-- DSH-IDEMPOTENCY-KEY: deck-3dbc118d-5986512 -->
<!-- DSH-CREATED: 2026-11-29T12:01:35.973Z -->

## Destination

在新仓 **Kingdee-knowledge-core-ts**（core 层，与 Python 主线 `kingdee-knowledge-core` 并列，不 fork）里，用 TypeScript 重写并优化金蝶云社区检索内核：保留 `search`/`read` 的对外行为语义（清单→挑选→全读、产品线编号默认 93、100 字硬闸、上游假 200 与错误分类、链接政策与 `truncated` 语义），但不要求逐字等价；以可信的行为验证为完成判据。DSH bundle / WorkBuddy MCP 适配层不在本图目的地内（见 Out of scope）。

## Notes

**域**：金蝶云社区检索内核（core 层）。Python 主线在 `/run/media/drivpe/数据/01_Work/03_Develop/kingdee-knowledge-core/`（91 提交，origin https://github.com/Drivpe/kingdee-knowledge-core，当前 10 个源文件未提交改动）。**kit 应用层 `kingdee-knowledge-kit` 本次不动**（用户原话 2026-11-29）。

**用户已拍板（2026-11-29，经官方问询通道）**：
1. 内核全量重写为 TypeScript（选 B）——推翻 Python 主线地图 00 的约束 1/2/7 与 Destination；旧图 00 原样存档作对照。
2. 新 core 仓完全新建、不 fork、不在主线开分支；**仓库正式名 Kingdee-knowledge-core-ts**（2026-11-29 20:05 用户更正；`core-ts` 仅作本图 effort 目录名）。
3. WorkBuddy 插件组件是 Skills/Agents/Hooks/MCP/LSP，不是 DSH Cordis bundle；两套宿主间可移植单元是 MCP。
4. MCP 上下文成本：Anthropic 官方 1%-5% 阈值警戒针对几十个 server/几百工具；本内核仅 2 工具，成本可忽略；真正占上下文的是 read 全文，票 03 已定 16000 字符上限沿用。

**重写工作量实测（research/03 第 9 节）**：src 3197 行 + tests 1985 行 ≈ 5200 行；行为基线实为 84,803 B / 41 场景（见票 01 结论）。核心五模块 `_net`/`_upstream`/`_manifest`/`_detail`/`_links` ≈ 1567 行（坑全在这里）；CLI 261 行是薄 adapter，可省。基线归零是最大隐形成本。

**每个会话开工前读**：内核仓 `docs/adr/0013-单入口检索链路.md`、`0016-检索词生成权移交调用层.md`、`docs/contract.json`/`contract-rationale.md`；本仓 `.scratch/kingdee-dsh-plugin/research/03-安装与首次配置事实核查.md` 第 8-11 节；旧图 `.scratch/kingdee-dsh-plugin/map.md`（确认哪些决策可继承）。

**继承判据**：旧图已验证的决策（产品线编号表、区分度拆词、16000 字符截断、缓存边界、失败不降级）在 TS 核中保持语义等价；实现载体从 Python 子进程改为 TS 函数。可继承的是**契约与不变量**，不是 Python 代码。

## 已澄清（2026-12-01）

- 地图范围：**只到 TS 核心**（Destination 如上）；DSH bundle + WorkBuddy MCP 两适配层按 Out of scope 另图，用户已确认。
- effort 目录名：受本地后端约束沿用 `.scratch/core-ts/`；仓库正式名是 **Kingdee-knowledge-core-ts**（本图标题已用全称）。

## Decisions so far

- [确定 core-ts 的行为契约等价判据](issues/02-确定-core-ts-的行为契约等价判据.md)：不必逐字等价，按优化方向重构；保留对外行为语义，允许借重写改善已知小瑕疵；基线/回归形式细节下放实现侧；新仓自带 contract.json 副本作单一真源（标注来源与同步日期），旧仓仅作历史对照。
- [清点 Python 内核行为契约与可迁移基线](issues/01-清点-python-内核行为契约与可迁移基线.md)：须守住 contract.json 四份键集、默认 93、100 字硬闸与 limits，及原样发词、保序、零算法排序、链接单一闸门、truncated 两值枚举；_net 假 200 + OSError 五态 + IncompleteRead 单列、_manifest 保序与政策唯一闸门、_detail 回答条数截断、_links 链接归属；cli.py 是可省的薄壳。事实纠偏：离线回归实跑 51 条（51/0，67 是废止数）、基线 84,803 B / 41 场景。证据见 [research/01-行为契约与基线清点.md](research/01-行为契约与基线清点.md)。
- [确定行为基线与回归的迁移路径](issues/04-确定行为基线与回归的迁移路径.md)：旧基线 84,803 B / 41 场景 JSON 复制进新仓作参考夹具留档，**不作硬判据**；TS 核按优化方向实现。验证判据 A（核心语义有测试、数量不追旧 51 条、mock 上游）——2026-12-01 用户经官方通道明确确认。
- [确定 core-ts 的工程骨架与模块边界](issues/03-确定-core-ts-的工程骨架与模块边界.md)：pnpm + ESM + TypeScript、零运行时依赖、Node 内置 test runner；模块按 net/upstream/manifest/detail/links + contract + 薄 public 切分，CLI 不搬；core 只导出函数式 `search(keywords, product)` / `read(id, kind)` 的规范 JSON，不绑定宿主，DSH/MCP 作薄适配层另图。三项决策 2026-12-01 用户经官方通道逐条确认。

## Not yet specified

- 无——四张票已把 TS 核心的路线走清：契约与不变量（票 01）、等价判据（票 02）、工程骨架（票 03）、基线/验证路径（票 04）均已定。剩下的都是执行，不再是本图要决定的事。
- DSH bundle / WorkBuddy MCP 两个适配层：若纳入本图，须先确定各自工具注册形态与 shared core 的边界。

## Out of scope

- **kit 应用层**（`kingdee-knowledge-kit` 插件及其 DSH 适配）— 用户明确不动。
- **Python 主线 core 仓的改写 / fork / 分支** — 新仓并列，旧仓保留作对照存档。
- DSH bundle 与 WorkBuddy MCP 适配层 — 默认另图；仅在你选择扩大本图范围时纳入。
- Web UI、设置面板、对话内卡片 — 本轮只要核心行为契约。
- 插件自动建 venv / 自动装内核 — 已随 Python 子进程方案一并作废。

## 进度

## 2026-12-15 外部变更（来自另一张图票 04，待本图处置）

`.scratch/kingdee-dsh-plugin/issues/04-确定插件安装与首次配置流程.md` 于 2026-12-15 经用户拍板：**TS 核心与 DSH 适配层单包合一，放本仓 `kingdee-knowledge-kit`，废掉另建 Kingdee-knowledge-core-ts 独立仓**（本机从未创建过该仓）。本图四张票已关闭，但其 Destination 与 Out of scope 的「另建新仓 / kit 本次不动」与上述决定相悖；本图**待重画或关闭**，决策由用户另行确认。

## 2026-12-15 完成核对（未收尾）

- 子票 4/4 已关闭（01 清点契约与基线、02 等价判据、03 工程骨架与模块边界、04 基线与回归迁移路径），逐张读过票面：结论均有效，仍作 TS 核心的契约与结构依据。
- 未决事项：本图 Destination 与 Out of scope 写的「另建 Kingdee-knowledge-core-ts 独立仓、kit 本次不动」已被 2026-12-15 另一张图《金蝶社区检索 DSH 插件》票 04 的决定取代（TS 核心与 DSH 适配层单包合一，放本仓 `kingdee-knowledge-kit`）。本图自身也在等处置。
- 核对结论：当时**不通过**（尚有未决事项：本图如何处置）。2026-12-15 用户拍板：关闭本图（结论并入单包图），见下。

## 探索结论

**本图于 2026-12-15 关闭，不生成规格、不拆实施票。** 理由：本图 Destination 的「另建独立仓 Kingdee-knowledge-core-ts（与 Python 主线并列，kit 不动）」已被另一张图《金蝶社区检索 DSH 插件》的「确定插件安装与首次配置流程」于 2026-12-15 拍板取代——TS 核心与 DSH 适配层单包合一，放本仓 `kingdee-knowledge-kit`，不另建新仓。该决定见 [确定插件安装与首次配置流程](../kingdee-dsh-plugin/issues/04-确定插件安装与首次配置流程.md)。

四张决策票的结论仍然有效，转为本仓 TS 核心实现的契约与结构依据（细节只在各票里）：

- [清点 Python 内核行为契约与可迁移基线](issues/01-清点-python-内核行为契约与可迁移基线.md)：要守住的契约、不变量与事实纠偏。
- [确定 core-ts 的行为契约等价判据](issues/02-确定-core-ts-的行为契约等价判据.md)：不逐字等价、按优化方向重构；契约单一真源随手放入本包。
- [确定 core-ts 的工程骨架与模块边界](issues/03-确定-core-ts-的工程骨架与模块边界.md)：pnpm + ESM + TS、零运行时依赖、五模块 + 薄入口、函数式 `search`/`read`。
- [确定行为基线与回归的迁移路径](issues/04-确定行为基线与回归的迁移路径.md)：旧基线留档不作硬判据；核心语义测试 + mock 上游。

后续施工由《金蝶社区检索 DSH 插件》地图经 `/to-spec` 接手，本图不再承载新的决策或实施票。

## 总结评论（2026-12-15）

结论与依据：四张决策票全部关闭且结论有效，但本图 Destination 的「另建 Kingdee-knowledge-core-ts 独立仓、kit 本次不动」已被《金蝶社区检索 DSH 插件》的《确定插件安装与首次配置流程》于 2026-12-15 拍板取代——TS 核心与 DSH 适配层单包合一，放本仓 `kingdee-knowledge-kit`。用户拍板：按 wayfinder「不需要接着做」路径关闭本图，结论与依据写入正文「## 探索结论」，不生成规格、不拆实施票。交接：后续施工由《金蝶社区检索 DSH 插件》图走 `/to-spec` → `/to-tickets` → `/implement`，本图到此结束。

## /to-spec

- 待生成（不在本图；由《金蝶社区检索 DSH 插件》单包图生成）。本图不交接 `/to-spec`。
