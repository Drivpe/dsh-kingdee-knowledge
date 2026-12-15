<!-- DSH-FORMAT: md-v1 -->
<!-- DSH-PARENT: 00 -->
<!-- DSH-LABELS: ready-for-agent -->
<!-- DSH-IDEMPOTENCY-KEY: dsh-kingdee-knowledge-issue-01 -->
<!-- DSH-CREATED: 2026-12-15T07:00:00.000Z -->
# 01: 工程骨架 + 契约声明 + 单路 search 最小竖切

**What to build:** 建立单包插件工程的 TS 骨架，自带 contract.json 副本作为单一真源，并在 core 公共入口 `search(keywords, product)` 跑通「单路检索 → 归一 → 清单投影 → 规范 JSON」最小竖切。

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

建立单包插件工程的 TS 骨架，自带 contract.json 副本作为单一真源，并在 core 公共入口 `search(keywords, product)` 跑通「单路检索 → 归一 → 清单投影 → 规范 JSON」最小竖切。

- pnpm + ESM + TypeScript 工程可 `pnpm install && pnpm build`，零运行时依赖，Node 内置 test runner 可跑。
- 保留 contract.json（来源标注与同步日期），模块按 net/upstream/manifest/detail/links/contract/public 切分；public 只导出函数式 search/read。
- 读声明提供默认产品线 93、topKeys/results 白名单投影、limits 默认值；声明读失败时回落到内置兜底且 `contractCfgLoaded` 为 false。
- 100 原始字符硬闸：超限抛出 QueryTooLong（original/clamped/limit），不静默截断。
- 上游假 200（HTTP 200 + body errorCode）抛出 UpstreamError；HTTP 出口可注入 mock 上游（测试不发真实网络）。
- `other` 档默认隐藏并在 `otherSkipped`/`scanNote` 通报；链接政策 knowledge/article/question=link、other=no-link；question 仅用带回答号长形式。

验收：
- [ ] `pnpm build` 成功产出编译后 JS，零运行时依赖
- [ ] 公共入口 search 能用 mock 上游返回规范 JSON，顶层键与条目键按声明投影，forbidden 键不出现
- [ ] 默认产品线 93、显式 0 省略 productIds；100 字硬闸与错误分类有测试
- [ ] 声明读取失败时 contractCfgLoaded=false 且所有 url 为 null
