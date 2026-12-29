# Called inside Get-RemoteComparison. Credentials go only to curl's stdin.
function Send-FtpStage([string]$stage, [string]$sourceFile, [switch]$ReadBack) {
    if ($stage -cnotmatch '^(?:[a-zA-Z0-9_-][a-zA-Z0-9_.-]*/)+mia-stage-[a-f0-9]{32}\.[A-Za-z0-9]+$' -and
        !($ReadBack -and $stage -cmatch '^public/uploads/guest-requests/[a-f0-9]{32}\.(jpg|png|webp)$')) {
        throw 'Invalid staging path.'
    }
    $net = $credential.GetNetworkCredential()
    $auth = $net.UserName + ':' + $net.Password
    if ($auth -match '[\r\n\x00]') { throw 'Invalid FTP credentials.' }
    $config = 'user = "' + $auth.Replace('\','\\').Replace('"','\"') + '"'
    $info = New-Object Diagnostics.ProcessStartInfo
    $info.FileName = Join-Path ([Environment]::SystemDirectory) 'curl.exe'
    $info.Arguments = '-q --config - --ssl-reqd --tlsv1.2 --tls-max 1.2 --silent --show-error --noproxy * --max-time 120 --upload-file "' + $sourceFile + '" "ftp://' + $ftpHost + $remoteRoot + '/' + $stage + '"'
    $info.RedirectStandardInput = $true
    if ($ReadBack) {
        $info.RedirectStandardOutput = $true
        $info.Arguments = $info.Arguments.Replace('--upload-file "' + $sourceFile + '" ', '')
    }
    $info.UseShellExecute = $false
    $info.CreateNoWindow = $true
    $encoding = [Console]::InputEncoding
    try {
        [Console]::InputEncoding = New-Object Text.UTF8Encoding($false)
        $proc = [Diagnostics.Process]::Start($info)
        try {
            $proc.StandardInput.WriteLine($config)
            $proc.StandardInput.Close()
            if ($ReadBack) {
                $bytes = New-Object IO.MemoryStream
                $proc.StandardOutput.BaseStream.CopyTo($bytes)
                $bytes.Position = 0
            }
            $proc.WaitForExit()
            if ($proc.ExitCode -ne 0) { throw "Staging transfer failed (curl $($proc.ExitCode))." }
            if ($ReadBack) { return $bytes }
        } finally { $proc.Dispose() }
    } finally { [Console]::InputEncoding = $encoding }
}

function Test-FtpReplacement {
    $id = [Guid]::NewGuid().ToString('N')
    $path = "public/assets/css/mia-stage-$id.css"
    $dir = Join-Path $stateDir "probe-$id"
    New-Item -ItemType Directory -Path $dir | Out-Null
    $a = Join-Path $dir 'before.css'
    $b = Join-Path $dir 'after.css'
    [IO.File]::WriteAllText($a, "/* before $id */")
    [IO.File]::WriteAllText($b, "/* after $id */")
    $test = [pscustomobject]@{ path=$path; remoteHash=(Get-FileHash $a).Hash; localHash=(Get-FileHash $b).Hash }
    Write-Host "Testing $path"
    try {
        Send-FtpStage $path $a
        if ((Get-FtpHash $path) -cne $test.remoteHash) { throw 'Probe initialization failed.' }
        $verified = Publish-StagedFile $test $b
        Write-Host "Verified replacement SHA256 $verified"
    } finally {
        (Invoke-FtpRead $path ([Net.WebRequestMethods+Ftp]::DeleteFile)).Close()
        Write-Host "Removed temporary test file: $path"
    }
}

function Get-FtpHash([string]$path) {
    $response = Invoke-FtpRead $path ([Net.WebRequestMethods+Ftp]::DownloadFile)
    try {
        $stream = $response.GetResponseStream()
        $hasher = [Security.Cryptography.SHA256]::Create()
        try { return [BitConverter]::ToString($hasher.ComputeHash($stream)).Replace('-', '') }
        finally { $hasher.Dispose(); $stream.Dispose() }
    } finally { $response.Close() }
}

function Publish-StagedFile($entry, [string]$sourceFile) {
    $path = $entry.path
    $folder = $path.Substring(0, $path.LastIndexOf('/') + 1)
    $stage = $folder + 'mia-stage-' + [Guid]::NewGuid().ToString('N') + [IO.Path]::GetExtension($path)
    $renamed = $false
    try {
        Send-FtpStage $stage $sourceFile
        if ((Get-FtpHash $stage) -cne $entry.localHash) { throw "Staged hash mismatch: $path" }
        if ((Get-FtpHash $path) -cne $entry.remoteHash) { throw "Conflict before rename: $path" }
        # Never delete the destination or fall back to a direct STOR if RNTO fails.
        $reply = Invoke-FtpRead $stage ([Net.WebRequestMethods+Ftp]::Rename) ([IO.Path]::GetFileName($path))
        $reply.Close()
        $renamed = $true
        $result = Get-FtpHash $path
        if ($result -cne $entry.localHash) { throw "Final hash mismatch: $path" }
        return $result
    } finally {
        if (-not $renamed) {
            try { (Invoke-FtpRead $stage ([Net.WebRequestMethods+Ftp]::DeleteFile)).Close() }
            catch { Write-Warning "Check for leftover temporary file: $stage" }
        }
    }
}
