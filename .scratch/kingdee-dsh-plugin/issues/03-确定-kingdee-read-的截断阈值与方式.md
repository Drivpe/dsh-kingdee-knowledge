<!-- DSH-FORMAT: md-v1 -->
<!-- DSH-PARENT: 00 -->
<!-- DSH-LABELS: wayfinder:grilling -->
<!-- DSH-IDEMPOTENCY-KEY: kingdee-dsh-plugin-map-repair-03 -->
<!-- DSH-CREATED: 2026-11-23T07:05:42.629Z -->
<!-- DSH-ASSIGNEES: lead -->
# 03: 确定 kingdee_read 的截断阈值与方式

Type: grilling

Status: resolved

## Question

`kingdee_read` 单篇返回的截断点应取多少字？超限时采用硬截断，还是按段落或标题截断？需要保证 question 类型的全部回答与追问链有清晰边界，并保留截断标记与原文链接。

## Answer

> 2026-11-23 grilling 结论（与用户逐轮确认）。事实依据见 [research/02-kingdee-read-截断阈值事实.md](../research/02-kingdee-read-截断阈值事实.md)。

**一句话**：阈值 **16000 字符**；采用**按结构整块丢弃尾部**的最小安全网——平时原样透传，只有超限时才按完整回答 / 讨论单元一块块丢到放得下；保留内核 `url` / `truncated` / `answersTaken` / `answersTotal` 原样，新增插件级字符截断标记与被保留/丢弃计数。

### 1. 阈值
单篇 `kingdee_read` 工具输出正文以 **16000 字符**为截断阈值（约 8K tokens 量级）。这是硬边界，但只在超限时才生效，不裁剪内核原文。

### 2. 截断方式（按结构，不硬切、不按段落/标题）
按 JSON 结构把内容拆成可独立丢弃的单元，从尾部整块丢到输出 < 阈值：
- **question 帖**：问题正文（contentText）与已采纳答案（bestAnswer）先保留；回答列表沿用内核 `answers` 顺序（采纳在前、其余保持上游顺序，见内核 `_detail.py:183`），从第 1 条起整块保留到放不下；
- **每条回答的追问链（`discussion`）作为一个整体单元**：放得下才整块保留，放不下就整条丢掉，不切碎追问项；
- **knowledge / article 文档**：正文超限时按段落（换行）边界截断，在最后一个完整段落处收尾并加截断说明；
- **兜底**：单个不可再分单元（如一条正文）自身超过阈值时，对该单元做硬字符截断并打单元内标记，保证工具输出绝不超限。

### 3. 标记、计数与链接（字符层与内核层正交）
- 内核字段 **原样透传**：`url`（可点回原文）、`truncated`（`answer_limit` / `upstream_error`，成因语义不动）、`answersTaken` / `answersTotal`（内核读了几条、总共几条）；
- 插件新增字段：`charTruncated`（true/false，是否发生字符级裁剪）、`retainedAnswers`（实际保留的回答条数）、`droppedDiscussionCount`（丢弃的追问链条数）；
- 追问链被整块丢弃时，在其所属回答上留一个可见标记，保证"这条回答的追问不完整"对 agent 清晰；
- 绝不复用内核 `truncated` 字段来表达字符截断——那会吞掉 `upstream_error` 的"该重试"语义（内核 `contract.json:91-94`）。

### 4. 为什么这样定（证据）
- 内核 read **只按回答条数截断**：`limits.maxDetail=5`（`contract.json:109`；消费者 `_config.py:257-276`、`_detail.py:184-191`），`truncated` 两值枚举 `answer_limit` / `upstream_error`，`answersTaken/answersTotal/url` 恒在（`_detail.py:234-264`）。
- 内核 **无字符级截断**：read 全链路无正文 `[:N]`；唯一 `[:200]` 只在日志文案（`_detail.py:230`）。"100 字符硬闸"是 search 检索词的 clamp（`_config.py:99-102`、`_net.py:83-96`），与 read 无关。
- DSH 工具输出 **不会自动截断**（DSH 官方工具文档 `adding-a-tool.zh.md:66-68`）：中间值不按提示词上限截断，也不设字节上限——所以插件必须自己实现。
- 实测体量：内核 evidence 中 read 样本正文最大 3700 字符（JSON 9KB），其余 1207 / 983 字符；但 question 帖深读（最多 5 回答 + 追问链）的真实体量未实测，且 `maxDetail` 只限条数不限字节，故最小安全网仍有必要。
- 该边界兑现地图 Notes 第 24 行"question 类型带全部回答与追问链，必须设边界"的要求。

### 5. 留给实现票的细节
字段的确切 JSON 键名与渲染、阈值是否随 preset 调整、`retainedAnswers` 在 knowledge/article 档的语义（恒为 0 或省略）——这些是实现细节，不在本决策票裁定范围。

grilling 完成：阈值16000字符+按结构整块丢尾部的最小安全网；url/内核计数原样透传，新增字符截断标记与计数；事实见 research/02。

## Comments

### local — 2026-11-23T07:42:49.940Z
## 决议（grilling 收口，2026-11-23）

阈值 16000 字符；按结构整块丢尾部的**最小安全网**（内核原样透传 + 超限才裁剪）；内核 url/truncated/answersTaken/answersTotal 原样保留，新增 charTruncated/retainedAnswers/droppedDiscussionCount；question 帖按完整回答与 discussion 单元丢弃、不切碎追问链。逐轮问答已把用户回答落到正文 Answer，事实依据见 research/02-kingdee-read-截断阈值事实.md。德雷福斯：中间曾讨论是否完全去掉截断，经确认地图 Notes 第24行“必须设边界”为硬约束，保留最小版。

## 进度
