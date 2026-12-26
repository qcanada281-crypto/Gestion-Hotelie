<?php
declare(strict_types=1);

return static function (PDO $pdo): void {
    $pdo->exec('CREATE TABLE IF NOT EXISTS incident_message_attachments (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        message_id INT UNSIGNED NOT NULL,
        stored_name CHAR(48) NOT NULL,
        original_name VARCHAR(255) NOT NULL,
        mime_type VARCHAR(127) NOT NULL,
        byte_size INT UNSIGNED NOT NULL,
        kind ENUM("image","document") NOT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_incident_attachment_message (message_id),
        UNIQUE KEY uq_incident_attachment_storage (stored_name),
        FOREIGN KEY (message_id) REFERENCES incident_messages(id) ON DELETE RESTRICT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci');
};
