<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }

$root = dirname(__DIR__);
$name = $argv[1] ?? '';
if (count($argv) !== 2 || !preg_match('/^mia_files_\d{8}_\d{6}_[a-f0-9]{8}\.zip$/D', $name)) {
    fwrite(STDERR, "Usage: php scripts/verify_file_restore.php <backup filename>\n");
    exit(1);
}

$files = [];
$directories = [];
$restoreRoot = null;
$exitCode = 0;
try {
    $archivePath = $root . '/storage/backups/' . $name;
    if (!is_file($archivePath)) throw new RuntimeException('Backup archive not found.');
    $tmpRoot = realpath($root . '/tmp');
    if ($tmpRoot === false || !is_dir($tmpRoot)) throw new RuntimeException('Workspace temporary directory unavailable.');
    $restoreRoot = $tmpRoot . DIRECTORY_SEPARATOR . 'mia_file_restore_' . bin2hex(random_bytes(8));
    if (!mkdir($restoreRoot, 0700)) throw new RuntimeException('Cannot create isolated restore directory.');
    $directories[] = $restoreRoot;
    $zip = new ZipArchive();
    if ($zip->open($archivePath, ZipArchive::CHECKCONS) !== true) throw new RuntimeException('Invalid backup archive.');
    try {
        for ($index = 0; $index < $zip->numFiles; $index++) {
            $entry = $zip->getNameIndex($index);
            if (!is_string($entry) || str_contains($entry, '\\') || !preg_match('#^(public/uploads|storage/employee-photos|storage/chat-attachments)/#D', $entry)) throw new RuntimeException('Unexpected archive entry.');
            $parts = explode('/', $entry);
            foreach ($parts as $part) {
                if ($part === '' || $part === '.' || $part === '..' || str_contains($part, ':')) throw new RuntimeException('Unsafe archive path.');
            }
            $filename = array_pop($parts);
            $parent = $restoreRoot;
            foreach ($parts as $part) {
                $parent .= DIRECTORY_SEPARATOR . $part;
                if (!is_dir($parent)) {
                    if (!mkdir($parent, 0700)) throw new RuntimeException('Cannot create restore directory.');
                    $directories[] = $parent;
                }
            }
            $source = $zip->getStream($entry);
            if ($source === false) throw new RuntimeException('Cannot read archive entry.');
            $targetPath = $parent . DIRECTORY_SEPARATOR . $filename;
            $target = fopen($targetPath, 'xb');
            if ($target === false) { fclose($source); throw new RuntimeException('Cannot restore archive entry.'); }
            $files[] = $targetPath;
            try {
                if (stream_copy_to_stream($source, $target) === false) throw new RuntimeException('Restore write failed.');
            } finally {
                fclose($source);
                fclose($target);
            }
            $check = $zip->getStream($entry);
            if ($check === false) throw new RuntimeException('Cannot verify archive entry.');
            $hash = hash_init('sha256');
            hash_update_stream($hash, $check);
            fclose($check);
            if (!hash_equals(hash_final($hash), (string)hash_file('sha256', $targetPath))) throw new RuntimeException('Restored content mismatch.');
        }
        echo 'Restored and verified on disk: ' . count($files) . " files.\n";
    } finally {
        $zip->close();
    }
} catch (Throwable $error) {
    fwrite(STDERR, 'Restore verification failed: ' . $error->getMessage() . PHP_EOL);
    $exitCode = 1;
} finally {
    if ($restoreRoot !== null && preg_match('/^mia_file_restore_[a-f0-9]{16}$/D', basename($restoreRoot))) {
        foreach (array_reverse($files) as $file) {
            if (str_starts_with($file, $restoreRoot . DIRECTORY_SEPARATOR) && is_file($file) && !unlink($file)) $exitCode = 1;
        }
        foreach (array_reverse($directories) as $directory) {
            if (($directory === $restoreRoot || str_starts_with($directory, $restoreRoot . DIRECTORY_SEPARATOR)) && is_dir($directory) && !rmdir($directory)) $exitCode = 1;
        }
        if (is_dir($restoreRoot)) fwrite(STDERR, 'Temporary restore directory retained: ' . $restoreRoot . PHP_EOL);
        else echo "Temporary restored copies removed.\n";
    }
}
exit($exitCode);
