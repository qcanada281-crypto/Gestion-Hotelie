<?php
declare(strict_types=1);

return static function (PDO $pdo): void {
    $pdo->exec('CREATE TABLE IF NOT EXISTS incident_message_reads (
        conversation_id INT UNSIGNED NOT NULL,
        user_id INT UNSIGNED NOT NULL,
        last_read_message_id INT UNSIGNED NOT NULL DEFAULT 0,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (conversation_id, user_id),
        INDEX idx_incident_reads_user (user_id, conversation_id),
        FOREIGN KEY (conversation_id) REFERENCES incident_conversations(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci');

    // The previous version had no read state. Start existing participants at
    // the latest existing message so historic conversations do not trigger alerts.
    $pdo->exec('INSERT IGNORE INTO incident_message_reads (conversation_id,user_id,last_read_message_id)
        SELECT c.id,eu.user_id,COALESCE(MAX(m.id),0)
        FROM incident_conversations c
        JOIN establishments e ON e.id=c.establishment_id AND e.status="active"
        JOIN establishment_users eu ON eu.establishment_id=c.establishment_id AND eu.active=1
        JOIN users u ON u.id=eu.user_id AND u.status="active"
        JOIN roles r ON r.id=eu.role_id
        LEFT JOIN incident_messages m ON m.conversation_id=c.id
        WHERE r.code IN ("super_admin","general_manager","tech_manager")
           OR (eu.user_id=c.assigned_user_id AND r.code IN ("technician","contractor"))
        GROUP BY c.id,eu.user_id');
};
