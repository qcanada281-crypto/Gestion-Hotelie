<?php
declare(strict_types=1);

// Create the legacy registration table on installations that never received it.
return static function (PDO $pdo): void {
    $pdo->exec('CREATE TABLE IF NOT EXISTS employee_registration_requests (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(120) NOT NULL,
        email VARCHAR(190) NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        phone VARCHAR(40) NOT NULL,
        whatsapp VARCHAR(40) NULL,
        city VARCHAR(100) NOT NULL,
        specialty VARCHAR(100) NOT NULL,
        establishment_id INT UNSIGNED NOT NULL,
        photo_path VARCHAR(255) NULL,
        status ENUM("pending","approved","rejected") NOT NULL DEFAULT "pending",
        rejection_reason VARCHAR(500) NULL,
        reviewed_by INT UNSIGNED NULL,
        reviewed_at DATETIME NULL,
        created_user_id INT UNSIGNED NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        pending_email VARCHAR(190) AS (CASE WHEN status = "pending" THEN email ELSE NULL END) PERSISTENT,
        UNIQUE KEY uq_employee_request_pending_email (pending_email),
        KEY idx_employee_request_status (status, created_at),
        CONSTRAINT fk_employee_request_establishment FOREIGN KEY (establishment_id) REFERENCES establishments(id),
        CONSTRAINT fk_employee_request_reviewer FOREIGN KEY (reviewed_by) REFERENCES users(id),
        CONSTRAINT fk_employee_request_user FOREIGN KEY (created_user_id) REFERENCES users(id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci');
};
