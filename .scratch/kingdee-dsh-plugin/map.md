<!-- DSH-FORMAT: md-v1 -->
<!-- DSH-TITLE: 金蝶社区检索 DSH 插件 -->
<!-- DSH-STATUS: closed -->
<!-- DSH-LABELS: wayfinder:map -->
<!-- DSH-IDEMPOTENCY-KEY: deck-1061003e-5984723 -->
<!-- DSH-CREATED: 2026-11-23T06:57:23.316Z -->

## Destination

一个装在 `kingdee-knowledge-kit/` 的 **单包** DSH 插件（TS 核心 + DSH 适配层同一个 package）：把金蝶云社区检索的 `search` / `read` 暴露成 agent 工具，随包注册一份 skill，并在 Plugins 页的 bundle 页提供自带配置表单（5 项可调参数）。用户在日常对话里问到金蝶问题时，agent 主动检索金蝶云社区，结合检索结果回答，每条结论能点回原文。（2026-12-15 更新：内核已定全量重写为 TypeScript 并入本仓单包，见 Decisions so far 票 04。）

## Notes

**域**：金蝶云社区检索。TS 核心与 DSH 适配层同包住在本仓（2026-12-15 拍板：废掉另建 `Kingdee-knowledge-core-ts` 独立仓）。旧 Python 内核仓 `/run/media/drivpe/数据/01_Work/03_Develop/kingdee-knowledge-core/` 仅作行为对照与契约来源，**不再作为运行时依赖**。

**每个会话开工前应读**：`/dsh-doc` 的 `references/host-plugin.md`、`references/practices.md`、`references/configuration.md`；本仓 `.scratch/kingdee-dsh-plugin/research/04-ts核心时代的安装与配置事实.md`（TS 时代安装/打包/配置/失败面一手事实）；内核仓 `docs/adr/0013-单入口检索链路.md`、`0016-检索词生成权移交调用层.md`（拆词判据的证据在这两份）；`.scratch/core-ts/` 各票（TS 核心已定：函数式 `search(keywords, product)` / `read(id, kind)` 返回规范 JSON、pnpm + ESM + TS、零运行时依赖、Node 内置 test runner）。

**已对齐的全局约束**（建图前的 grilling 轮产物，未走票；票 04 已按 TS 时代改写第 1、2 条）：

1. **内核已改为全量重写 TypeScript，并入本仓单包**（2026-11-29 用户拍板 B，2026-12-15 用户确认单包合一放本仓）。旧的「内核保持 Python 不改写 TS」已作废；Python 仓只作行为基线对照。
2. **没有子进程、没有 `kernelCommand` 命令模板**；core 是进程内 TS 函数，DSH 适配层直接 import。开发期先 `pnpm install && pnpm build`，再用 `plugin_manager install_bundle` 传本包绝对路径（link 安装，不跑构建脚本）；正式分发后续按 npm/tarball 预构建产物定。
3. **主动性 = 两个工具 + 一份 skill**。不用 pre-step 注入、不用每轮静默检索。
4. **工具面 `kingdee_search` / `kingdee_read`**，忠实映射内核三步解耦（清单 → 挑选 → 全读），挑选权留模型。
5. **`kingdee_read` 单篇 + 截断标记 + 原文链接**。**question** 类型带全部回答与追问链，必须设边界。
6. **产品线默认 93（星空旗舰版）**，模型按对话推断覆盖，可在前台配置改默认值。（别名识别与收录边界见 Decisions so far 中票 01 的结论。）
7. **失败就报错，不静默降级**。不退网页搜索、不自动重试掩盖。安装/激活失败交给 DSH 原生失败面（`plugin_manager` 的 error/nextStep、Plugins 页错误码与构建脚本审批），插件不另做启动 probe；README/meta.description 写清前提。
8. **进程内短 TTL 缓存**，键为 (keywords, product)。
9. **skill 由插件 `ctx.skills.registerProvider()` 注册**，走 global 层。**前提**：目标 preset 必须挂了 `@deepseek-ai/dsh-tool-skill`；`minimal`、`chat` 没挂，在那里不可见（research/04 第 5 节）。
10. **拆词判据 = 区分度，宁可少而准**。见下。

**前台配置（票 04 定）**：插件自带表单注册在 `plugins.bundle.config` 槽位，显示在 Plugins 页 bundle 页；5 项可改（默认产品线 93 / 缓存 TTL 120s / 缓存最大条数 256 / 单请求超时 20s / read 截断上限 16000 字符），全部 `.volatile()` 原地生效；写回走 `ctx.configEditor.edit()`。

**验收方式（票 05 定）**：**不做验收方案**——不建用例库、不写检查脚本、不做回归。core 契约里确定性部分由自动测试兜底（core-ts 票 04 判据 A：核心语义有测试、mock 上游、数量不追旧 51 条）；四条标准里依赖模型行为的部分（主动调工具、拆词、回答带链接、召回不足明说）不专门验收；不专门留档，要看时在界面看（DSH 自动把工具调用参数/结果/最终回答存在本机会话日志，Trajectory 页或菜单导出 Markdown 可回看）。

**WorkBuddy**：本包只管 DSH；Cordis bundle 不能被 WorkBuddy 直接使用，将来另做 MCP server 或 skill 分发，另图处理（2026-12-15 用户拍板）。

**拆词判据的证据**（内核实测负结果，不要重新发明）：把拉丁缩写 `BOM` 前置到第 1 路，金标从第 2 掉到第 12；把泛词拆成各自一路，金标掉出前 30；`[2510, 原句]` 第 1 而 `[原句, 2510]` 第 4–5。单用泛词（`应用`/`状态`/`网关`）是 OR 语义，上游 total 4285，前 15 名全是语义无关文档。**结论：词的区分度决定成败，词序基本不决定。**

**已验证的 DSH 事实**（避免重新踩）：

- patch 的 id 查找表只递归 `group: true` 且 `config` 是数组的行（`cordis-plugin-include/src/patch.ts`）；preset 行的插件在 `config.plugins`，**够不着**。想改 preset 内的 `skill-filesystem` 只能整块覆写 preset，不可接受。
- `skill-filesystem` 在组合配置里有 4 份：1 份 host 层（`disabled: true`）+ `preset-standard` / `preset-ptc` / `preset-cordis` 各 1 份。`preset-minimal` 没有。
- 没有 `ctx.bash`；子进程走 `ctx.subprocess.spawn`，且**不沙箱化**。（仅 TS 前旧事实，已无内核子进程可走。）
- 工具注册：`ctx.tools.register(defineTool({ name, description, parameters, output:{schema, render}, execute }))`，`execute` 返回规范化 JSON 值（不是字符串），失败靠 `throw`。
- 可对照抄的官方范例：`dsh-skill-badge/src/index.ts`（provider 注册），`dsh-skill-office/src/index.ts`。

**要修口的既有不一致**（属内核仓，不在本仓改）：内核 `pyproject.toml` 的发行名是 `kingdee-knowledge-kit`，与本仓插件包名冲突，已定内核改回 `kingdee-knowledge-core`；其 README 的 `pipx install kingdee-knowledge-kit` 在 PyPI 上 404，改名后要同步。**该条属 Python 时代遗留，TS 单包落地后随 Python 仓归档，不再阻塞本仓。**

## 任务清单

<!-- 本地 Markdown 后端的子票索引；共 5 张，均归属本地图。 -->

- [x] [确定产品线专属术语是否进入 skill](issues/01-确定产品线专属术语是否进入-skill.md)（research；已认领并关闭；无阻塞）
- [x] [确定进程内缓存的边界](issues/02-确定进程内缓存的边界.md)（grilling；已认领并关闭；无阻塞）
- [x] [确定 kingdee_read 的截断阈值与方式](issues/03-确定-kingdee-read-的截断阈值与方式.md)（grilling；已认领并关闭；无阻塞）
- [x] [确定插件安装与首次配置流程](issues/04-确定插件安装与首次配置流程.md)（grilling；已认领并关闭；无阻塞；2026-12-15 按 TS 时代重定位后关闭）
- [x] [确定四项验收标准的观察与记录方式](issues/05-确定四项验收标准的观察与记录方式.md)（grilling；已认领并关闭；无阻塞；2026-12-15 拍板不做验收方案）

## Decisions so far

<!-- the index: one line per closed ticket, enough to judge relevance, then zoom the link for the detail the ticket holds -->

- [确定产品线专属术语是否进入 skill](issues/01-确定产品线专属术语是否进入-skill.md)：只把「产品线编号 + 已证实口语别名识别」的最小表放进 skill（93 星空旗舰版/87 苍穹/1 星空企业版标准版/2 二开问答专区/0 不过滤，每条带来源行号与验证日期），业务术语翻译表未证实不收录；检索词仍按调用层拆词规范生成、内核零加工。完整证据见 [research/01-产品线术语与skill.md](research/01-产品线术语与skill.md)。
- [确定进程内缓存的边界](issues/02-确定进程内缓存的边界.md)：缓存放插件 Host 进程，键 (keywords, product)，内核缓存保持默认关；TTL 120s 单调计时；失败绝不缓存、原样抛出；同键并发单飞合并，等待者共享结果或错误。容量/超时等实现细节留给实现票。
- [确定 kingdee_read 的截断阈值与方式](issues/03-确定-kingdee-read-的截断阈值与方式.md)：阈值 16000 字符；按结构整块丢尾部的最小安全网（平时原样透传，超限才裁）；question 帖保留问题+已采纳答案、按回答/discussion 整块丢弃不切碎追问链，knowledge/article 按段落边界收尾；内核 url/truncated/answersTaken/answersTotal 原样透传，新增 charTruncated/retainedAnswers/droppedDiscussionCount。证据与现场体量见 [research/02-kingdee-read-截断阈值事实.md](research/02-kingdee-read-截断阈值事实.md)。
- [确定插件安装与首次配置流程](issues/04-确定插件安装与首次配置流程.md)：2026-12-15 按 TS 时代重定位——单包合一（TS 核心 + DSH 适配层）放本仓，废掉独立 Kingdee-knowledge-core-ts 仓；无命令模板，开发期先 `pnpm build` 再 `plugin_manager install_bundle` 传本包绝对路径（link），正式分发后续 npm/tarball；前台配置＝Plugins 页 bundle 页自带表单（`plugins.bundle.config` 槽位），5 项可改（默认产品线 93 / 缓存 TTL 120s / 缓存最大条数 256 / 单请求超时 20s / read 截断上限 16000 字符），全部 `.volatile()` 原地生效、经 `configEditor.edit()` 写回；首次失败交给 DSH 原生失败面 + README 写清前提；本包只管 DSH，WorkBuddy 另图（MCP）。事实见 [research/04-ts核心时代的安装与配置事实.md](research/04-ts核心时代的安装与配置事实.md)。
- [确定四项验收标准的观察与记录方式](issues/05-确定四项验收标准的观察与记录方式.md)：不做验收方案——不建用例库、不写检查脚本、不做回归。core 确定性部分由自动测试兜底（core-ts 票 04 判据 A：核心语义有测试、mock 上游）；四条标准中依赖模型行为的部分（主动调工具、多路拆词、结论带原文链接、召回不足明说）不专门验收；不专门留档，要看时从界面看（DSH 自动存会话日志）。事实见 [research/05-验收观察与记录事实.md](research/05-验收观察与记录事实.md)。

## Not yet specified

- **core-ts 地图（另一张图，`.scratch/core-ts/map.md`）需要重画或关闭**：其 Destination 与 Out of scope 写的是「另建 Kingdee-knowledge-core-ts 独立仓、kit 本次不动」，与票 04 结论（单包合一放本仓）相悖；四张票均已关闭，剩下的只是重画处置。
- 剩余的 DSH 适配层实现细节（构建链选型、包名、`lib/` 路径、`files`/`exports` 清单、`engines.dsh` 范围写法、表单控件与 locale 键名）——属实现票，不是决策。
- 正式分发形态（npm 包名/registry 或 tarball）待后续再定。

## Out of scope

- 对话内卡片渲染 — 本轮只要 Host 工具 + skill + Plugins 页 bundle 自带配置表单（原「Web UI、设置面板」中除 bundle 页配置表单外的部分不算本图）。
- 改写内核为 TypeScript — 已改定要做（并入本仓单包），不再是 out of scope；旧 Python 仓保留作对照。
- `agent/pre-step` 关键词注入、每轮静默自动检索 — 已选工具 + skill 层。
- 插件自动构建 / 自动安装依赖 — 开发期由开发者先 `pnpm install && pnpm build`，插件运行时不替用户装依赖。
- 发布到 PyPI / npm — 开发期不需要（正式分发形态后续再定）。
- WorkBuddy MCP 适配层 — 本包只管 DSH，另图处理。
- 正式验收方案、用例库、检查脚本、回归 — 票 05 已拍板不做（确定性契约由自动测试覆盖；模型行为不专门验收）。

## 进度

- 进度：100%（2026-12-15T14:35:00+08:00）：票 05 关闭（不做验收方案，不建用例库/不写脚本/不做回归；core 确定性部分由自动测试兜底；不专门留档，要看时在界面看）。本图五张子票全部关闭，路线已走清，可交接执行；遗留：core-ts 地图需按票 04 结论重画或关闭（另图）。
- 进度：85%（2026-12-15T10:25:00+08:00）：票 04 关闭（TS 时代重定位，单包合一放本仓、本地 link 安装、前台配置表单 5 项、原生失败面 + 文档、WorkBuddy 另图）；地图 Destination/Notes/Out of scope/Decisions 已同步；剩票 05 与 core-ts 地图重画。
- 进度：60%（2026-11-23T15:45:00+08:00）：票 03 关闭：kingdee_read 设 16000 字符最小安全网（超限按完整回答/discussion 整块丢尾部、标记+url 透传）；决策指针与 research/02 证据笔记已回填。剩余 2 张 grilling 票（04/05）未开工。
- 进度：40%（2026-11-23T15:36:00+08:00）：票 02 关闭：插件进程缓存 (keywords,product) + 120s TTL + 失败不缓存 + 单飞合并；决策指针已回填。剩余 3 张 grilling 票（03/04/05）未开工。
- 进度：20%（2026-11-23T15:15:00+08:00）：票 01 关闭：产品线编号+已证实别名最小表进 skill，业务术语翻译未证实不收录，检索词仍按调用层拆词规范；决策指针与证据笔记已回填。剩余 4 张 grilling 票未开工。
- 进度：0%（2026-11-23T15:09:41+08:00）：关联修复完成：地图保留 Destination，任务清单与详情均列出 5 张子票；逐张读回均为 open、parent 00、未认领、无阻塞，当前决策进度 0/5，地图保持开放。
- 进度：0%（2026-11-23T15:07:19+08:00）：关联修复中：原有 0 张子票；按原规划补建 5 张开放子票，父子关系已落盘，正在核对地图清单与面板计数。

## 交接记录（2026-12-15）

- `/to-spec`：已生成 — [spec.md](../dsh-kingdee-knowledge/spec.md)（status: ready-for-agent；目录按用户选定的 `.scratch/dsh-kingdee-knowledge/`）。
- `/to-tickets`：已拆分 — 9 张实施票落盘在 `.scratch/dsh-kingdee-knowledge/issues/01` 至 `09`（用户已确认拆法与阻塞边）。
- 本图两条探索路线（插件图 5 票 + core-ts 图 4 票）已汇入同一份规格；core-ts 图已关闭并写探索结论。后续施工按实施票 `01`（无阻塞）起步。

## 总结评论（2026-12-15）

本图五张决策票全部关闭，路线走清。规格已落盘 `.scratch/dsh-kingdee-knowledge/spec.md`（ready-for-agent），并拆出 9 张实施票（`.scratch/dsh-kingdee-knowledge/issues/01`-`09`，阻塞边已写明）；core-ts 图已关闭、结论并入本规格。本图按 wayfinder 交接规则关闭，后续实施从 `01` 开始。
