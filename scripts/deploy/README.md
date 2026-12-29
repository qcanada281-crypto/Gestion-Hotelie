# MIA FTPS deployment

Double-click `scripts\deploy\deploy.cmd` on Windows. It starts from the project root, uses a project-local temporary folder, and runs the following command.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/deploy/prepare.ps1 -Action RemoteDeploy -WindowConfirmation
```

Enter FTP credentials in Windows, review every path and choose Yes to publish. No is the default. Without `-WindowConfirmation`, review the console list and type `DEPLOY`. Large lists require console confirmation. No scheduled task runs in the background. The script uses Windows PowerShell 5.1 and Windows system curl with explicit FTPS and TLS 1.2 for uploads. Credentials pass to curl on standard input. Certificate verification stays enabled.

The script compares the eligible files, stops on conflicts, creates fresh backups and asks for confirmation. With `-PreparedId <id>` it also requires the same target, file list and hashes as an earlier RemotePrepare. The comparison can take several minutes. An exclusive local lock prevents concurrent deployments from this checkout.

Each upload goes to a random temporary name in the same remote directory with its original extension. The script downloads and verifies the staged bytes, checks the original again, then requests a server-side rename. It never falls back to writing directly over the live file. It downloads the final path and verifies SHA-256 before updating the local reference. Temporary files may be accessible during transfer. Never include secrets in deployable files.

FTP has no batch transaction or lock against other editors. A failed batch can leave earlier files published. Inspect the reported file, the live hashes and the last verified paths before retrying. Recovery is manual. Keep the run directory under `storage/deploy-local/prepared/` including `backup/`, `incoming/`, `manifest.json` and `initial-baseline.json`. Restore the initial reference only after verifying the whole remote batch matches the initial state. Inspect any leftover staging path reported by the script.

## Comparison and backups

Run `powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/deploy/prepare.ps1` from the project root. The tool takes a read-only snapshot of the local deployable files and can compare later snapshots. This default mode does not connect to InfinityFree or upload anything.

Snapshots are stored under `storage/deploy-local/` and excluded from Git. A baseline is local only: it does not establish what is actually on the server. Review all results and compare the server independently before deploying. Files removed locally are reported, never deleted remotely.

Only regular files with explicitly allowed extensions under `public`, `api`, and `app/Core` are considered. Private uploads, dotfiles, secrets, database files, backups and configuration are excluded. Symbolic links and reparse points are rejected. A new extension or directory requires a deliberate change to the allowlist.

Use `powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/deploy/prepare.ps1 -Action RemoteCheck` to verify FTP sign-in and a nonempty /htdocs listing over explicit TLS. It does not print filenames, read file contents, or update local state.

For an interactive, read-only comparison with `/htdocs` on `ftpupload.net`, use `-Action RemoteCompare`. Supply the FTP username and password in the Windows credential prompt, not the MySQL credentials. Explicit FTP over TLS uses the platform's default certificate verification; a TLS or directory listing error stops the comparison. Listings are checked against known local filenames; ambiguous or empty listings stop the comparison rather than mark every file missing. It downloads remote file content to compute hashes but does not save the contents. Remote-only files and empty directories are not checked. A missing remote directory stops the comparison instead of guessing its state. This mode does not upload or delete anything.

Only RemoteDeploy, RemoteProbe and the separate SyncPhotos action write to the server.

## Missing guest request photos

Ordinary deployments still exclude uploads. For an approved set of guest requests, obtain the current photo keys in the active hosted database. Adjust the IDs to the approved records.

```sql
SELECT id, LEFT(SHA2(CONCAT_WS('|',id,establishment_id,created_at,photo_path),256),32) AS photo_key
FROM guest_emergency_requests
WHERE id IN (7,8,9,10) AND photo_path IS NOT NULL ORDER BY id;
```

From the project root in PowerShell, replace the placeholders with those keys. This action writes after FTP login. It uses the local PHP CLI and the configured local database.

```powershell
& .\scripts\deploy\prepare.ps1 -Action SyncPhotos -PhotoKeys @('first_key','second_key')
```

Only matching local records with a valid JPEG, PNG or WebP up to 5 MiB under public/uploads/guest-requests qualify. The script checks the remote upload access rules, skips matching files, stops on conflicts, verifies staged and final content, and removes only its own failed staging files. Do not run during other imports. FTP cannot prevent concurrent creation between the last directory check and rename. The keys describe the hosted records at query time, so use fresh results. No SQL updates or automatic bulk uploads are performed.

`-Action RemoteBaseline` performs the same read-only comparison and, only after a complete successful scan, writes `storage/deploy-local/remote-baseline.json` with separate local and remote hashes. Existing differences remain explicit, not synchronized. The snapshot does not include remote-only files. The command refuses to overwrite an existing reference. Treat this reference as confidential operational metadata. RemotePlan and RemotePrepare use it to detect changes.

`-Action RemotePlan` compares both sides to that reference. `LOCAL CHANGED` indicates a local change with an unchanged remote counterpart when both matched at baseline; `PREEXISTING DIFFERENCE` means the local file changed despite already differing at baseline; `REMOTE CHANGED` indicates remote drift; `CONFLICT` means both changed; new or locally removed files require review. Existing unchanged differences at baseline are not classified as changes. This remains read-only and does not make a file automatically safe to deploy. Missing or unverifiable directories stop the operation.

`-Action RemotePrepare` additionally saves a local copy of each eligible changed file and downloads a local backup of its remote counterpart under `storage/deploy-local/prepared/<id>/`. It validates both hashes and writes a manifest only after all backups pass. Any conflict, new/removed file, remote drift or pre-existing local/remote difference stops preparation. A failed run may leave incomplete local files without a manifest. It never uploads or modifies remote data. RemotePrepare does not authorize a later upload.

## Verification

`-Action RemoteProbe` asks for Windows confirmation and tests replacement on two randomly named disposable CSS files under `/htdocs/public/assets/css`. It checks both hashes and requests deletion of its test files. It does not update the baseline. The test passed on InfinityFree on 2026-12-29. The old direct upload method returned FTP 451 and truncated a file, so do not reintroduce that fallback.

Run these tests locally with Node.js, OpenSSL and Windows PowerShell.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/deploy/test-decision.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/deploy/test-transfer.ps1
node scripts/deploy/test-ftps.js
```

The loopback fixture pins an ephemeral certificate or public key in isolated test processes. It checks interruption during staging, recovery, a changed preparation, refused rename, cleanup and three-file retry. It leaves a temporary directory for inspection and never contacts InfinityFree.
