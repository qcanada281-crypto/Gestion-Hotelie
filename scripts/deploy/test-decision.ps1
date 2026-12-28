Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'decision.ps1')
$cases = @(
    @{ Expected='UNCHANGED'; Args=@($true,'A','A','A','A') },
    @{ Expected='UNCHANGED'; Args=@($true,'A','B','A','B') },
    @{ Expected='LOCAL CHANGED'; Args=@($true,'A','A','C','A') },
    @{ Expected='PREEXISTING DIFFERENCE'; Args=@($true,'A','B','C','B') },
    @{ Expected='REMOTE CHANGED'; Args=@($true,'A','A','A','B') },
    @{ Expected='CONFLICT'; Args=@($true,'A','A','C','B') },
    @{ Expected='REVIEW'; Args=@($false,$null,$null,'C',$null) },
    @{ Expected='REVIEW'; Args=@($true,'A','A',$null,'A') },
    @{ Expected='PREEXISTING DIFFERENCE'; Args=@($true,'A',$null,'C',$null) }
)
foreach ($case in $cases) {
    $caseArgs = $case.Args
    $actual = Get-DeploymentDecision @caseArgs
    if ($actual -cne $case.Expected) { throw "Decision test failed: expected $($case.Expected), got $actual" }
}
Write-Host "Passed $($cases.Count) deployment decision tests. No network access or files were changed."
