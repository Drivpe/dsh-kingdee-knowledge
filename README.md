# dsh-kingdee-knowledge

极简、零第三方运行时依赖的金蝶云社区检索 DSH 单包插件，让 AI 在对话中主动检索金蝶官方知识库、问答帖与社区文章，阅读全文并给出带可点原文链接的回答。

## 核心能力

- **两个 AI 工具**：
  - `kingdee_search`：支持最多 7 路关键词并发检索，按给词顺序 + 上游名次去重保序，同帖多回答自动合并，问答自动拼出可点长链接，支持产品线过滤与上游假 200 / 100 字硬闸识别。
  - `kingdee_read`：读取 `knowledge`、`question`、`article` 全文纯文本；问答自动按采纳优先排序并展开前 5 条回答详情，支持超长字符截断。
- **内置 `kingdee-knowledge` Skill**：自动引导 AI 识别金蝶产品线、按区分度拆词、先搜后读并附带原文链接。
- **进程内内存缓存**：默认 120 秒 TTL、上限 256 条，同时覆盖 `search` 与 `read`；并发相同请求自动单飞合并，失败不缓存。
- **前台配置表单**：在 DSH 的 **Plugins** 页本插件详情中可直接调整 3 项参数，保存后原地生效，无需重启。
- **双入口**：DSH 和 MCP 共用工具定义和检索逻辑，零第三方运行时依赖（仅声明 DSH 宿主可选 `peerDependencies`），预构建产物 `lib/` 随仓库提供，支持 Git 免构建直装。

## 快速安装（DSH 插件）

在 DSH 界面中按以下 3 步完成安装（Git 免构建直装，无需手动编译或批准构建脚本）：

1. 打开 DSH 左侧栏 **Plugins（插件）**，点击右上角 **Add plugin（添加插件）**。
2. 在输入框中填写本仓库 Git 地址（任选一种写法）：
   - `github:Drivpe/dsh-kingdee-knowledge`
   - `git+https://github.com/Drivpe/dsh-kingdee-knowledge.git`
3. 点击确认安装，在插件列表中开启 **金蝶云社区检索（`kingdee-knowledge`）** 开关即可生效；如需修改默认产品线、缓存时长或截断上限，直接点进该插件详情页保存即可原地生效。

> 本地开发调试也可在 **Add plugin** 中直接填写本机仓库的绝对路径。

## WorkBuddy / 通用 MCP 一键接入

### 方式一：复制提示词让 AI 自动安装（最省事，推荐分发）

直接把下面这段话发给同事，复制到 WorkBuddy（或 Claude Code / Cursor）对话框发送即可自动完成配置与验证：

```text
帮我安装并配置金蝶云社区检索工具（仓库 https://github.com/Drivpe/dsh-kingdee-knowledge）：
1. 检查本机 Node.js（需要 >= 22）和 npx 是否可用，如未安装先引导我安装 Node.js 22+；
2. 将 MCP Server `kingdee-knowledge` 写入我的 MCP 配置：command 为 `npx`，args 为 `["-y", "github:Drivpe/dsh-kingdee-knowledge"]`；
3. 下载仓库里的 `SKILL.md`（https://raw.githubusercontent.com/Drivpe/dsh-kingdee-knowledge/main/SKILL.md）并导入为本地 Skill `kingdee-knowledge`；
4. 完成后调用 `kingdee_search` 检索“凭证审核”验证安装是否生效。
```

### 方式二：手动粘贴 MCP 配置

本包同时内置零依赖 stdio MCP 入口（`lib/mcp.js`），可在 WorkBuddy、Claude Code、Cursor 等支持 MCP 的客户端中免克隆一键接入，直接注册 `kingdee_search` 与 `kingdee_read` 两个工具：

```json
{
  "mcpServers": {
    "kingdee-knowledge": {
      "command": "npx",
      "args": ["-y", "github:Drivpe/dsh-kingdee-knowledge"],
      "env": {
        "KINGDEE_DEFAULT_PRODUCT_ID": "93",
        "KINGDEE_CACHE_TTL_S": "120",
        "KINGDEE_READ_MAX_CHARS": "16000"
      }
    }
  }
}
```

> `env` 为可选项，不填即使用上述默认值。建议配合仓库根目录的 [SKILL.md](./SKILL.md) 导入客户端 Skill，引导模型按产品线编号拆词并附带原文链接。

## 前台配置项

在 DSH **Plugins** 页点击 **金蝶云社区检索**，可在详情页直接修改以下 3 项配置（均为实时生效）：

| 配置项 | 默认值 | 说明 |
| --- | --- | --- |
| 默认产品线编号 (`defaultProductId`) | `93` | 未显式指定产品线时的默认过滤值（见下表） |
| 内存缓存时长 (`cacheTtlS`) | `120` | 单位秒；设为 `0` 关闭缓存 |
| 全文截断上限 (`readMaxChars`) | `16000` | 单篇 `kingdee_read` 返回体超过该字符数时截断尾部 |

### 产品线编号表

| 编号 | 产品线 |
| --- | --- |
| `93` | 金蝶云·星空旗舰版（默认） |
| `87` | 金蝶云·苍穹 |
| `1` | 金蝶云·星空企业版 / 标准版 |
| `2` | 星空侧二开问答专区 |
| `0` | 不过滤产品线（跨产品检索时使用） |

## 使用前提与限制

- **检索范围**：关键词通过 HTTPS 查询参数发往 `vip.kingdee.com/api/search`。每词取第一页 10 条；整页无可读条目且 `last=false` 时仅追加第二页。只读知识、问答和文章，不返回课程。社区排序和收录范围不由插件控制。
- **排查空结果**：先检查 `errors`、`product`，再尝试短关键词。指定产品线无命中时可显式传 `product: 0` 对照，需核对版本。缺少列表或有匹配却无可读结果时报告错误。按产品线和单个关键词复用非空命中，空结果或失败在下次调用时重查，不自动循环重试。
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
