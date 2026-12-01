$ErrorActionPreference = 'Stop'
if (-not [Environment]::UserInteractive) { throw 'The Windows desktop is unavailable.' }

Add-Type @'
using System;
using System.Runtime.InteropServices;

public static class WorkbenchApproval {
    [DllImport("user32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    public static extern int MessageBoxW(IntPtr owner, string text, string title, uint options);
}
'@

$yesNo = 0x4
$question = 0x20
$defaultNo = 0x100
$foreground = 0x10000
$topmost = 0x40000
$options = $yesNo -bor $question -bor $defaultNo -bor $foreground -bor $topmost
$title = '开发工作台 · 本机连接授权'
$message = "允许 https://lloll7.github.io 读写这台电脑上的工作台 MySQL 数据吗？`n`n请仅在你刚从线上工作台主动发起连接时点「是」。"
$answer = [WorkbenchApproval]::MessageBoxW([IntPtr]::Zero, $message, $title, $options)
if ($answer -eq 6) { 'approved' } else { 'denied' }
