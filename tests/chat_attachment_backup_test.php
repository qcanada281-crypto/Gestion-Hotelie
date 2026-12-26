<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit(1);
$base=realpath(sys_get_temp_dir());
if ($base===false) throw new RuntimeException('Temporary directory unavailable');
$name='mia_chat_backup_test_'.bin2hex(random_bytes(6));
$stage=$base.DIRECTORY_SEPARATOR.$name;
if (!mkdir($stage,0700)) throw new RuntimeException('Cannot create isolated test directory');
function runTestCommand(array $command, string $directory): string {
    $process=proc_open($command,[0=>['pipe','r'],1=>['pipe','w'],2=>['pipe','w']],$pipes,$directory,null,['bypass_shell'=>true]);
    if (!is_resource($process)) throw new RuntimeException('Cannot run backup test');
    fclose($pipes[0]); $out=stream_get_contents($pipes[1]); fclose($pipes[1]); $error=stream_get_contents($pipes[2]); fclose($pipes[2]);
    if (proc_close($process)!==0) throw new RuntimeException('Backup or restore test failed: '.$error);
    return $out;
}
try {
    foreach (['scripts','storage/chat-attachments','tmp'] as $directory) if (!mkdir($stage.'/'.$directory,0700,true) && !is_dir($stage.'/'.$directory)) throw new RuntimeException('Cannot create test fixture');
    foreach (['backup_uploads.php','verify_file_restore.php'] as $file) if (!copy(dirname(__DIR__).'/scripts/'.$file,$stage.'/scripts/'.$file)) throw new RuntimeException('Cannot stage test script');
    $stored=str_repeat('a',48); file_put_contents($stage.'/storage/chat-attachments/'.$stored,'private test attachment');
    $output=runTestCommand([PHP_BINARY,$stage.'/scripts/backup_uploads.php'],$stage);
    if (!preg_match('/mia_files_\d{8}_\d{6}_[a-f0-9]{8}\.zip/',$output,$match)) throw new RuntimeException('Backup name missing');
    $zip=new ZipArchive();
    if ($zip->open($stage.'/storage/backups/'.$match[0],ZipArchive::CHECKCONS)!==true) throw new RuntimeException('Backup is invalid');
    try { if ($zip->getFromName('storage/chat-attachments/'.$stored)!=='private test attachment') throw new RuntimeException('Attachment missing from backup'); }
    finally { $zip->close(); }
    $restored=runTestCommand([PHP_BINARY,$stage.'/scripts/verify_file_restore.php',$match[0]],$stage);
    if (!str_contains($restored,'Restored and verified on disk: 1 files.')) throw new RuntimeException('Attachment restore not verified');
    echo "Passed: chat attachment backup and isolated restore.\n";
} finally {
    $resolved=realpath($stage);
    if ($resolved===false || dirname($resolved)!==$base || !preg_match('/^mia_chat_backup_test_[a-f0-9]{12}$/D',basename($resolved))) throw new RuntimeException('Unsafe test cleanup path');
    $items=new RecursiveIteratorIterator(new RecursiveDirectoryIterator($resolved,FilesystemIterator::SKIP_DOTS),RecursiveIteratorIterator::CHILD_FIRST);
    foreach ($items as $item) {
        if ($item->isLink()) throw new RuntimeException('Unexpected symlink in test cleanup');
        if ($item->isDir()) rmdir($item->getPathname()); else unlink($item->getPathname());
    }
    rmdir($resolved);
}
