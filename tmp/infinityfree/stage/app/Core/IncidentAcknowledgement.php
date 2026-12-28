<?php
declare(strict_types=1);

final class IncidentAcknowledgement
{
    public static function confirm(PDO $pdo, int $id, int $establishmentId, int $userId, ?string $ip): ?string
    {
        $pdo->beginTransaction();
        try {
            $update = $pdo->prepare('UPDATE incident_conversations SET acknowledged_at=CURRENT_TIMESTAMP,
                escalation_status=CASE WHEN escalation_status IN ("pending", "unconfigured")
                  AND NOT EXISTS (SELECT 1 FROM incident_escalation_log l WHERE l.conversation_id=incident_conversations.id)
                  THEN "cancelled" ELSE escalation_status END
                WHERE id=? AND establishment_id=? AND assigned_user_id=? AND acknowledged_at IS NULL');
            $update->execute([$id, $establishmentId, $userId]);
            $changed = $update->rowCount() === 1;
            $lookup = $pdo->prepare('SELECT acknowledged_at FROM incident_conversations WHERE id=? AND establishment_id=? AND assigned_user_id=?');
            $lookup->execute([$id, $establishmentId, $userId]);
            $acknowledgedAt = $lookup->fetchColumn();
            if ($changed) {
                $audit = $pdo->prepare('INSERT INTO audit_logs(establishment_id,user_id,action,entity_type,entity_id,metadata,ip_address) VALUES(?,?,?,?,?,?,?)');
                $audit->execute([$establishmentId, $userId, 'incident.acknowledged', 'incident_conversation', (string)$id, '{}', $ip]);
            }
            $pdo->commit();
            return $acknowledgedAt === false || $acknowledgedAt === null ? null : (string)$acknowledgedAt;
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            throw $e;
        }
    }
}
