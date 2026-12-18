<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require_once dirname(__DIR__) . '/config/database.php';

$name = 'mia_migration_test_' . bin2hex(random_bytes(6));
$created = false;
$exitCode = 0;
try {
    $source = database('mia_hotels');
    $source->exec("CREATE DATABASE `$name` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
    $created = true;
    $test = database($name);
    $test->exec('CREATE TABLE work_orders (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, establishment_id INT UNSIGNED NOT NULL) ENGINE=InnoDB');
    $migration = require dirname(__DIR__) . '/database/migrations/20261217140000_work_order_guest_photos.php';
    $migration($test);
    $test->exec('INSERT INTO work_orders (id, establishment_id) VALUES (1, 1)');
    $test->prepare('INSERT INTO work_order_guest_photos (work_order_id, photo_path) VALUES (?, ?)')->execute([1, 'uploads/guest-reports/test.jpg']);
    $q = $test->prepare('SELECT p.photo_path FROM work_order_guest_photos p JOIN work_orders w ON w.id=p.work_order_id WHERE w.id=? AND w.establishment_id=?');
    $q->execute([1, 1]);
    if ($q->fetchColumn() !== 'uploads/guest-reports/test.jpg') throw new RuntimeException('Own-establishment lookup failed.');
    $q->execute([1, 2]);
    if ($q->fetchColumn() !== false) throw new RuntimeException('Cross-establishment lookup was permitted.');
    echo "Passed: migration and establishment-scoped attachment lookup.\n";
} catch (Throwable $error) {
    fwrite(STDERR, 'Test failed: ' . $error->getMessage() . PHP_EOL);
    $exitCode = 1;
} finally {
    if ($created && preg_match('/^mia_migration_test_[a-f0-9]{12}$/D', $name)) {
        try { $source->exec("DROP DATABASE `$name`"); echo "Temporary test database removed.\n"; }
        catch (Throwable $error) { fwrite(STDERR, 'Could not remove temporary database ' . $name . PHP_EOL); $exitCode = 1; }
    }
}
exit($exitCode);
