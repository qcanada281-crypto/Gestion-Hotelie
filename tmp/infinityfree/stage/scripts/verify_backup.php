<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once dirname(__DIR__) . '/config/database.php';

/** Run a database client without passing the password in its arguments. */
function runClient(array $command, array $environment, mixed $input, mixed $output): void
{
    $process = proc_open($command, [0 => $input, 1 => $output, 2 => ['pipe', 'w']], $pipes, null, $environment, ['bypass_shell' => true]);
    if (!is_resource($process)) throw new RuntimeException('Unable to start database client.');
    if (isset($pipes[0])) fclose($pipes[0]);
    $error = stream_get_contents($pipes[2]);
    fclose($pipes[2]);
    $exitCode = proc_close($process);
    if ($exitCode !== 0) throw new RuntimeException('Database client failed: ' . trim((string) $error));
}

function tableCounts(PDO $pdo, string $schema): array
{
    $query = $pdo->prepare("SELECT TABLE_NAME FROM information_schema.tables WHERE TABLE_SCHEMA=? AND TABLE_TYPE='BASE TABLE' ORDER BY TABLE_NAME");
    $query->execute([$schema]);
    $counts = [];
    foreach ($query->fetchAll(PDO::FETCH_COLUMN) as $table) {
        $qualified = '`' . str_replace('`', '``', $schema) . '`.`' . str_replace('`', '``', $table) . '`';
        $counts[$table] = (int) $pdo->query("SELECT COUNT(*) FROM $qualified")->fetchColumn();
    }
    return $counts;
}

$backupFile = null;
$testSchema = 'mia_restore_test_' . bin2hex(random_bytes(6));
$created = false;
try {
    $mysqlDir = getenv('MIA_MYSQL_BIN') ?: 'D:/xammpp/mysql/bin';
    $mysql = $mysqlDir . '/mysql.exe';
    $dump = $mysqlDir . '/mysqldump.exe';
    if (!is_file($mysql) || !is_file($dump)) throw new RuntimeException('MySQL clients unavailable; set MIA_MYSQL_BIN.');
    $directory = dirname(__DIR__) . '/storage/backups';
    if (!is_dir($directory) && !mkdir($directory, 0700, true) && !is_dir($directory)) throw new RuntimeException('Backup directory unavailable.');
    $backupFile = $directory . '/mia_hotels_' . gmdate('Ymd_His') . '_' . bin2hex(random_bytes(4)) . '.sql';
    $backup = fopen($backupFile, 'xb');
    if ($backup === false) throw new RuntimeException('Unable to create backup.');

    $environment = getenv();
    $environment['MYSQL_PWD'] = (string) envValue('DB_PASSWORD', '');
    $common = ['--no-defaults', '--host=' . envValue('DB_HOST', '127.0.0.1'), '--port=' . envValue('DB_PORT', '3306'), '--user=' . envValue('DB_USERNAME', 'root'), '--default-character-set=utf8mb4'];
    try {
        runClient(array_merge([$dump], $common, ['--single-transaction', '--routines', '--triggers', '--events', '--hex-blob', 'mia_hotels']), $environment, ['pipe', 'r'], $backup);
    } finally {
        fclose($backup);
    }

    $pdo = database('mia_hotels');
    if ($pdo->query('SELECT DATABASE()')->fetchColumn() !== 'mia_hotels') throw new RuntimeException('Unexpected source database.');
    $pdo->exec("CREATE DATABASE `$testSchema` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
    $created = true;
    $input = fopen($backupFile, 'rb');
    if ($input === false) throw new RuntimeException('Unable to open backup for restore.');
    try {
        runClient(array_merge([$mysql], $common, [$testSchema]), $environment, $input, ['file', 'php://temp', 'w']);
    } finally {
        fclose($input);
    }
    $sourceCounts = tableCounts($pdo, 'mia_hotels');
    $restoredCounts = tableCounts($pdo, $testSchema);
    if ($sourceCounts !== $restoredCounts) throw new RuntimeException('Table counts differ; check for concurrent writes or an incomplete restore.');
    echo 'Backup: ' . $backupFile . PHP_EOL;
    echo 'Restore verified for ' . count($sourceCounts) . ' tables by row count.' . PHP_EOL;
    echo 'SHA-256: ' . hash_file('sha256', $backupFile) . PHP_EOL;
} catch (Throwable $error) {
    fwrite(STDERR, 'Backup verification failed: ' . $error->getMessage() . PHP_EOL);
    if ($backupFile !== null) fwrite(STDERR, 'Backup path (may be incomplete): ' . $backupFile . PHP_EOL);
    $exitCode = 1;
} finally {
    if ($created && isset($pdo) && preg_match('/^mia_restore_test_[a-f0-9]{12}$/D', $testSchema)) {
        try {
            $pdo->exec("DROP DATABASE `$testSchema`");
            echo 'Temporary restore database removed.' . PHP_EOL;
        } catch (Throwable $cleanupError) {
            fwrite(STDERR, 'Could not remove temporary test database ' . $testSchema . ': ' . $cleanupError->getMessage() . PHP_EOL);
            $exitCode = 1;
        }
    }
}
exit($exitCode ?? 0);
