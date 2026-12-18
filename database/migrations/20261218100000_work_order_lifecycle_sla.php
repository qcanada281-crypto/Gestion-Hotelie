<?php
declare(strict_types=1);

return static function (PDO $pdo): void {
    $columns = [
        'response_due_at' => 'ALTER TABLE work_orders ADD COLUMN response_due_at DATETIME NULL AFTER priority',
        'resolution_due_at' => 'ALTER TABLE work_orders ADD COLUMN resolution_due_at DATETIME NULL AFTER response_due_at',
        'assigned_at' => 'ALTER TABLE work_orders ADD COLUMN assigned_at DATETIME NULL AFTER assigned_technician_id',
        'accepted_at' => 'ALTER TABLE work_orders ADD COLUMN accepted_at DATETIME NULL AFTER assigned_at',
        'started_at' => 'ALTER TABLE work_orders ADD COLUMN started_at DATETIME NULL AFTER accepted_at',
        'response_seconds' => 'ALTER TABLE work_orders ADD COLUMN response_seconds INT UNSIGNED NULL AFTER started_at',
        'resolution_seconds' => 'ALTER TABLE work_orders ADD COLUMN resolution_seconds INT UNSIGNED NULL AFTER response_seconds',
        'parts_used' => 'ALTER TABLE work_orders ADD COLUMN parts_used TEXT NULL AFTER action_done',
        'after_photo_path' => 'ALTER TABLE work_orders ADD COLUMN after_photo_path VARCHAR(500) NULL AFTER parts_used',
        'reception_approved_by' => 'ALTER TABLE work_orders ADD COLUMN reception_approved_by INT UNSIGNED NULL AFTER after_photo_path',
        'reception_approved_at' => 'ALTER TABLE work_orders ADD COLUMN reception_approved_at DATETIME NULL AFTER reception_approved_by',
        'room_out_of_service' => 'ALTER TABLE work_orders ADD COLUMN room_out_of_service TINYINT(1) NOT NULL DEFAULT 0 AFTER reception_approved_at',
        'recurrence_count' => 'ALTER TABLE work_orders ADD COLUMN recurrence_count INT UNSIGNED NOT NULL DEFAULT 0 AFTER room_out_of_service',
    ];

    foreach ($columns as $column => $sql) {
        $check = $pdo->prepare('SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = "work_orders" AND COLUMN_NAME = ?');
        $check->execute([$column]);
        if (!$check->fetchColumn()) {
            $pdo->exec($sql);
        }
    }
};
