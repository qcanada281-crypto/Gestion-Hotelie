param(
    [string]$FtpHost = 'ftpupload.net',
    [string]$RemoteRoot = '/htdocs',
    [string]$DefaultUser = 'if0_43789162',
    [Parameter(Mandatory)]
    [ValidateSet('pending', 'security-fixes', 'electricity-fixes', 'workflow')]
    [string]$Batch
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$project = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
# Select only named, reviewed batches. Callers cannot supply arbitrary paths.
$files = @(switch ($Batch) {
    'pending' {
        $description = ''
        $completion = 'DEPLOY COMPLETE'
        @(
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
    }
    'security-fixes' {
        $description = 'security fix'
        $completion = 'SECURITY DEPLOY COMPLETE'
        @(
            'api/auth.php',
            'api/mia_auth.php',
            'api/mia_employee_registration.php',
            'api/mia_guest_requests.php',
            'api/mia_users.php',
            'app/Core/Csrf.php',
            'public/assets/js/home-data.js'
        )
    }
    'electricity-fixes' {
        $description = 'electricity meter fix'
        $completion = 'ELECTRICITY DEPLOY COMPLETE'
        @(
            'api/mia_electricity_meters.php',
            'public/assets/js/electricity-meters.js',
            'public/assets/js/electricity-meters-phase2.js'
        )
    }
    'workflow' {
        $description = 'workflow & quick-report'
        $completion = 'WORKFLOW DEPLOY COMPLETE'
        @(
            'app/Core/IncidentWorkflow.php',
            'api/mia_incident_chat.php',
            'api/mia_traceability.php',
            'api/mia_work_orders.php',
            'public/api/mia_traceability.php',
            'public/home.html',
            'public/dashboard.html',
            'public/messages.html',
            'public/traceability.html',
            'public/assets/css/home-modern.css',
            'public/assets/css/traceability.css',
            'public/assets/js/admin-shell.js',
            'public/assets/js/traceability.js',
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
    }
})

if ($FtpHost -notmatch '^[A-Za-z0-9.-]+(:[0-9]+)?$' -or $RemoteRoot -notmatch '^/[A-Za-z0-9_./-]*$') {
    throw 'Invalid FTP destination.'
}

foreach ($rel in $files) {
    $full = Join-Path $project ($rel.Replace('/', '\'))
    if (-not (Test-Path -LiteralPath $full -PathType Leaf)) {
        throw "Missing local file: $rel"
    }
}

Write-Host "Ready to deploy $($files.Count) $description files via explicit FTPS (TLS 1.2) to ftp://${FtpHost}${RemoteRoot}"
$files | ForEach-Object { Write-Host "  - $_" }
$confirm = Read-Host 'Type DEPLOY to continue (anything else cancels)'
if ($confirm -cne 'DEPLOY') {
    Write-Host 'Cancelled. Nothing was uploaded.'
    return
}

if ($Batch -in 'electricity-fixes', 'workflow') {
    $user = Read-Host "FTP Username [$DefaultUser]"
    if ([string]::IsNullOrWhiteSpace($user)) { $user = $DefaultUser }
    $password = Read-Host "FTP Password for $user (input hidden)" -AsSecureString
    if (!$password -or $password.Length -eq 0) { throw 'No password provided.' }
    $credential = [PSCredential]::new($user, $password)
} else {
    $credential = Get-Credential -UserName $DefaultUser -Message "FTPS credentials for $FtpHost (NOT MySQL/login)"
    if (!$credential) { throw 'No credentials provided.' }
}
$net = $credential.GetNetworkCredential()
$auth = $net.UserName + ':' + $net.Password
if ($auth -match '[\r\n\x00]') { throw 'Invalid FTP credentials.' }
$curlConfig = 'user = "' + $auth.Replace('\', '\\').Replace('"', '\"') + '"'
$curlExe = Join-Path ([Environment]::SystemDirectory) 'curl.exe'

function Invoke-CurlFtps([string]$arguments) {
    $maxAttempts = 3
    for ($attempt = 1; $attempt -le $maxAttempts; $attempt++) {
        $info = New-Object Diagnostics.ProcessStartInfo
        $info.FileName = $curlExe
        $info.Arguments = "-q --config - --ssl-reqd --tlsv1.2 --tls-max 1.2 --disable-epsv --connect-timeout 25 --silent --show-error --noproxy * --max-time 120 $arguments"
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
                if ($proc.ExitCode -eq 0) {
                    return $stdout
                }
                if ($attempt -lt $maxAttempts -and $proc.ExitCode -in 7, 28, 56) {
                    Write-Host "  [Retry $attempt/$maxAttempts] curl exit $($proc.ExitCode), retrying in 2s..." -ForegroundColor Yellow
                    Start-Sleep -Seconds 2
                    continue
                }
                throw "curl exit $($proc.ExitCode): $($stderr.Trim())"
            } finally { $proc.Dispose() }
        } finally { [Console]::InputEncoding = $enc }
    }
}

function Assert-FtpsContent([string]$url, [string]$hash, [string]$description) {
    $download = [IO.Path]::GetTempFileName()
    try {
        Invoke-CurlFtps "--output `"$download`" `"$url`"" | Out-Null
        if ((Get-FileHash -LiteralPath $download -Algorithm SHA256).Hash -cne $hash) {
            throw "SHA-256 mismatch for $description"
        }
    } finally {
        Remove-Item -LiteralPath $download -Force -ErrorAction SilentlyContinue
    }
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
        # Upload to random staged name in same directory
        Invoke-CurlFtps "--upload-file `"$local`" `"$stageUrl`"" | Out-Null

        Assert-FtpsContent $stageUrl $expectedHash "staged $rel"

        # Atomic server-side rename onto target path
        $ftpCmd = "-Q `"RNFR ${RemoteRoot}/${stageRel}`" -Q `"RNTO ${RemoteRoot}/${rel}`""
        Invoke-CurlFtps "$ftpCmd `"ftp://${FtpHost}${RemoteRoot}/`"" | Out-Null
        $renamed = $true

        Assert-FtpsContent $finalUrl $expectedHash "published $rel"
        $done++
        Write-Host "[OK $done/$($files.Count)] $rel" -ForegroundColor Green
    } finally {
        if (-not $renamed) {
            try { Invoke-CurlFtps "-Q `"DELE ${RemoteRoot}/${stageRel}`" `"ftp://${FtpHost}${RemoteRoot}/`"" | Out-Null } catch {}
        }
    }
}

Write-Host "`n${completion}: $done/$($files.Count) files verified via FTPS (TLS 1.2)." -ForegroundColor Cyan
