[CmdletBinding()]
param(
    [Parameter(Mandatory=$true, Position=0)]
    [ValidateSet('original', 'modern', 'premium')]
    [string]$Design
)

$ErrorActionPreference = 'Stop'
$target = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..\public\home.html')).Path
$templates = @{}
foreach ($name in 'original', 'modern', 'premium') {
    $path = Join-Path $PSScriptRoot "$name.html"
    if (Test-Path -LiteralPath $path -PathType Leaf) { $templates[$name] = $path }
}
if (!$templates.ContainsKey($Design)) { throw "Missing dashboard template: $Design" }
if ((Get-FileHash -LiteralPath $templates.original).Hash -ne 'F89D909F681387857AA3B707FB2AFE4F56099B2A7692193804123968055018B6') {
    throw 'Original dashboard backup is missing or has changed.'
}

# Git may normalize line endings on checkout. Protect all other local edits.
function Read-DashboardText([string]$Path) {
    return [IO.File]::ReadAllText($Path).Replace("`r`n", "`n")
}
$current = Read-DashboardText $target
$recognized = $false
foreach ($path in $templates.Values) {
    if ($current -ceq (Read-DashboardText $path)) { $recognized = $true; break }
}
if (!$recognized) { throw 'Unrecognized homepage. Save your edits before switching.' }

$source = $templates[$Design]
$expected = (Get-FileHash -LiteralPath $source).Hash
if ((Get-FileHash -LiteralPath $target).Hash -ne $expected) {
    $staged = Join-Path (Split-Path -Parent $target) ([IO.Path]::GetRandomFileName())
    try {
        [IO.File]::Copy($source, $staged)
        if ((Get-FileHash -LiteralPath $staged).Hash -ne $expected) { throw 'Template verification failed.' }
        if ($current -cne (Read-DashboardText $target)) { throw 'Homepage changed during switch.' }
        [IO.File]::Replace($staged, $target, [NullString]::Value)
    } finally {
        if (Test-Path -LiteralPath $staged) { Remove-Item -LiteralPath $staged }
    }
}
if ((Get-FileHash -LiteralPath $target).Hash -ne $expected) { throw 'Dashboard verification failed.' }
Write-Output "Dashboard $Design active. Refresh home.html with Ctrl+F5."
