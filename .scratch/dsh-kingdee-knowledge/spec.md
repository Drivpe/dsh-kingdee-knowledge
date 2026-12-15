<!-- DSH-FORMAT: md-v1 -->
<!-- DSH-TITLE: 规格：金蝶社区检索 DSH 插件（TS 核心 + DSH 适配单包） -->
<!-- DSH-STATUS: ready-for-agent -->
<!-- DSH-LABELS: ready-for-agent -->
<!-- DSH-IDEMPOTENCY-KEY: dsh-kingdee-knowledge-spec -->
<!-- DSH-CREATED: 2026-12-15T07:00:00.000Z -->
# 规格：金蝶社区检索 DSH 插件（TS 核心 + DSH 适配单包）

## Problem Statement

用户在 DSH 对话里询问金蝶产品（星空旗舰版、苍穹、星空企业版/标准版、星空侧二开问答专区等）的配置、操作、报错、字段等问题时，agent 缺少一个可靠、可追溯的官方知识来源。现有的金蝶检索内核是 Python 命令行工具，需要外部安装、子进程调用与命令模板配置，在 DSH 中安装和首次配置链路复杂，且无法作为单包插件随 DSH 插件机制一起构建、安装和配置。用户需要的是：一个装在 `kingdee-knowledge-kit` 里的单包 DSH 插件，把金蝶云社区检索作为两个 agent 工具暴露出来，并随包提供一份检索规范，让 agent 能主动检索、挑选、全读并给出带原文链接的回答。

## Solution

把 Python 金蝶检索内核全量重写为 TypeScript，并入本仓一个 package（包名 `dsh-kingdee-knowledge`），该 package 既是检索核心，也是 DSH 插件。

- 核心层导出函数式 `search(keywords, product)` / `read(id, kind)`，不绑定宿主，按对外契约返回规范 JSON；保留原 Python 核心的行为语义而不要求逐字等价。
- DSH 适配层在同一包内注册两个工具 `kingdee_search` / `kingdee_read`，以及一份 `kingdee-knowledge` skill（产品线识别表、拆词规范、回答规范与引用规则）。
- 插件在 Plugins 页的 bundle 页提供自带配置表单，可调 5 项参数（默认产品线、缓存 TTL、缓存最大条数、单请求超时、read 截断上限），全部原地生效。
- 插件进程内提供短 TTL 缓存，键为 (keywords, product)；`kingdee_read` 对长全文做结构化尾部截断，保留核心的 url/truncated/answersTaken/answersTotal 语义并补充分级截断标记。
- 工具调用失败时 core 错误原样抛出，不静默降级、不退网页搜索、不自动重试掩盖；安装与激活失败交给 DSH 原生失败面，README/meta.description 写清前提。

## User Stories

1. As a DSH 用户, I want 在 Plugins 页通过本地路径安装 `kingdee-knowledge-kit` 单包插件, so that 我无需安装 Python、无需配置命令模板即可获得金蝶检索能力。
2. As a DSH 用户, I want 插件激活后在支持 skill 的 preset（standard/ptc/cordis）中能看到并触发 `kingdee-knowledge` skill, so that agent 按统一规范主动检索金蝶资料。
3. As a DSH 用户, I want 在 Plugins 页该插件的 bundle 页直接修改 5 项配置并立即生效, so that 我不用改 `cordis.patch.yml` 也不用重启插件。
4. As a DSH 用户, I want 修改配置的非法值被拒绝并保留原有效配置, so that 不会静默套用坏配置。
5. As a DSH 用户, I want 安装失败、激活失败或 skill 不可见时能看到 DSH 原生错误与修复指引, so that 我知道是版本不兼容、构建产物缺失、依赖未装还是目标 preset 没挂 skill 工具。
6. As a DSH 用户, I want 每次对话里 agent 在问到金蝶问题时主动调用 `kingdee_search` 检索金蝶云社区, so that 回答基于官方内容而不是模型记忆。
7. As a DSH 用户, I want agent 先看 `kingdee_search` 返回的帖子级标题清单、再自己决定读哪几篇, so that 挑选权留给模型、检索过程可解释。
8. As a DSH 用户, I want `kingdee_search` 支持多个检索词、每词一路并按给定顺序保序返回, so that 不同关键词能召回不同文档且结果顺序稳定。
9. As a DSH 用户, I want 检索词默认只使用我刚推断出的产品线（默认 93 星空旗舰版，可显式指定 87/1/2/0）, so that 语料与产品线匹配、不会拿错产品线语料作答。
10. As a DSH 用户, I want 超过 100 原始字符的检索词返回明确的 QueryTooLong 错误而不是被静默截断, so that 我知道要改词而不是误以为官方没资料。
11. As a DSH 用户, I want 空白词被丢弃、超上限的词按序取前 7 个并写明丢了几条（ keywordsDropped/scanNote ）, so that 召回缺失的原因可从返回体看出。
12. As a DSH 用户, I want 同一帖的多条回答在清单里合并成一条帖子级条目（id 即帖子号）, so that 清单不重复、挑一篇就能读到完整帖子。
13. As a DSH 用户, I want 结果顺序只由「首次命中路序 + 路内上游名次」决定、没有任何算法评分或重排, so that 排序完全来自上游官方综合排序。
14. As a DSH 用户, I want 某一路上游失败时其他路照常返回并在 `routeErrors` 中标出失败路, so that 单路故障不会拖垮整次检索。
15. As a DSH 用户, I want 上游返回「假 200」（HTTP 200 但 body 带 errorCode）时被识别为 UpstreamError 而不是无结果, so that 查询被拒绝不会被误判成没有资料。
16. As a DSH 用户, I want 程序缺陷穿透为内部错误而不是被伪装成上游故障, so that 可重试的上游问题和代码 bug 可以区分。
17. As a DSH 用户, I want 上游罕见类型（课程/学习路径/专题/直播等）默认放入 `other` 档隐藏并通报 `otherSkipped`/`scanNote`, so that 清单信噪比高且隐藏量可见；需要时可显式打开。
18. As a DSH 用户, I want `other` 档条目不提供网页链接、`knowledge`/`article`/`question` 按链接政策给链接，`question` 只用带回答号的 `/questions/<帖号>/answers/<回答号>` 长形式, so that 不给出死链或形状错误的链接。
19. As a DSH 用户, I want 问答链接的回答号优先取采纳回答、否则取上游首条、给不出就不给链接, so that 清单与 read 侧对同一帖给出一致且可点的链接。
20. As a DSH 用户, I want `kingdee_read` 支持 knowledge、question、article 三种全文读取，对 `other` 返回明确的 `unsupported_kind` 错误, so that 照抄清单 type 传入时得到准确提示而不是 bad kind。
21. As a DSH 用户, I want question 深读取回问题正文、采纳答案与全部回答（回答数上限 5 条逐条详情展开）, so that 问答帖内容完整且不过度请求。
22. As a DSH 用户, I want question 深读的 `truncated` 区分 `answer_limit` 与 `upstream_error`, so that 我知道该接受现状还是重试。
23. As a DSH 用户, I want 回答分页或详情展开部分失败时保留已取回的回答并标记 `upstream_error`, so that 已获取的数据不因一次抖动整包丢弃。
24. As a DSH 用户, I want `kingdee_read` 在全文超过 16000 字符时按结构整块丢弃尾部（question 保留问题+采纳答案、整块丢弃回答/discussion；knowledge/article 按段落收尾）并给出 `charTruncated` 等标记, so that 单次返回体量可控且不切碎内容块。
25. As a DSH 用户, I want `kingdee_read` 平时原样透传核心返回的 `url`/`truncated`/`answersTaken`/`answersTotal`, so that 核心语义不被适配层改写。
26. As a DSH 用户, I want 插件进程内缓存 (keywords, product) 结果、TTL 120 秒默认、失败绝不缓存、同键并发请求合并为一次上游调用, so that 重复提问省请求且不会缓存故障。
27. As a DSH 用户, I want 5 项配置都可在 bundle 页修改且修复后立即生效，不重启插件, so that 调整参数成本低。
28. As a DSH 用户, I want 工具调用失败时收到原始 core 错误（含错误码/提示）, so that 我知道是检索词超限、上游故障还是参数问题，且不会静默退化成网页搜索。
29. As a DSH 用户, I want `kingdee_search` 的 `effectiveProductId` 准确回显本轮实际生效的产品线（默认 93，显式 0 不过滤）, so that 我能核对本轮用了哪条产品线。
30. As a DSH 用户, I want search 结果的字段集按类型分四份（knowledge/question/article/other），类型不适用的键不出现, so that 我能区分「结构性不适用」与「上游没给值」。
31. As a DSH 用户, I want 核心契约（contract.json）随包作为单一真源，代码与测试都读同一份声明, so that 声明改动能真实反映到输出。
32. As a DSH 用户, I want 契约声明读取失败时 `contractCfgLoaded` 为 false 且链接回落「全部不给链接」, so that 我能分辨「没链接」与「没读到声明」。
33. As a DSH 开发者, I want 核心层可在公共入口用 mock 上游测试所有确定语义, so that 测试不发真实网络请求且能稳定回归。
34. As a DSH 开发者, I want 插件层可用最小 fake ctx 测试 apply(ctx, config) 注册的工具、skill 与配置读取, so that 不依赖真实 DSH 进程也能验证适配层。
35. As a DSH 开发者, I want 旧 Python 行为基线 JSON 复制进包内作为参考夹具留档但不作硬判据, so that 仍可对照历史行为但不阻碍按优化方向重构。

## Implementation Decisions

### 包与仓库边界

- 单包合一：TS 核心与 DSH 适配层放在本仓 `kingdee-knowledge-kit` 的一个 package 中，包名 `dsh-kingdee-knowledge`；不另建 `Kingdee-knowledge-core-ts` 独立仓。
- 包管理：pnpm + ESM + TypeScript；零运行时依赖（devDependencies 用于构建链、类型与测试，不算运行时依赖）；测试用 Node 内置 test runner。
- 开发期先 `pnpm install && pnpm build` 产出编译后 JS（`lib/`），再用 `plugin_manager install_bundle` 传本包绝对路径（link 安装，不跑构建脚本）；正式分发形态暂不定，后续走 npm 包或 tarball 预构建产物。
- 包的 `package.json` 声明 `dsh.bundle.patch`、`type: module`、`exports` 指向编译产物（至少包含 `.`、`./client`、`./locale/*.json`、`./icon`）与 `files` 覆盖 patch / locale / 详情文档 / icon / 全部运行时文件；`engines.dsh` 按当前运行版本（0.3.0-rc.2）写下界。
- DSH 提供的包（cordis、dsh-tools、dsh-skill 等）通过 peer/dev 依赖声明、不打包进运行产物；运行时依赖保持为零。

### 核心层接口与模块边界

- 核心只导出函数式 `search(keywords, product)` / `read(id, kind)`（返回规范 JSON 值，不绑定宿主）；`search` 的 `product` 默认值为声明里的 `productIds.default`（93），可用可选选项保留 `include_other`、`global`、`sorts_type` 等行为入口。
- 核心按职责模块化切分：`net`（HTTP 出口、超时、限速、错误分类五态）、`upstream`（上游响应归一与参数透传）、`manifest`（多路清单、保序、去重、帖级合并、链接政策唯一闸门）、`detail`（知识/问答/文章深读、回答条数截断）、`links`（链接模板、必需段规则、回答号选取、政策闸门）、`contract`（contract.json 副本读取与校验）、薄 `public`（search/read 入口与投影）。Python 的 CLI 不搬。
- 核心自带 `contract.json` 副本作为单一真源（标注来源与同步日期）；代码与测试都读它，不跨仓引用旧仓文件。old contract 版本 v6.9 的键集、产生默认值、limits、产品线编号表、链接政策原样承接。
- 核心不生成任何检索词：调用方给什么词就逐字逐序发什么；每词一路；重复词去重；超上限（7）按调用方顺序取前 N 并在 `keywordsDropped` 与 `scanNote` 通报；空白词丢弃且可见；全空白/空输入报错。
- 100 原始字符硬闸：`search` 对每个检索词按原始字符长度（含标点空格换行）校验，超限抛出带 `original`/`clamped`/`limit` 的 `QueryTooLong`，绝不静默截断；发往上游前按上限压回。
- 产品线两态：不传/undefined 使用声明默认 93；显式 0 表示不过滤且必须省略上游 `productIds` 参数；内核不做任何字面产品线推导；`effectiveProductId` 等于调用方有效传入值。
- 上游假 200：HTTP 200 但 body 带 errorCode 时抛出 `UpstreamError`（code + 截断到 200 字符的 message）。
- 错误分类五态单一来源：UpstreamError、传输层错误（网络不可达/超时/连接错误/TLS 等对应 OSError 类）、JSON 解析错误、HTTP 协议层错误（IncompleteRead/BadStatusLine 等，对应 HTTPException，非传输层子类而需单列）、BudgetExhausted；程序缺陷（TypeError/ReferenceError 等）不得被归为上游故障，必须穿透为内部错误。
- 零算法排序：清单顺序严格为（首次命中路序，路内上游名次）；`hitRoutes` 与 `routes` 为纯信息字段，不参与排序。
- 并发保序：多路检索、问答分页、逐条详情三处使用同一有序并发机制：成功结果按键归位、局部上游失败按键收集、程序缺陷按最小键确定性重抛。
- 搜索侧：每路固定 `pageSize` 10 条、只发 1 次请求、不跨页扫描；丢弃顶层已废止字段（如 total/routesDegraded 等）。
- 上游响应归一：NFKC 折叠 + trim + 小写处理 `entity-type`；`answer` → `question` 全仓唯一映射点；问答条目的 id 取帖子号（questionId），回答号保留供链接选取；标题按优先级降级链解析并对 HTML 做纯文本化；正文片段（snippet）截到 400 字符、问题正文（questionBody）截到 500 字符、products 取前 3；三类都保留 `comments`；未知类型归入 `other` 并保留 `upstreamType`/`resourceType` 与 `xId` 去重兜底。
- 清单去重与合并：去重键为 `type:id`（`other` 必须带 `upstreamType`）；同帖多条回答合并为帖子级条目：`adopted` 任一侧有值则取或、两侧均无值则保持缺失（不得合成 false）；`answersCount`/`comments`/`supports` 取最大值；`snippet`/`products`/`questionBody` 取首个非空；question 的 url 用该帖回答候选集按「采纳优先 → 上游首条 → 无」重算。
- 清单投影：search 顶层键按 `topKeys` 声明投影（注入 `stats` 后再投影）；results 条目按公共 9 键 + 各 type 专属键白名单投影；禁止键（contentText/fusedScore/chunks/contentLen/useful/views/updatedAt/questionId）不得出现在条目里；`stats` 含 upstreamCalls 与 elapsedMs。
- 链接单一闸门：链接模板只存在于 `links` 模块；`compose_url` 只负责数据形状，`link_for_item` = `compose_url` + 政策闸门；清单侧唯一闸门在 manifest 投影阶段，read 侧唯一闸门在 `link_for_item` 调用处。`question` 仅长形式 `/questions/<帖号>/answers/<回答号>`，必需段缺失则不回落短形式、不给链接；回答号选取为采纳优先→上游首条，各段先归一化再判空。
- 链接政策：knowledge/article/question 给链接，other 不给链接（other 保留上游 url 但由政策闸门抑制）。
- `other` 默认隐藏并在 `otherSkipped` 与 `scanNote` 通报数量；显式打开时返回带 `upstreamType`/`resourceType` 的条目（仍无链接）。
- read 侧：knowledge/article 读取详情并输出全文纯文本（HTML 纯文本化）、products 最多 3、url 按 links 规则；question 取问题详情 + 回答列表（先取第 1 页拿 totalPages，再并发取剩余页并按页号归位；回答按采纳优先稳定排序；只对前 `maxDetail`（5）条展开逐条详情，其余保持列表摘要）；`truncated` 两值为 `answer_limit` 与 `upstream_error`，详情失败时置 `upstream_error` 并保留已取数据；`answersTaken`/`answersTotal` 恒在；`other` 为合法 kind 但无全文端点，抛出 `InternalError` 且 `code` 为 `unsupported_kind`；未知 kind 或缺失 id 抛出 `InternalError`。
- read 投影按返回体自身键序过滤，只保留声明允许的键（公共键 + 按类型键 + question 条件键），缺键不产出而不崩溃（url 键序保持在 contentText 之后、isSolved 之前）。
- 声明读取失败时使用内置兜底（全部不给链接等），顶层 `contractCfgLoaded` 必须为 false 以让调用方区分「没链接」与「没读到声明」。
- 限速与运行参数默认值沿用契约：burst 7 / rps 5 / jitter [40,220]ms / maxDetail 5 / requestTimeoutS 20 / totalDeadlineS 0 / cacheTtlS 0 / cacheMaxEntries 256 / keepalive true；核心默认不开启缓存（cacheTtlS=0），插件层负责进程缓存。

### DSH 适配层

- 同一包内 Host 入口导出 `apply(ctx, config)`（Cordis 插件形态），通过 `ctx.tools.register(defineTool(...))` 注册两个工具：`kingdee_search`（参数：检索词列表、可选产品线、可选 include_other 等）与 `kingdee_read`（参数：id、kind）；execute 返回规范化 JSON 值，失败直接 throw core 错误。
- 工具 description 与参数说明写清三步解耦（清单→挑选→全读）、产品线默认 93 与编号表、100 字硬闸、长度/截断语义、失败不降级等对模型可见的约束；模型可见输出由 output.render 决定。
- 同包通过 `ctx.skills.registerProvider()` 注册全局层 skill `kingdee-knowledge`：包含产品线最小表（93 星空旗舰版 / 87 苍穹 / 1 星空企业版/标准版 / 2 星空侧二开问答专区 / 0 不过滤，仅收已证实口语别名并带来源与验证日期）、拆词判据（区分度决定成败，整句保留一路、稀有标识符单独成路、避免泛词各自成路、保序）、回答规范与引用规则（照抄原始 url、三类都给链接、url 为 null 时只给标题与出处）、召回不足时明说；不包含未证实的业务术语翻译表。
- skill 可见性前提写进 README/meta.description：目标 preset 必须挂 `@deepseek-ai/dsh-tool-skill`（standard/ptc/cordis 有，minimal/chat 没有）。
- Host `Config` schema 含 5 个 `.volatile()` 字段（调用时读取）：默认产品线 `defaultProductId`（默认 93，可选 87/1/2/0）、缓存 TTL `cacheTtlS`（秒，默认 120，0=关）、缓存最大条数 `cacheMaxEntries`（默认 256）、单请求超时 `requestTimeoutS`（秒，默认 20）、read 截断上限 `readMaxChars`（字符，默认 16000）。不开放 100 字硬闸、maxKeywords(7)、每路 10 条、truncated 枚举、总预算、rare 收录、限速参数与上游地址。
- Client 半（`dsh.client` + client.js）向 `plugins.bundle.config` 槽位（key 为包名 dsh-kingdee-knowledge）注册自带配置表单，显示在 Plugins 页该 bundle 页描述与行之间；写回配置走 `ctx.configEditor.edit()`，不直接改 `cordis.patch.yml`；表单只做展示与暂存，保存才写入，离开页面丢弃暂存。
- 插件进程内缓存：键为 (keywords, product)，放插件 Host 进程（core 缓存保持默认关）；TTL 使用单调时钟，默认 120s，0 关闭；失败绝不缓存、原样抛出；同键并发请求单飞合并，等待者共享结果或错误；容量上限取配置。
- `kingdee_read` 截断：阈值取配置 `readMaxChars`（默认 16000 字符）；作为最小安全网，平时原样透传核心返回，只有超过阈值才裁；按结构整块丢弃尾部——question 保留问题+已采纳答案，按回答/discussion 整块丢弃且不切碎追问链；knowledge/article 按段落边界收尾；核心 `url`/`truncated`/`answersTaken`/`answersTotal` 原样透传，额外新增 `charTruncated`（是否发生字符截断）、`retainedAnswers`（保留下来的回答数）、`droppedDiscussionCount`（被丢弃的追问链数量）。
- 失败面：安装/激活失败交给 DSH 原生失败面（plugin_manager 返回的 application/warnings/error/nextStep、Plugins 页错误码与构建脚本审批），插件不另做启动 probe；README/meta.description 写清先构建再有编译产物、engines.dsh 范围、零运行时依赖、skill 可见性 preset 前提、本地 link 安装改代码需重建并 recompose；工具调用期 core 错误原样抛出，不静默降级、不退网页搜索、不自动重试掩盖。
- 显示元数据：locale 中英 `meta.title`/`meta.description`，icon 合法可用，详情文档可缺省使用 README；导出 `./locale/*.json` 与 `./icon`。

### 验收与验证

- 不做正式验收方案：不建用例库、不写检查脚本、不做回归验证；四条依赖模型行为的标准（主动调工具、多路拆词、结论带可点原文链接、召回不足明说）不专门验收、不专门留档，需要时从 DSH 会话日志/Trajectory 页查看。
- 确定性部分由自动测试覆盖：核心对外契约、链接政策、错误分类、100 字硬闸、产品线判定、截断与字段键集等按核心语义测试；数量不追旧 Python 的 51 条；网络用 mock 上游。

## Testing Decisions

- 好的测试只验证外部可观察行为，不绑定内部实现细节；每个测试可独立重跑，不依赖真实网络与真实 DSH 进程。
- 两条测试接缝（用户已确认）：
  1. 核心层测试接缝：在公共入口 `search(keywords, product)` / `read(id, kind)` 上测试，上游 HTTP 通过可注入的替代实现（mock 上游）替换，验证返回的规范 JSON 的键集、键序、字段值、错误类型与 partial failure 语义。
  2. 插件层测试接缝：在插件入口 `apply(ctx, config)` 上用最小 fake ctx 测试（记录注册的 `kingdee_search`/`kingdee_read` 工具与 skill provider、模拟 volatile 配置读取），工具输出渲染函数单独测试。
- 核心测试覆盖模块与主题：契约加载与投影、产品线默认/显式 0 省略 productIds、检索词校验与 100 字硬闸、空白/去重/上限与 keywordsDropped、保序与零算法排序、帖子级合并与 adopted/counts/url 选取、链接政策与长形式 URL、other 隐藏/显示、上游假 200 与五类错误分类、程序缺陷穿透、routeErrors 与部分失败、read 三档字段集与键序、问答分页/详情展开/回答截断/truncated 两值/部分失败保留、HTML 纯文本化、标题降级链、stats。
- 插件测试覆盖模块与主题：注册工具名称与 defineTool 形态、skill provider 候选项与 skill 内容、Config schema 默认值与 volatile 声明、5 项配置被调用时读取、进程缓存 TTL/容量/失败不缓存/单飞合并、kingdee_read 16000 字符结构截断边界与新增标记、core 错误原样抛出。
- 测试框架：Node 内置 test runner；不使用外部测试框架作为运行时依赖。
- 旧基线 JSON（84,803 B / 41 场景）复制进包内作参考夹具留档，不作硬判据；新测试按契约语义自行编写。

## Out of Scope

- WorkBuddy MCP 适配层（本包只管 DSH，WorkBuddy 另图处理）。
- Python 核心仓的改写 / fork / 分支；Python 仓仅作行为对照与契约来源。
- 独立的 `Kingdee-knowledge-core-ts` 仓库（已由单包合一决定废弃）。
- CLI 命令行入口（Python 的 CLI 是薄壳，不搬）。
- 正式分发形态（npm 包名/registry 或 tarball）待后续再定。
- Web UI / 对话内卡片渲染 / 设置面板（除 Plugins 页 bundle 页的自带配置表单外）。
- 正式验收方案、用例库、检查脚本、模型行为回归与 skill 遵循度评测。
- 插件自动构建、自动安装依赖；开发期由开发者先 pnpm install && pnpm build。
- 检索词生成/拆词由插件内部完成（拆词权仍在调用层模型 + skill，core 原样发送）。
- 未证实的业务术语翻译表、产品线间同义词映射。

## Further Notes

- 本规格综合两张 wayfinder 图的结论：`kingdee-dsh-plugin` 地图的 5 张决策票（产品线术语与 skill、进程内缓存、kingdee_read 截断、插件安装与首次配置、验收观察方式）与 core-ts 地图的 4 张决策票（行为契约清点、契约等价判据、工程骨架与模块边界、基线与回归迁移路径）。
- 关键事实证据见 `.scratch/kingdee-dsh-plugin/research/01` 至 `05` 与 `.scratch/core-ts/research/01-行为契约与基线清点.md`；契约来源为旧内核仓 `src/kd/contract.json` v6.9 与 `docs/contract-rationale.md`、ADR 0013/0016/0018/0020。
- 旧行为基线位于旧内核仓 `tests/baseline/public-behavior-baseline.json`（84,803 B / 41 场景），旧离线回归实跑 51 条；两者仅作参考，不作硬判据。
- 领域词汇沿用旧内核契约用语：清单（manifest）、帖子级条目、深读（read/detail）、链接政策、回答条数截断、truncated 两值枚举、假 200、five-state 上游失败分类、产品线编号。
- 本仓当前不是 git 仓（2026-12-15 初始化）；规格与实施票放在 `.scratch/dsh-kingdee-knowledge/` 下。
- 已拆成 9 张实施 issue：`.scratch/dsh-kingdee-knowledge/issues/01`–`09`（拆法与阻塞边已由用户确认）。
