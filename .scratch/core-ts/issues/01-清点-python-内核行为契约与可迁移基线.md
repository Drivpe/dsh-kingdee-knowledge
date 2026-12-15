<!-- DSH-FORMAT: md-v1 -->
<!-- DSH-PARENT: 00 -->
<!-- DSH-LABELS: wayfinder:research -->
<!-- DSH-IDEMPOTENCY-KEY: core-ts-child-01 -->
<!-- DSH-CREATED: 2026-11-29T12:02:05.065Z -->
<!-- DSH-ASSIGNEES: lead -->
# 01: 清点 Python 内核行为契约与可迁移基线

Type: research

Status: resolved
## Question

一手清点 kingdee-knowledge-core 的对外行为契约与验证资产：contract.json 的键集/产品线表/limits；ADR 0013/0016/0018 的不变量；67 条离线回归与 84KB 行为基线各自钉住什么；哪些模块（_net/_upstream/_manifest/_detail/_links）必须逐行搬、哪些（cli.py）可省。产出一份 research 笔记，带 path:line 证据。本票只报事实，不决定 TS 工程形态。

## Comments

### local — 2026-11-29T12:09:27.126Z
## 结论（research 已交付）

笔记：[research/01-行为契约与基线清点.md](../research/01-行为契约与基线清点.md)（164 行，逐条 path:line）。

一句话结论：TS 重写须守住的是 contract.json 四份键集/默认 93/100 字硬闸与 limits；ADR 0013/0016/0018 的原样发词、保序、零算法排序、链接单一闸门、truncated 两值枚举；_net 假 200 + OSError 五态 + IncompleteRead 单列、_upstream 形状归一、_manifest 保序与政策唯一闸门、_detail 回答条数截断、_links 链接归属。cli.py 是读 contract.json 的薄 adapter，可省。

两处事实纠偏（请后续票据此）：① 离线回归实跑 **51 条**（51/0），票面「约 67 条」是已废止的再导出数；② 84,803 B 基线是 **41 场景**（search 22 / read 12 / CLI 7），冻结真实输出 + 键序 + 上游 URL 清单。另：ADR-0013:161-167 与现行代码 _manifest.py:466-472 对 effectiveProductId 口径不一致，笔记已并列记录——按票 02「优化优先、不必逐字等价」的方向，TS 核可择一并确保自洽。

本票只报事实，据此关闭。

## Answer

research 完成，事实笔记已落盘并核对

## 进度

- 进度：100%（2026-11-29T20:09:27+08:00）：research 子代理交付 164 行笔记；核对两处事实纠偏（51 条离线回归、41 场景基线）
