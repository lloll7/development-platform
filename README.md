# development-platform
自用的开发平台

## 本机 MySQL 版

打开 <http://127.0.0.1:8765/> 使用本机版。待办、已完成任务、版本和分支由本机服务保存到 MySQL。书库保存在打开工作台的浏览器配置中。GitHub Pages 版继续使用各自的浏览器存储。

Windows 上用 PowerShell 7.4 或更新版本从仓库启动本机版。初次运行需要 Node.js 22 或更新版本，并用 `npm ci` 安装依赖。

```powershell
.\local-workbench.ps1
```

启动脚本默认使用仓库旁的 `development-platform-data`。其中 `mysql` 下存放 MySQL 8.4.13 的 ZIP 解压目录、`server.ini`、`client.ini` 和 `workbench.env`。`server.ini` 指定本机地址端口 `127.0.0.1:3307` 和数据目录。`client.ini` 的 `[client]` 节提供同地址的账户信息。`workbench.env` 提供 `WORKBENCH_MYSQL_PASSWORD` 及可选的 `WORKBENCH_MYSQL_USER`、`WORKBENCH_MYSQL_PORT`、`WORKBENCH_MYSQL_DATABASE`。默认账户和数据库分别是 `workbench` 和 `development_platform`。本机服务首次启动时会创建 `workbench_state` 表。

从已有工作台迁移时，在本机版顶部选择「备份与导入」，上传从原工作台导出的 JSON。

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
