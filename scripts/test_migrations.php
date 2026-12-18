<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require_once dirname(__DIR__) . '/config/database.php';

function runMigrationTest(string $database): array
{
    $env = getenv();
    $env['MIA_MIGRATION_TEST_DB'] = $database;
    $process = proc_open([PHP_BINARY, __DIR__ . '/migrate.php', 'migrate', '--isolated-test'],
        [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes, null, $env, ['bypass_shell' => true]);
    if (!is_resource($process)) throw new RuntimeException('Unable to start migration runner.');
    fclose($pipes[0]);
    $output = stream_get_contents($pipes[1]);
    fclose($pipes[1]);
    $error = stream_get_contents($pipes[2]);
    fclose($pipes[2]);
    return [proc_close($process), $output, $error];
}

$name = 'mia_migration_test_' . bin2hex(random_bytes(6));
$created = false;
$exitCode = 0;
try {
    $source = database('mia_hotels');
    $source->exec("CREATE DATABASE `$name` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
    $created = true;
    [$exit, $output, $error] = runMigrationTest($name);
    if ($exit === 0 || !str_contains($error, 'Expected fixture failure')) throw new RuntimeException('Failure fixture did not fail as expected.');
    $test = database($name);
    if ((int)$test->query('SELECT COUNT(*) FROM migration_test_item')->fetchColumn() !== 1) throw new RuntimeException('Successful migration was not applied.');
    $statuses = $test->query('SELECT status FROM schema_migrations ORDER BY name')->fetchAll(PDO::FETCH_COLUMN);
    if ($statuses !== ['applied', 'failed']) throw new RuntimeException('Migration history does not contain expected statuses.');
    [$retryExit, , $retryError] = runMigrationTest($name);
    if ($retryExit === 0 || !str_contains($retryError, 'requires manual investigation')) throw new RuntimeException('Failed migration did not block retry.');
    echo "Passed: successful migration, recorded failure, and blocked retry.\n";
} catch (Throwable $error) {
    fwrite(STDERR, 'Migration test failed: ' . $error->getMessage() . PHP_EOL);
    $exitCode = 1;
} finally {
    if ($created && preg_match('/^mia_migration_test_[a-f0-9]{12}$/D', $name)) {
        try {
            $source->exec("DROP DATABASE `$name`");
            echo "Temporary migration test database removed.\n";
        } catch (Throwable $error) {
            fwrite(STDERR, 'Could not remove temporary test database ' . $name . PHP_EOL);
            $exitCode = 1;
        }
    }
}
exit($exitCode);
