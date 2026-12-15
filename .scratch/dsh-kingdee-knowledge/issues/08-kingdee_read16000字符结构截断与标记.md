<!-- DSH-FORMAT: md-v1 -->
<!-- DSH-PARENT: 00 -->
<!-- DSH-BLOCKED-BY: 05 -->
<!-- DSH-LABELS: ready-for-agent -->
<!-- DSH-IDEMPOTENCY-KEY: dsh-kingdee-knowledge-issue-08 -->
<!-- DSH-CREATED: 2026-12-15T07:00:00.000Z -->
# 08: kingdee_read 16000 字符结构截断 + 标记

**What to build:** 为 `kingdee_read` 实现 16000 字符（配置可调）的结构化最小安全网截断，并补充分级截断标记。

**Blocked by:** 05

**Status:** ready-for-agent

为 `kingdee_read` 实现 16000 字符（配置可调）的结构化最小安全网截断，并补充分级截断标记。

- 平时原样透传核心返回；只有超过阈值才裁。
- question 帖保留问题+已采纳答案；按回答/discussion 整块丢弃尾部，不切碎追问链；knowledge/article 按段落边界收尾。
- 核心 `url`/`truncated`/`answersTaken`/`answersTotal` 原样透传；新增 `charTruncated`、`retainedAnswers`、`droppedDiscussionCount`。
- 阈值取配置 readMaxChars。

验收：
- [ ] 未超阈值的输出与核心返回完全一致
- [ ] 超阈值时按整块丢弃并正确给出 charTruncated/retainedAnswers/droppedDiscussionCount
- [ ] 核心 url/truncated/answersTaken/answersTotal 在任何截断情况下都不被改写
