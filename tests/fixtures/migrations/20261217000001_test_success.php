<?php
declare(strict_types=1);

return static function (PDO $pdo): void {
    $pdo->exec('CREATE TABLE migration_test_item (id INT PRIMARY KEY) ENGINE=InnoDB');
    $pdo->exec('INSERT INTO migration_test_item (id) VALUES (1)');
};
