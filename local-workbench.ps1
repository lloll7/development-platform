param(
    [ValidateSet('Start', 'Backup')]
    [string]$Action = 'Start',
    [string]$DataDirectory = (Join-Path (Split-Path -Parent $PSScriptRoot) 'development-platform-data'),
    [string]$Database = 'development_platform'
)

$ErrorActionPreference = 'Stop'
$runtime = Join-Path $DataDirectory 'mysql'
$mysqlIni = Join-Path $runtime 'server.ini'
$clientIni = Join-Path $runtime 'client.ini'
$environmentFile = Join-Path $runtime 'workbench.env'
$mysqlBin = Join-Path $runtime 'mysql-8.4.13-winx64\bin'
$address = 'http://127.0.0.1:8765/'
$localTemp = New-Item -ItemType Directory -Path (Join-Path $runtime 'tmp') -Force
$processEnvironment = @{TEMP = $localTemp.FullName; TMP = $localTemp.FullName}

if ($Action -eq 'Backup') {
    $backupDirectory = New-Item -ItemType Directory -Path (Join-Path $DataDirectory 'sql-backups') -Force
    $suffix = [Guid]::NewGuid().ToString('N').Substring(0, 8)
    $destination = Join-Path $backupDirectory.FullName ('workbench-{0:yyyyMMdd-HHmmss-fff}-{1}.sql' -f (Get-Date), $suffix)
    $temporary = "$destination.partial"
    & (Join-Path $mysqlBin 'mysqldump.exe') "--defaults-file=$clientIni" --single-transaction --no-tablespaces --set-gtid-purged=OFF "--result-file=$temporary" -- $Database
    if ($LASTEXITCODE -ne 0) { throw 'MySQL 导出失败。请确认本机数据库正在运行。' }
    Move-Item -LiteralPath $temporary -Destination $destination
    Write-Output $destination
    exit
}

if (-not (Test-Path -LiteralPath $mysqlIni) -or -not (Test-Path -LiteralPath $environmentFile)) {
    throw '找不到本机 MySQL 配置。请先准备 README 中的本机环境。'
}

$mysqlAdmin = Join-Path $mysqlBin 'mysqladmin.exe'
& $mysqlAdmin "--defaults-file=$clientIni" --silent ping >$null 2>$null
if ($LASTEXITCODE -ne 0) {
    Start-Process -FilePath (Join-Path $mysqlBin 'mysqld.exe') -ArgumentList "--defaults-file=`"$mysqlIni`"" -WorkingDirectory $runtime -WindowStyle Hidden -Environment $processEnvironment
}

try {
    $existing = Invoke-WebRequest -Uri "${address}api/state" -ConnectionTimeoutSeconds 2 -OperationTimeoutSeconds 2
    if ($existing.StatusCode -eq 200) {
        Write-Output $address
        exit
    }
} catch { }

for ($attempt = 0; $attempt -lt 30; $attempt++) {
    & $mysqlAdmin "--defaults-file=$clientIni" --silent ping >$null 2>$null
    if ($LASTEXITCODE -eq 0) { break }
    Start-Sleep -Seconds 1
}
if ($LASTEXITCODE -ne 0) { throw '本机 MySQL 启动失败。请检查 mysql/server.log。' }

$node = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
$app = Join-Path $PSScriptRoot 'server\local.mjs'
$processEnvironment.WORKBENCH_DATA_DIRECTORY = (Resolve-Path -LiteralPath $DataDirectory).Path
$processEnvironment.WORKBENCH_POWERSHELL = Join-Path $PSHOME 'pwsh.exe'
$process = Start-Process -FilePath $node -ArgumentList "--env-file=`"$environmentFile`" `"$app`"" `
    -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -PassThru -Environment $processEnvironment `
    -RedirectStandardOutput (Join-Path $runtime 'workbench.log') `
    -RedirectStandardError (Join-Path $runtime 'workbench-error.log')

for ($attempt = 0; $attempt -lt 30; $attempt++) {
    if ($process.HasExited) { throw '工作台启动失败。请检查 mysql/workbench-error.log。' }
    try {
        $status = Invoke-WebRequest -Uri "${address}api/state" -ConnectionTimeoutSeconds 2 -OperationTimeoutSeconds 2
        if ($status.StatusCode -eq 200) {
            Write-Output $address
            exit
        }
    } catch { Start-Sleep -Seconds 1 }
}
throw '工作台启动超时。请检查 mysql/workbench-error.log。'
