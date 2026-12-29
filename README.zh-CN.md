# OnceTaught

[English](README.md) · **简体中文** · [一键部署](#一键部署-prompt) · [试用演示](#先试一次) · [接入助手](#开始使用) · [评测](#评测)

**「右边留给标题。」在 Codex 里改过一次，换到 Claude Code 还能用。**

设计师、作者和开发者常常要向不同助手重复同一条修改意见。用 OnceTaught 把改法、示例和适用项目记在本机，下次遇到相似任务，已接入的助手就能找到这条建议。

[![资料库并排展示咖啡海报的初稿和采纳稿，杯子移到左边，右侧留给标题。点击查看同一条建议如何用到茶具海报。](docs/preview.png)](docs/poster-handoff.png)

打开 AI 生成的[初稿原图](web/public/coffee-before.png)和[采纳稿原图](web/public/coffee-after.png)对照构图。演示中把咖啡换成**茶具**后，[看 Claude Code 如何收到同一条建议](docs/poster-handoff.png)。

<a id="一键部署-prompt"></a>

## 快速开始

复制给能操作终端的 AI 助手。启动资料库无需密钥，也无需先接入 Codex 或 Claude Code。

```text
请在本机安装 https://github.com/wind127/once-taught，保留已有资料，验证个人库能打开后给我地址。
```

### 个人库部署

选择固定安装位置，沿用已有资料库（`ONCE_TAUGHT_HOME`，默认 `~/.once-taught`）。首次安装需 Git、Node.js 22.17+ 和 npm。已有源码请保留本地改动。

```sh
git clone https://github.com/wind127/once-taught.git
cd once-taught
npm ci
npm run build
npm start
```

验证[个人资源库](http://127.0.0.1:4272)能打开、重启后资源仍在。只保存本人确认的经验。交付访问地址、资料目录和重启命令。按 `Ctrl+C` 停止，下次回到安装目录运行 `npm start`。

## 先试一次

**源码版界面语言。** 在工具栏或弹窗选择 **English**。依次使用「导入 → 对话选段 → 提炼选段 → 导入待确认」，核对原文后再「启用」。在「试试自动复用 → 预览匹配」中检查新任务。切换时保留草稿和规则原文。示例正文和部分面板仍为中文。0.5.3 安装包不含此选项。

**可选演示。** 构建后运行 `npm run demo`，打开[独立演示库](http://127.0.0.1:4273)，选择 **试试自动复用 → 双助手演示 → 绘图 → 运行演示**。看 Claude Code 收到的建议里有没有「右侧留白」。演示使用本地匹配程序，不调用模型，重启后重置内存里的示例。

<details>
<summary>也可以使用预构建安装包</summary>

从 [GitHub Releases](https://github.com/wind127/once-taught/releases/latest) 下载 `.tgz` 安装包和 `SHA256SUMS`，按[安装及升级指南](docs/install.md)核对文件。将安装包放进空目录，在该目录运行下面的命令，无需解压。

~~~sh
npm install --prefix . --ignore-scripts ./once-taught-0.5.3.tgz
npx --no-install once-taught serve
~~~

**使用安装包时**，在安装目录运行 `npx --no-install once-taught serve` 启动个人库，运行 `npx --no-install once-taught serve --demo` 启动演示库，分别对应源码版的 `npm start` 和 `npm run demo`。后文的 `node dist/cli.js` 都要换成 `npx --no-install once-taught`。开发和评测需要源码。

另开终端，在同一安装目录运行下面的命令预览会议改稿。安装包自带的[样例](examples/edit.json)给跟进项补上了负责人和截止日期。

~~~sh
npx --no-install once-taught discover node_modules/once-taught/examples/edit.json
~~~

在输出中查找 `"code": "owner"`。这条建议会提醒你明确行动项的负责人和截止日期。

</details>

<details>
<summary>看看编程、会议、视频剪辑等任务怎样复用经验</summary>

你在 Codex 里说过“以后修复代码缺陷，先用一个失败用例复现问题”。下周换到 Claude Code 修另一个问题，OnceTaught 可以把这条做法带过去。你还可以加一条验收标准，要求说明同一用例在修复前后的结果。

| 任务 | 值得保留的经验 | 下次可核对的结果 |
| --- | --- | --- |
| 数据分析、电子表格 | 汇总订单前先弄清每一行代表什么 | 有去重键和汇总前后的行数 |
| 会议、项目管理 | 分开记录已决定与待讨论的事项 | 每个未决问题都有跟进人或标注待定 |
| 音频、视频 | 把剪辑意见定位到原始素材 | 每项建议都有起止时间和修改理由 |
| 教学 | 先让学生自己试，再给分层提示 | 末题换一个情境检查能否迁移 |
| 绘图 | 柔和侧光，画面右侧给标题留空间 | 换了主体，标题区域仍然干净 |

支持 [15 个中英文任务领域](docs/learning.md)，也可以在对话里教一个新领域。例如“以后做【苗圃巡检】时，先核对地块编号，再记录浇水情况。”下次提到“苗圃巡检”即可匹配。不同叫法可以在资源里添加为别名。

</details>

### 从自己改过的内容开始

![演示库对照两版报名须知，选中分行和去掉表情两条做法，暂不采纳去掉粗体的建议](docs/discovery.png)

打开「改稿提炼」，选择「会议」，点「填入示例」和「提炼经验」。初稿要求补齐调研问卷、汇总反馈，定稿多了“负责人”和“截止日期”。系统会建议你以后给会议行动项补齐这两个字段，材料中没有的标为待定。新经验先存入待确认，手动启用后才能在下一次任务中使用。

可以对照文字、代码、音视频制作说明等短片段。系统通过可观察的改动提出建议，无法仅凭一次选择读懂个人意图。改稿提炼不会将两版原文写入资源库。若宿主能看到两个版本，也可以通过 [MCP](docs/mcp.md) 自动提交脱敏短段。

不打开网页也能预览[会议改稿样例](examples/edit.json)。下方命令在**源码根目录**运行。使用安装包时，请按上方「也可以使用预构建安装包」中的命令预览。

~~~sh
node dist/cli.js discover examples/edit.json
~~~

源码版和安装包都应返回 `"code": "owner"`。

「相似经验」可以合并验收标准。「可能冲突」允许选用一条并停用另一条。给临时规则设置「有效期至」，到期后停止匹配，旧版本仍可查。详见[从改稿到复用](docs/lifecycle.md)。

还可以试试这些任务。

1. 点「体验任务」，切换编程、会议、视频或展览策划，查看推荐的做法与验收标准。
2. 在「预览匹配」输入“做一张茶具海报”，然后改成“这次茶具海报用满版构图”，观察留白经验何时退出。
3. 编辑一条方法，增加任务别名或验收标准，再用新说法测试匹配。

## 开始使用

<details>
<summary>限定授权项目并验证助手接入</summary>

1. 需要自动复用时，只补问未指定的可信项目目录和助手。按[接入步骤](#开始使用)只连接获准的助手，保留已有 Hook 和 MCP 设置。Hook 会读取提交的提示词，建议可能发送给助手使用的模型。未授权的项目不接入。
2. 检查 `doctor` 输出的 `configured` 和 `registered` 均为 `true`。重启对应助手后核对权限。若仍需用户授权，在个人库运行结果旁单列提示。

</details>

从旧版升级时，先关闭旧进程并备份整个资料目录。v0.5 沿用 v0.4 的数据库结构，但旧客户端仍可能推荐已过期的经验。请[同时升级所有接入端](docs/install.md)。如果曾用旧版加 `--examples` 导出，请在分享前检查文件中是否夹带其他项目的改稿短例。

下面按源码安装介绍。使用安装包时，请沿用上方安装步骤中的命令。

运行 `npm start`，打开[本地资源库](http://127.0.0.1:4272)。和演示库相互独立。可以手动添加资源，或通过「导入」选择[跨任务资源包](examples/multitask.json)或[写作示例](examples/writing.json)。导入的经验需要确认才会生效。未接入项目时，“独立收藏”里的项目内经验只用于本地整理。需要跨项目使用时请明确改为通用，或移到已连接的项目。

要自动学习，先读[接入和断开说明](docs/connections.md)。将下方的 `../studio` 换成要启用的可信项目根目录。对应项目的助手设置会发生变化，子目录也在范围内。请避免选取包含很多无关项目的上级目录。

~~~sh
node dist/cli.js connect codex --workspace "../studio"
node dist/cli.js connect claude --workspace "../studio"
node dist/cli.js doctor codex --workspace "../studio"
node dist/cli.js doctor claude --workspace "../studio"
~~~

重启助手并查看工作区、Hook 和 MCP 授权。只需启用你使用的助手。日常学习无需保持网页或服务开启。

在 Codex 说“以后写产品介绍先从已知的具体事件开头”。换到 Claude Code，提供一段具体素材，要求写产品介绍。在「复用记录」查看助手收到的经验，核对成稿后再评价有效或不适用。

~~~sh
node dist/cli.js disconnect codex --workspace "../studio"
node dist/cli.js disconnect claude --workspace "../studio"
~~~

断开后重启助手。已保存的本地经验会保留。切换安装目录、Node 路径或工作区位置前，请先断开。

## 经验如何生效

| 情形 | 系统行为 |
| --- | --- |
| 明确要求长期沿用 | 本地规则识别到后直接启用 |
| 两次独立会话中出现同一纠正 | 去重后自动启用 |
| 只说“选第二张” | 保留选择为候选，等待更多依据 |
| 仅要求这次改动 | 不建立长期偏好 |
| 希望参考两版作品 | 当前助手在能够看到作品时，通过 MCP 提交方法、脱敏短例和依据 |
| 新旧要求冲突 | 当前任务优先，常见冲突会在匹配时排除 |
| 停用一条经验 | 后续检索排除，重复反馈不会自动恢复它 |

支持提示词、成功经验、失败教训、审美偏好、使用习惯、工作方法和图文范例。每次最多推荐三条，保留匹配原因。资源包支持 JSON 与 Markdown，默认去掉依据、路径、图片与改写范例。导出前仍需检查正文。

## 怎样知道哪些经验有用

例如“分析这份报名数据，做一张表和一套汇报幻灯片”。系统会在三条建议的限额内，尽量照顾不同交付物。一条经验用于表格时收到的评价，会影响它下次在表格任务里的排序。

在「复用记录」分别标记经验是否有效、是否需要再次纠正。未反馈的结果保持未知。「使用效果」可以查看近 7 天、近 14 天或全部时间的统计。如果同一条经验在会议纪要里有效，却在项目计划中屡次出错，页面会建议你复核范围。是否编辑或停用由你决定。

![使用效果页中的虚构演示数据](docs/impact.png)

## 评测

**v0.5 新增 1,530 个合成案例。** 在第一套样本上调试之后，我们锁定代码，用另一位编写者提供的 120 道新题复验。首次推荐精度为 **79.8%**，91 道题的领域全部正确。针对这些失败改进后，同题回归为 119/120。判断新任务的效果，请先看首次结果。

| 想知道什么 | 本地复算 | 结果 |
| --- | --- | --- |
| 换一种说法还能找到经验吗 | `npm run benchmark:check` | [120 道独立复验](docs/validation.md) |
| 改稿能提炼出什么，长期反馈如何影响推荐 | `npm run benchmark` | [1,410 条样本与 180 天模拟](docs/benchmark-v5.md) |
| 换模型后成品还能提升吗 | `npm run study` | [64 份新成品与两轮盲评](docs/study.md) |

两种生成模型的带经验组各有 10/14 道主任务胜出，其中 8 道共同胜出。偏好验收项达成率分别为 90.6% 和 87.5%，后者没有达到 90% 的目标。模拟反馈不能代替真人试用。可用[配对试用工具](docs/trial.md)单独记录再次纠正和已知错误复发。

<details>
<summary>v0.4 与更早的对照</summary>

**加入经验，成品会变好吗？** 同一模型在 12 个领域完成 32 对合成任务。两轮匿名模型评审中，有适用经验的 27 对里，带经验组 24 胜、2 平、1 负，另有 5 道无关或明确拒绝历史偏好的题。偏好验收项达成率从 20% 升至 100%，客观条件达成从 108/108 降到 106/108。一段口播把必要事实只写在了音效提示里。可查看[首轮报告](docs/outcomes.md)、[逐份成品与理由](docs/outcome-cases.md)和[修正后的单独复测](docs/recheck.md)。

运行 `npm run ab` 和 `npm run ab:recheck` 可离线复算，详见[复现说明](docs/ab.md)。生成与评审来自同一模型家族，音视频任务评的是脚本。真人是否少返工仍待验证，可使用[匿名配对试用表和本地统计命令](docs/trial.md)。

**选到了合适的经验吗？** 运行 `npm run eval`，可复跑 455 条合成输入和 21 项情景检查。最后一批样本首次盲测中，首位命中 49/51，学习分类正确 46/62，主要漏掉了对具体版本的纠正。修复后在同一批样本上分别为 51/51 和 56/62。

[方法和局限](docs/evaluation.md) · [逐组基线、盲测与回归结果](docs/benchmark.md)

</details>

## 数据与局限

- 默认数据目录为 `~/.once-taught`。可以通过 `ONCE_TAUGHT_HOME` 或 `--home` 指定其他目录，各入口需保持一致。
- 本地库无遥测，不扫描聊天历史。数据库、版本和主动收藏的图片以明文保存。脱敏规则有遗漏风险，请勿存入密钥或敏感资料。
- 只有经授权的工作区参与自动学习。通用方法可跨项目，原图引用、依据和范例留在所属项目。给助手的上下文会由对应模型处理。当前助手自行决定是否调用工具，可能消耗原有额度。
- 本地提炼依赖有限的中英文短句规则，不保证识别同义改写。程序自身不运行视觉模型，也不独立写作或生图。作品比较受助手可见素材和工具权限限制。
- 界面只监听本机回环地址，适合单人可信设备，请勿将端口映射到公网。连接会在项目设置中记录本机绝对路径，提交代码前请检查差异。

## 文档

[学习机制](docs/learning.md) · [架构与数据流](docs/architecture.md) · [MCP 工具](docs/mcp.md) · [资源包](docs/format.md) · [贡献指南](CONTRIBUTING.md) · [更新记录](CHANGELOG.md) · [自动测试](https://github.com/wind127/once-taught/actions/workflows/ci.yml) · [MIT 许可](LICENSE)

演示中的照片由 AI 生成，文字案例和反馈均为虚构。

![privacy](https://img.shields.io/badge/privacy-local--first-007f72?style=flat-square) ![stack](https://img.shields.io/badge/stack-TypeScript%20%7C%20MCP-3265bc?style=flat-square) [![release](https://img.shields.io/badge/release-v0.5.3-2b7a4b?style=flat-square)](https://github.com/wind127/once-taught/releases/tag/v0.5.3) [![license](https://img.shields.io/badge/license-MIT-536579?style=flat-square)](LICENSE) [![CI](https://github.com/wind127/once-taught/actions/workflows/ci.yml/badge.svg)](https://github.com/wind127/once-taught/actions/workflows/ci.yml)
