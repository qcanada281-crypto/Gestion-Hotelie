<?php
declare(strict_types=1);

require_once __DIR__ . '/InventoryService.php';
require_once __DIR__ . '/WorkOrderLifecycle.php';

/**
 * Unified, traceable workflow for incident interventions (in_progress, waiting, resolved)
 * with linked work orders, automatic stock deduction, after-intervention photo, and audit logs.
 */
final class IncidentWorkflow
{
    public const WAITING_REASONS = [
        'missing_part' => 'En attente de pièce',
        'external_contractor' => 'En attente de prestataire externe',
        'room_occupied' => 'Accès chambre refusé / occupée',
        'other' => 'Autre motif',
    ];

    public static function availableParts(PDO $pdo, int $establishmentId): array
    {
        $stmt = $pdo->prepare(
            'SELECT id, sku, name, category, unit, quantity
             FROM inventory_items
             WHERE establishment_id = ? AND quantity > 0
             ORDER BY name'
        );
        $stmt->execute([$establishmentId]);
        return $stmt->fetchAll();
    }

    public static function storeAfterPhoto(string $dataUrl): ?string
    {
        if ($dataUrl === '') return null;
        if (!preg_match('#^data:(image/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$#', $dataUrl, $match)) {
            throw new InvalidArgumentException('Format photo invalide (JPG, PNG ou WebP).');
        }
        $bytes = base64_decode($match[2], true);
        if ($bytes === false || strlen($bytes) === 0 || strlen($bytes) > 5 * 1024 * 1024) {
            throw new InvalidArgumentException('Photo invalide ou supérieure à 5 Mo.');
        }
        $info = @getimagesizefromstring($bytes);
        $mime = is_array($info) ? ($info['mime'] ?? '') : '';
        $extensions = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'];
        if (!isset($extensions[$mime])) {
            throw new InvalidArgumentException('Contenu image invalide.');
        }
        $dir = dirname(__DIR__, 2) . '/public/uploads/work-orders';
        if (!is_dir($dir) && !mkdir($dir, 0755, true) && !is_dir($dir)) {
            throw new RuntimeException('Dossier photo indisponible.');
        }
        $relPath = 'uploads/work-orders/' . bin2hex(random_bytes(16)) . '.' . $extensions[$mime];
        if (file_put_contents(dirname(__DIR__, 2) . '/public/' . $relPath, $bytes) === false) {
            throw new RuntimeException('Impossible de sauvegarder la photo.');
        }
        return $relPath;
    }

    private static function ensureWorkOrder(PDO $pdo, array $conversation, int $eid, int $actorId): array
    {
        $number = 'URG-' . str_pad((string) (int) $conversation['guest_request_id'], 6, '0', STR_PAD_LEFT);
        $stmt = $pdo->prepare('SELECT * FROM work_orders WHERE establishment_id = ? AND number = ? LIMIT 1 FOR UPDATE');
        $stmt->execute([$eid, $number]);
        $existing = $stmt->fetch();
        if ($existing) {
            return $existing;
        }

        $deadlines = WorkOrderLifecycle::slaDeadlines('P2');
        $title = mb_substr(trim((string) ($conversation['incident_type'] ?? 'Intervention')) . ' — Chambre ' . trim((string) ($conversation['room_number'] ?? '')), 0, 200);
        $desc = trim((string) ($conversation['description'] ?? ''));
        $techId = (int) ($conversation['assigned_user_id'] ?? 0) ?: null;

        $insert = $pdo->prepare(
            'INSERT INTO work_orders(establishment_id,number,title,description,priority,status,assigned_technician_id,assigned_at,response_due_at,resolution_due_at,requester_id)
             VALUES(?,?,?,?,?,?,?,?,?,?,?)'
        );
        $insert->execute([
            $eid,
            $number,
            $title,
            $desc,
            'P2',
            'assigned',
            $techId,
            $conversation['assigned_at'] ?? date('Y-m-d H:i:s'),
            $deadlines['response_due_at'],
            $deadlines['resolution_due_at'],
            $actorId,
        ]);
        $woId = (int) $pdo->lastInsertId();
        $fetch = $pdo->prepare('SELECT * FROM work_orders WHERE id = ?');
        $fetch->execute([$woId]);
        return $fetch->fetch();
    }

    public static function updateProgress(PDO $pdo, array $conversation, array $user, string $status, array $payload): array
    {
        if (!in_array($status, ['in_progress', 'waiting', 'resolved'], true)) {
            throw new InvalidArgumentException('Statut invalide.');
        }

        $eid = (int) $user['establishment_id'];
        $uid = (int) $user['id'];
        $convId = (int) $conversation['id'];
        $reqId = (int) $conversation['guest_request_id'];
        $currentStatus = (string) ($conversation['request_status'] ?? 'new');
        if (in_array($currentStatus, ['resolved', 'cancelled'], true)) {
            throw new InvalidArgumentException('Cette intervention est déjà clôturée.');
        }

        $pdo->beginTransaction();
        try {
            $wo = self::ensureWorkOrder($pdo, $conversation, $eid, $uid);
            $woId = (int) $wo['id'];
            $now = new DateTimeImmutable('now');
            $nowStr = $now->format('Y-m-d H:i:s');
            $techId = (int) ($conversation['assigned_user_id'] ?? $uid);
            $ref = 'URG-' . str_pad((string) $reqId, 6, '0', STR_PAD_LEFT);
            $savedPhoto = null;
            $partsSummary = [];

            if ($status === 'in_progress') {
                $pdo->prepare('UPDATE guest_emergency_requests SET status="in_progress" WHERE id=? AND establishment_id=?')
                    ->execute([$reqId, $eid]);
                $pdo->prepare('UPDATE work_orders SET status="in_progress", started_at=COALESCE(started_at, ?) WHERE id=?')
                    ->execute([$nowStr, $woId]);
                $systemMsg = "🟡 Pris en charge / تم الاطلاع على الطلب — $ref";
                $auditMeta = ['status' => 'in_progress', 'work_order_id' => $woId, 'room' => $conversation['room_number'], 'service_type' => $conversation['incident_type']];
            } elseif ($status === 'waiting') {
                $reasonKey = (string) ($payload['waiting_reason'] ?? '');
                $waitingNote = trim((string) ($payload['waiting_note'] ?? ''));
                if ($reasonKey === '' && $waitingNote !== '') {
                    $reasonKey = 'other';
                }
                if (!isset(self::WAITING_REASONS[$reasonKey])) {
                    throw new InvalidArgumentException('Choisissez un motif d’attente valide.');
                }
                if (mb_strlen($waitingNote) > 500) {
                    throw new InvalidArgumentException('Explication trop longue (max 500 caractères).');
                }
                $reasonLabel = self::WAITING_REASONS[$reasonKey];
                $storedReason = $waitingNote !== '' ? mb_substr($reasonLabel . ' — ' . $waitingNote, 0, 250) : $reasonLabel;
                $pdo->prepare('UPDATE work_orders SET status="waiting", waiting_reason=?, waiting_started_at=COALESCE(waiting_started_at, ?) WHERE id=?')
                    ->execute([$storedReason, $nowStr, $woId]);
                $systemMsg = "🟠 En attente / في الانتظار : $reasonLabel" . ($waitingNote !== '' ? "\nMotif / التفسير: $waitingNote" : '');
                $auditMeta = [
                    'status' => 'waiting',
                    'reason' => $reasonKey,
                    'reason_label' => $reasonLabel,
                    'waiting_note' => $waitingNote,
                    'room' => $conversation['room_number'],
                    'service_type' => $conversation['incident_type'],
                    'work_order_id' => $woId,
                ];
            } else {
                $actionDone = trim((string) ($payload['action_done'] ?? ''));
                if (mb_strlen($actionDone) < 2) {
                    throw new InvalidArgumentException('Indiquez brièvement le travail effectué.');
                }
                if (mb_strlen($actionDone) > 1000) {
                    throw new InvalidArgumentException('Description trop longue (max 1000 caractères).');
                }
                $location = mb_substr(trim((string) ($payload['location'] ?? '')), 0, 120);
                if ($location === '') {
                    $location = 'Chambre ' . trim((string) ($conversation['room_number'] ?? ''));
                }
                $serviceType = mb_substr(trim((string) ($payload['service_type'] ?? '')), 0, 120);
                $cause = trim((string) ($payload['cause'] ?? ''));
                if ($cause === '') {
                    $cause = $serviceType !== '' ? $serviceType : (string) ($conversation['incident_type'] ?? 'Intervention technique');
                }
                $zoneCleaned = !empty($payload['zone_cleaned']);
                $partsInput = is_array($payload['parts'] ?? null) ? $payload['parts'] : [];
                $manualPartsInput = is_array($payload['manual_parts'] ?? null) ? $payload['manual_parts'] : [];

                foreach ($partsInput as $entry) {
                    $itemId = (int) ($entry['item_id'] ?? 0);
                    $qty = (float) ($entry['quantity'] ?? 0);
                    if ($itemId < 1 || !is_finite($qty) || $qty <= 0) {
                        continue;
                    }
                    $itemStmt = $pdo->prepare('SELECT name, unit FROM inventory_items WHERE id = ? AND establishment_id = ?');
                    $itemStmt->execute([$itemId, $eid]);
                    $itemRow = $itemStmt->fetch();
                    if (!$itemRow) {
                        throw new InvalidArgumentException('Pièce de rechange introuvable.');
                    }
                    InventoryService::recordMovement(
                        $pdo,
                        $eid,
                        $itemId,
                        'out',
                        $qty,
                        $uid,
                        $woId,
                        $techId,
                        "Intervention $ref · $location"
                    );
                    $partsSummary[] = "{$itemRow['name']} × {$qty} {$itemRow['unit']}";
                }

                foreach ($manualPartsInput as $entry) {
                    $partName = mb_substr(trim((string) ($entry['name'] ?? '')), 0, 120);
                    $qty = (float) ($entry['quantity'] ?? 1);
                    if ($partName === '' || !is_finite($qty) || $qty <= 0) {
                        continue;
                    }
                    $partsSummary[] = "{$partName} × {$qty}";
                }

                if (!empty($payload['after_photo'])) {
                    $savedPhoto = self::storeAfterPhoto((string) $payload['after_photo']);
                }

                $partsText = $partsSummary ? implode(', ', $partsSummary) : null;
                $createdAt = new DateTimeImmutable((string) ($wo['created_at'] ?? $nowStr));
                $resolutionSeconds = max(0, $now->getTimestamp() - $createdAt->getTimestamp());

                $pdo->prepare('UPDATE guest_emergency_requests SET status="resolved", resolved_at=? WHERE id=? AND establishment_id=?')
                    ->execute([$nowStr, $reqId, $eid]);
                $pdo->prepare(
                    'UPDATE work_orders
                     SET status="resolved", cause=?, action_done=?, parts_used=?, after_photo_path=COALESCE(?, after_photo_path),
                         resolved_at=?, resolution_seconds=?
                     WHERE id=?'
                )->execute([$cause, $actionDone, $partsText, $savedPhoto, $nowStr, $resolutionSeconds, $woId]);

                $lines = [
                    "🟢 Terminé / تم الإنجاز — $ref",
                    "Lieu / المكان: $location · Service / الخدمة: $cause",
                    "Travail / العمل: $actionDone",
                ];
                if ($partsText !== null) $lines[] = "Pièces / قطع الغيار: $partsText";
                if ($zoneCleaned) $lines[] = "Zone nettoyée / تم تنظيف المكان ✓";
                if ($savedPhoto !== null) $lines[] = "Photo après intervention enregistrée ✓";
                $systemMsg = implode("\n", $lines);

                $auditMeta = [
                    'status' => 'resolved',
                    'work_order_id' => $woId,
                    'room' => $conversation['room_number'],
                    'location' => $location,
                    'service_type' => $cause,
                    'action_done' => $actionDone,
                    'parts' => $partsSummary,
                    'zone_cleaned' => $zoneCleaned,
                    'has_after_photo' => $savedPhoto !== null,
                    'resolution_seconds' => $resolutionSeconds,
                ];
            }

            $pdo->prepare('INSERT INTO incident_messages(conversation_id,sender_user_id,body) VALUES(?,?,?)')
                ->execute([$convId, $uid, $systemMsg]);
            $pdo->prepare('INSERT INTO audit_logs(establishment_id,user_id,action,entity_type,entity_id,metadata,ip_address) VALUES(?,?,?,?,?,?,?)')
                ->execute([
                    $eid,
                    $uid,
                    'guest_request.' . $status,
                    'guest_emergency_request',
                    (string) $reqId,
                    json_encode($auditMeta, JSON_UNESCAPED_UNICODE),
                    $_SERVER['REMOTE_ADDR'] ?? null,
                ]);

            $pdo->commit();
            return ['status' => $status, 'work_order_id' => $woId, 'parts' => $partsSummary, 'has_photo' => $savedPhoto !== null];
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            if (isset($savedPhoto) && $savedPhoto !== null) {
                $full = dirname(__DIR__, 2) . '/public/' . $savedPhoto;
                if (is_file($full)) @unlink($full);
            }
            throw $e;
        }
    }
}
