Set-StrictMode -Version Latest

function Get-DeploymentDecision {
    param(
        [bool]$Known,
        [AllowNull()][object]$BaselineLocal,
        [AllowNull()][object]$BaselineRemote,
        [AllowNull()][object]$CurrentLocal,
        [AllowNull()][object]$CurrentRemote
    )
    if (-not $Known -or $null -eq $CurrentLocal) { return 'REVIEW' }
    $localChanged = $BaselineLocal -cne $CurrentLocal
    $remoteChanged = $BaselineRemote -cne $CurrentRemote
    if ($localChanged -and $remoteChanged) { return 'CONFLICT' }
    if ($remoteChanged) { return 'REMOTE CHANGED' }
    if ($localChanged) {
        if ($null -eq $BaselineRemote -or $BaselineLocal -cne $BaselineRemote) { return 'PREEXISTING DIFFERENCE' }
        return 'LOCAL CHANGED'
    }
    return 'UNCHANGED'
}
