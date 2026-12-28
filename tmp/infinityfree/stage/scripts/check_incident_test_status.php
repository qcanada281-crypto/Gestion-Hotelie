<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit(1);
require_once dirname(__DIR__) . '/config/database.php';
$id = (int)($argv[1] ?? 0);
if ($id < 1) exit(1);
$q = database('mia_hotels')->prepare('SELECT c.id,c.assigned_at,c.acknowledged_at,c.escalation_due_at,l.detected_at,l.whatsapp_status,NOW() AS server_time FROM incident_conversations c LEFT JOIN incident_escalation_log l ON l.conversation_id=c.id WHERE c.guest_request_id=?');
$q->execute([$id]);
echo json_encode($q->fetch() ?: null, JSON_UNESCAPED_UNICODE), PHP_EOL;
$count = database('mia_hotels')->prepare('SELECT COUNT(*) FROM notifications WHERE type="incident_unacknowledged" AND message LIKE ?');
$count->execute(['%TEST-CHAT%']);
echo 'test_notifications=', (int)$count->fetchColumn(), PHP_EOL;
