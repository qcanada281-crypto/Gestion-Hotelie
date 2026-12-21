<?php
declare(strict_types=1);

return static function (PDO $pdo): void {
    $hasColumn = static function (string $table, string $column) use ($pdo): bool {
        $stmt = $pdo->prepare('SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?');
        $stmt->execute([$table, $column]);
        return (bool) $stmt->fetchColumn();
    };

    if (!$hasColumn('utility_readings', 'photo_path')) {
        $pdo->exec('ALTER TABLE utility_readings ADD COLUMN photo_path VARCHAR(500) NULL AFTER note');
    }
    if (!$hasColumn('stock_movements', 'photo_path')) {
        $pdo->exec('ALTER TABLE stock_movements ADD COLUMN photo_path VARCHAR(500) NULL AFTER reference_note');
    }
};
