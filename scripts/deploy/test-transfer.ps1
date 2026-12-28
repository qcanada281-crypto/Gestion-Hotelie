Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'transfer-core.ps1')

# This is a fake in-memory transport: it never creates a network connection.
$original = [Text.Encoding]::UTF8.GetBytes('old content')
$new = [Text.Encoding]::UTF8.GetBytes('new content')
$expected = Get-BytesHash $original
$state = @{ remote=$original; backup=$null; writes=0; fail=$false; corrupt=$false; drift=$false; reads=0 }
$read = { $state.reads++; if ($state.drift -and $state.reads -eq 2) { $state.remote = [Text.Encoding]::UTF8.GetBytes('external change') }; return ,$state.remote }
$save = { param($bytes) $state.backup = $bytes.Clone(); return ,$state.backup }
$write = { param($bytes) $state.writes++; if ($state.fail) { $state.remote = [Text.Encoding]::UTF8.GetBytes('partial'); throw 'Simulated interruption' }; if ($state.corrupt) { $state.remote = [Text.Encoding]::UTF8.GetBytes('corrupt') } else { $state.remote = $bytes.Clone() } }
function Reset-Fake { $state.remote=$original.Clone(); $state.backup=$null; $state.writes=0; $state.fail=$false; $state.corrupt=$false; $state.drift=$false; $state.reads=0 }
function Require([bool]$Condition, [string]$Message) { if (-not $Condition) { throw $Message } }
function Expect-Failure([scriptblock]$Test) { $failed=$false; try { & $Test } catch { $failed=$true }; Require $failed 'Expected an error.' }

Reset-Fake
Invoke-VerifiedTransfer $read $save $write $new $expected
Require ((Get-BytesHash $state.remote) -ceq (Get-BytesHash $new)) 'Success verification failed.'
Require ((Get-BytesHash $state.backup) -ceq $expected) 'Backup mismatch.'

Reset-Fake
$badBackup = { param($bytes) return ,[Text.Encoding]::UTF8.GetBytes('bad backup') }
Expect-Failure { Invoke-VerifiedTransfer $read $badBackup $write $new $expected }
Require ($state.writes -eq 0) 'Wrote despite a corrupt backup.'

Reset-Fake
Expect-Failure { Invoke-VerifiedTransfer $read $save $write $new ('0' * 64) }
Require ($state.writes -eq 0) 'Wrote despite conflict.'

Reset-Fake
$state.drift=$true
Expect-Failure { Invoke-VerifiedTransfer $read $save $write $new $expected }
Require ($state.writes -eq 0) 'Wrote despite concurrent remote change.'

Reset-Fake
$state.fail=$true
Expect-Failure { Invoke-VerifiedTransfer $read $save $write $new $expected }
Require ((Get-BytesHash $state.backup) -ceq $expected) 'Interrupted upload lost backup.'
# Explicit recovery in the fake transport; real FTP recovery remains unimplemented.
$state.fail=$false; & $write $state.backup
Require ((Get-BytesHash $state.remote) -ceq $expected) 'Fake recovery failed.'

Reset-Fake
$state.corrupt=$true
Expect-Failure { Invoke-VerifiedTransfer $read $save $write $new $expected }
Require ((Get-BytesHash $state.backup) -ceq $expected) 'Corrupt upload lost backup.'
Write-Host 'Passed 6 isolated in-memory transfer scenarios, including simulated interruption and recovery. No FTP or real files were touched.'
