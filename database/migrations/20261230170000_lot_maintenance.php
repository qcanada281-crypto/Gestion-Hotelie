<?php
declare(strict_types=1);

return static function (PDO $pdo): void {
    // Some installations have the base equipment table without the planning module.
    $columns = [
        'commissioning_year'=>'SMALLINT UNSIGNED NULL', 'components'=>'TEXT NULL',
        'contractor_name'=>'VARCHAR(160) NULL', 'maintenance_contract'=>'VARCHAR(160) NULL',
        'spare_parts'=>'TEXT NULL', 'total_cost'=>'DECIMAL(12,2) NOT NULL DEFAULT 0',
        'downtime_minutes'=>'INT UNSIGNED NOT NULL DEFAULT 0', 'documents_json'=>'TEXT NULL',
    ];
    $existing = $pdo->query('SHOW COLUMNS FROM equipment')->fetchAll(PDO::FETCH_COLUMN);
    $changes = [];
    foreach ($columns as $name => $type) {
        if (!in_array($name, $existing, true)) $changes[] = "ADD COLUMN $name $type";
    }
    if ($changes) $pdo->exec('ALTER TABLE equipment '.implode(', ', $changes));
    if (!$pdo->query("SHOW COLUMNS FROM work_orders LIKE 'maintenance_cost'")->fetch()) {
        $pdo->exec('ALTER TABLE work_orders ADD COLUMN maintenance_cost DECIMAL(12,2) NULL');
    }
};
