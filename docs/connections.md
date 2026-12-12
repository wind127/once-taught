# 在同一个工作区接入 Codex 与 Claude Code

先在 OnceTaught 源码目录运行 `npm ci` 和 `npm run build`。选择一个你信任的项目根目录，以下示例使用 `../studio`。请替换成自己的路径。运行一个助手的命令只会启用该助手。

```sh
node dist/cli.js connect codex --workspace "../studio"
node dist/cli.js connect claude --workspace "../studio"
node dist/cli.js doctor codex --workspace "../studio"
node dist/cli.js doctor claude --workspace "../studio"
```

省略 `--workspace` 会使用当前目录。资料库默认位于 `~/.once-taught`。如需指定位置，请在每次调用时传入相同的 `--home`，或设置环境变量 `ONCE_TAUGHT_HOME`。连接时会把资料库位置、Node 可执行文件和 CLI 的**本机绝对路径**写入以下项目配置。提交项目变更前请检查差异，避免把个人路径、配置或助手命令分享给其他人。

| 助手 | 提交需求时执行的命令 | 本地 MCP 服务 |
|---|---|---|
| Codex CLI | `.codex/hooks.json` | `.codex/config.toml` 中的 `[mcp_servers.once-taught]` |
| Claude Code | `.claude/settings.local.json` | `.mcp.json` 中的 `mcpServers.once-taught` |

## 检查接入

1. 重新打开助手，在选定工作区启动新对话。检查工作区信任、`/hooks` 中的命令以及 `/mcp` 中的服务。仅在认可这些命令后授权。OnceTaught 不会自动授予权限。详见 [Codex Hooks](https://learn.chatgpt.com/docs/hooks)、[Codex MCP](https://developers.openai.com/codex/mcp/) 与 [Claude Code 项目服务](https://code.claude.com/docs/en/mcp#project-scope)。
2. `doctor` 输出的 `configured` 和 `registered` 应同时为 `true`。前者核对磁盘配置和可执行文件，后者核对资料库中的启用记录。助手内的授权状态和模型是否采纳经验仍需通过实际对话观察。
3. 使用独立测试目录与资料库试用。在 Codex 说“以后写产品介绍时从具体事件开头”，换到 Claude Code 提出一个有素材的新写作任务。反向验证时，在 Claude Code 说“以后绘制海报用柔和侧光”，再到 Codex 请求咖啡海报提示词。启动使用同一资料库的工作台，查看学习和复用记录。

接入使用 `UserPromptSubmit` 读取本次文字，按工作区筛选经验并提供简短上下文。助手能看到这些内容，也可能将它们提交给所选模型。复杂图文对比依赖助手可见的材料与其调用 MCP 工具的能力。助手没有调用工具时，本地文字规则仍可以识别明确的长期要求。未启用的目录或失效的连接不会获得可用的 MCP 凭据。

## 兼容性与排查

- Windows 以 Codex CLI 0.172.0 的默认 PowerShell 环境为目标。Codex 从会话继承命令解释器，Windows 通常优先使用 `pwsh`，其次使用 Windows PowerShell。仅有 `cmd.exe` 的环境不适用。参见 [Codex 会话初始化](https://github.com/openai/codex/blob/rust-v0.172.0/codex-rs/core/src/session/mod.rs) 和 [默认解释器选择](https://github.com/openai/codex/blob/rust-v0.172.0/codex-rs/shell-command/src/shell_detect.rs)。macOS 和 Linux 使用兼容 POSIX 的命令引号。
- Claude Code 需要支持 [直接传入参数的命令钩子](https://code.claude.com/docs/en/hooks#exec-form-and-shell-form)。此能力由 [2.1.139 版本](https://code.claude.com/docs/en/changelog) 引入。生成的命令直接启动 Node，无需 npm 的 shell 包装器。
- 如果迁移安装位置、更换 Node 路径或移动工作区，请先断开，再从新位置连接。不要把 `--workspace` 指向共享项目的上级目录。子目录也处于启用范围内。
- 若项目已有同名 MCP 服务、配置格式损坏或配置文件是链接，安装会停止。保留原有设置并先检查冲突。若曾手动改动受管条目，请检查 `OnceTaught` 对应的钩子和 MCP 条目，恢复原值后再断开。

## 断开连接

```sh
node dist/cli.js disconnect codex --workspace "../studio"
node dist/cli.js disconnect claude --workspace "../studio"
```

断开后重新启动助手。工作区与助手的授权已撤销，资源仍保存在本机。资料库的 `connections` 目录保存安装位置、插入范围，以及安装前后的文件摘要，不保存配置正文。

- 如果配置未改动，断开会按原样恢复既有文件，并清理本次新建且未改动的文件。
- 如果你新增设置、重新排版或压缩了 JSON，程序只移除可识别的受管条目，保留其他字段和相邻注释。原有文件的 UTF-8 BOM 会保留。配置文件能否使用 JSONC 注释和尾随逗号，仍取决于助手自身的解析器。
- 对已有 `[mcp_servers]` 的 Codex 项目，连接会在文件末尾追加独立子表。断开支持 LF 和 Windows CRLF 之间的换行转换。如果手动修改了 `# OnceTaught begin` 至 `# OnceTaught end` 内的配置，请先核对并恢复该段。
