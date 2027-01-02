<?php
declare(strict_types=1);
require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/app/Core/Response.php';
require_once dirname(__DIR__) . '/app/Core/Auth.php';
require_once dirname(__DIR__) . '/app/Core/Csrf.php';
require_once dirname(__DIR__) . '/app/Core/MiaAccess.php';
require_once dirname(__DIR__) . '/app/Core/WorkOrderLifecycle.php';
require_once dirname(__DIR__) . '/app/Core/EstablishmentScope.php';

function storeWorkOrderBase64Image(string $dataUrl, string $subDir): string {
    if (!preg_match('#^data:(image/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$#', $dataUrl, $match)) {
        throw new InvalidArgumentException('Invalid image format');
    }
    $binary = base64_decode($match[2], true);
    if ($binary === false || strlen($binary) > 5 * 1024 * 1024) {
        throw new InvalidArgumentException('Image is too large');
    }
    $imageInfo = @getimagesizefromstring($binary);
    if (!is_array($imageInfo) || ($imageInfo['mime'] ?? '') !== $match[1]) {
        throw new InvalidArgumentException('Invalid image content');
    }
    $extension = ['image/jpeg'=>'jpg','image/png'=>'png','image/webp'=>'webp'][$match[1]];
    $directory = dirname(__DIR__) . '/public/uploads/' . $subDir;
    if (!is_dir($directory) && !mkdir($directory,0755,true) && !is_dir($directory)) {
        throw new RuntimeException('Unable to store image');
    }
    $photoPath = 'uploads/' . $subDir . '/' . bin2hex(random_bytes(16)) . '.' . $extension;
    if (file_put_contents(dirname(__DIR__) . '/public/' . $photoPath, $binary) === false) {
        throw new RuntimeException('Unable to store image');
    }
    return $photoPath;
}

header('Access-Control-Allow-Headers: Content-Type');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit;

try {
    $pdo = database('mia_hotels');
    $user = MiaAccess::user($pdo);
    if ($_SERVER['REQUEST_METHOD'] === 'POST') MiaAccess::requireCsrf();

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $establishmentId = max(1, (int) ($_GET['establishment_id'] ?? $user['establishment_id']));
        if ($user['role'] !== 'super_admin' && $establishmentId !== (int)$user['establishment_id']) Response::error('Accès interdit',403);

        if (isset($_GET['id'])) {
            $orderId = max(1, (int) $_GET['id']);
            $stmt = $pdo->prepare(
                'SELECT wo.*, l.name AS location_name, e.name AS equipment_name, tl.code AS lot_code,
                        tech.name AS technician_name, gp.work_order_id AS guest_photo_order_id
                 FROM work_orders wo
                 LEFT JOIN locations l ON l.id=wo.location_id AND l.establishment_id=wo.establishment_id
                 LEFT JOIN equipment e ON e.id=wo.equipment_id AND e.establishment_id=wo.establishment_id
                 LEFT JOIN technical_lots tl ON tl.id=wo.lot_id
                 LEFT JOIN users tech ON tech.id=wo.assigned_technician_id
                 LEFT JOIN work_order_guest_photos gp ON gp.work_order_id=wo.id
                 WHERE wo.id=? AND wo.establishment_id=?'
            );
            $stmt->execute([$orderId, $establishmentId]);
            $order = $stmt->fetch();
            if (!$order) Response::error('Work order not found', 404);
            $order['guest_photo_url'] = $order['guest_photo_order_id'] ? 'api/mia_media.php?type=order_guest&id=' . (int)$order['id'] : null;
            unset($order['guest_photo_order_id']);
            $order['sla'] = WorkOrderLifecycle::slaStatus($order);
            $order['allowed_transitions'] = WorkOrderLifecycle::TRANSITIONS[$order['status']] ?? [];

            $eventsStmt = $pdo->prepare(
                'SELECT ev.*, u.name AS user_name
                 FROM work_order_events ev
                 LEFT JOIN users u ON u.id=ev.user_id
                 WHERE ev.work_order_id=?
                 ORDER BY ev.created_at ASC, ev.id ASC'
            );
            $eventsStmt->execute([$orderId]);

            $techStmt = $pdo->prepare(
                'SELECT u.id, u.name, r.code AS role
                 FROM users u
                 JOIN establishment_users eu ON eu.user_id=u.id AND eu.establishment_id=? AND eu.active=1
                 JOIN roles r ON r.id=eu.role_id
                 WHERE u.status="active"
                 ORDER BY u.name ASC'
            );
            $techStmt->execute([$establishmentId]);

            Response::json(['success'=>true,'data'=>[
                'work_order' => $order,
                'events' => $eventsStmt->fetchAll(),
                'technicians' => $techStmt->fetchAll(),
            ]]);
        }

        $status = trim((string) ($_GET['status'] ?? ''));
        $priority = trim((string) ($_GET['priority'] ?? ''));

        $where = ['wo.establishment_id = :establishment_id'];
        $params = ['establishment_id' => $establishmentId];
        if ($status !== '' && $status !== 'all') { $where[] = 'wo.status = :status'; $params['status'] = $status; }
        if ($priority !== '' && $priority !== 'all') { $where[] = 'wo.priority = :priority'; $params['priority'] = $priority; }

        $sql = 'SELECT wo.*, l.name AS location_name, e.name AS equipment_name, tl.code AS lot_code,
                       tech.name AS technician_name, gp.work_order_id AS guest_photo_order_id
                FROM work_orders wo
                LEFT JOIN locations l ON l.id=wo.location_id AND l.establishment_id=wo.establishment_id
                LEFT JOIN equipment e ON e.id=wo.equipment_id AND e.establishment_id=wo.establishment_id
                LEFT JOIN technical_lots tl ON tl.id=wo.lot_id
                LEFT JOIN users tech ON tech.id=wo.assigned_technician_id
                LEFT JOIN work_order_guest_photos gp ON gp.work_order_id=wo.id
                WHERE ' . implode(' AND ', $where) . '
                ORDER BY FIELD(wo.priority,"P1","P2","P3"), wo.created_at DESC LIMIT 100';
        $stmt = $pdo->prepare($sql); $stmt->execute($params);

        $summaryStmt = $pdo->prepare('SELECT
            COUNT(*) total,
            SUM(wo.priority="P1" AND wo.status NOT IN ("closed","cancelled","resolved")) p1,
            SUM(wo.priority="P2" AND wo.status NOT IN ("closed","cancelled","resolved")) p2,
            SUM(wo.status="waiting") waiting,
            SUM(wo.status="closed") closed_today
            FROM work_orders wo WHERE wo.establishment_id=?');
        $summaryStmt->execute([$establishmentId]);

        $orders = $stmt->fetchAll();
        foreach ($orders as &$order) {
            $order['guest_photo_url'] = $order['guest_photo_order_id'] ? 'api/mia_media.php?type=order_guest&id=' . (int)$order['id'] : null;
            unset($order['guest_photo_order_id']);
            $order['sla'] = WorkOrderLifecycle::slaStatus($order);
            $order['allowed_transitions'] = WorkOrderLifecycle::TRANSITIONS[$order['status']] ?? [];
        }
        unset($order);
        Response::json(['success'=>true,'data'=>['work_orders'=>$orders,'summary'=>$summaryStmt->fetch()]]);
    }

    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $body = json_decode(file_get_contents('php://input'), true) ?: $_POST;
        $checkTechnician = static function(int $hotel, int $tech) use ($pdo,$user): void {
            if (!MiaAccess::can($user,'work_orders.manage')) Response::error('Accès interdit',403);
            $stmt=$pdo->prepare("SELECT 1 FROM establishment_users eu JOIN roles r ON r.id=eu.role_id
                WHERE eu.active=1 AND eu.establishment_id=? AND eu.user_id=? AND r.code='technician'");
            $stmt->execute([$hotel,$tech]);
            if (!$stmt->fetchColumn()) Response::error('Technicien invalide',422);
        };
        $action = trim((string) ($body['action'] ?? 'create'));

        if (in_array($action, ['transition', 'reception_approve', 'toggle_room_oos'], true)) {
            $orderId = max(1, (int) ($body['id'] ?? $body['work_order_id'] ?? 0));
            $stmt = $pdo->prepare('SELECT * FROM work_orders WHERE id=?');
            $stmt->execute([$orderId]);
            $order = $stmt->fetch();
            if (!$order) Response::error('Work order not found', 404);
            $establishmentId = (int) $order['establishment_id'];
            if ($user['role'] !== 'super_admin' && $establishmentId !== (int)$user['establishment_id']) Response::error('Accès interdit',403);

            if ($action === 'reception_approve') {
                if (WorkOrderLifecycle::isTerminal((string) $order['status'])) {
                    Response::error('Work order is closed or cancelled', 422);
                }
                $pdo->beginTransaction();
                $pdo->prepare('UPDATE work_orders SET reception_approved_by=?, reception_approved_at=NOW() WHERE id=?')->execute([$user['id'], $orderId]);
                $pdo->prepare('INSERT INTO work_order_events(work_order_id,user_id,from_status,to_status,comment) VALUES(?,?,?,?,?)')
                    ->execute([$orderId, $user['id'], $order['status'], $order['status'], 'Accord réception validé pour intervention en chambre']);
                $pdo->prepare('INSERT INTO audit_logs(establishment_id,user_id,action,entity_type,entity_id,metadata,ip_address) VALUES(?,?,"work_order.reception_approved","work_order",?,?,?)')
                    ->execute([$establishmentId, $user['id'], (string)$orderId, json_encode(['number'=>$order['number']], JSON_UNESCAPED_UNICODE), $_SERVER['REMOTE_ADDR'] ?? null]);
                $pdo->commit();
                Response::json(['success'=>true,'data'=>['id'=>$orderId,'reception_approved'=>true]]);
            }

            if ($action === 'toggle_room_oos') {
                if (WorkOrderLifecycle::isTerminal((string) $order['status'])) {
                    Response::error('Work order is closed or cancelled', 422);
                }
                $newState = !empty($body['room_out_of_service']) ? 1 : 0;
                $pdo->beginTransaction();
                $pdo->prepare('UPDATE work_orders SET room_out_of_service=? WHERE id=?')->execute([$newState, $orderId]);
                $note = $newState ? 'Chambre mise hors service' : 'Chambre remise en service';
                $pdo->prepare('INSERT INTO work_order_events(work_order_id,user_id,from_status,to_status,comment) VALUES(?,?,?,?,?)')
                    ->execute([$orderId, $user['id'], $order['status'], $order['status'], $note]);
                $pdo->prepare('INSERT INTO audit_logs(establishment_id,user_id,action,entity_type,entity_id,metadata,ip_address) VALUES(?,?,"work_order.room_oos_toggled","work_order",?,?,?)')
                    ->execute([$establishmentId, $user['id'], (string)$orderId, json_encode(['room_out_of_service'=>$newState], JSON_UNESCAPED_UNICODE), $_SERVER['REMOTE_ADDR'] ?? null]);
                $pdo->commit();
                Response::json(['success'=>true,'data'=>['id'=>$orderId,'room_out_of_service'=>$newState]]);
            }

            $toStatus = trim((string) ($body['to_status'] ?? $body['status'] ?? ''));
            if (isset($body['lot_id']) && ((int)$body['lot_id'] !== (int)$order['lot_id'] ||
                $establishmentId !== (int)$user['establishment_id'])) Response::error('Lot invalide',422);
            $assignedTechId = isset($body['assigned_technician_id']) && $body['assigned_technician_id'] !== ''
                ? (int) $body['assigned_technician_id']
                : ($order['assigned_technician_id'] !== null ? (int) $order['assigned_technician_id'] : null);

            if ($assignedTechId !== null && !EstablishmentScope::hasActiveUser($pdo, $establishmentId, $assignedTechId)) {
                Response::error('Technician does not belong to this establishment', 422);
            }

            if ($assignedTechId && ($toStatus==='assigned' || $assignedTechId!==(int)$order['assigned_technician_id'])) {
                $checkTechnician($establishmentId,$assignedTechId);
            }
            try {
                $validationPayload = $body;
                $validationPayload['assigned_technician_id'] = $assignedTechId;
                WorkOrderLifecycle::validateTransition($order, $toStatus, $validationPayload);
            } catch (InvalidArgumentException $e) {
                Response::error($e->getMessage(), 422);
            }

            $afterPhotoPath = $order['after_photo_path'] ?? null;
            if (!empty($body['after_photo'])) {
                try {
                    $afterPhotoPath = storeWorkOrderBase64Image((string) $body['after_photo'], 'work-orders');
                } catch (InvalidArgumentException $e) {
                    Response::error($e->getMessage(), 422);
                }
            }

            $now = new DateTimeImmutable('now');
            $nowSql = $now->format('Y-m-d H:i:s');
            $durations = WorkOrderLifecycle::computeDurations($order, $toStatus, $now);

            $assignedAt = $order['assigned_at'] ?? null;
            if ($toStatus === 'assigned' || ($assignedTechId !== null && $assignedAt === null)) {
                $assignedAt = $nowSql;
            }
            $acceptedAt = $order['accepted_at'] ?? null;
            if ($toStatus === 'accepted' && $acceptedAt === null) {
                $acceptedAt = $nowSql;
            }
            $startedAt = $order['started_at'] ?? null;
            if ($toStatus === 'in_progress' && $startedAt === null) {
                $startedAt = $nowSql;
            }
            $resolvedAt = $toStatus === 'resolved' ? $nowSql : ($order['resolved_at'] ?? null);
            $closedAt = $toStatus === 'closed' ? $nowSql : ($order['closed_at'] ?? null);

            $waitingReason = $toStatus === 'waiting'
                ? trim((string) ($body['waiting_reason'] ?? ''))
                : ($order['waiting_reason'] ?? null);
            $cause = isset($body['cause']) && trim((string) $body['cause']) !== ''
                ? trim((string) $body['cause'])
                : ($order['cause'] ?? null);
            $actionDone = isset($body['action_done']) && trim((string) $body['action_done']) !== ''
                ? trim((string) $body['action_done'])
                : ($order['action_done'] ?? null);
            $partsUsed = isset($body['parts_used']) && trim((string) $body['parts_used']) !== ''
                ? trim((string) $body['parts_used'])
                : ($order['parts_used'] ?? null);
            $cancellationReason = $toStatus === 'cancelled'
                ? trim((string) ($body['cancellation_reason'] ?? ''))
                : ($order['cancellation_reason'] ?? null);

            $pdo->beginTransaction();
            $update = $pdo->prepare(
                'UPDATE work_orders SET
                    status=?, assigned_technician_id=?, assigned_at=?, accepted_at=?, started_at=?,
                    waiting_reason=?, waiting_started_at=?, waiting_seconds=?,
                    cause=?, action_done=?, parts_used=?, after_photo_path=?,
                    resolved_at=?, closed_at=?, cancellation_reason=?,
                    response_seconds=?, resolution_seconds=?
                 WHERE id=? AND status=?'
            );
            $update->execute([
                $toStatus, $assignedTechId, $assignedAt, $acceptedAt, $startedAt,
                $waitingReason, $durations['waiting_started_at'], $durations['waiting_seconds'],
                $cause, $actionDone, $partsUsed, $afterPhotoPath,
                $resolvedAt, $closedAt, $cancellationReason,
                $durations['response_seconds'], $durations['resolution_seconds'],
                $orderId, $order['status']
            ]);
            if (!$update->rowCount()) {
                $pdo->rollBack();
                Response::error('Statut déjà modifié. Actualisez la page.',409);
            }

            $comment = trim((string) ($body['comment'] ?? ''));
            if ($comment === '') {
                $comment = $waitingReason ?: ($cancellationReason ?: ("Statut changé vers $toStatus"));
            }
            $pdo->prepare('INSERT INTO work_order_events(work_order_id,user_id,from_status,to_status,comment) VALUES(?,?,?,?,?)')
                ->execute([$orderId, $user['id'], $order['status'], $toStatus, $comment]);

            $auditAction = match ($toStatus) {
                'assigned' => 'work_order.assigned',
                'closed' => 'work_order.closed',
                'cancelled' => 'work_order.cancelled',
                'resolved' => 'work_order.resolved',
                default => 'work_order.status_changed',
            };
            $pdo->prepare('INSERT INTO audit_logs(establishment_id,user_id,action,entity_type,entity_id,metadata,ip_address) VALUES(?,?,?,?,?,?,?)')
                ->execute([
                    $establishmentId,
                    $user['id'],
                    $auditAction,
                    'work_order',
                    (string) $orderId,
                    json_encode([
                        'number' => $order['number'],
                        'from' => $order['status'],
                        'to' => $toStatus,
                        'assigned_technician_id' => $assignedTechId,
                        'waiting_reason' => $toStatus === 'waiting' ? $waitingReason : null,
                        'cancellation_reason' => $toStatus === 'cancelled' ? $cancellationReason : null,
                    ], JSON_UNESCAPED_UNICODE),
                    $_SERVER['REMOTE_ADDR'] ?? null,
                ]);
            $pdo->commit();
            Response::json(['success'=>true,'data'=>['id'=>$orderId,'status'=>$toStatus,'durations'=>$durations]]);
        }

        $establishmentId = max(1, (int) ($body['establishment_id'] ?? $user['establishment_id']));
        if ($user['role'] !== 'super_admin' && $establishmentId !== (int)$user['establishment_id']) Response::error('Accès interdit',403);
        $title = trim((string) ($body['title'] ?? ''));
        $description = trim((string) ($body['description'] ?? ''));
        $guestPhone = trim((string) ($body['guest_phone'] ?? ''));
        $guestPhoto = trim((string) ($body['guest_photo'] ?? ''));
        $source = trim((string) ($body['source'] ?? ''));
        $priority = (string) ($body['priority'] ?? 'P3');
        $locationId = isset($body['location_id']) ? (int) $body['location_id'] : null;
        $equipmentId = isset($body['equipment_id']) && (int)$body['equipment_id'] > 0 ? (int) $body['equipment_id'] : null;
        $lotId = isset($body['lot_id']) && (int)$body['lot_id'] > 0 ? (int) $body['lot_id'] : null;
        if ($lotId) {
            $lotCheck=$pdo->prepare('SELECT 1 FROM technical_lots WHERE id=?');
            $lotCheck->execute([$lotId]);
            if (!$lotCheck->fetchColumn()) Response::error('Lot invalide',422);
        }
        if ($equipmentId) {
            $equipmentCheck=$pdo->prepare('SELECT lot_id FROM equipment WHERE establishment_id=? AND id=?');
            $equipmentCheck->execute([$establishmentId,$equipmentId]);
            $linked=$equipmentCheck->fetch();
            if (!$linked || ($lotId && (int)$linked['lot_id']!==$lotId)) Response::error('Équipement invalide',422);
            $lotId ??= $linked['lot_id'];
        }
        $location = trim((string) ($body['location'] ?? ''));
        $allowedLocations = ['Chambres','Réception','Salle de conférence','Pergola','Restaurant','Bar','Terrasse de piscine','Jardin intérieur','Jardin extérieur','Vestiaire homme','Vestiaire femme','Cantine','Bureau directeur','Bureau contrôleur','Bureau des chefs','Bureau économe','Zone ingénierie','Restaurant Thé Jardin','Pâtisserie','Café comptoir','Café extérieur','Jardin extérieur — Mia Thé Jardin'];
        if (!in_array($priority,['P1','P2','P3'],true) || mb_strlen($title)<3 || ($locationId === null && !in_array($location,$allowedLocations,true))) Response::error('Title, priority and location are required',422);

        if ($locationId !== null) {
            $locationCheck = $pdo->prepare('SELECT 1 FROM locations WHERE id=? AND establishment_id=?');
            $locationCheck->execute([$locationId, $establishmentId]);
            if (!$locationCheck->fetchColumn()) Response::error('Location does not belong to this establishment', 422);
        }

        if ($guestPhone !== '' && !preg_match('/^[0-9+() .-]{6,30}$/', $guestPhone)) Response::error('Invalid phone number',422);
        $photoPath = null;
        if ($guestPhoto !== '') {
            try {
                $photoPath = storeWorkOrderBase64Image($guestPhoto, 'guest-reports');
            } catch (InvalidArgumentException $e) {
                Response::error($e->getMessage(), 422);
            }
        }
        if ($source === 'guest_room') $description = "Origine : Demande client — Landing\n" . $description;

        if ($locationId === null) {
            $locationStmt = $pdo->prepare('SELECT id FROM locations WHERE establishment_id=? AND name=? LIMIT 1');
            $locationStmt->execute([$establishmentId,$location]);
            $locationId = $locationStmt->fetchColumn();
            if ($locationId === false) {
                $locationStmt = $pdo->prepare('INSERT INTO locations(establishment_id,name,location_type) VALUES(?,?,?)');
                $locationStmt->execute([$establishmentId,$location,$location === 'Chambres' ? 'room' : 'zone']);
                $locationId = (int) $locationStmt->lastInsertId();
            } else {
                $locationId = (int) $locationId;
            }
        }

        $assignedTechId = isset($body['assigned_technician_id']) && (int)$body['assigned_technician_id'] > 0
            ? (int) $body['assigned_technician_id']
            : null;
        if ($assignedTechId !== null && !EstablishmentScope::hasActiveUser($pdo, $establishmentId, $assignedTechId)) {
            Response::error('Technician does not belong to this establishment', 422);
        }
        if ($assignedTechId) $checkTechnician($establishmentId,$assignedTechId);
        if ($assignedTechId === null && !empty($body['auto_assign'])) {
            $assignedTechId = WorkOrderLifecycle::findOnDutyTechnician($pdo, $establishmentId);
        }

        $deadlines = WorkOrderLifecycle::slaDeadlines($priority);
        $recurrenceCount = WorkOrderLifecycle::countRecentRecurrences($pdo, $establishmentId, $equipmentId, $locationId);
        $initialStatus = $assignedTechId !== null ? 'assigned' : 'new';
        $assignedAt = $assignedTechId !== null ? date('Y-m-d H:i:s') : null;

        $pdo->beginTransaction();
        $year = date('Y');
        $stmt = $pdo->prepare('SELECT COUNT(*) FROM work_orders WHERE establishment_id=? AND number LIKE ?');
        $stmt->execute([$establishmentId, "MIA-$year-%"]);
        $number = 'MIA-' . $year . '-' . str_pad((string) ($stmt->fetchColumn()+1),6,'0',STR_PAD_LEFT);

        $stmt = $pdo->prepare(
            "INSERT INTO work_orders(establishment_id,number,requester_id,assigned_technician_id,assigned_at,location_id,equipment_id,lot_id,title,description,priority,response_due_at,resolution_due_at,recurrence_count,status)
             VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)"
        );
        $stmt->execute([
            $establishmentId,$number,$user['id'],$assignedTechId,$assignedAt,
            $locationId,$equipmentId,$lotId,$title,$description,$priority,
            $deadlines['response_due_at'],$deadlines['resolution_due_at'],$recurrenceCount,$initialStatus
        ]);
        $id = (int) $pdo->lastInsertId();
        if ($photoPath !== null) {
            $pdo->prepare('INSERT INTO work_order_guest_photos(work_order_id,photo_path) VALUES(?,?)')->execute([$id,$photoPath]);
        }
        $pdo->prepare('INSERT INTO work_order_events(work_order_id,user_id,to_status,comment) VALUES(?,?,?,?)')
            ->execute([$id,$user['id'],$initialStatus,$assignedTechId ? 'Demande créée et assignée' : 'Demande créée']);
        $pdo->prepare('INSERT INTO audit_logs(establishment_id,user_id,action,entity_type,entity_id,metadata,ip_address) VALUES(?,?,"work_order.created","work_order",?,?,?)')
            ->execute([$establishmentId,$user['id'],(string)$id,json_encode(['number'=>$number,'priority'=>$priority,'recurrence_count'=>$recurrenceCount],JSON_UNESCAPED_UNICODE),$_SERVER['REMOTE_ADDR'] ?? null]);

        if ($priority === 'P1') {
            $notificationTitle = $source === 'guest_room' ? 'Urgence client en chambre' : 'Intervention P1';
            $notificationMessage = $source === 'guest_room' ? 'Nouvelle demande urgente reçue depuis la landing page.' : 'Une intervention critique a été créée.';
            $pdo->prepare('INSERT INTO notifications(establishment_id,type,severity,title,message,work_order_id) VALUES(?,"p1_created","critical",?,?,?)')->execute([$establishmentId,$notificationTitle,$notificationMessage,$id]);
        }
        if ($recurrenceCount >= 2) {
            $pdo->prepare('INSERT INTO notifications(establishment_id,type,severity,title,message,work_order_id) VALUES(?,"recurring_fault","warning","Panne récurrente détectée",?,?)')
                ->execute([$establishmentId, "Cet équipement/emplacement a déjà eu $recurrenceCount interventions ces 30 derniers jours.", $id]);
        }
        $pdo->commit();
        Response::json(['success'=>true,'data'=>['id'=>$id,'number'=>$number,'status'=>$initialStatus,'sla'=>$deadlines,'recurrence_count'=>$recurrenceCount]],201);
    }

    Response::error('Method not allowed',405);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
    error_log('MIA work orders: ' . get_class($e) . ' [' . $e->getCode() . '] ' . $e->getMessage());
    $suffix = (isset($user) && ($user['role'] ?? '') === 'super_admin') ? ' (' . (new ReflectionClass($e))->getShortName() . ':' . $e->getCode() . ')' : '';
    Response::error('Unable to process request' . $suffix, 500);
}
