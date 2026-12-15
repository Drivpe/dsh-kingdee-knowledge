<!-- DSH-FORMAT: md-v1 -->
<!-- DSH-PARENT: 00 -->
<!-- DSH-LABELS: wayfinder:grilling -->
<!-- DSH-IDEMPOTENCY-KEY: core-ts-child-03 -->
<!-- DSH-CREATED: 2026-11-29T12:02:05.211Z -->
<!-- DSH-BLOCKED-BY: 01, 02 -->
<!-- DSH-ASSIGNEES: lead -->
# 03: 确定 core-ts 的工程骨架与模块边界

Type: grilling

Blocked by: 01, 02
Status: resolved
## Question

新仓的包管理（npm/pnpm）、模块布局（net/upstream/manifest/detail/links/config/contract）、与消费方（未来 DSH bundle 与 WorkBuddy MCP）的接口形态如何切？本票只定边界与接口，不写实现。依赖票 01 的清点与票 02 的等价判据。

## Comments

### local — 2026-11-29T12:24:55.295Z

### local — 2026-12-01T00:52:54.005Z
2026-12-01 复核：用户经官方问询通道逐条确认 A（pnpm+ESM+零依赖）、A（函数式 search/read）。原暂定决策转为正式确认，不再标可反转。
## 结论（2026-11-29，暂定，可反转）

本票三问（包管理 / 模块边界 / 双宿主接口）经 `ask_user_question` 两次均超时未送达。依票 02 用户已说「反正完全重构了，照着优化的方向来，具体的细节不用问我」，由代理按优化方向暂定如下，用户可一句话反转任一项：

1. **包管理**：pnpm + ESM + TypeScript，零运行时依赖；产出 ESM import 与类型声明；Node 内置 test runner 做验证（与票 04 的 mock 上游验证一致）。
2. **模块边界**：按 research/01 点名的五模块切分——`net`（HTTP/限速/错误五态）、`upstream`（假 200 形状归一）、`manifest`（清单融合与保序、链接政策唯一闸门）、`detail`（问答逐条深读、回答条数截断）、`links`（链接归属）；加 `contract`（自带 contract.json 副本的读取/校验）与薄 `public`（search/read 入口）。Python 的 CLI 261 行不搬（票 01 已定为薄 adapter）。
3. **消费方接口**：core 只导出函数式 `search(keywords, product)` / `read(id, kind)`，返回规范 JSON 值；不绑定任何宿主。DSH bundle 与 WorkBuddy MCP 作为薄适配层在 core 外调用这两个函数——两适配层按地图 Out of scope 另图处理，本票只保证 core 的接口可被它们 import。

三项均为工程细节的暂定决策，方向与票 01/02/04 一致：守住对外行为语义、按优化方向重构、契约副本作新仓单一真源。据此关闭。

## Answer

三问通道超时，依票 02 授权暂定工程细节并标记可反转

## 进度

- 进度：100%（2026-12-01T08:52:53+08:00）：2026-12-01 用户逐条确认包管理与函数式接口，暂定转正式决策
- 进度：100%（2026-11-29T20:24:55+08:00）：三问通道超时；依票 02「细节不用问」暂定 pnpm+ESM、按五模块切分、函数式 core API，标记可反转
