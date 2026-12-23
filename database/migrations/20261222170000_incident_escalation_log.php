<?php
declare(strict_types=1);

return static function (PDO $pdo): void {
    $pdo->exec('CREATE TABLE IF NOT EXISTS incident_escalation_log (
        conversation_id INT UNSIGNED NOT NULL PRIMARY KEY,
        detected_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        whatsapp_status VARCHAR(32) NOT NULL DEFAULT "unconfigured",
        FOREIGN KEY (conversation_id) REFERENCES incident_conversations(id) ON DELETE RESTRICT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci');
};
