<!-- DSH-FORMAT: md-v1 -->
<!-- DSH-TITLE: 规格：金蝶社区检索 DSH 插件（极简重构版） -->
<!-- DSH-STATUS: ready-for-agent -->
<!-- DSH-LABELS: ready-for-agent -->
<!-- DSH-IDEMPOTENCY-KEY: dsh-kingdee-knowledge-spec -->
<!-- DSH-CREATED: 2026-12-15T15:38:00.000Z -->
# 规格：金蝶社区检索 DSH 插件（极简重构版）

> 2026-12-15 经用户确认：推翻旧版按 Python v6.9 全量契约搬运的重型方案与 9 张实施票，在**保持 AI 搜索与阅读金蝶社区核心功能不变**的前提下，将核心与插件代码极限精简至百行级。旧 Python 仓 `kingdee-knowledge-core` 保持不动，仅作上游 API 参考。

## Problem Statement

用户在 DSH 对话中询问金蝶产品（星空旗舰版、苍穹、星空企业版/标准版、星空二开问答专区等）的问题时，需要 AI 主动检索金蝶云社区、挑选帖子、阅读全文并给出带可点原文链接的回答。旧方案把 Python 3,200 行内核里的动态契约投影、五态错误分类、令牌桶限速、多页翻页并发框架、84KB 基线夹具全部搬入 TS，导致体量过大、复杂度失控。本规格将其收敛为一个零第三方运行时依赖（仅声明 DSH 宿主可选 `peerDependencies`）、总代码 ~350 行的极简 DSH 单包插件 `dsh-kingdee-knowledge`。

## Solution

单包 `dsh-kingdee-knowledge` 包含 3 个极简文件：

1. **核心层 `src/core.ts`（~130–160 行）**：
   - 导出 `search(keywords, opts)` / `read(id, kind, opts)` / `clearCache()`。
   - **上游硬规则保留**：100 原始字符硬闸（超限抛错，避免上游假 200）、假 200 检测（HTTP 200 但 body 带非空 `errorCode` 抛错，含 `0`）、最多 7 词并发（去重后超 7 词抛错）、产品线默认 93 且 `0` 时省略 `productIds[0]`、按给词顺序 + 路内名次去重保序、同帖多回答合并、问答长链接 `/questions/<qid>/answers/<aid>`（采纳优先 → 首条非空，绝不拼死链短形式）、HTML 纯文本化。
   - **`read` 简化**：支持 `knowledge` / `question` / `article`；`question` 拉取问题正文 + 第 1 页回答（采纳优先排序）+ 最多展开前 5 条回答详情（局部失败保留已取回数据，并附加 `truncated: 'upstream_error'` 与 `answersError`）；序列化结果超 `maxChars`（默认 16000）时截断正文并按需裁剪尾部回答，同时标注 `charTruncated: true`。
   - **内存缓存（~15 行）**：`Map<key, { promise, exp }>`，默认 TTL 120s（0=关闭）、上限 256 条 FIFO 淘汰，同时覆盖 `search` 与 `read`；失败自动删键不缓存；同键并发自然单飞合并。
   - **已砍除**：`contract.json` 动态投影、`other` 档与 `otherSkipped`、`scanNote`/`stats`/`hitRoutes`、五态错误分类、令牌桶限速、多页翻页并发、`global`/`sorts_type`、84KB 基线夹具。

2. **DSH Host 插件 `src/index.ts`（~80 行）**：
   - 导出 `name = 'kingdee-knowledge'`、`inject = ['tools', 'skills']`、`Config`（3 项 `.volatile()` 字段：`defaultProductId` 默认 93、`cacheTtlS` 默认 120、`readMaxChars` 默认 16000）。
   - 注册 `kingdee_search`、`kingdee_read` 两个工具（失败原样抛错，不静默降级）。
   - 通过 `ctx.skills.registerProvider()` 注册极简 `kingdee-knowledge` skill（产品线编号表、区分度拆词判据、必须附原文链接、召回不足明说）。

3. **DSH Client 配置表单 `src/client.js`（~55 行）**：
   - 复用 DSH 基线 `@deepseek-ai/dsh-client-ui-primitives/client` 的 `SettingsFormModel` / `SettingsForm` / `SettingsValueField`，挂在 `plugins.bundle.config` 槽位（key: `dsh-kingdee-knowledge`），提供上述 3 项配置的前台编辑与原地生效（中英双语）。

## Testing Decisions

- 使用 Node 内置 `node:test` + mock `fetch` + 最小 fake `ctx`，零网络、零外部测试依赖。
- 覆盖 6–8 条核心行为：多词保序与同帖合并、100 字硬闸与假 200 抛错、`product=0` 省略参数、问答长链接拼接与采纳优先、`read` 三档与字符截断、内存缓存命中/并发单飞/失败不缓存、Host 插件工具与 skill 注册。
