param(
    [string]$FtpHost = 'ftpupload.net',
    [string]$RemoteRoot = '/htdocs',
    [string]$DefaultUser = 'if0_43789162'
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$project = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$files = @(
    'app/Core/IncidentWorkflow.php',
    'api/mia_incident_chat.php',
    'public/home.html',
    'public/dashboard.html',
    'public/messages.html',
    'public/assets/js/messages.js',
    'public/assets/css/incident-workflow.css',
    'public/assets/js/incident-workflow.js',
    'public/assets/js/home-data.js',
    'public/assets/js/home-modern.js',
    'public/assets/js/guest-notification-toast.js',
    'public/assets/js/landing.js',
    'public/quick-report.html',
    'public/assets/css/quick-report.css',
    'public/assets/js/quick-report.js'
)

foreach ($rel in $files) {
    $full = Join-Path $project ($rel.Replace('/', '\'))
    if (-not (Test-Path -LiteralPath $full -PathType Leaf)) {
        throw "Missing local file: $rel"
    }
}

Write-Host "Ready to deploy $($files.Count) workflow & quick-report files via explicit FTPS (TLS 1.2) to ftp://${FtpHost}${RemoteRoot}"
$files | ForEach-Object { Write-Host "  - $_" }
$confirm = Read-Host 'Type DEPLOY to continue (anything else cancels)'
if ($confirm -cne 'DEPLOY') {
    Write-Host 'Cancelled. Nothing was uploaded.'
    exit 0
}

$user = Read-Host "FTP Username [$DefaultUser]"
if ([string]::IsNullOrWhiteSpace($user)) { $user = $DefaultUser }
$securePass = Read-Host "FTP Password for $user (input hidden)" -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePass)
try {
    $plainPass = [Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
}
if ([string]::IsNullOrEmpty($plainPass)) { throw 'No password provided.' }
$auth = $user + ':' + $plainPass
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
    $stageName = 'mia-stage-' + [Guid]::NewGuid().ToString('N') + [IO.Path]::GetExtension($rel)
    $stageRel = $folder + $stageName
    $stageUrl = "ftp://${FtpHost}${RemoteRoot}/${stageRel}"
    $finalUrl = "ftp://${FtpHost}${RemoteRoot}/${rel}"
    $renamed = $false

    try {
        Invoke-CurlFtps "--upload-file `"$local`" `"$stageUrl`"" | Out-Null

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

        $ftpCmd = "-Q `"RNFR ${RemoteRoot}/${stageRel}`" -Q `"RNTO ${RemoteRoot}/${rel}`""
        Invoke-CurlFtps "$ftpCmd `"ftp://${FtpHost}${RemoteRoot}/`"" | Out-Null
        $renamed = $true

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

Write-Host "`nWORKFLOW DEPLOY COMPLETE: $done/$($files.Count) files verified via FTPS (TLS 1.2)." -ForegroundColor Cyan
