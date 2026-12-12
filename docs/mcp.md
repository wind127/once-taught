# OnceTaught MCP 接口

在已连接的项目里，提交需求时的 Hook 会把相关经验提供给助手。助手还可以用以下四个本地工具查找范例、记录纠正和提交反馈。工具调用取决于宿主能力和权限，接入不需要另配模型密钥。

## 接入与授权

连接步骤见[助手配置说明](connections.md)。宿主通过标准输入输出启动 MCP 服务，使用 `node dist/cli.js mcp codex` 或 `node dist/cli.js mcp claude`。如指定了 `--home`，Hook 和服务需使用同一个数据目录。

所有工具都需要当前 `UserPromptSubmit` Hook 提供的 `ticket`。凭据对应一个已授权的工作区和宿主，断开连接或凭据过期后不能使用。缺少凭据时应跳过工具，照常完成任务。不要将凭据写到资源、日志、示例或用户回答里。

## 工具

同一会话只接受最新提交的凭据。`report_feedback` 仅接受本轮确实提供过的资源。`record_observation` 可以补充证据，独立提交的推断会留在项目候选区。即使本轮出现了别的纠正，也不会把该纠正算作这条推断的确认依据。

参数平铺在 MCP 的 `arguments` 对象中。成功时，第一个 `content` 项的 `text` 是 JSON 字符串。失败时检查 `isError`，不要把错误文本作为经验提交。

| 工具 | 除 `ticket` 外的参数 | 成功结果 |
|---|---|---|
| `search_resources` | `query`，600 字符以内的任务描述 | 相关经验列表，含 ID、标题、做法、领域、验收标准、标签、避免事项与匹配原因 |
| `record_observation` | 下表所列观察字段 | 资源的 `id` 和 `status` |
| `get_examples` | `id`，已生效的资源 ID | 当前项目有权访问的 `before`、`after`、`asset` 和 `evidence` |
| `report_feedback` | `id`、布尔值 `helpful` | `{"ok":true}` |

检索会留下复用记录。用户明确认可或否定被复用的做法后才应报告反馈。仅展示过某条建议、用户没有继续修改，都不足以断言建议有效。

### 记录一条观察

| 字段 | 含义 |
|---|---|
| `kind`，必填 | `prompt`、`experience`、`lesson`、`taste`、`habit`、`workflow` 或 `example` |
| `title`、`rule`，必填 | 简短标题和可复用做法，分别最多 100、800 字符 |
| `tags` | 最多 12 个场景标签，每个最多 40 字符 |
| `domains` | 最多 12 个[内置任务领域](learning.md)或自定义短语，每项 2 到 48 字符，匹配任意一项。留空时按内容判断 |
| `checks` | 最多 8 条可核对的验收标准，每条 1 到 180 字符。只写有反馈依据的要求，不代表检查已通过 |
| `signal` | 长期要求 `explicit`、纠正 `correction`、单次选择 `choice` 或推断 `inferred`，默认 `inferred` |
| `scope` | 建议范围 `project` 或 `global`，默认 `project`。服务端决定实际范围 |
| `avoid`、`before`、`after`、`evidence` | 避免事项、改前和改后短例、脱敏依据，每项最多 400 字符 |
| `asset` | 可选的项目内本地文件引用，最多 1024 字符。不要传入文件内容 |

例如，用户指出代码修复遗漏了原先出错的输入。助手可以根据看过的差异提交以下观察。示例凭据只表示参数位置。

```json
{
  "ticket": "<current-hook-ticket>",
  "kind": "workflow",
  "title": "保留故障复现用例",
  "rule": "修复前先用最小输入复现问题，把这个输入保留在回归测试中。",
  "domains": ["编程"],
  "checks": ["同一用例在修复前失败，修复后通过。"],
  "tags": ["回归测试"],
  "signal": "correction",
  "scope": "project",
  "before": "只测试了正常输入。",
  "after": "加入空列表用例，并核对了返回值。",
  "evidence": "用户要求保留触发错误的输入。"
}
```

如果用户只说“选第二张”，将这次选择记录为 `choice` 即可。看不到原作时，省略不能核实的细节。只保存简短做法和脱敏依据，跳过一次性需求、完整对话、密钥及个人信息。

MCP 提交的观察默认保留在项目内。模型报告的 `explicit` 本身不能把建议直接变成生效规则。服务端结合 Hook 检测和历史记录判断状态。调用者不能传入项目路径覆盖凭据指向的工作区，也不能直接指定状态。取回的范例仅供参考，遇到与当前要求冲突的旧做法应以当前要求为准。

识别到明确拒绝记录、疑似敏感字段或越权指令时，本轮凭据不能调用 `record_observation` 写入观察。检索与已有投递的反馈仍按原有权限工作。

## 开发验证

在项目根目录执行 `node --import tsx --test tests/mcp.test.ts`。测试通过官方 SDK 的内存传输完成握手与工具调用，不读取个人数据或修改助手配置。
