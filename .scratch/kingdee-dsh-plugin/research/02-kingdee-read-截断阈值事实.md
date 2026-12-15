# 02: kingdee_read 截断阈值与方式——一手事实核查（research 结论）

> 研究票：[03-确定-kingdee-read-的截断阈值与方式](../issues/03-确定-kingdee-read-的截断阈值与方式.md)（问题在第 14 行）。
> 调查方式：只查一手来源（内核仓源码 / contract.json / ADR / contract-rationale / 行为基线；DSH 实现 checkout 的官方工具文档），逐行复核。凡一手来源中没有的内容，标"未证实"。本文件只报告事实，不做决策。
> 笔记位置：沿用 [research/01](01-产品线术语与skill.md) 建立的约定 `.scratch/kingdee-dsh-plugin/research/`；每行给 `path:line` 证据。

## 一句话事实摘要

内核 `kd read` **只有 COUNT（回答条数）截断，没有任何字符级截断**；`limits.maxDetail = 5`。所谓"100 字符硬闸"是 **`kd search` 的检索词 `text` 上游硬限**，与 read 内容无关。DSH 工具管线**不在模型可见输出上做字符截断**——截断必须由 `kingdee_read` 插件自己在 `output.render`（或 execute 构造的规范值）里做。

---

## 1. 内核 read 输出形状与现实体量

| # | 事实（path:line） | 一行要点 |
|---|---|---|
| 1 | `src/kd/contract.json:109` | `limits.maxDetail = 5`（问答逐条详情展开的最大条数，生产固定值）。 |
| 2 | `src/kd/_impl/_config.py:257-276` | `max_detail_knowledge()` 从声明读 `limits.maxDetail`，失败回落 `_FALLBACK_MAX_DETAIL = 5`（`_config.py:299`）。 |
| 3 | `src/kd/_impl/_detail.py:184-191` | 详情补全**只覆盖前 N 条**（`answers[:max(max_detail,0)]`），其余回答仍是列表摘要；`len(answers) > max_detail` 即置 `truncated`；这是**唯一剩下的截断来源**。 |
| 4 | `src/kd/_impl/_detail.py:101-102,151-154` | 清单侧截断（跨页扫描、`max_answer_pages=3`、预算）**已删除**——"截断只可能发生在问答深读的这一处"。翻页上限因永不可触发而删（10 帖全 totalPages=1；>60 回答 0 条）。 |
| 5 | `docs/contract-rationale.md:130-132`、`docs/adr/0017-上游频率红线重新读数.md:208-216` | 实测依据：25 帖回答数中位 2 / 90 分位 4 / **最大 5**；`maxDetail=5` 正好卡边界；改声明值有回归钉子。 |
| 6 | `src/kd/_impl/_detail.py:234-238` | `truncated` 只在实际发生时出现；`answersTaken` / `answersTotal` / `answers` **恒在**。 |
| 7 | `src/kd/contract.json:91-94`、`docs/contract-rationale.md:106-108`、`src/kd/_impl/_detail.py:88-98` | `truncated` 是**两值字符串枚举**：`answer_limit`（资料就这么多，接受现状）/ `upstream_error`（上游坏了，该重试）；须分开，否则置信度判定在最该保守时会乐观。 |
| 8 | `src/kd/contract.json:84-89`、`docs/contract-rationale.md:94-96,102-104`、`src/kd/_impl/_config.py:305-328` | read 键集：公共键 + 按类型专属键；question 条件键 =`bestAnswer/truncated/answers`，恒在键含 `answersTaken/answersTotal`；投影按**返回体自身键序**过滤（键序可观测，不改契约）。 |
| 9 | `src/kd/_impl/_detail.py:54-70` | 单条回答形态 `_answer_brief`：`id/contentText/adopted/usefuls/comments/creator/createdAt/discussion`；`discussion` 来自 `appendQuestionsAndAnswers`，每项 `{creator, contentText}`，无链时为 `null`（`:70`）。真值在深读时被就地覆盖：仅当详情 `contentText` 更长才替换（`:199-205`），`discussion` 有则写入（`:204-205`）——**展开后追问链只挂在前 N 条回答上**，第 N+1 条仍是列表摘要（无 discussion）。 |
| 10 | `src/kd/_impl/_detail.py:116-124,239-264` | `url` 恒在：question 为长形式 `/questions/<帖子号>/answers/<回答号>`，采纳优先→上游首条→None；`answer id` 与`条数`是两回事（`d["answers"]` 是整数，不是数组）。 |
| 11 | `tests/baseline/public-behavior-baseline.json:1809,1892,1966,2067,2136,2163` + 场景体（本文件的 read 输出） | 行为基线里的 read 输出是 **tiny 假数据**：knowledge/article 正文 5–22 字、question 单条正文 6–16 字；question 有 3–6 条回答（answer_limit 场景 6 条 > maxDetail=5），1 条带 discussion。**基线不能证明真实中文正文的字符长度**——真实体量一手来源中未证实。 |
| 12 | `tests/kd_regression.py:775-783,1054-1070` | 回归钉子：7 条回答 + maxDetail=5 → `truncated=answer_limit`；5 条 + maxDetail=5 → 无 truncated；把声明改 2 → 5 条即截断。**计数语义已钉死**。 |

## 2. 核心是否有字符级截断？——**没有**

- **确认：core read 全链路无 `[:N]` 字符切片。** `grep '截断' src/kd/` 的全部命中（`_detail.py:101-102,139-140,154,184,213`；`_config.py:62-64,170,263,325`；`_net.py:49,86-88`；`_errors.py:29`；`_manifest.py:67,341,345,439`；`core.py:28,62`）逐条核过：read 相关只有"回答条数上限"；其余是 **search 检索词超限 / 丢词 / 上游假 200 / 日志文案截断**，没有一处对 `contentText` 或 `answers` 做字符长度裁剪。
- `html2text` 只做 HTML→文本转义（`src/kd/_impl/_detail.py:48,59,65,128,272`），不截长。
- 唯一按字符取值的地方是 `_detail.py:230`：`str(error)[:200]` —— **仅日志文案**，不进返回体。
- `docs/contract-rationale.md:92,104` 明确：投影控制键集而非键序，read 是"把既有事实收成单一来源"，不新增/删除字段——**契约层没有任何字符预算字段**。

## 3. "100 字符硬闸"精确位置——是 search 的查询词，不是 read

| 事实（path:line） | 一行要点 |
|---|---|
| `src/kd/_impl/_config.py:99-102` | `UPSTREAM_TEXT_MAX = 100` —— "上游 text 参数硬上限：100 原始字符（含标点/空格/换行，均计 1）"。 |
| `src/kd/core.py:61-63` | 上游 text 有 100 原始字符硬闸：超限返 **HTTP 200 + errorCode:409 空壳**；实现用 `clamp_query()` 压回并 `raise QueryTooLong`（不静默截断）。 |
| `src/kd/_impl/_net.py:83-96` | `clamp_query(text, limit=None, strict=False)`：`clamped = t[:n]`（`n = UPSTREAM_TEXT_MAX`）；strict 时超限 raise，否则静默压回保证上游合法。**是对检索词 `text` 参数，非 read 正文**。 |
| `src/kd/_impl/_public.py:140` | 唯一 strict 调用点：`clamp_query(str(kw), UPSTREAM_TEXT_MAX, strict=True)` —— `kd search` 入口逐词校验（`--kw`）。 |
| `src/kd/_impl/_upstream.py:220` | 上游请求出口再压一次（非 strict）：`clamp_query(text, UPSTREAM_TEXT_MAX)  # 入口压回:上游 100 字硬闸`。 |
| `src/kd/_impl/_errors.py:26-37` | `QueryTooLong` 带 `original/clamped/limit`；`cli.py:85` 将压回值随错误返回给调用方决定重试。 |
| `tests/kd_regression.py:449-458` | 钉子：100 字硬闸逐词 `raise QueryTooLong`，`clamped == original[:100]`。 |

**结论**：地图 Notes 第 20 行的"100 字符硬闸"列为内核踩平的边界之一，指 **search 查询词长度**，与 read 截断**无关**；不要把它误当 read 的截断点依据。

## 4. DSH 是否自动截断工具输出？——**不会（模型可见面）**

来源：DSH 实现 checkout `/usr/lib/node_modules/@deepseek-ai/dsh/`（map.md:35-39 指定的官方范例在此 checkout 中未找到独立包目录 `dsh-skill-badge` / `dsh-skill-office`，但工具契约文档齐全）。

| 事实（path:line） | 一行要点 |
|---|---|
| `docs/cookbook/adding-a-tool.zh.md:25-35` | `defineTool({ output: { schema, render }, execute })`：`execute` 只返回**规范化 JSON 值**，`render` 把值投影成模型可见内容。 |
| `docs/cookbook/adding-a-tool.zh.md:46` | 注册表快照/校验/冻结规范值后**原样**传给 `output.render`；工具主体不返回内容块。 |
| `docs/cookbook/adding-a-tool.zh.md:66-68` | **关键**："中间值只存在于执行期间，不会被持久化或**按提示词上限截断**，也不设字节上限……**只有外层 `run_code` 日志／结果**会受到可配置输出上限和面向模型的 spill 流水线约束。" → 普通工具（PTC/模型调用）输出**不会**被 DSH 自动字符截断。 |
| `docs/subsystems/tools.zh.md:14-22,492-504` | `ToolOutputDefinition.schema` 强制校验成功值；`render` 是纯投影；`ToolExecutionSuccess.value` 仅执行期存在，持久化只留 `content/error/meta`。**无截断步骤**。 |
| `docs/subsystems/tools.zh.md:106` | `finalizeContent` 可"施加工具自有的内容限制" —— 限制是**工具自己**施加，不是框架默认。 |
| `docs/cookbook/adding-a-tool.zh.md:72-86` | UI 卡片是独立投影；`web_fetch` 卡带 `truncated` 是**该工具自己报告**上游状态，非框架截断。 |

**结论**：`kingdee_read` 必须在插件侧（`execute` 构造规范值时或 `output.render` 中）自行决定并实现字符/段落截断与标记；DSH 不代劳。唯一例外是"外层 run_code 日志"会 spill，与本工具无关（本工具不是 `run_code`）。

## 5. 仍未知 / 需 grilling 拍板（本文件不下结论）

- 真实中文正文的**实际字符长度分布**——基线是假数据，一手来源无实测；阈值数字不能从内核推出。
- 硬截断 vs 段落/标题截断、question 回答与追问链边界的呈现方式、`truncated` 标记与 `url` 的保留形式——属设计决策，待票 03 grilling。
- 官方范例 `dsh-skill-badge` / `dsh-skill-office` 的源码在该 checkout 中**未找到**（可能位于另一个仓库/包），其具体 render 写法未证实。

## 一手来源清单（均逐行复核）

内核（`/run/media/drivpe/数据/01_Work/03_Develop/kingdee-knowledge-core/`）：
`src/kd/contract.json:84-94,96-115`；`src/kd/_impl/_config.py:99-102,257-276,299,305-335`；`src/kd/_impl/_detail.py:54-70,88-102,105-124,139-154,184-238,239-264,313-340`；`src/kd/_impl/_net.py:83-96`；`src/kd/_impl/_public.py:140`；`src/kd/_impl/_upstream.py:220`；`src/kd/_impl/_errors.py:26-37`；`src/kd/core.py:61-63`；`docs/contract-rationale.md:90-112,130-132`；`docs/adr/0017-上游频率红线重新读数.md:208-216`；`docs/adr/0016-检索词生成权移交调用层.md:92`；`tests/kd_regression.py:449-458,775-783,1054-1070`；`tests/baseline/public-behavior-baseline.json:1809,1892,1966,2067,2136,2163`。

DSH（`/usr/lib/node_modules/@deepseek-ai/dsh/`）：
`docs/cookbook/adding-a-tool.zh.md:25-35,41-49,64-72,88-94`；`docs/subsystems/tools.zh.md:11-23,106,492-504,535-539`；`docs/user/develop/basic/tool.zh.md:9-36`。

本仓：`.scratch/kingdee-dsh-plugin/map.md:20,24,35-39`；`.scratch/kingdee-dsh-plugin/issues/03-...md:12-14`。
