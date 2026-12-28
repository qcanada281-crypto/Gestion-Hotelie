<?php
declare(strict_types=1);

return static function (PDO $pdo): void {
    $pdo->exec('CREATE TABLE IF NOT EXISTS incident_conversations (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        establishment_id INT UNSIGNED NOT NULL,
        guest_request_id INT UNSIGNED NOT NULL,
        assigned_user_id INT UNSIGNED NOT NULL,
        assigned_by INT UNSIGNED NOT NULL,
        assigned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        acknowledged_at DATETIME NULL,
        escalation_due_at DATETIME NOT NULL,
        escalation_status ENUM("pending","cancelled","unconfigured","sent","failed") NOT NULL DEFAULT "pending",
        INDEX idx_incident_conversations_assignee (establishment_id, assigned_user_id, assigned_at),
        INDEX idx_incident_conversations_request (establishment_id, guest_request_id),
        INDEX idx_incident_conversations_escalation (escalation_status, escalation_due_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci');
    $pdo->exec('CREATE TABLE IF NOT EXISTS incident_messages (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        conversation_id INT UNSIGNED NOT NULL,
        sender_user_id INT UNSIGNED NOT NULL,
        body TEXT NOT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_incident_messages_conversation (conversation_id, id),
        FOREIGN KEY (conversation_id) REFERENCES incident_conversations(id) ON DELETE RESTRICT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci');
};
