<?php
declare(strict_types=1);

// Older installations may not have applied the legacy operations SQL.
return static function (PDO $pdo): void {
    $pdo->exec('CREATE TABLE IF NOT EXISTS establishment_settings (
        establishment_id INT UNSIGNED PRIMARY KEY,
        default_language ENUM("fr","ar") NOT NULL DEFAULT "fr",
        timezone VARCHAR(64) NOT NULL DEFAULT "Africa/Casablanca",
        notification_email VARCHAR(190) NULL,
        updated_by INT UNSIGNED NULL,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (establishment_id) REFERENCES establishments(id) ON DELETE CASCADE,
        FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci');
};
