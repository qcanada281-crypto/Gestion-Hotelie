Set-StrictMode -Version Latest

# Transport-neutral orchestration. Callbacks must throw on any IO failure.
# No authentication, TLS, path handling or state persistence is implemented here.
function Invoke-VerifiedTransfer {
    param(
        [Parameter(Mandatory)][scriptblock]$ReadRemote,
        [Parameter(Mandatory)][scriptblock]$SaveBackup,
        [Parameter(Mandatory)][scriptblock]$WriteRemote,
        [Parameter(Mandatory)][byte[]]$NewBytes,
        [Parameter(Mandatory)][string]$ExpectedRemoteHash
    )
    $old = & $ReadRemote
    if ((Get-BytesHash $old) -cne $ExpectedRemoteHash) { throw 'CONFLICT: remote file changed before backup.' }
    $saved = & $SaveBackup $old
    if ($null -eq $saved -or (Get-BytesHash $saved) -cne $ExpectedRemoteHash) { throw 'BACKUP FAILED: verified backup is required.' }
    $beforeWrite = & $ReadRemote
    if ((Get-BytesHash $beforeWrite) -cne $ExpectedRemoteHash) { throw 'CONFLICT: remote file changed after backup.' }
    try {
        & $WriteRemote $NewBytes
        $afterWrite = & $ReadRemote
        if ((Get-BytesHash $afterWrite) -cne (Get-BytesHash $NewBytes)) { throw 'Verification mismatch.' }
    } catch {
        throw 'TRANSFER STATUS UNKNOWN: stop, inspect the target, and use the verified backup if appropriate.'
    }
}

function Get-BytesHash([byte[]]$Bytes) {
    $hash = [Security.Cryptography.SHA256]::Create()
    try { return [BitConverter]::ToString($hash.ComputeHash($Bytes)).Replace('-', '') }
    finally { $hash.Dispose() }
}
