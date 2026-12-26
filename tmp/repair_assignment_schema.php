<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit(1);
require dirname(__DIR__) . '/config/database.php';
require dirname(__DIR__) . '/app/Core/OnDutyStaff.php';

const MIGRATIONS = [
    '20261221110000_establishment_settings.php',
    '20261221120000_weekly_staff_shifts.php',
    '20261222160000_incident_conversations.php',
    '20261222170000_incident_escalation_log.php',
];

function applySelected(PDO $pdo): void {
    $db = (string)$pdo->query('SELECT DATABASE()')->fetchColumn();
    $lock = $pdo->prepare('SELECT GET_LOCK(?, 0)');
    $lock->execute([$db . '_migrations']);
    if ((int)$lock->fetchColumn() !== 1) throw new RuntimeException('Migration lock unavailable');
    try {
        $pdo->exec('CREATE TABLE IF NOT EXISTS schema_migrations (name VARCHAR(255) PRIMARY KEY, checksum CHAR(64) NOT NULL, status ENUM("running","applied","failed") NOT NULL, started_at DATETIME NOT NULL, applied_at DATETIME NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
        foreach ($pdo->query('SELECT name, checksum, status FROM schema_migrations')->fetchAll() as $entry) {
            $file = dirname(__DIR__) . '/database/migrations/' . $entry['name'];
            if ($entry['status'] !== 'applied' || !is_file($file) || !hash_equals($entry['checksum'], hash_file('sha256', $file))) throw new RuntimeException('Migration history requires investigation');
        }
        $lookup = $pdo->prepare('SELECT checksum,status FROM schema_migrations WHERE name=?');
        foreach (MIGRATIONS as $name) {
            $path = dirname(__DIR__) . '/database/migrations/' . $name;
            $checksum = hash_file('sha256', $path);
            $lookup->execute([$name]);
            if ($lookup->fetch()) { echo "Already applied: $name\n"; continue; }
            $pdo->prepare('INSERT INTO schema_migrations (name,checksum,status,started_at) VALUES (?,?,"running",NOW())')->execute([$name,$checksum]);
            try {
                $migration = require $path;
                if (!is_callable($migration)) throw new RuntimeException('Invalid migration');
                $migration($pdo);
                $pdo->prepare('UPDATE schema_migrations SET status="applied",applied_at=NOW() WHERE name=?')->execute([$name]);
                echo "Applied: $name\n";
            } catch (Throwable $e) {
                $pdo->prepare('UPDATE schema_migrations SET status="failed" WHERE name=?')->execute([$name]);
                throw $e;
            }
        }
        $establishment = (int)$pdo->query('SELECT id FROM establishments WHERE status="active" ORDER BY id LIMIT 1')->fetchColumn();
        if (!$establishment) throw new RuntimeException('No active establishment');
        $staff = OnDutyStaff::list($pdo, $establishment);
        $stmt=$pdo->prepare('SELECT COUNT(*) FROM incident_conversations WHERE establishment_id=?');
        $stmt->execute([$establishment]);
        echo 'Assignment queries OK; on-duty technicians: ' . count($staff) . PHP_EOL;
    } finally {
        $release=$pdo->prepare('SELECT RELEASE_LOCK(?)');
        $release->execute([$db . '_migrations']);
    }
}

$mode=$argv[1] ?? '';
if ($mode === 'live') { applySelected(database('mia_hotels')); exit; }
if ($mode !== 'test') throw new RuntimeException('Expected test or live');
$backup=dirname(__DIR__) . '/storage/backups/mia_hotels_20261225_162659_84415ff7.sql';
if (!is_file($backup) || hash_file('sha256',$backup)!=='dc2191f0db15772d8c6fcb11d548f5dab0880599fbddd2438eb1fb64b21d11d8') throw new RuntimeException('Verified backup missing or changed');
$db='mia_assignment_test_' . bin2hex(random_bytes(6));
$source=database('mia_hotels');
$created=false;
try {
    $source->exec("CREATE DATABASE `$db` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
    $created=true;
    $env=getenv(); $env['MYSQL_PWD']=(string)envValue('DB_PASSWORD','');
    $cmd=['D:/xammpp/mysql/bin/mysql.exe','--no-defaults','--host='.envValue('DB_HOST','127.0.0.1'),'--port='.envValue('DB_PORT','3306'),'--user='.envValue('DB_USERNAME','root'),'--default-character-set=utf8mb4',$db];
    $input=fopen($backup,'rb');
    $process=proc_open($cmd,[0=>$input,1=>['file','php://temp','w'],2=>['pipe','w']],$pipes,null,$env,['bypass_shell'=>true]);
    if (!is_resource($process)) throw new RuntimeException('Restore client unavailable');
    $err=stream_get_contents($pipes[2]); fclose($pipes[2]); $status=proc_close($process); fclose($input);
    if ($status!==0) throw new RuntimeException('Restore failed: '.$err);
    applySelected(database($db));
    echo "Restored-copy test passed.\n";
} finally {
    if ($created && preg_match('/^mia_assignment_test_[a-f0-9]{12}$/D',$db)) { $source->exec("DROP DATABASE `$db`"); echo "Temporary test database removed.\n"; }
}
