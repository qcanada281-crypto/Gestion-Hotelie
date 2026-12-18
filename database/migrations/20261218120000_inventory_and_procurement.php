<?php
declare(strict_types=1);

return static function (PDO $pdo): void {
    $pdo->exec('CREATE TABLE IF NOT EXISTS suppliers (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        establishment_id INT UNSIGNED NOT NULL,
        name VARCHAR(160) NOT NULL,
        contact_name VARCHAR(140) NULL,
        phone VARCHAR(40) NULL,
        email VARCHAR(160) NULL,
        balance DECIMAL(12,2) NOT NULL DEFAULT 0.00,
        status ENUM("active","inactive") NOT NULL DEFAULT "active",
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (establishment_id) REFERENCES establishments(id) ON DELETE CASCADE,
        INDEX idx_supplier_est (establishment_id, status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci');

    $pdo->exec('CREATE TABLE IF NOT EXISTS inventory_items (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        establishment_id INT UNSIGNED NOT NULL,
        sku VARCHAR(60) NOT NULL,
        name VARCHAR(160) NOT NULL,
        category ENUM("spare_part","consumable","tool") NOT NULL DEFAULT "spare_part",
        unit VARCHAR(30) NOT NULL DEFAULT "pcs",
        quantity DECIMAL(12,2) NOT NULL DEFAULT 0.00,
        min_threshold DECIMAL(12,2) NOT NULL DEFAULT 0.00,
        unit_cost DECIMAL(12,2) NOT NULL DEFAULT 0.00,
        supplier_id INT UNSIGNED NULL,
        location_label VARCHAR(120) NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_inventory_sku (establishment_id, sku),
        FOREIGN KEY (establishment_id) REFERENCES establishments(id) ON DELETE CASCADE,
        FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE SET NULL,
        INDEX idx_inventory_est (establishment_id, category)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci');

    $pdo->exec('CREATE TABLE IF NOT EXISTS stock_movements (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        establishment_id INT UNSIGNED NOT NULL,
        item_id INT UNSIGNED NOT NULL,
        movement_type ENUM("in","out","return","adjustment") NOT NULL,
        quantity DECIMAL(12,2) NOT NULL,
        work_order_id BIGINT UNSIGNED NULL,
        user_id INT UNSIGNED NULL,
        technician_id INT UNSIGNED NULL,
        reference_note VARCHAR(300) NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (establishment_id) REFERENCES establishments(id) ON DELETE CASCADE,
        FOREIGN KEY (item_id) REFERENCES inventory_items(id) ON DELETE RESTRICT,
        FOREIGN KEY (work_order_id) REFERENCES work_orders(id) ON DELETE SET NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
        FOREIGN KEY (technician_id) REFERENCES users(id) ON DELETE SET NULL,
        INDEX idx_movement_item (item_id, created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci');

    $pdo->exec('CREATE TABLE IF NOT EXISTS tool_loans (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        establishment_id INT UNSIGNED NOT NULL,
        item_id INT UNSIGNED NOT NULL,
        technician_id INT UNSIGNED NOT NULL,
        quantity DECIMAL(12,2) NOT NULL DEFAULT 1.00,
        loaned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        returned_at DATETIME NULL,
        status ENUM("loaned","returned") NOT NULL DEFAULT "loaned",
        note VARCHAR(300) NULL,
        FOREIGN KEY (establishment_id) REFERENCES establishments(id) ON DELETE CASCADE,
        FOREIGN KEY (item_id) REFERENCES inventory_items(id) ON DELETE RESTRICT,
        FOREIGN KEY (technician_id) REFERENCES users(id) ON DELETE RESTRICT,
        INDEX idx_tool_loan_status (establishment_id, status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci');

    $pdo->exec('CREATE TABLE IF NOT EXISTS inventory_counts (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        establishment_id INT UNSIGNED NOT NULL,
        count_month CHAR(7) NOT NULL,
        item_id INT UNSIGNED NOT NULL,
        expected_qty DECIMAL(12,2) NOT NULL,
        counted_qty DECIMAL(12,2) NOT NULL,
        variance DECIMAL(12,2) NOT NULL,
        counted_by INT UNSIGNED NULL,
        counted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        note VARCHAR(300) NULL,
        FOREIGN KEY (establishment_id) REFERENCES establishments(id) ON DELETE CASCADE,
        FOREIGN KEY (item_id) REFERENCES inventory_items(id) ON DELETE RESTRICT,
        FOREIGN KEY (counted_by) REFERENCES users(id) ON DELETE SET NULL,
        INDEX idx_count_month (establishment_id, count_month)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci');

    $pdo->exec('CREATE TABLE IF NOT EXISTS purchase_orders (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        establishment_id INT UNSIGNED NOT NULL,
        number VARCHAR(40) NOT NULL,
        supplier_id INT UNSIGNED NOT NULL,
        status ENUM("draft","pending_approval","approved","received","cancelled") NOT NULL DEFAULT "pending_approval",
        total_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
        requested_by INT UNSIGNED NULL,
        approved_by INT UNSIGNED NULL,
        approved_at DATETIME NULL,
        received_at DATETIME NULL,
        note VARCHAR(500) NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_po_number (establishment_id, number),
        FOREIGN KEY (establishment_id) REFERENCES establishments(id) ON DELETE CASCADE,
        FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE RESTRICT,
        FOREIGN KEY (requested_by) REFERENCES users(id) ON DELETE SET NULL,
        FOREIGN KEY (approved_by) REFERENCES users(id) ON DELETE SET NULL,
        INDEX idx_po_status (establishment_id, status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci');

    $pdo->exec('CREATE TABLE IF NOT EXISTS purchase_order_items (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        purchase_order_id BIGINT UNSIGNED NOT NULL,
        item_id INT UNSIGNED NOT NULL,
        quantity DECIMAL(12,2) NOT NULL,
        unit_price DECIMAL(12,2) NOT NULL,
        FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders(id) ON DELETE CASCADE,
        FOREIGN KEY (item_id) REFERENCES inventory_items(id) ON DELETE RESTRICT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci');
};
