[CmdletBinding()]
param([ValidateSet('Scan','Baseline','RemoteCompare','RemoteBaseline','RemotePlan','RemotePrepare','RemoteDeploy')][string]$Action = 'Scan')

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$project = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..'))
$stateDir = Join-Path $project 'storage\deploy-local'
$baselinePath = Join-Path $stateDir 'local-baseline.json'
$roots = @('public', 'api', 'app\Core')
$extensions = @('.php', '.html', '.css', '.js', '.json', '.svg', '.png', '.jpg', '.jpeg', '.webp', '.ico', '.woff', '.woff2')
. (Join-Path $PSScriptRoot 'decision.ps1')

function Get-Snapshot {
    $snapshot = [ordered]@{}
    foreach ($relativeRoot in $roots) {
        $root = Join-Path $project $relativeRoot
        if (-not (Test-Path -LiteralPath $root -PathType Container)) { throw "Missing directory: $relativeRoot" }
        if ((Get-Item -LiteralPath $root -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Link not allowed: $relativeRoot" }
        $pending = New-Object 'System.Collections.Generic.Stack[string]'
        $pending.Push($root)
        while ($pending.Count -gt 0) {
            $dir = $pending.Pop()
            foreach ($entry in Get-ChildItem -LiteralPath $dir -Force) {
                $rel = $entry.FullName.Substring($project.Length + 1).Replace('\','/')
                if ($rel -match '(^|/)\.' -or $rel -match '^public/uploads(?:/|$)') { continue }
                if ($entry.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Link not allowed: $rel" }
                if ($entry.PSIsContainer) { $pending.Push($entry.FullName); continue }
                if ($extensions -notcontains $entry.Extension.ToLowerInvariant()) { continue }
                $snapshot[$rel] = (Get-FileHash -LiteralPath $entry.FullName -Algorithm SHA256).Hash
            }
        }
    }
    return $snapshot
}

function Get-RemoteComparison($localFiles, [bool]$saveBaseline, [bool]$showPlan, [bool]$prepareBackup, [bool]$deploy) {
    if ($deploy) { throw 'Upload is disabled until integration and recovery tests are complete. No files were changed.' }
    # FTP credentials are supplied interactively and are not written to disk.
    $credential = Get-Credential -Message 'InfinityFree FTP credentials (not MySQL credentials)'
    if ($null -eq $credential) { throw 'FTP sign-in cancelled.' }
    $ftpHost = 'ftpupload.net'
    $remoteRoot = '/htdocs'
    $directoryCache = @{}

    function Invoke-FtpRead([string]$relativePath, [string]$method) {
        $segments = @($remoteRoot.Trim('/').Split('/') + $relativePath.Trim('/').Split('/')) | Where-Object { $_ -ne '' }
        $escaped = ($segments | ForEach-Object { [Uri]::EscapeDataString($_) }) -join '/'
        $suffix = if ($method -eq [Net.WebRequestMethods+Ftp]::ListDirectory) { '/' } else { '' }
        $uri = [Uri]("ftp://$ftpHost/$escaped$suffix")
        $request = [Net.FtpWebRequest]::Create($uri)
        $request.Method = $method
        $request.EnableSsl = $true
        $request.UseBinary = $true
        $request.UsePassive = $true
        $request.KeepAlive = $false
        $request.Timeout = 30000
        $request.ReadWriteTimeout = 30000
        $request.Credentials = $credential.GetNetworkCredential()
        # No custom certificate callback: platform certificate verification remains enabled.
        return $request.GetResponse()
    }

    $results = New-Object 'System.Collections.Generic.List[object]'
    $remoteHashes = [ordered]@{}
    $names = @($localFiles.Keys | Sort-Object)
    $index = 0
    foreach ($name in $names) {
        $index++
        Write-Progress -Activity 'Comparing local files with InfinityFree (read only)' -Status "$index / $($names.Count)" -PercentComplete (100 * $index / $names.Count)
        $separator = $name.LastIndexOf('/')
        if ($separator -lt 0) { $dir = '' ; $file = $name } else { $dir = $name.Substring(0, $separator); $file = $name.Substring($separator + 1) }
        if (-not $directoryCache.ContainsKey($dir)) {
            try {
                $response = Invoke-FtpRead $dir ([Net.WebRequestMethods+Ftp]::ListDirectory)
                try {
                    $reader = New-Object IO.StreamReader($response.GetResponseStream())
                    try { $listing = $reader.ReadToEnd() } finally { $reader.Dispose() }
                } finally { $response.Close() }
                # FTP servers can return either bare names or paths in NLST.
                $entries = @($listing -split '\r?\n' | Where-Object { $_ -ne '' } | ForEach-Object {
                    $item = $_.TrimEnd('/'); $item.Substring($item.LastIndexOf('/') + 1)
                })
                $expected = @($names | Where-Object {
                    $pos = $_.LastIndexOf('/'); $parent = if ($pos -lt 0) { '' } else { $_.Substring(0, $pos) }
                    $parent -ceq $dir
                } | ForEach-Object { $_.Substring($_.LastIndexOf('/') + 1) })
                $matches = @($entries | Where-Object { $entryName = $_; @($expected | Where-Object { $_ -ceq $entryName }).Count -gt 0 })
                if ($matches.Count -eq 0) { throw 'Directory listing could not be verified against known local filenames.' }
                $directoryCache[$dir] = $entries
            } catch {
                throw "Cannot safely list remote directory '$dir'. Check the connection and path; no files were changed."
            }
        }
        # Compare names case-sensitively: the remote Linux filesystem is case-sensitive.
        if (@($directoryCache[$dir] | Where-Object { $_ -ceq $file }).Count -eq 0) {
            $results.Add([pscustomobject]@{ Status='NOT FOUND'; File=$name })
            $remoteHashes[$name] = $null
            continue
        }
        try {
            $response = Invoke-FtpRead $name ([Net.WebRequestMethods+Ftp]::DownloadFile)
            try {
                $stream = $response.GetResponseStream()
                $hasher = [Security.Cryptography.SHA256]::Create()
                try { $hash = [BitConverter]::ToString($hasher.ComputeHash($stream)).Replace('-', '') }
                finally { $hasher.Dispose(); $stream.Dispose() }
            } finally { $response.Close() }
        } catch { throw "Cannot read remote file '$name'. Comparison stopped; no files were changed." }
        $remoteHashes[$name] = $hash
        if ($hash -ne $localFiles[$name]) { $results.Add([pscustomobject]@{ Status='DIFFERENT'; File=$name }) }
    }
    Write-Progress -Activity 'Comparing local files with InfinityFree (read only)' -Completed
    if ($showPlan) {
        $baselineFile = Join-Path $stateDir 'remote-baseline.json'
        if (-not (Test-Path -LiteralPath $baselineFile -PathType Leaf)) { throw 'Remote reference is missing. No files were changed.' }
        $baseline = Get-Content -LiteralPath $baselineFile -Raw | ConvertFrom-Json
        if ($baseline.version -ne 1 -or $baseline.host -cne $ftpHost -or $baseline.remoteRoot -cne $remoteRoot) { throw 'Remote reference does not match this target.' }
        $oldLocal = @{}; $oldRemote = @{}
        foreach ($property in $baseline.local.PSObject.Properties) { $oldLocal[$property.Name] = $property.Value }
        foreach ($property in $baseline.remote.PSObject.Properties) { $oldRemote[$property.Name] = $property.Value }
        $plan = New-Object 'System.Collections.Generic.List[object]'
        foreach ($name in $names) {
            $hadLocal = $oldLocal.ContainsKey($name)
            $hadRemoteRecord = $oldRemote.ContainsKey($name)
            if (-not $hadLocal -or -not $hadRemoteRecord) { $status = 'NEW - REVIEW' }
            else { $status = Get-DeploymentDecision $true $oldLocal[$name] $oldRemote[$name] $localFiles[$name] $remoteHashes[$name] }
            if ($status -eq 'UNCHANGED') { continue }
            $plan.Add([pscustomobject]@{ Status=$status; File=$name })
        }
        foreach ($name in $oldLocal.Keys) {
            if (-not $localFiles.Contains($name)) { $plan.Add([pscustomobject]@{ Status='LOCAL REMOVED - REVIEW'; File=$name }) }
        }
        if ($plan.Count -eq 0) { Write-Host 'No changes since the reference. Existing local/remote differences were not synchronized.' }
        else { $plan | Sort-Object File | Format-Table -AutoSize }
        if ($prepareBackup -and $plan.Count -gt 0) {
            # Stop on any uncertainty; only existing files that matched at baseline are eligible.
            foreach ($item in $plan) {
                if ($item.Status -ne 'LOCAL CHANGED' -or $null -eq $oldRemote[$item.File] -or $oldLocal[$item.File] -cne $oldRemote[$item.File]) {
                    throw 'Preparation stopped: the plan includes a conflict, new/removed file, remote change, or an older difference. No remote files were changed.'
                }
            }
            $runId = [Guid]::NewGuid().ToString('N')
            $runPath = Join-Path (Join-Path $stateDir 'prepared') $runId
            $manifest = New-Object 'System.Collections.Generic.List[object]'
            foreach ($item in $plan) {
                $name = $item.File
                $localPath = Join-Path $project ($name.Replace('/', '\'))
                $incoming = Join-Path (Join-Path $runPath 'incoming') ($name.Replace('/', '\'))
                $backup = Join-Path (Join-Path $runPath 'backup') ($name.Replace('/', '\'))
                New-Item -ItemType Directory -Path (Split-Path -Parent $incoming) -Force | Out-Null
                New-Item -ItemType Directory -Path (Split-Path -Parent $backup) -Force | Out-Null
                Copy-Item -LiteralPath $localPath -Destination $incoming
                if ((Get-FileHash -LiteralPath $incoming -Algorithm SHA256).Hash -cne $localFiles[$name]) { throw "Local file changed during preparation: $name" }
                $response = Invoke-FtpRead $name ([Net.WebRequestMethods+Ftp]::DownloadFile)
                try {
                    $inputStream = $response.GetResponseStream()
                    $outStream = [IO.File]::Open($backup, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::None)
                    try { $inputStream.CopyTo($outStream) } finally { $outStream.Dispose(); $inputStream.Dispose() }
                } finally { $response.Close() }
                if ((Get-FileHash -LiteralPath $backup -Algorithm SHA256).Hash -cne $remoteHashes[$name]) { throw "Remote file changed during preparation: $name" }
                $manifest.Add([pscustomobject]@{ path=$name; localHash=$localFiles[$name]; remoteHash=$remoteHashes[$name] })
            }
            $document = [ordered]@{ version=1; createdUtc=[DateTime]::UtcNow.ToString('o'); host=$ftpHost; remoteRoot=$remoteRoot; files=@($manifest.ToArray()) }
            $json = $document | ConvertTo-Json -Depth 6
            [IO.File]::WriteAllText((Join-Path $runPath 'manifest.json'), $json, (New-Object Text.UTF8Encoding($false)))
            Write-Host "Prepared local copies and verified remote backups: $runPath"
            if (-not $deploy) { Write-Host 'Nothing was uploaded. This is not yet a deployable upload.' }
            else {
                Write-Host 'WARNING: files will be replaced individually; this is not an atomic deployment.'
                Write-Host 'Do not deploy while anyone else is editing files on the server.'
                $answer = Read-Host 'Type DEPLOY to confirm this exact list (anything else cancels)'
                if ($answer -cne 'DEPLOY') { Write-Host 'Cancelled. No remote files changed.'; return }
                foreach ($item in $manifest) {
                    $name = $item.path
                    $incoming = Join-Path (Join-Path $runPath 'incoming') ($name.Replace('/', '\'))
                    if ((Get-FileHash -LiteralPath $incoming -Algorithm SHA256).Hash -cne $item.localHash) { throw "Prepared file changed: $name. Stopped; check prior uploads." }
                    # Recheck the server immediately before the write; FTP offers no compare-and-swap lock.
                    $response = Invoke-FtpRead $name ([Net.WebRequestMethods+Ftp]::DownloadFile)
                    try {
                        $stream = $response.GetResponseStream(); $hasher = [Security.Cryptography.SHA256]::Create()
                        try { $before = [BitConverter]::ToString($hasher.ComputeHash($stream)).Replace('-', '') }
                        finally { $hasher.Dispose(); $stream.Dispose() }
                    } finally { $response.Close() }
                    if ($before -cne $item.remoteHash) { throw "Remote file changed since backup: $name. Stopped; check prior uploads." }
                    $segments = @($remoteRoot.Trim('/').Split('/') + $name.Split('/')) | Where-Object { $_ -ne '' }
                    $escaped = ($segments | ForEach-Object { [Uri]::EscapeDataString($_) }) -join '/'
                    $request = [Net.FtpWebRequest]::Create([Uri]("ftp://$ftpHost/$escaped"))
                    $request.Method = [Net.WebRequestMethods+Ftp]::UploadFile
                    $request.EnableSsl = $true; $request.UseBinary = $true; $request.UsePassive = $true; $request.KeepAlive = $false
                    $request.Timeout = 30000; $request.ReadWriteTimeout = 30000; $request.Credentials = $credential.GetNetworkCredential()
                    try {
                        $source = [IO.File]::OpenRead($incoming)
                        try { $destination = $request.GetRequestStream(); try { $source.CopyTo($destination) } finally { $destination.Dispose() } }
                        finally { $source.Dispose() }
                        $uploadResponse = $request.GetResponse(); $uploadResponse.Close()
                        $checkResponse = Invoke-FtpRead $name ([Net.WebRequestMethods+Ftp]::DownloadFile)
                        try {
                            $stream = $checkResponse.GetResponseStream(); $hasher = [Security.Cryptography.SHA256]::Create()
                            try { $after = [BitConverter]::ToString($hasher.ComputeHash($stream)).Replace('-', '') }
                            finally { $hasher.Dispose(); $stream.Dispose() }
                        } finally { $checkResponse.Close() }
                        if ($after -cne $item.localHash) { throw 'Uploaded hash does not match.' }
                        $baseline.local.$name = $item.localHash
                        $baseline.remote.$name = $item.localHash
                        $temporary = Join-Path $stateDir ('baseline-' + [Guid]::NewGuid().ToString('N') + '.tmp')
                        [IO.File]::WriteAllText($temporary, ($baseline | ConvertTo-Json -Depth 6), (New-Object Text.UTF8Encoding($false)))
                        [IO.File]::Replace($temporary, $baselineFile, $null)
                        Write-Host "Verified: $name"
                    } catch {
                        Write-Host "UPLOAD FAILED OR STATUS UNKNOWN: $name"
                        Write-Host "Stop and inspect the server. Backup: $runPath. Earlier files may have been uploaded."
                        throw
                    }
                }
                Write-Host "Deployment finished. Backups: $runPath"
                return
            }
        }
    } elseif ($results.Count -eq 0) { Write-Host 'All eligible local files match their remote counterparts.' }
    else { $results | Format-Table -AutoSize }
    if ($saveBaseline) {
        $target = Join-Path $stateDir 'remote-baseline.json'
        if (Test-Path -LiteralPath $target) { throw 'Remote baseline already exists and will not be overwritten.' }
        New-Item -ItemType Directory -Path $stateDir -Force | Out-Null
        $doc = [ordered]@{ version=1; createdUtc=[DateTime]::UtcNow.ToString('o'); host=$ftpHost; remoteRoot=$remoteRoot; local=$localFiles; remote=$remoteHashes }
        $json = $doc | ConvertTo-Json -Depth 5
        $fileStream = [IO.File]::Open($target, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::None)
        try {
            $writer = New-Object IO.StreamWriter($fileStream, (New-Object Text.UTF8Encoding($false)))
            try { $writer.Write($json) } finally { $writer.Dispose() }
        } finally { $fileStream.Dispose() }
        Write-Host 'Reference saved locally. Differences remain differences; no files were synchronized.'
    }
    Write-Host 'Read-only comparison complete. Remote-only files were not checked. Nothing was uploaded or deleted.'
}

$current = Get-Snapshot
if ($Action -eq 'RemoteCompare' -or $Action -eq 'RemoteBaseline' -or $Action -eq 'RemotePlan' -or $Action -eq 'RemotePrepare' -or $Action -eq 'RemoteDeploy') {
    Get-RemoteComparison $current ($Action -eq 'RemoteBaseline') ($Action -in @('RemotePlan','RemotePrepare','RemoteDeploy')) ($Action -in @('RemotePrepare','RemoteDeploy')) ($Action -eq 'RemoteDeploy'); return
}
if ($Action -eq 'Baseline') {
    if (Test-Path -LiteralPath $baselinePath) { throw 'Baseline already exists. It will not be overwritten.' }
    New-Item -ItemType Directory -Path $stateDir -Force | Out-Null
    $document = [ordered]@{ version = 1; createdUtc = [DateTime]::UtcNow.ToString('o'); files = $current }
    $json = $document | ConvertTo-Json -Depth 5
    [IO.File]::WriteAllText($baselinePath, $json, (New-Object Text.UTF8Encoding($false)))
    Write-Host "Local baseline saved: $($current.Count) files. No remote connection was made."
    return
}
if (-not (Test-Path -LiteralPath $baselinePath -PathType Leaf)) {
    Write-Host "No local baseline exists. $($current.Count) eligible files found."
    Write-Host 'To save a local snapshot, run this script with -Action Baseline.'
    Write-Host 'A local snapshot does not prove the remote files match.'
    return
}
$doc = Get-Content -LiteralPath $baselinePath -Raw | ConvertFrom-Json
if ($doc.version -ne 1 -or $null -eq $doc.files) { throw 'Invalid baseline file.' }
$previous = @{}
foreach ($property in $doc.files.PSObject.Properties) { $previous[$property.Name] = [string]$property.Value }
$changes = New-Object System.Collections.Generic.List[object]
foreach ($name in $current.Keys) {
    if (-not $previous.ContainsKey($name)) { $changes.Add([pscustomobject]@{ Status='NEW'; File=$name }) }
    elseif ($previous[$name] -ne $current[$name]) { $changes.Add([pscustomobject]@{ Status='CHANGED'; File=$name }) }
}
foreach ($name in $previous.Keys) {
    if (-not $current.Contains($name)) { $changes.Add([pscustomobject]@{ Status='REMOVED LOCALLY'; File=$name }) }
}
if ($changes.Count -eq 0) { Write-Host 'No local changes since the local baseline.' }
else { $changes | Sort-Object File | Format-Table -AutoSize; Write-Host 'No files were uploaded or deleted.' }
