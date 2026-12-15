<!-- DSH-FORMAT: md-v1 -->
<!-- DSH-PARENT: 00 -->
<!-- DSH-BLOCKED-BY: 05 -->
<!-- DSH-LABELS: ready-for-agent -->
<!-- DSH-IDEMPOTENCY-KEY: dsh-kingdee-knowledge-issue-06 -->
<!-- DSH-CREATED: 2026-12-15T07:00:00.000Z -->
# 06: 进程内缓存 + 5 项 volatile Config

**What to build:** 实现插件层进程内缓存与 5 项可配置参数。

**Blocked by:** 05

**Status:** ready-for-agent

实现插件层进程内缓存与 5 项可配置参数。

- Host Config schema 含 5 个 `.volatile()` 字段（调用时读取、原地生效）：defaultProductId（默认 93，可选 87/1/2/0）、cacheTtlS（默认 120，0=关）、cacheMaxEntries（默认 256）、requestTimeoutS（默认 20）、readMaxChars（默认 16000）。
- 进程内缓存：键 (keywords, product)，放插件 Host 进程；TTL 单调时钟、默认 120s、0 关闭；失败绝不缓存、原样抛出；同键并发单飞合并，等待者共享结果或错误；容量上限。core 自身缓存保持默认关闭。
- 不开放：100 字硬闸、maxKeywords(7)、每路 10 条、truncated 枚举、总预算、rare 收录、限速参数、上游地址。
- 非法配置被 schema 校验拒绝，保留旧有效实例。

验收：
- [ ] 5 项默认值与 volatile 声明有测试；被调用时读取而不是启动时快照
- [ ] TTL 过期、容量淘汰、失败不缓存、单飞合并有测试
- [ ] 修改配置后新请求立即使用新值，不需要重启插件
