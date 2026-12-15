<!-- DSH-FORMAT: md-v1 -->
<!-- DSH-PARENT: 00 -->
<!-- DSH-BLOCKED-BY: 06 -->
<!-- DSH-LABELS: ready-for-agent -->
<!-- DSH-IDEMPOTENCY-KEY: dsh-kingdee-knowledge-issue-07 -->
<!-- DSH-CREATED: 2026-12-15T07:00:00.000Z -->
# 07: bundle 页配置表单（Client 半）

**What to build:** 实现 Client 半，在 Plugins 页 bundle 页显示插件自带配置表单，并通过 configEditor 写回配置。

**Blocked by:** 06

**Status:** ready-for-agent

实现 Client 半，在 Plugins 页 bundle 页显示插件自带配置表单，并通过 configEditor 写回配置。

- 声明 `dsh.client` + 编译 client.js，向 `plugins.bundle.config` 槽位（key 为包名 dsh-kingdee-knowledge）注册自带表单，显示在 bundle 页描述与行之间。
- 表单编辑 5 项配置（默认产品线、缓存 TTL、缓存最大条数、单请求超时、read 截断上限），含校验与错误的可见反馈。
- 写回走 `ctx.configEditor.edit()`，不直接改 cordis.patch.yml；保存才写入，离开页面丢弃暂存；非法值被拒绝并显示。
- 导出 `./client`，中英 locale 与可访问控件（角色/标签）。

验收：
- [ ] fake ctx 测试验证槽位注册、表单读写与校验失败提示
- [ ] 保存成功后配置原地生效；离开页面不保存
- [ ] 不直接改写 cordis.patch.yml（走 configEditor）
