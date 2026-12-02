# development-platform
自用的开发平台

「笔记/备忘录」将学习笔记和备忘录分开展示，每个标签页可按标题或正文搜索。正文支持 Markdown 编辑和预览，也可以导入和下载 `.md` 文件。笔记跟随当前存储模式，并纳入工作台备份。

Markdown 渲染使用随站点提供的 markdown-it 15.0.3，许可证位于 `vendor/markdown-it.LICENSE`。[markdown-it](https://github.com/markdown-it/markdown-it)

## 本机 MySQL 版

打开 <http://127.0.0.1:8765/> 使用本机版。待办、已完成任务、版本、分支和笔记由本机服务保存到 MySQL。书库保存在打开工作台的浏览器配置中。

Windows 上用 PowerShell 7.4 或更新版本从仓库启动本机版。初次运行需要 Node.js 22 或更新版本，并用 `npm ci` 安装依赖。

```powershell
.\local-workbench.ps1
```

启动脚本默认使用仓库旁的 `development-platform-data`。其中 `mysql` 下存放 MySQL 8.4.13 的 ZIP 解压目录、`server.ini`、`client.ini` 和 `workbench.env`。`server.ini` 指定本机地址端口 `127.0.0.1:3307` 和数据目录。`client.ini` 的 `[client]` 节提供同地址的账户信息。`workbench.env` 提供 `WORKBENCH_MYSQL_PASSWORD` 及可选的 `WORKBENCH_MYSQL_USER`、`WORKBENCH_MYSQL_PORT`、`WORKBENCH_MYSQL_DATABASE`。默认账户和数据库分别是 `workbench` 和 `development_platform`。本机服务首次启动时会创建 `workbench_state` 表。

从已有工作台迁移时，在本机版顶部选择「备份与导入」，上传从原工作台导出的 JSON。

### 在 GitHub Pages 中连接本机 MySQL

[GitHub Pages](https://lloll7.github.io/development-platform/) 默认使用当前浏览器存储。页面顶部的存储状态显示当前模式，点它可切换。

1. 在同一台电脑启动本机服务。在 GitHub Pages 顶部点「浏览器存储」，然后点「连接本机 MySQL」。浏览器提示时允许访问本机应用或本机网络。
2. 首次连接时，在 Windows 弹窗点「是」。页面显示「本机 MySQL · 已连接」后，即可使用本机数据库中的记录。
3. 点「切回浏览器存储」可访问原有的浏览器记录。之后切到 MySQL 时，可以沿用有效的授权。也可用 JSON 导出和导入迁移记录。

本机服务停止时，页面显示「本机 MySQL · 未连接」。连接恢复后可点「重试」加载或保存。每个浏览器配置单独授权，授权 90 天内有效。

### 导出和恢复 SQL

在本机版顶部打开「备份与导入」，点击「下载 SQL 备份」。浏览器开始下载的同时，本机服务会在 `development-platform-data/sql-backups` 保存同一份 `.sql` 文件。

也可以在本机版运行期间用以下命令导出到同一目录。

```powershell
.\local-workbench.ps1 -Action Backup
```

恢复前先关闭正在编辑的工作台标签页，并导出当前数据库。以下命令会用选中的备份替换 `development_platform` 中的工作台表。将 `$dump` 改成要恢复的备份文件，执行后重新打开本机工作台。

```powershell
$data = Join-Path (Split-Path -Parent (Get-Location).Path) 'development-platform-data'
$mysql = Join-Path $data 'mysql\mysql-8.4.13-winx64\bin\mysql.exe'
$options = Join-Path $data 'mysql\client.ini'
$dump = Join-Path $data 'sql-backups\选择的备份.sql'
Get-Content -LiteralPath $dump -AsByteStream -Raw | & $mysql "--defaults-file=$options" --binary-mode development_platform
```
