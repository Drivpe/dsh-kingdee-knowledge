# dsh-kingdee-knowledge

极简、零第三方运行时依赖的金蝶云社区检索 DSH 单包插件，让 AI 在对话中主动检索金蝶官方知识库、问答帖与社区文章，阅读全文并给出带可点原文链接的回答。

## 核心能力

- **两个 AI 工具**：
  - `kingdee_search`：最多并发检索 7 个关键词。合并同一条目后按多路排名排序，返回标题、摘要、原文链接和命中来源。
  - `kingdee_read`：读取知识、问答和文章。正文保留图片位置、关联链接和代码缩进，长文可以续读。问答优先返回采纳回答。
- **内置 `kingdee-knowledge` Skill**：优先查设置的产品线，先搜后读并附带原文链接。
- **进程内内存缓存**：默认 120 秒 TTL、上限 256 条，同时覆盖 `search` 与 `read`；并发相同请求自动单飞合并，失败不缓存。
- **前台配置表单**：在 DSH 的 **Plugins** 页本插件详情中可直接调整 3 项参数，保存后原地生效，无需重启。
- **免构建安装**：仓库自带编译产物，DSH 直接加载插件、内置技能和配置表单。

## 快速安装（DSH 插件）

在 DSH 界面中按以下 3 步完成安装（Git 免构建直装，无需手动编译或批准构建脚本）：

1. 打开 DSH 左侧栏 **Plugins（插件）**，点击右上角 **Add plugin（添加插件）**。
2. 在输入框中填写本仓库 Git 地址（任选一种写法）：
   - `github:Drivpe/dsh-kingdee-knowledge`
   - `git+https://github.com/Drivpe/dsh-kingdee-knowledge.git`
3. 点击确认安装，在插件列表中开启 **金蝶云社区检索（`kingdee-knowledge`）** 开关即可生效；如需修改默认产品线、缓存时长或截断上限，直接点进该插件详情页保存即可原地生效。

> 本地开发调试也可在 **Add plugin** 中直接填写本机仓库的绝对路径。

> 从 0.2.0 起，本包仅作为 DSH 插件加载，不再提供命令行程序。原有 DSH 安装方式和配置不变。

## 前台配置项

在 DSH **Plugins** 页点击 **金蝶云社区检索**，可在详情页直接修改以下 3 项配置（均为实时生效）：

| 配置项 | 默认值 | 说明 |
| --- | --- | --- |
| 默认产品线编号 (`defaultProductId`) | `93` | 未显式指定产品线时的默认过滤值（见下表） |
| 内存缓存时长 (`cacheTtlS`) | `120` | 单位秒；设为 `0` 关闭缓存 |
| 全文截断上限 (`readMaxChars`) | `16000` | 每次读取的 JSON 字符上限，包含元数据和转义字符。设为 `0` 不限。 |

### 产品线编号表

提问或追问时无需确认产品线或版本。AI 优先查你指定的产品线，未指定时省略 `product`，使用 `defaultProductId`。搜不到相关结果时，AI 可以自行换线或跨线检索（`product: 0`），不会改动默认设置。如果你说“只查苍穹”，AI 就只在苍穹内检索。

| 编号 | 产品线 |
| --- | --- |
| `93` | 金蝶云·星空旗舰版（初始值） |
| `87` | 金蝶云·苍穹 |
| `1` | 金蝶云·星空企业版 / 标准版 |
| `2` | 星空侧二开问答专区 |
| `0` | 不过滤产品线（跨产品检索时使用） |

## 工具返回值（0.3.0）

`kingdee_search` 默认返回 10 条，可用 `limit` 指定 1 至 30 条。多路命中按倒数排名融合，单个关键词对同帖只计一次 `1 / (60 + 排名)`，同分按首次出现顺序排列。`matched` 是返回的 `keywords` 数组中的下标，从 0 开始。`total` 只统计本次取到的去重候选，`returned` 是本页条数。`hasMore` 为真时保持关键词、产品不变，把 `nextOffset` 传给 `offset`。

把搜索结果的 `type` 和 `id` 分别传给 `kingdee_read` 的 `kind` 和 `id`。ID 始终按字符串传递。`contentText` 中的 `[图1]` 和 `[链接1]` 分别指向同一段的 `images` 和 `references`，按 `index` 查找。工具只返回图片地址，不识别图中文字。有 `kind` 和 `id` 的引用可以直接续查。

问答的 `answerLimit` 默认为 5，允许 1 至 5。`answers` 中每条回答带独立 `url`，采纳回答用 `bestAnswerId` 指向。`truncated: "answer_limit"` 表示还有其他回答，`upstream_error` 表示只拿到部分内容，原因见 `answersError`。

`maxChars` 可临时降低阅读上限。出现 `charTruncated` 时，把 `nextOffset` 传给同一条目的 `offset`，保持 `answerLimit` 不变。偏移量按正文、回答、各自追问的文本顺序计算，单位为 UTF-16 码元。预算不足以容纳元数据和一个完整字符或图片链接时，请提高上限。翻页依赖相同的上游内容，缓存过期后内容可能变化。

从 0.2.x 升级时，搜索不再返回 `questionBody`、`comments` 和 `supports`。问答的 `bestAnswer` 改为 `bestAnswerId`，正文只在 `answers` 中返回一次。`updatedAt` 使用 `YYYY-MM-DD`。`module` 表示业务模块，不再混入产品名称。

## 使用前提与限制

- **检索范围**：关键词通过 HTTPS 查询参数发往 `vip.kingdee.com/api/search`。每词取第一页 10 条；整页无可读条目且 `last=false` 时仅追加第二页。只读知识、问答和文章，不返回课程。社区排序和收录范围不由插件控制。
- **排查空结果**：检查 `errors`，以返回的 `product` 为准。文章标了多个产品时，按原文核对适用范围。缺少列表或有匹配却无可读结果时报告错误。按产品线和单个关键词复用非空命中，空结果或失败在下次调用时重查，不自动循环重试。
- **长期使用**：不要提交客户名称、真实单号、凭据或未脱敏日志。插件不需要登录，不主动持久化搜索结果；宿主、模型提供方和上游可能留有记录。社区接口可能变更或限流，请遵守站点条款，遇到限流暂停请求。社区回答需对照产品版本和官方文档验证。

- **Skill 可见性**：`kingdee-knowledge` skill 需要当前对话所选 preset 挂载了 `@deepseek-ai/dsh-tool-skill`（`standard`、`ptc`、`cordis` 支持；`minimal` 与 `chat` 不含 skill 工具，但仍可手动让 AI 调用 `kingdee_search` / `kingdee_read`）。
- **版本要求**：Node.js `>= 22`，DSH `>= 0.3.0-rc.2 < 0.4.0-0`。
- **失败策略**：上游报错、超时、关键词超过 7 个或单路超过 100 字符时直接返回明确错误，不静默降级、不自动编造链接。

## 本地开发

```bash
pnpm install
pnpm build   # 编译 src 下的 TypeScript 到 lib/（src/client.js 直接作为 ./client 入口）
pnpm test    # 运行 Node 内置测试（mock 上游，零网络请求）
```

> 推送到 Git 供他人安装前，请先执行 `pnpm build` 确保 `lib/` 产物为最新并一并提交。
