$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
. "$PSScriptRoot\..\scripts\deploy\sync-photos.ps1"
$project = Join-Path ([IO.Path]::GetTempPath()) ([Guid]::NewGuid().ToString('N'))
$folder = 'public/uploads/guest-requests'
$leaf = ('a' * 32) + '.png'
$path = "$folder/$leaf"
New-Item -ItemType Directory -Path "$project/$folder" | Out-Null
[IO.File]::WriteAllText("$project/$path", 'synthetic')
$hash = (Get-FileHash "$project/$path").Hash
$entry = [pscustomobject]@{ id=1; path=$path; sha256=$hash }
function Send-FtpStage($stage,$file,[switch]$ReadBack) {
    if ($ReadBack) {
        $data = if ($mode -eq 'alternate') { [IO.File]::ReadAllBytes($file) } else { [Text.Encoding]::UTF8.GetBytes('damaged') }
        return [IO.MemoryStream]::new([byte[]]$data)
    }
    if ($stage -eq $path) { throw 'Direct upload' }
    $files[$stage] = $hash
    if ($mode -eq 'race') { $files[$path] = 'other' }
    if ($mode -eq 'corruption') { $files[$stage] = 'damaged' }
}
function Get-FtpHash($file) { if ($mode -eq 'alternate') { return 'incomplete' }; return $files[$file] }
function Invoke-FtpRead($file,$method,$dest) {
    $text = ''
    switch ($method) {
        RETR { $text = if ($mode -eq 'open') { 'Require all granted' } else { "Options -Indexes" + [Environment]::NewLine + 'Require all denied' } }
        NLST { $text = $files.Keys -join [Environment]::NewLine }
        RNFR { throw 'Unexpected RNFR' }
        RENAME {
            if ($files.ContainsKey("$folder/$dest")) { throw 'Unsafe replacement' }
            $files["$folder/$dest"] = $files[$file]
            $files.Remove($file)
        }
        DELE {
            if ($file -notlike "$folder/mia-stage-*") { throw 'Unsafe removal' }
            $files.Remove($file)
        }
        default { throw "Unexpected $method" }
    }
    $r = [pscustomobject]@{ bytes=[Text.Encoding]::UTF8.GetBytes($text) }
    $r | Add-Member ScriptMethod GetResponseStream { [IO.MemoryStream]::new($this.bytes) }
    $r | Add-Member ScriptMethod Close {}
    return $r
}
foreach ($mode in 'success','existing','conflict','race','corruption','open','alternate') {
    $files = @{}
    if ($mode -eq 'existing') { $files[$path] = $hash }
    if ($mode -eq 'conflict') { $files[$path] = 'other' }
    $errorText = ''
    try { Sync-GuestPhotos @($entry) } catch { $errorText = $_.Exception.Message }
    if ($mode -in 'success','existing','alternate') {
        if ($errorText -or $files[$path] -ne $hash) { throw "Failed $mode $errorText" }
    } elseif (!$errorText) { throw "Expected failure: $mode" }
    if ($mode -eq 'corruption' -and $errorText -notlike 'Temporary photo verification failed*') { throw $errorText }
    if ($mode -eq 'conflict' -and $errorText -notlike 'Conflict on request*') { throw $errorText }
    if ($mode -in 'conflict','race' -and $files[$path] -ne 'other') { throw 'Original changed' }
    if ($mode -in 'open','corruption' -and $files.Count) { throw 'Unexpected file' }
    if ($files.Count -gt 1) { throw 'Staging file remained' }
    Write-Host "PASS $mode"
}
