<!-- DSH-FORMAT: md-v1 -->
<!-- DSH-PARENT: 00 -->
<!-- DSH-BLOCKED-BY: 02, 03 -->
<!-- DSH-LABELS: ready-for-agent -->
<!-- DSH-IDEMPOTENCY-KEY: dsh-kingdee-knowledge-issue-05 -->
<!-- DSH-CREATED: 2026-12-15T07:00:00.000Z -->
# 05: DSH Host 插件骨架：两工具 + skill + 可安装包

**What to build:** 在同一个 package 内完成 DSH Host 插件入口与可构建、可本地链接安装的包骨架。

**Blocked by:** 02, 03

**Status:** ready-for-agent

在同一个 package 内完成 DSH Host 插件入口与可构建、可本地链接安装的包骨架。

- `apply(ctx, config)` 通过 `ctx.tools.register(defineTool(...))` 注册 `kingdee_search` 与 `kingdee_read` 两个工具，execute 返回规范化 JSON 值，失败直接 throw core 错误（不静默降级、不退网页搜索、不自动重试）。
- 工具 description 与参数说明写清三步解耦、产品线默认 93 与编号表、100 字硬闸、长度/截断语义。
- `ctx.skills.registerProvider()` 注册全局层 skill `kingdee-knowledge`：产品线最小表（93/87/1/2/0 及已证实别名与来源日期）、拆词判据、回答规范与引用规则、召回不足明说；不含未证实业务术语表。
- `package.json` 声明 `dsh.bundle.patch`、`type: module`、`exports`（`.`、`./client`、`./locale/*.json`、`./icon`）、`files` 覆盖 patch/locale/详情/icon/运行时文件；`engines.dsh` 按运行版本写下界；cordis.patch.yml 正确插入插件行。
- 用最小 fake ctx 测试 apply(ctx, config) 注册的工具与 skill provider、以及工具输出渲染。

验收：
- [ ] pnpm build 后产出 lib/，可被 DSH 本地路径 link 安装并激活
- [ ] fake ctx 测试验证两工具注册、defineTool 形态、skill provider 候选与内容
- [ ] 工具调用失败原样抛出 core 错误
- [ ] 目标 preset 前提（dsh-tool-skill）写进 README
