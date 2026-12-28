<?php
declare(strict_types=1);

return static function (PDO $pdo): void {
    $hasColumn = static function (string $table, string $column) use ($pdo): bool {
        $stmt = $pdo->prepare('SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?');
        $stmt->execute([$table, $column]);
        return (bool) $stmt->fetchColumn();
    };

    $equipmentColumns = [
        'commissioning_year' => 'ALTER TABLE equipment ADD COLUMN commissioning_year SMALLINT UNSIGNED NULL AFTER serial_number',
        'components' => 'ALTER TABLE equipment ADD COLUMN components TEXT NULL AFTER commissioning_year',
        'contractor_name' => 'ALTER TABLE equipment ADD COLUMN contractor_name VARCHAR(160) NULL AFTER components',
        'maintenance_contract' => 'ALTER TABLE equipment ADD COLUMN maintenance_contract VARCHAR(160) NULL AFTER contractor_name',
        'spare_parts' => 'ALTER TABLE equipment ADD COLUMN spare_parts TEXT NULL AFTER maintenance_contract',
        'total_cost' => 'ALTER TABLE equipment ADD COLUMN total_cost DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER spare_parts',
        'downtime_minutes' => 'ALTER TABLE equipment ADD COLUMN downtime_minutes INT UNSIGNED NOT NULL DEFAULT 0 AFTER total_cost',
        'documents_json' => 'ALTER TABLE equipment ADD COLUMN documents_json TEXT NULL AFTER downtime_minutes',
    ];
    foreach ($equipmentColumns as $col => $sql) {
        if (!$hasColumn('equipment', $col)) {
            $pdo->exec($sql);
        }
    }

    // Backfill QR codes for existing equipment missing one
    $pdo->exec("UPDATE equipment SET qr_code = CONCAT('MIA-EQ-', establishment_id, '-', internal_code) WHERE qr_code IS NULL OR qr_code = ''");

    // Expand preventive_maintenance_plans recurrence and add checklist/flags
    $pdo->exec("ALTER TABLE preventive_maintenance_plans MODIFY COLUMN recurrence ENUM('daily','every_48h','weekly','biweekly','monthly','quarterly','semiannual','yearly') NOT NULL");
    $planColumns = [
        'checklist_json' => 'ALTER TABLE preventive_maintenance_plans ADD COLUMN checklist_json TEXT NULL AFTER description',
        'require_photo' => 'ALTER TABLE preventive_maintenance_plans ADD COLUMN require_photo TINYINT(1) NOT NULL DEFAULT 0 AFTER checklist_json',
        'require_values' => 'ALTER TABLE preventive_maintenance_plans ADD COLUMN require_values TINYINT(1) NOT NULL DEFAULT 0 AFTER require_photo',
        'room_rotation' => 'ALTER TABLE preventive_maintenance_plans ADD COLUMN room_rotation TINYINT(1) NOT NULL DEFAULT 0 AFTER require_values',
    ];
    foreach ($planColumns as $col => $sql) {
        if (!$hasColumn('preventive_maintenance_plans', $col)) {
            $pdo->exec($sql);
        }
    }

    // Expand preventive_maintenance_occurrences status and add postponement/checklist fields
    $pdo->exec("ALTER TABLE preventive_maintenance_occurrences MODIFY COLUMN status ENUM('scheduled','in_progress','completed','skipped','postponed') NOT NULL DEFAULT 'scheduled'");
    $occColumns = [
        'postponed_to' => 'ALTER TABLE preventive_maintenance_occurrences ADD COLUMN postponed_to DATE NULL AFTER note',
        'postpone_reason' => 'ALTER TABLE preventive_maintenance_occurrences ADD COLUMN postpone_reason VARCHAR(500) NULL AFTER postponed_to',
        'checklist_results_json' => 'ALTER TABLE preventive_maintenance_occurrences ADD COLUMN checklist_results_json TEXT NULL AFTER postpone_reason',
        'measured_values' => 'ALTER TABLE preventive_maintenance_occurrences ADD COLUMN measured_values TEXT NULL AFTER checklist_results_json',
    ];
    foreach ($occColumns as $col => $sql) {
        if (!$hasColumn('preventive_maintenance_occurrences', $col)) {
            $pdo->exec($sql);
        }
    }
};
