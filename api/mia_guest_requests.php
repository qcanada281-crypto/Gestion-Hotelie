<?php
declare(strict_types=1);
require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/app/Core/Response.php';
require_once dirname(__DIR__) . '/app/Core/Auth.php';
require_once dirname(__DIR__) . '/app/Core/Csrf.php';
require_once dirname(__DIR__) . '/app/Core/MiaAccess.php';
header('Access-Control-Allow-Headers: Content-Type');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit;

function saveGuestRequestPhoto(string $dataUrl): ?string {
    if ($dataUrl === '') return null;
    if (!preg_match('#^data:(image/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$#', $dataUrl, $match)) throw new InvalidArgumentException('Invalid image format');
    $data = base64_decode($match[2], true);
    if ($data === false || strlen($data) === 0 || strlen($data) > 5 * 1024 * 1024) throw new InvalidArgumentException('Image is too large (max 5 MB)');
    $imgInfo = @getimagesizefromstring($data);
    $realMime = is_array($imgInfo) ? ($imgInfo['mime'] ?? '') : '';
    $extensions = ['image/jpeg'=>'jpg','image/png'=>'png','image/webp'=>'webp'];
    if (!isset($extensions[$realMime])) throw new InvalidArgumentException('Invalid image content');
    $extension = $extensions[$realMime];
    $directory = dirname(__DIR__) . '/public/uploads/guest-requests';
    if (!is_dir($directory) && !mkdir($directory,0755,true) && !is_dir($directory)) throw new RuntimeException('Upload directory unavailable');
    $path = 'uploads/guest-requests/' . bin2hex(random_bytes(16)) . '.' . $extension;
    if (file_put_contents(dirname(__DIR__) . '/public/' . $path,$data) === false) throw new RuntimeException('Unable to save image');
    return $path;
}

function isGuestRequestRateLimited(PDO $pdo, string $ip): bool {
    if ($ip === '') return false;
    try {
        $stmt = $pdo->prepare("SELECT COUNT(*) FROM audit_logs WHERE action='guest_request.created' AND ip_address=? AND created_at>=NOW()-INTERVAL 15 MINUTE");
        $stmt->execute([$ip]);
        return (int)$stmt->fetchColumn() >= 10;
    } catch (Throwable) {
        return false;
    }
}

try {
    $pdo = database('mia_hotels');
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $user = MiaAccess::user($pdo);
        $establishmentId = (int)$user['establishment_id'];
        $stmt = $pdo->prepare('SELECT * FROM guest_emergency_requests WHERE establishment_id=? ORDER BY FIELD(status,"new","acknowledged","in_progress","resolved","cancelled"), created_at DESC LIMIT 100');
        $stmt->execute([$establishmentId]);
        $requests = $stmt->fetchAll();
        foreach ($requests as &$request) {
            if (!empty($request['photo_path'])) $request['photo_path'] = 'api/mia_media.php?type=guest&id=' . (int)$request['id'];
        }
        unset($request);
        Response::json(['success'=>true,'data'=>['requests'=>$requests]]);
    }
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') Response::error('Method not allowed',405);
    $body = json_decode(file_get_contents('php://input'),true) ?: [];
    if (($body['action'] ?? '') === 'update_status') {
        $user = MiaAccess::user($pdo);
        MiaAccess::requireCsrf();
        if (!MiaAccess::can($user, 'work_orders.manage')) Response::error('Accès interdit',403);
        $id = max(1,(int)($body['id'] ?? 0)); $status = (string)($body['status'] ?? '');
        if (!in_array($status,['acknowledged','in_progress','resolved','cancelled'],true)) Response::error('Invalid status',422);
        $timestamps = $status === 'acknowledged' ? ',acknowledged_at=NOW()' : ($status === 'resolved' ? ',resolved_at=NOW()' : '');
        $pdo->beginTransaction();
        $stmt = $pdo->prepare("UPDATE guest_emergency_requests SET status=?$timestamps WHERE id=? AND establishment_id=?");
        $stmt->execute([$status,$id,(int)$user['establishment_id']]);
        if ($stmt->rowCount() < 1) { $pdo->rollBack(); Response::error('Request not found',404); }
        $pdo->prepare('INSERT INTO audit_logs(establishment_id,user_id,action,entity_type,entity_id,metadata,ip_address) VALUES(?,?,"guest_request.status_changed","guest_emergency_request",?,?,?)')
            ->execute([(int)$user['establishment_id'],(int)$user['id'],(string)$id,json_encode(['status'=>$status],JSON_UNESCAPED_UNICODE),$_SERVER['REMOTE_ADDR'] ?? null]);
        $pdo->commit();
        Response::json(['success'=>true]);
    }
    $clientIp = (string)($_SERVER['REMOTE_ADDR'] ?? '');
    if (isGuestRequestRateLimited($pdo, $clientIp)) {
        Response::error('Trop de demandes. Réessayez dans quelques minutes.', 429);
    }
    $establishmentId = max(1,(int)($body['establishment_id'] ?? 1));
    $hotelCheck = $pdo->prepare('SELECT id FROM establishments WHERE id=? AND status="active"');
    $hotelCheck->execute([$establishmentId]);
    if (!$hotelCheck->fetch()) Response::error('Invalid establishment',422);
    $room = trim((string)($body['room_number'] ?? '')); $type = trim((string)($body['incident_type'] ?? ''));
    $description = trim((string)($body['description'] ?? '')); $phone = trim((string)($body['requester_phone'] ?? ''));
    if ($room === '' || mb_strlen($room) > 40 || $type === '' || mb_strlen($type) > 120
        || $description === '' || mb_strlen($description) > 2000
        || !preg_match('/^[0-9+() .-]{6,30}$/',$phone)) {
        Response::error('Required request details are missing or invalid',422);
    }
    $photo = saveGuestRequestPhoto((string)($body['photo'] ?? ''));
    $pdo->beginTransaction();
    $stmt = $pdo->prepare('INSERT INTO guest_emergency_requests(establishment_id,room_number,incident_type,description,requester_phone,photo_path) VALUES(?,?,?,?,?,?)');
    $stmt->execute([$establishmentId,$room,$type,$description,$phone,$photo]); $id=(int)$pdo->lastInsertId();
    $pdo->prepare('INSERT INTO notifications(establishment_id,type,severity,title,message) VALUES(?,"guest_emergency","critical","Urgence client en chambre",?)')->execute([$establishmentId,"Chambre $room — $type — demande #$id"]);
    $pdo->prepare('INSERT INTO audit_logs(establishment_id,user_id,action,entity_type,entity_id,metadata,ip_address) VALUES(?,NULL,"guest_request.created","guest_emergency_request",?,?,?)')->execute([$establishmentId,(string)$id,json_encode(['room'=>$room,'phone'=>$phone,'type'=>$type],JSON_UNESCAPED_UNICODE),$clientIp]);
    $pdo->commit(); Response::json(['success'=>true,'data'=>['id'=>$id,'reference'=>'URG-'.str_pad((string)$id,6,'0',STR_PAD_LEFT)]],201);
} catch (InvalidArgumentException $e) {
    if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
    Response::error($e->getMessage(), 422);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
    Response::error('Unable to process guest request', 500);
}
