# 资源包格式 v1

资源包用于把选定的做法带到另一套 OnceTaught。原始对话、来源、文件路径、素材副本、反馈、状态和历史版本均不随包迁移。要了解包内实际内容，可查看[写作示例](../examples/writing.json)。

## 导入和导出

从源码构建后，在仓库根目录执行以下命令。将 `.` 换成实际使用经验的项目目录。

```sh
node dist/cli.js import examples/writing.json --workspace .
node dist/cli.js serve
```

在资源库中检查导入的候选，编辑并启用适用的条目。需要分享时，可在界面中选择资源，或用以下命令导出指定工作区已启用的资源及通用经验。

```sh
node dist/cli.js export writing-methods.json --workspace .
node dist/cli.js export writing-methods.md --workspace . --examples
```

导出文件需要使用新文件名。默认省略改前和改后的短例，`--examples` 包含这两个文本字段。两种格式都不会附带图片文件。规则、标题和短例本身也可能包含私人信息，分享前请逐项核对。

## JSON 结构

使用 UTF-8 编码。包顶层包含 `format`、`version` 和 `resources`，第一版分别为 `"once-taught"`、数字 `1` 和资源数组。

```json
{
  "format": "once-taught",
  "version": 1,
  "resources": [
    {
      "kind": "prompt",
      "title": "系列静物摄影",
      "rule": "将 {{主体}} 放在画面左侧，使用柔和侧光，右侧预留标题空间。",
      "tags": ["产品摄影", "海报"],
      "avoid": "留白区避免堆放道具。"
    }
  ]
}
```

| 资源字段 | 要求 |
|---|---|
| `kind` | 必填，取值为 `prompt`、`experience`、`lesson`、`taste`、`habit`、`workflow` 或 `example` |
| `title` | 必填，1 到 120 字符 |
| `rule` | 必填，1 到 4000 字符，可用 `{{主体}}` 这样的占位符表示需要替换的内容 |
| `tags` | 字符串数组，最多 20 个标签，每个标签 1 到 48 字符 |
| `avoid` | 需要避免的做法，最多 1000 字符 |
| `before`、`after` | 修改前后的短例，各最多 1500 字符 |

Markdown 版将可阅读的做法放在前面，文末的“导入数据”包含同一份 JSON。重新导入时读取文末 JSON。如果要手工修改并再次导入，建议直接编辑 JSON 版。

## 导入规则

- 先校验整包。版本不支持、字段不合规或缺少必填项时，不写入任何资源。任一条写入失败都会回滚本批次。
- 同一目标工作区或通用范围中已存在的做法会跳过。判断依据是做法正文，忽略大小写、空白、标点和全半角差异。不会覆盖原来的状态、范例和反馈。
- 新资源归入目标工作区，状态为待确认。导入次数不会增加纠正次数。导入完成后，只有用户主动启用或后续学习满足生效条件时，助手才会收到这些做法。
