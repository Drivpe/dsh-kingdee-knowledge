<!-- DSH-FORMAT: md-v1 -->
<!-- DSH-PARENT: 00 -->
<!-- DSH-BLOCKED-BY: 01 -->
<!-- DSH-LABELS: ready-for-agent -->
<!-- DSH-IDEMPOTENCY-KEY: dsh-kingdee-knowledge-issue-03 -->
<!-- DSH-CREATED: 2026-12-15T07:00:00.000Z -->
# 03: read 深读三档完整契约

**What to build:** 实现 `read(id, kind)` 的 knowledge / question / article 三档深读与完整对外契约。

**Blocked by:** 01

**Status:** ready-for-agent

实现 `read(id, kind)` 的 knowledge / question / article 三档深读与完整对外契约。

- 分发点唯一；`other` 是合法 kind 但无全文端点，抛 InternalError 且 code 为 unsupported_kind；未知 kind / 缺失 id 抛 InternalError。
- knowledge/article：读详情、输出纯文本 contentText、products 最多 3、url 按 links 规则（单一闸门）。
- question：先取第 1 页拿 totalPages，再并发取剩余页并按页号归位（部分失败保留已取页）；回答按采纳优先稳定排序；只对前 maxDetail（5）条展开逐条详情，其余保持列表摘要；详情失败置 upstream_error 并保留已取回答。
- `truncated` 两值枚举 answer_limit / upstream_error 从声明取；answersTaken / answersTotal 恒在；url 用回答候选集按采纳优先→上游首条→无 选取（长形式）。
- read 投影按返回体自身键序过滤，缺键不产出不崩溃，url 键序保持在 contentText 之后、isSolved 之前；注入并投影 stats。
- 五类上游失败分类同 search，程序缺陷穿透。

验收：
- [ ] 三档字段集与键序、stats、两值枚举、回答条数截断有测试（mock 上游）
- [ ] 分页部分失败保留已取数据并置 upstream_error；详情失败同
- [ ] `read(other)` 返回 unsupported_kind，未知 kind 报 bad kind
- [ ] 删除声明键会真实反映到输出而不崩溃；url 与 search 同帖一致
