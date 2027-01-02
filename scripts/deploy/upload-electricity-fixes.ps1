param(
    [string]$FtpHost,
    [string]$RemoteRoot,
    [string]$DefaultUser
)

& (Join-Path $PSScriptRoot 'publish-file-set.ps1') -Batch 'electricity-fixes' @PSBoundParameters
