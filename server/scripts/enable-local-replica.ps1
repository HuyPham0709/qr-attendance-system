param([switch]$Apply)
$ErrorActionPreference = 'Stop'
$taskRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$taskConfig = 'C:\Program Files\MongoDB\Server\8.3\bin\mongod.cfg'
$taskData = 'C:\Program Files\MongoDB\Server\8.3\data'
$taskConfigText = Get-Content -LiteralPath $taskConfig -Raw
if ($taskConfigText -notmatch '(?m)^\s*dbPath:\s*C:\\Program Files\\MongoDB\\Server\\8\.3\\data\s*$') { throw 'dbPath đã thay đổi; dừng để kiểm tra cấu hình mới.' }
if ($taskConfigText -notmatch '(?m)^\s*bindIp:\s*127\.0\.0\.1\s*$') { throw 'Chỉ áp dụng cho MongoDB localhost.' }
if ($taskConfigText -match '(?m)^replication\s*:') { throw 'Đã có cấu hình replication; dừng, không ghi đè.' }
$taskNode = (Get-Command node -ErrorAction Stop).Source
$taskHelper = Join-Path $taskRoot 'server/src/utils/init-local-replica.js'
Write-Host 'Kế hoạch: dừng MongoDB, sao lưu nguội toàn bộ data và config, bật rsAttendance, khởi động và kiểm tra primary.'
Write-Host ('Data giữ nguyên: ' + $taskData)
if (!$Apply) { Write-Host 'Chưa thay đổi gì. Chạy PowerShell Administrator với -Apply để thực hiện.'; exit 0 }
$taskPrincipal = [Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
if (!$taskPrincipal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { throw 'Cần PowerShell Run as administrator; chưa thay đổi dữ liệu.' }
$taskBackupRoot = [IO.Path]::GetFullPath((Join-Path $taskRoot '.db-backups'))
$taskBackup = [IO.Path]::GetFullPath((Join-Path $taskBackupRoot (Get-Date -Format 'yyyyMMdd-HHmmss')))
if (!$taskBackup.StartsWith($taskBackupRoot + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) { throw 'Đường dẫn sao lưu không hợp lệ.' }
if (Test-Path -LiteralPath $taskBackup) { throw 'Thư mục sao lưu đã tồn tại; không ghi đè.' }
$taskService = Get-Service -Name MongoDB
if ($taskService.Status -ne 'Running') { throw 'MongoDB phải đang chạy trước khi chuyển cấu hình.' }
New-Item -ItemType Directory -Path $taskBackup | Out-Null
$taskConfigBackup = Join-Path $taskBackup 'mongod.cfg'
Copy-Item -LiteralPath $taskConfig -Destination $taskConfigBackup
$taskChanged = $false
try {
  Stop-Service -Name MongoDB
  (Get-Service MongoDB).WaitForStatus('Stopped', [TimeSpan]::FromSeconds(30))
  Copy-Item -LiteralPath $taskData -Destination (Join-Path $taskBackup 'data') -Recurse
  $taskNewConfig = $taskConfigText.TrimEnd() + "`r`n`r`nreplication:`r`n  replSetName: rsAttendance`r`n"
  Set-Content -LiteralPath $taskConfig -Value $taskNewConfig -Encoding utf8
  $taskChanged = $true
  Start-Service -Name MongoDB
  (Get-Service MongoDB).WaitForStatus('Running', [TimeSpan]::FromSeconds(30))
  & $taskNode $taskHelper
  if ($LASTEXITCODE -ne 0) { throw 'Không khởi tạo được replica set.' }
  Write-Host ('Hoàn tất. Sao lưu tại: ' + $taskBackup)
  Write-Host 'Khởi động lại backend rồi chạy npm test và audit-db.js. Không xóa bản sao lưu.'
} catch {
  $taskFailure = $_
  if ($taskChanged) {
    if ((Get-Service MongoDB).Status -ne 'Stopped') { Stop-Service -Name MongoDB }
    Copy-Item -LiteralPath $taskConfigBackup -Destination $taskConfig -Force
  }
  if ((Get-Service MongoDB).Status -ne 'Running') { Start-Service -Name MongoDB }
  throw $taskFailure
}
