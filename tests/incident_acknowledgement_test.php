<?php
declare(strict_types=1);
require_once dirname(__DIR__) . '/app/Core/IncidentAcknowledgement.php';

$pdo = new PDO('sqlite::memory:', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
$pdo->exec('CREATE TABLE incident_conversations (id INTEGER PRIMARY KEY, establishment_id INTEGER, assigned_user_id INTEGER, acknowledged_at TEXT, escalation_status TEXT)');
$pdo->exec('CREATE TABLE incident_escalation_log (conversation_id INTEGER PRIMARY KEY)');
$pdo->exec('CREATE TABLE audit_logs (establishment_id INTEGER, user_id INTEGER, action TEXT, entity_type TEXT, entity_id TEXT, metadata TEXT, ip_address TEXT)');
$pdo->exec("INSERT INTO incident_conversations VALUES (1,10,5,NULL,'unconfigured'), (2,10,5,NULL,'unconfigured'), (3,10,5,NULL,'pending')");
$pdo->exec('INSERT INTO incident_escalation_log VALUES (2)');
$check = static function (bool $ok, string $message): void { if (!$ok) throw new RuntimeException($message); };
$check(IncidentAcknowledgement::confirm($pdo, 1, 10, 6, null) === null, 'Another technician confirmed the task');
$check(IncidentAcknowledgement::confirm($pdo, 1, 11, 5, null) === null, 'Cross-hotel confirmation succeeded');
$first = IncidentAcknowledgement::confirm($pdo, 1, 10, 5, '127.0.0.1');
$check($first !== null, 'Confirmation was not saved');
$check(IncidentAcknowledgement::confirm($pdo, 1, 10, 5, null) === $first, 'Retry changed the timestamp');
$check((int)$pdo->query('SELECT COUNT(*) FROM audit_logs')->fetchColumn() === 1, 'Confirmation audit is missing or duplicated');
$check($pdo->query('SELECT escalation_status FROM incident_conversations WHERE id=1')->fetchColumn() === 'cancelled', 'Pending escalation was not cancelled');
IncidentAcknowledgement::confirm($pdo, 2, 10, 5, null);
$check($pdo->query('SELECT escalation_status FROM incident_conversations WHERE id=2')->fetchColumn() === 'unconfigured', 'An already recorded escalation was rewritten');
$pdo->exec('DROP TABLE audit_logs');
try { IncidentAcknowledgement::confirm($pdo, 3, 10, 5, null); throw new RuntimeException('Missing audit was accepted'); }
catch (PDOException $expected) {}
$check($pdo->query('SELECT acknowledged_at FROM incident_conversations WHERE id=3')->fetchColumn() === null, 'Confirmation was not rolled back when audit failed');
echo "Passed: authorization, hotel isolation, retries, escalation state and atomic audit.\n";
