<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require_once dirname(__DIR__) . '/config/database.php';

try {
    $pdo = database('mia_hotels');
    $candidates = $pdo->query('SELECT c.id FROM incident_conversations c JOIN guest_emergency_requests g ON g.id=c.guest_request_id AND g.establishment_id=c.establishment_id LEFT JOIN incident_escalation_log l ON l.conversation_id=c.id WHERE c.acknowledged_at IS NULL AND c.escalation_due_at<=NOW() AND g.status IN ("new","acknowledged","in_progress") AND l.conversation_id IS NULL ORDER BY c.escalation_due_at,c.id LIMIT 100')->fetchAll(PDO::FETCH_COLUMN);
    $count = 0;
    foreach ($candidates as $id) {
        $pdo->beginTransaction();
        $query = $pdo->prepare('SELECT c.id,c.establishment_id,c.acknowledged_at,g.room_number,g.incident_type,u.name FROM incident_conversations c JOIN guest_emergency_requests g ON g.id=c.guest_request_id AND g.establishment_id=c.establishment_id JOIN users u ON u.id=c.assigned_user_id WHERE c.id=? AND c.escalation_due_at<=NOW() AND g.status IN ("new","acknowledged","in_progress") FOR UPDATE');
        $query->execute([(int)$id]);
        $row = $query->fetch();
        if (!$row || $row['acknowledged_at'] !== null) { $pdo->rollBack(); continue; }
        $log = $pdo->prepare('INSERT IGNORE INTO incident_escalation_log(conversation_id,whatsapp_status) VALUES(?,"unconfigured")');
        $log->execute([(int)$id]);
        if ($log->rowCount() !== 1) { $pdo->rollBack(); continue; }
        $notification = $pdo->prepare('INSERT INTO notifications(establishment_id,type,severity,title,message) VALUES(?,"incident_unacknowledged","warning",?,?)');
        $notification->execute([(int)$row['establishment_id'],'Intervention sans réponse',sprintf('Chambre %s — %s : %s n’a pas confirmé après 5 minutes. WhatsApp non configuré.', $row['room_number'],$row['incident_type'],$row['name'])]);
        $pdo->commit();
        $count++;
    }
    echo "Overdue assignments recorded: $count\n";
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
    error_log('Incident escalation check: '.$e->getMessage());
    fwrite(STDERR, "Incident escalation check failed.\n");
    exit(1);
}
