<!-- DSH-FORMAT: md-v1 -->
<!-- DSH-PARENT: 00 -->
<!-- DSH-BLOCKED-BY: 01 -->
<!-- DSH-LABELS: ready-for-agent -->
<!-- DSH-IDEMPOTENCY-KEY: dsh-kingdee-knowledge-issue-02 -->
<!-- DSH-CREATED: 2026-12-15T07:00:00.000Z -->
# 02: search 多路清单完整契约

**What to build:** 补全 search 的多路检索与清单完整对外契约：每词一路、逐字逐序发送、去重与上限、保序、帖子级合并、并发部分失败、错误分类全量。

**Blocked by:** 01

**Status:** ready-for-agent

补全 search 的多路检索与清单完整对外契约：每词一路、逐字逐序发送、去重与上限、保序、帖子级合并、并发部分失败、错误分类全量。

- 检索词：空白词丢弃并通报、重复词去重、超上限（7）按调用方顺序取前 N 并写 keywordsDropped 与 scanNote；全空白/空入参报 InternalError。
- 每路固定 pageSize 10、只发 1 次请求、不跨页扫描；上游参数透传（global、sortsType、productIds）。
- 保序：顺序严格为（首次命中路序，路内上游名次）；hitRoutes/routes 是纯信息字段不参与排序。
- 帖子级合并：去重键 type:id（other 带 upstreamType）；同帖多回答合并，adopted 取或但不合成 false，计数取最大值，question 的 url 由回答候选集按采纳优先→上游首条→无 选取。
- 错误分类五态单一来源；单路失败进 routeErrors 其余路照常；程序缺陷按最小路号确定性重抛、不伪装成上游故障；并发执行按输入键归位。
- 上游 HTML 转纯文本、标题降级链、entity-type NFKC 归一与 answer→question 唯一映射、other 保留 upstreamType/resourceType。

验收：
- [ ] 多路、去重、超限、空白词、全局/排序参数、默认/显式0 产品线均按契约输出
- [ ] 保序与帖子级合并测试通过（含 adopted 缺失不合成 false、url 同帖一致）
- [ ] 上游假 200 / 网络失败 / 非 JSON / HTTP 协议异常 / 预算耗尽五类进 routeErrors；程序缺陷穿透为 internal error
- [ ] 并发完成顺序不影响结果顺序与失败归位
