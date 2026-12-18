<?php
declare(strict_types=1);

return static function (PDO $pdo): void {
    $pdo->exec('CREATE TABLE IF NOT EXISTS field_rounds (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        establishment_id INT UNSIGNED NOT NULL,
        round_type ENUM("morning","evening") NOT NULL,
        round_date DATE NOT NULL,
        inspector_id INT UNSIGNED NULL,
        status ENUM("in_progress","completed") NOT NULL DEFAULT "in_progress",
        client_uuid VARCHAR(64) NULL,
        notes VARCHAR(500) NULL,
        completed_at DATETIME NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_round_client_uuid (establishment_id, client_uuid),
        FOREIGN KEY (establishment_id) REFERENCES establishments(id) ON DELETE CASCADE,
        FOREIGN KEY (inspector_id) REFERENCES users(id) ON DELETE SET NULL,
        INDEX idx_round_est_date (establishment_id, round_date)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci');

    $pdo->exec('CREATE TABLE IF NOT EXISTS field_readings (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        round_id BIGINT UNSIGNED NULL,
        establishment_id INT UNSIGNED NOT NULL,
        location_id INT UNSIGNED NULL,
        metric_type ENUM("water_m3","temperature_c","pressure_bar","ph","chlorine_ppm") NOT NULL,
        measured_value DECIMAL(10,3) NOT NULL,
        min_ref DECIMAL(10,3) NULL,
        max_ref DECIMAL(10,3) NULL,
        is_out_of_range TINYINT(1) NOT NULL DEFAULT 0,
        work_order_id BIGINT UNSIGNED NULL,
        client_uuid VARCHAR(64) NULL,
        recorded_by INT UNSIGNED NULL,
        recorded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_reading_client_uuid (establishment_id, client_uuid),
        FOREIGN KEY (round_id) REFERENCES field_rounds(id) ON DELETE SET NULL,
        FOREIGN KEY (establishment_id) REFERENCES establishments(id) ON DELETE CASCADE,
        FOREIGN KEY (location_id) REFERENCES locations(id) ON DELETE SET NULL,
        FOREIGN KEY (work_order_id) REFERENCES work_orders(id) ON DELETE SET NULL,
        FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE SET NULL,
        INDEX idx_reading_est_metric (establishment_id, metric_type, recorded_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci');

    $pdo->exec('CREATE TABLE IF NOT EXISTS maintenance_contracts (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        establishment_id INT UNSIGNED NOT NULL,
        contractor_name VARCHAR(160) NOT NULL,
        contract_number VARCHAR(80) NOT NULL,
        scope VARCHAR(200) NOT NULL,
        equipment_id INT UNSIGNED NULL,
        start_date DATE NOT NULL,
        end_date DATE NOT NULL,
        annual_cost DECIMAL(12,2) NOT NULL DEFAULT 0.00,
        status ENUM("active","expiring","expired") NOT NULL DEFAULT "active",
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (establishment_id) REFERENCES establishments(id) ON DELETE CASCADE,
        FOREIGN KEY (equipment_id) REFERENCES equipment(id) ON DELETE SET NULL,
        INDEX idx_contract_est (establishment_id, end_date)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci');

    $pdo->exec('CREATE TABLE IF NOT EXISTS legal_obligations (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        establishment_id INT UNSIGNED NOT NULL,
        title VARCHAR(200) NOT NULL,
        authority VARCHAR(160) NULL,
        due_date DATE NOT NULL,
        status ENUM("pending","compliant","overdue") NOT NULL DEFAULT "pending",
        last_inspection_date DATE NULL,
        notes VARCHAR(500) NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (establishment_id) REFERENCES establishments(id) ON DELETE CASCADE,
        INDEX idx_legal_est (establishment_id, due_date)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci');

    $pdo->exec('CREATE TABLE IF NOT EXISTS work_permits (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        establishment_id INT UNSIGNED NOT NULL,
        permit_number VARCHAR(50) NOT NULL,
        permit_type ENUM("hot_work","electrical","confined_space","height","general") NOT NULL DEFAULT "general",
        work_order_id BIGINT UNSIGNED NULL,
        contractor_name VARCHAR(160) NOT NULL,
        valid_from DATETIME NOT NULL,
        valid_to DATETIME NOT NULL,
        status ENUM("active","closed","revoked") NOT NULL DEFAULT "active",
        issued_by INT UNSIGNED NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_permit_number (establishment_id, permit_number),
        FOREIGN KEY (establishment_id) REFERENCES establishments(id) ON DELETE CASCADE,
        FOREIGN KEY (work_order_id) REFERENCES work_orders(id) ON DELETE SET NULL,
        FOREIGN KEY (issued_by) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci');
};
