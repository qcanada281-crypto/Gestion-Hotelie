<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit(1);
require_once dirname(__DIR__) . '/config/database.php';
$backup = $argv[1] ?? '';
$migrationName = $argv[2] ?? '20261221120000_weekly_staff_shifts.php';
if (!in_array($migrationName, ['20261221120000_weekly_staff_shifts.php','20261221130000_repair_corrupted_lot_names.php'], true)) throw new RuntimeException('Invalid test migration');
if (!is_file($backup) || !str_starts_with(realpath($backup), realpath(dirname(__DIR__) . '/storage/backups') . DIRECTORY_SEPARATOR)) throw new RuntimeException('Backup not found in backup directory');
$name = 'mia_restore_test_' . bin2hex(random_bytes(6));
$pdo = database('mia_hotels');
$created = false;
try {
    $pdo->exec("CREATE DATABASE `$name` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
    $created = true;
    $env = getenv(); $env['MYSQL_PWD'] = (string)envValue('DB_PASSWORD', '');
    $command = ['D:/xammpp/mysql/bin/mysql.exe', '--no-defaults', '--host=' . envValue('DB_HOST','127.0.0.1'), '--port=' . envValue('DB_PORT','3306'), '--user=' . envValue('DB_USERNAME','root'), '--default-character-set=utf8mb4', $name];
    $process = proc_open($command, [0=>['file',$backup,'r'],1=>['pipe','w'],2=>['pipe','w']], $pipes, null, $env, ['bypass_shell'=>true]);
    if (!is_resource($process)) throw new RuntimeException('Could not launch restore');
    $out=stream_get_contents($pipes[1]); fclose($pipes[1]); $error=stream_get_contents($pipes[2]); fclose($pipes[2]);
    if (proc_close($process)!==0) throw new RuntimeException('Restore failed: '.$error);
    $test=database($name);
    $migration=require dirname(__DIR__).'/database/migrations/'.$migrationName;
    $migration($test);
    foreach ($migrationName === '20261221120000_weekly_staff_shifts.php' ? ['weekly_staff_shifts','weekly_staff_shift_members'] : [] as $table) {
        $q=$test->prepare('SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=? AND table_name=?'); $q->execute([$name,$table]);
        if ((int)$q->fetchColumn()!==1) throw new RuntimeException('Missing '.$table);
    }
    if ($migrationName === '20261221130000_repair_corrupted_lot_names.php') {
        $q=$test->query("SELECT COUNT(*) FROM technical_lots WHERE code IN ('CFO','CFA','PLO','GEN','INC','ASC','CUS','FNB','DECH','EV','SO') AND (name_ar LIKE '%?%' OR name_fr LIKE '%?%')");
        if ((int)$q->fetchColumn() !== 0) throw new RuntimeException('Some known corrupted labels remain');
        $migration($test);
    }
    echo "Restore and migration verified.\n";
} finally {
    if ($created && preg_match('/^mia_restore_test_[a-f0-9]{12}$/D',$name)) { $pdo->exec("DROP DATABASE `$name`"); echo "Temporary restore database removed.\n"; }
}
