# Uses the FTPS session helpers in prepare.ps1. Never issue STOR to a final path.
function Get-PhotoNames {
    $response = Invoke-FtpRead 'public/uploads/guest-requests' ([Net.WebRequestMethods+Ftp]::ListDirectory)
    try {
        $reader = New-Object IO.StreamReader($response.GetResponseStream())
        try { $text = $reader.ReadToEnd() } finally { $reader.Dispose() }
    } finally { $response.Close() }
    foreach ($line in ($text -split '\r?\n')) {
        if ($line) { ($line.TrimEnd('/') -split '/')[-1] }
    }
}

function Get-PhotoHash($file, $source, $expected) {
    $first = Get-FtpHash $file
    if ($first -ceq $expected) { return $first }
    $read = Send-FtpStage $file $source -ReadBack
    try {
        $second = (Get-FileHash -InputStream $read).Hash
        if ($second -cne $expected) {
            $remote = $read.ToArray()
            $local = [IO.File]::ReadAllBytes($source)
            $i = 0
            while ($i -lt [Math]::Min($remote.Length,$local.Length) -and $remote[$i] -eq $local[$i]) { $i++ }
            Write-Warning "Local bytes $($local.Length), received $($remote.Length), first mismatch at offset $i, readers agree: $($first -ceq $second)"
        }
        return $second
    } finally { $read.Dispose() }
}

function Sync-GuestPhotos($entries) {
    $folder = 'public/uploads/guest-requests'
    $response = Invoke-FtpRead 'public/uploads/.htaccess' ([Net.WebRequestMethods+Ftp]::DownloadFile)
    try {
        $reader = New-Object IO.StreamReader($response.GetResponseStream())
        try { $rules = $reader.ReadToEnd() } finally { $reader.Dispose() }
    } finally { $response.Close() }
    $active = @($rules -split '\r?\n' | ForEach-Object { $_.Trim() } | Where-Object { $_ -and !$_.StartsWith('#') })
    if (($active -join '|') -ne 'Options -Indexes|Require all denied') {
        throw 'Cannot confirm access protection for uploads. No photos sent.'
    }
    $names = @(Get-PhotoNames)
    if ($names -contains '.htaccess') { throw 'Check nested upload access rules first.' }
    foreach ($entry in $entries) {
        if ($entry.path -cnotmatch '^public/uploads/guest-requests/[a-f0-9]{32}\.(png|jpg|webp)$') { throw 'Invalid photo path.' }
        $leaf = [IO.Path]::GetFileName($entry.path)
        $source = Join-Path $project $entry.path
        $hash = $entry.sha256.ToUpperInvariant()
        if ($names -contains $leaf) {
            if ((Get-PhotoHash $entry.path $source $hash) -cne $hash) { throw "Conflict on request $($entry.id). Existing file preserved." }
            Write-Host "Already verified: request $($entry.id)"
            continue
        }
        foreach ($dir in @('public','public/uploads',$folder,$entry.path)) {
            if ((Get-Item -LiteralPath (Join-Path $project $dir) -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) {
                throw 'Linked photo path refused.'
            }
        }
        if ((Get-FileHash -LiteralPath $source).Hash -cne $hash) { throw 'Local photo changed.' }
        $stage = "$folder/mia-stage-" + [Guid]::NewGuid().ToString('N') + '.bin'
        $moved = $false
        try {
            Send-FtpStage $stage $source
            $actual = Get-PhotoHash $stage $source $hash
            if ($actual -cne $hash) {
                Write-Warning "Request $($entry.id) staging mismatch. Expected $hash, received $actual."
                Start-Sleep -Seconds 2
                if ((Get-FtpHash $stage) -cne $hash) {
                    # Retry only our randomly named staging object.
                    Send-FtpStage $stage $source
                    $actual = Get-PhotoHash $stage $source $hash
                    if ($actual -cne $hash) { throw "Temporary photo verification failed: $actual" }
                }
            }
            $names = @(Get-PhotoNames)
            if ($names -cnotcontains [IO.Path]::GetFileName($stage) -or $names -contains $leaf -or $names -contains '.htaccess') {
                throw 'Unexpected listing or concurrent upload. Stopped before rename.'
            }
            (Invoke-FtpRead $stage ([Net.WebRequestMethods+Ftp]::Rename) $leaf).Close()
            $moved = $true
            if ((Get-PhotoHash $entry.path $source $hash) -cne $hash) { throw "Verify request $($entry.id) manually." }
            Write-Host "Uploaded and verified: request $($entry.id)"
        } finally {
            if (!$moved) {
                try { (Invoke-FtpRead $stage ([Net.WebRequestMethods+Ftp]::DeleteFile)).Close() }
                catch { Write-Warning "Check temporary file: $stage" }
            }
        }
    }
}
