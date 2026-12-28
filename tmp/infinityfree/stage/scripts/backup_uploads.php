<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }

$archivePath = null;
try {
    if (!class_exists(ZipArchive::class)) throw new RuntimeException('PHP zip extension is required.');
    $root = dirname(__DIR__);
    $destination = $root . '/storage/backups';
    if (!is_dir($destination) && !mkdir($destination, 0700, true) && !is_dir($destination)) throw new RuntimeException('Backup directory unavailable.');
    $archivePath = $destination . '/mia_files_' . gmdate('Ymd_His') . '_' . bin2hex(random_bytes(4)) . '.zip';
    $zip = new ZipArchive();
    if ($zip->open($archivePath, ZipArchive::CREATE | ZipArchive::EXCL) !== true) throw new RuntimeException('Unable to create archive.');
    $hashes = [];
    $sources = ['public/uploads' => $root . '/public/uploads', 'storage/employee-photos' => $root . '/storage/employee-photos', 'storage/chat-attachments' => $root . '/storage/chat-attachments'];
    foreach ($sources as $prefix => $source) {
        if (!is_dir($source)) continue;
        $sourceRoot = realpath($source);
        $iterator = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($source, FilesystemIterator::SKIP_DOTS));
        foreach ($iterator as $item) {
            if ($item->isLink()) throw new RuntimeException('Symbolic links require separate review.');
            if (!$item->isFile() || $item->getFilename() === '.htaccess') continue;
            $absolute = $item->getRealPath();
            if ($absolute === false || !str_starts_with($absolute, $sourceRoot . DIRECTORY_SEPARATOR)) throw new RuntimeException('File outside backup source.');
            $relative = str_replace(DIRECTORY_SEPARATOR, '/', substr($absolute, strlen($sourceRoot) + 1));
            $entry = $prefix . '/' . $relative;
            $hash = hash_file('sha256', $absolute);
            if ($hash === false || !$zip->addFile($absolute, $entry)) throw new RuntimeException('Unable to add backup file.');
            $hashes[$entry] = $hash;
        }
    }
    if (!$zip->close()) throw new RuntimeException('Unable to finalize archive.');
    $verify = new ZipArchive();
    if ($verify->open($archivePath, ZipArchive::CHECKCONS) !== true) throw new RuntimeException('Archive validation failed.');
    try {
        if ($verify->numFiles !== count($hashes)) throw new RuntimeException('Archive file count mismatch.');
        foreach ($hashes as $entry => $expected) {
            $stream = $verify->getStream($entry);
            if ($stream === false) throw new RuntimeException('Archive entry could not be read.');
            $context = hash_init('sha256');
            hash_update_stream($context, $stream);
            fclose($stream);
            if (!hash_equals($expected, hash_final($context))) throw new RuntimeException('Archive entry hash mismatch.');
        }
    } finally {
        $verify->close();
    }
    echo 'Backup: ' . $archivePath . PHP_EOL;
    echo 'Archive content verified by SHA-256: ' . count($hashes) . ' files.' . PHP_EOL;
    echo 'Archive SHA-256: ' . hash_file('sha256', $archivePath) . PHP_EOL;
} catch (Throwable $error) {
    fwrite(STDERR, 'File backup failed: ' . $error->getMessage() . PHP_EOL);
    if ($archivePath !== null) fwrite(STDERR, 'Archive may be incomplete: ' . $archivePath . PHP_EOL);
    exit(1);
}
