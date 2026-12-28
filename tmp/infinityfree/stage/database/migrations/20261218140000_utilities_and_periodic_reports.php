<?php
declare(strict_types=1);

return static function (PDO $pdo): void {
    $pdo->exec('CREATE TABLE IF NOT EXISTS utility_meters (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        establishment_id INT UNSIGNED NOT NULL,
        meter_type ENUM("electricity","water","gas") NOT NULL,
        code VARCHAR(50) NOT NULL,
        name VARCHAR(160) NOT NULL,
        unit ENUM("kWh","m3","kg") NOT NULL DEFAULT "m3",
        location_id INT UNSIGNED NULL,
        active TINYINT(1) NOT NULL DEFAULT 1,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_utility_meter_code (establishment_id, code),
        FOREIGN KEY (establishment_id) REFERENCES establishments(id) ON DELETE CASCADE,
        FOREIGN KEY (location_id) REFERENCES locations(id) ON DELETE SET NULL,
        INDEX idx_utility_meter_type (establishment_id, meter_type, active)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci');

    $pdo->exec('CREATE TABLE IF NOT EXISTS utility_readings (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        establishment_id INT UNSIGNED NOT NULL,
        meter_id INT UNSIGNED NOT NULL,
        reading_date DATE NOT NULL,
        index_value DECIMAL(12,3) NOT NULL,
        previous_index DECIMAL(12,3) NOT NULL DEFAULT 0.000,
        consumption DECIMAL(12,3) NOT NULL DEFAULT 0.000,
        recorded_by INT UNSIGNED NULL,
        client_uuid VARCHAR(64) NULL,
        note VARCHAR(300) NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_utility_reading_uuid (establishment_id, client_uuid),
        FOREIGN KEY (establishment_id) REFERENCES establishments(id) ON DELETE CASCADE,
        FOREIGN KEY (meter_id) REFERENCES utility_meters(id) ON DELETE CASCADE,
        FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE SET NULL,
        INDEX idx_utility_reading_date (establishment_id, reading_date, meter_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci');

    $pdo->exec("ALTER TABLE inventory_items MODIFY COLUMN category ENUM('spare_part','consumable','tool','garden_product','pool_product') NOT NULL DEFAULT 'spare_part'");
};
