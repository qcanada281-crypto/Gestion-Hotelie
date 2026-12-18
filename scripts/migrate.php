<?php
declare(strict_types=1);

// CLI-only runner for NEW migrations; legacy SQL is intentionally excluded.
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once dirname(__DIR__) . '/config/database.php';

$command = $argv[1] ?? 'status';
$isolatedTest = ($argv[2] ?? '') === '--isolated-test';
if (!in_array($command, ['status', 'migrate'], true) || count($argv) > 3 || (count($argv) === 3 && !$isolatedTest)) {
    fwrite(STDERR, "Usage: php scripts/migrate.php [status|migrate] [--isolated-test]\n");
    exit(1);
}

try {
    $target = $isolatedTest ? (string) getenv('MIA_MIGRATION_TEST_DB') : 'mia_hotels';
    if ($isolatedTest && !preg_match('/^mia_migration_test_[a-f0-9]{12}$/D', $target)) {
        throw new RuntimeException('Invalid isolated test database.');
    }
    $pdo = database($target);
    $database = (string) $pdo->query('SELECT DATABASE()')->fetchColumn();
    if ($database !== $target) {
        throw new RuntimeException('Unexpected database target.');
    }

    $directory = $isolatedTest ? '/tests/fixtures/migrations' : '/database/migrations';
    $files = glob(dirname(__DIR__) . $directory . '/*.php') ?: [];
    sort($files, SORT_STRING);
    $migrations = [];
    foreach ($files as $file) {
        $name = basename($file);
        if (!preg_match('/^\d{14}_[a-z0-9_]+\.php$/', $name)) {
            throw new RuntimeException("Invalid migration filename: $name");
        }
        $migrations[$name] = ['path' => $file, 'checksum' => hash_file('sha256', $file)];
    }

    $exists = $pdo->query("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'schema_migrations'")->fetchColumn();
    $history = [];
    if ($exists) {
        foreach ($pdo->query('SELECT name, checksum, status FROM schema_migrations')->fetchAll() as $row) {
            $history[$row['name']] = $row;
        }
    }

    echo "Database: $database\n";
    foreach ($history as $name => $row) {
        if (!isset($migrations[$name]) || !hash_equals($row['checksum'], $migrations[$name]['checksum'])) {
            throw new RuntimeException("Applied migration missing or modified: $name");
        }
        if ($row['status'] !== 'applied') {
            throw new RuntimeException("Migration requires manual investigation: $name ({$row['status']})");
        }
    }
    foreach ($migrations as $name => $migration) {
        echo (isset($history[$name]) ? 'APPLIED ' : 'PENDING ') . $name . "\n";
    }
    if (!$migrations) {
        echo "No new versioned migrations. Legacy SQL is not replayed.\n";
    }
    if ($command === 'status' || count($migrations) === count($history)) {
        exit(0);
    }

    $lockStatement = $pdo->prepare('SELECT GET_LOCK(?, 0)');
    $lockName = $database . '_migrations';
    $lockStatement->execute([$lockName]);
    $lock = $lockStatement->fetchColumn();
    if ((int) $lock !== 1) {
        throw new RuntimeException('Another migration process is running.');
    }
    try {
        $pdo->exec("CREATE TABLE IF NOT EXISTS schema_migrations (
            name VARCHAR(255) PRIMARY KEY, checksum CHAR(64) NOT NULL,
            status ENUM('running','applied','failed') NOT NULL,
            started_at DATETIME NOT NULL, applied_at DATETIME NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

        // Recheck after taking the lock: another process may have changed history.
        $current = $pdo->query('SELECT name, checksum, status FROM schema_migrations')->fetchAll();
        if (count($current) !== count($history)) {
            throw new RuntimeException('Migration history changed; run status again.');
        }
        foreach ($current as $row) {
            if (!isset($history[$row['name']]) || $row['status'] !== 'applied' || !hash_equals($history[$row['name']]['checksum'], $row['checksum'])) {
                throw new RuntimeException('Migration history changed; run status again.');
            }
        }
        foreach ($migrations as $name => $migration) {
            if (isset($history[$name])) continue;
            if (!hash_equals($migration['checksum'], hash_file('sha256', $migration['path']))) {
                throw new RuntimeException("Migration changed during execution: $name");
            }
            $insert = $pdo->prepare("INSERT INTO schema_migrations (name, checksum, status, started_at) VALUES (?, ?, 'running', NOW())");
            $insert->execute([$name, $migration['checksum']]);
            try {
                $callback = require $migration['path'];
                if (!is_callable($callback)) throw new RuntimeException("Migration must return a callable: $name");
                $callback($pdo);
                if ($pdo->inTransaction()) {
                    throw new RuntimeException("Migration left a transaction open: $name");
                }
                $pdo->prepare("UPDATE schema_migrations SET status='applied', applied_at=NOW() WHERE name=?")->execute([$name]);
                echo "Applied: $name\n";
            } catch (Throwable $error) {
                if ($pdo->inTransaction()) $pdo->rollBack();
                $pdo->prepare("UPDATE schema_migrations SET status='failed' WHERE name=?")->execute([$name]);
                throw $error;
            }
        }
    } finally {
        $release = $pdo->prepare('SELECT RELEASE_LOCK(?)');
        $release->execute([$lockName]);
    }
} catch (Throwable $error) {
    fwrite(STDERR, 'Migration error: ' . $error->getMessage() . "\n");
    exit(1);
}
