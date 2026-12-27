# 安装、升级和恢复

[中文快速开始](../README.zh-CN.md) · [English quickstart](../README.md) · [GitHub Releases](https://github.com/wind127/once-taught/releases/latest)

## 首次使用

准备 Node.js 22.17 或更高版本和 npm。用 `node --version` 检查当前版本。想体验功能可选预构建安装包，想复现评测请用源码。安装依赖需要联网或已有的 npm 缓存。演示不需要模型密钥。

从 [v0.5.3 发布页](https://github.com/wind127/once-taught/releases/tag/v0.5.3) 下载 `once-taught-0.5.3.tgz` 和 `SHA256SUMS`，放入同一个空目录。以下三种校验方法选一种。文件名和摘要都要一致。校验失败就停止安装，检查版本和下载来源。

### Windows PowerShell

~~~powershell
$file = 'once-taught-0.5.3.tgz'
$hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $file).Hash.ToLowerInvariant()
if ((Get-Content -LiteralPath SHA256SUMS -Raw).Trim() -cne "$hash  $file") { throw 'Checksum mismatch' }
~~~

### Linux

~~~sh
sha256sum -c SHA256SUMS
~~~

### macOS

~~~sh
shasum -a 256 -c SHA256SUMS
~~~

### 运行预构建版本

~~~sh
npm install --prefix . --ignore-scripts ./once-taught-0.5.3.tgz
npx --no-install once-taught --version
npx --no-install once-taught serve --demo
~~~

第一条命令将包安装到当前目录。第二条应显示 `0.5.3`。打开 [127.0.0.1:4273](http://127.0.0.1:4273)，选择「改稿提炼 → 会议 → 填入示例 → 提炼经验」。演示在内存中运行，按 Ctrl+C 停止。需要保存时，用 `npx --no-install once-taught serve` 打开[个人库](http://127.0.0.1:4272)。演示中的修改不会自动转入个人库。

进入安装目录后，可以用 `npx --no-install once-taught` 替换源码说明中的 `node dist/cli.js`。随包示例位于 `node_modules/once-taught/examples/`。安装目录、Node 路径和项目路径都会影响助手接入，请在[连接](connections.md)之前确定安装位置。

### 从源码复验

~~~sh
git clone https://github.com/wind127/once-taught.git
cd once-taught
git switch --detach v0.5.3
npm ci
npm test
npm run benchmark:verify
npm run study
~~~

源码 ZIP 没有 Git 历史。解压后从 `npm ci` 开始，用 `npm run benchmark:check` 替换历史核验命令。两种方式都运行当前实现的严格回归检查。`study` 用已存作品和判分重算跨模型结果，不调用在线模型。

## 升级已有资料库

1. 关闭助手、网页服务和旧 MCP 进程。默认资料目录是用户主目录下的 `.once-taught`。若曾设置 `--home` 或 `ONCE_TAUGHT_HOME`，请使用对应目录。先把整个目录复制到独立、私有的位置，保留原有安装包。备份包括数据库及其附属文件、素材副本和接入记录。引用的项目原图需另外保留。导出的资源包只包含部分字段，无法恢复历史和反馈。
2. 原地升级时，在原安装目录执行新版安装命令。若安装目录、Node 路径或项目位置需要改变，请在移动前用旧版逐个执行 [disconnect](connections.md)，再从新位置接入。改动前也要备份项目内的助手设置。
3. **所有连接同一资料库的助手都要升级。** v0.4 和 v0.5 共用结构版本 4，旧程序仍能打开文件，也可能推荐过期内容。更早的库首次打开时自动迁移到结构版本 4，旧工具凭据会失效。升级后用 `npx --no-install once-taught init` 确认资料目录，逐个运行 `doctor`，核对 `configured` 和 `registered`。重启助手，再检查历史版本、有效期和反馈。
4. 旧版用 `--examples` 导出的短例可能来自其他项目。请检查已有文件，必要时用当前版本[重新导出](format.md)。更新应用不会改写旧文件。

## 恢复备份

先停止所有使用同一资料库的进程。保留升级后的目录以便核查，把备份完整复制回原路径，不要把两个版本的 SQLite 文件混在一起。恢复与备份相配的程序版本和项目配置，核对接入状态。回退后新增的修改仍在保留的新版目录中。若要先检查备份，使用额外副本和独立的 `--home`，不要连接真实助手。

## 常见问题

| 现象 | 处理方法 |
| --- | --- |
| 找不到 `dist/cli.js` | 源码目录先运行 `npm ci` 和 `npm run build`。安装包请用上文的 `npx` 命令 |
| 提示端口已被占用 | 为 `serve` 增加 `--port 0`，按终端给出的地址访问 |
| 出现 SQLite 实验特性提示 | 先检查 Node 版本和命令退出状态。部分受支持的 Node 版本会输出这一提示 |
| 网页看不到历史 | 核对服务是否带了 `--demo`，再检查各入口实际使用的资料目录 |
| 资料库来自更高版本 | 保留原文件，使用相应版本打开，或从配套备份恢复。不要手工修改数据库版本 |

## Upgrade checklist

Verify the release tarball with one of the commands above. Install into a dedicated directory. Stop all clients and copy the **entire** data directory before upgrading. Keep the original project media and assistant settings. Disconnect before moving the installation. Update all clients together because v0.4 can read schema 4 but ignores expiry dates. Check `init` and `doctor` before restarting your assistants. To roll back, retain the new directory separately and restore a complete matched backup, application and settings. Review old packs exported with `--examples` before sharing.
