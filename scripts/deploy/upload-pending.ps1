param(
    [string]$FtpHost = 'ftpupload.net',
    [string]$RemoteRoot = '/htdocs',
    [string]$DefaultUser = 'if0_43789162'
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$project = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$files = @(
    'api/mia_incident_chat.php',
    'api/mia_lots.php',
    'api/mia_users.php',
    'api/mia_work_orders.php',
    'app/Core/EmployeePassword.php',
    'app/Core/UnreadMessages.php',
    'public/admin-activity.html',
    'public/api/mia_home.php',
    'public/assets/css/admin-activity.css',
    'public/assets/css/admin-shell.css',
    'public/assets/css/core-premium.css',
    'public/assets/css/employees.css',
    'public/assets/css/home-actions.css',
    'public/assets/css/home-modern.css',
    'public/assets/css/home-premium.css',
    'public/assets/css/lots.css',
    'public/assets/css/ops-premium.css',
    'public/assets/css/settings-hub.css',
    'public/assets/js/admin-activity.js',
    'public/assets/js/admin-shell.js',
    'public/assets/js/compliance.js',
    'public/assets/js/electricity-meters.js',
    'public/assets/js/employee-requests.js',
    'public/assets/js/employees.js',
    'public/assets/js/equipment.js',
    'public/assets/js/garden-pool.js',
    'public/assets/js/home-actions.js',
    'public/assets/js/home-data.js',
    'public/assets/js/home-modern.js',
    'public/assets/js/home-premium.js',
    'public/assets/js/inventory.js',
    'public/assets/js/lots.js',
    'public/assets/js/ops-feedback.js',
    'public/assets/js/ops-i18n.js',
    'public/assets/js/ops-premium.js',
    'public/assets/js/planning.js',
    'public/assets/js/reports.js',
    'public/assets/js/utilities.js',
    'public/compliance.html',
    'public/dashboard.html',
    'public/electricity-meters.html',
    'public/employee-profile.html',
    'public/employee-register.html',
    'public/employee-requests.html',
    'public/employees.html',
    'public/equipment.html',
    'public/garden-pool.html',
    'public/home.html',
    'public/inventory.html',
    'public/lots.html',
    'public/messages.html',
    'public/offline.html',
    'public/planning.html',
    'public/reports.html',
    'public/settings.html',
    'public/staff-shifts.html',
    'public/utilities.html'
)

foreach ($rel in $files) {
    $full = Join-Path $project ($rel.Replace('/', '\'))
    if (-not (Test-Path -LiteralPath $full -PathType Leaf)) {
        throw "Missing local file: $rel"
    }
}

Write-Host "Ready to deploy $($files.Count) files via explicit FTPS (TLS 1.2) to ftp://${FtpHost}${RemoteRoot}"
$files | ForEach-Object { Write-Host "  - $_" }
$confirm = Read-Host 'Type DEPLOY to continue (anything else cancels)'
if ($confirm -cne 'DEPLOY') {
    Write-Host 'Cancelled. Nothing was uploaded.'
    exit 0
}

$credential = Get-Credential -UserName $DefaultUser -Message "FTPS credentials for $FtpHost (NOT MySQL/login)"
if (-not $credential) { throw 'No credentials provided.' }
$net = $credential.GetNetworkCredential()
$auth = $net.UserName + ':' + $net.Password
if ($auth -match '[\r\n\x00]') { throw 'Invalid FTP credentials.' }
$curlConfig = 'user = "' + $auth.Replace('\', '\\').Replace('"', '\"') + '"'
$curlExe = Join-Path ([Environment]::SystemDirectory) 'curl.exe'

function Invoke-CurlFtps([string]$arguments) {
    $info = New-Object Diagnostics.ProcessStartInfo
    $info.FileName = $curlExe
    $info.Arguments = "-q --config - --ssl-reqd --tlsv1.2 --tls-max 1.2 --silent --show-error --noproxy * --max-time 120 $arguments"
    $info.RedirectStandardInput = $true
    $info.RedirectStandardOutput = $true
    $info.RedirectStandardError = $true
    $info.UseShellExecute = $false
    $info.CreateNoWindow = $true
    $enc = [Console]::InputEncoding
    try {
        [Console]::InputEncoding = New-Object Text.UTF8Encoding($false)
        $proc = [Diagnostics.Process]::Start($info)
        try {
            $proc.StandardInput.WriteLine($curlConfig)
            $proc.StandardInput.Close()
            $stdout = $proc.StandardOutput.ReadToEnd()
            $stderr = $proc.StandardError.ReadToEnd()
            $proc.WaitForExit()
            if ($proc.ExitCode -ne 0) {
                throw "curl exit $($proc.ExitCode): $($stderr.Trim())"
            }
            return $stdout
        } finally { $proc.Dispose() }
    } finally { [Console]::InputEncoding = $enc }
}

$done = 0
foreach ($rel in $files) {
    $local = Join-Path $project ($rel.Replace('/', '\'))
    $expectedHash = (Get-FileHash -LiteralPath $local -Algorithm SHA256).Hash
    $folder = $rel.Substring(0, $rel.LastIndexOf('/') + 1)
    $fileName = [IO.Path]::GetFileName($rel)
    $stageName = 'mia-stage-' + [Guid]::NewGuid().ToString('N') + [IO.Path]::GetExtension($rel)
    $stageRel = $folder + $stageName
    $stageUrl = "ftp://${FtpHost}${RemoteRoot}/${stageRel}"
    $finalUrl = "ftp://${FtpHost}${RemoteRoot}/${rel}"
    $renamed = $false

    try {
        # 1) Upload to random staged name in same directory
        Invoke-CurlFtps "--upload-file `"$local`" `"$stageUrl`"" | Out-Null

        # 2) Download staged file to temp & verify SHA-256
        $tmpCheck = [IO.Path]::GetTempFileName()
        try {
            Invoke-CurlFtps "--output `"$tmpCheck`" `"$stageUrl`"" | Out-Null
            $stageHash = (Get-FileHash -LiteralPath $tmpCheck -Algorithm SHA256).Hash
            if ($stageHash -cne $expectedHash) {
                throw "Staged SHA-256 mismatch for $rel"
            }
        } finally {
            Remove-Item -LiteralPath $tmpCheck -Force -ErrorAction SilentlyContinue
        }

        # 3) Atomic server-side rename onto target path
        $ftpCmd = "-Q `"RNFR ${RemoteRoot}/${stageRel}`" -Q `"RNTO ${RemoteRoot}/${rel}`""
        Invoke-CurlFtps "$ftpCmd `"ftp://${FtpHost}${RemoteRoot}/`"" | Out-Null
        $renamed = $true

        # 4) Verify final file SHA-256
        $tmpFinal = [IO.Path]::GetTempFileName()
        try {
            Invoke-CurlFtps "--output `"$tmpFinal`" `"$finalUrl`"" | Out-Null
            $finalHash = (Get-FileHash -LiteralPath $tmpFinal -Algorithm SHA256).Hash
            if ($finalHash -cne $expectedHash) {
                throw "Final SHA-256 mismatch for $rel"
            }
        } finally {
            Remove-Item -LiteralPath $tmpFinal -Force -ErrorAction SilentlyContinue
        }

        $done++
        Write-Host "[OK $done/$($files.Count)] $rel" -ForegroundColor Green
    } finally {
        if (-not $renamed) {
            try { Invoke-CurlFtps "-Q `"DELE ${RemoteRoot}/${stageRel}`" `"ftp://${FtpHost}${RemoteRoot}/`"" | Out-Null } catch {}
        }
    }
}

Write-Host "`nDEPLOY COMPLETE: $done/$($files.Count) files verified via FTPS (TLS 1.2)." -ForegroundColor Cyan
