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
    if (!preg_match('#^data:(image/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$#', $dataUrl, $match)) throw new RuntimeException('Invalid image');
    $data = base64_decode($match[2], true);
    if ($data === false || strlen($data) > 5 * 1024 * 1024) throw new RuntimeException('Image is too large');
    $extension = ['image/jpeg'=>'jpg','image/png'=>'png','image/webp'=>'webp'][$match[1]];
    $directory = dirname(__DIR__) . '/public/uploads/guest-requests';
    if (!is_dir($directory) && !mkdir($directory,0755,true) && !is_dir($directory)) throw new RuntimeException('Upload directory unavailable');
    $path = 'uploads/guest-requests/' . bin2hex(random_bytes(16)) . '.' . $extension;
    if (file_put_contents(dirname(__DIR__) . '/public/' . $path,$data) === false) throw new RuntimeException('Unable to save image');
    return $path;
}

try {
    $pdo = database('mia_hotels');
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $user = MiaAccess::user($pdo);
        $establishmentId = max(1,(int)($_GET['establishment_id'] ?? $user['establishment_id']));
        if ($user['role'] !== 'super_admin' && $establishmentId !== (int)$user['establishment_id']) Response::error('Accès interdit',403);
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
        $id = max(1,(int)($body['id'] ?? 0)); $status = (string)($body['status'] ?? '');
        if (!in_array($status,['acknowledged','in_progress','resolved','cancelled'],true)) Response::error('Invalid status',422);
        $timestamps = $status === 'acknowledged' ? ',acknowledged_at=NOW()' : ($status === 'resolved' ? ',resolved_at=NOW()' : '');
        $stmt = $pdo->prepare("UPDATE guest_emergency_requests SET status=?$timestamps WHERE id=? AND (?='super_admin' OR establishment_id=?)"); $stmt->execute([$status,$id,$user['role'],$user['establishment_id']]);
        Response::json(['success'=>true]);
    }
    $establishmentId = max(1,(int)($body['establishment_id'] ?? 1));
    $room = trim((string)($body['room_number'] ?? '')); $type = trim((string)($body['incident_type'] ?? ''));
    $description = trim((string)($body['description'] ?? '')); $phone = trim((string)($body['requester_phone'] ?? ''));
    if ($room === '' || $type === '' || $description === '' || !preg_match('/^[0-9+() .-]{6,30}$/',$phone)) Response::error('Required request details are missing',422);
    $photo = saveGuestRequestPhoto((string)($body['photo'] ?? ''));
    $pdo->beginTransaction();
    $stmt = $pdo->prepare('INSERT INTO guest_emergency_requests(establishment_id,room_number,incident_type,description,requester_phone,photo_path) VALUES(?,?,?,?,?,?)');
    $stmt->execute([$establishmentId,$room,$type,$description,$phone,$photo]); $id=(int)$pdo->lastInsertId();
    $pdo->prepare('INSERT INTO notifications(establishment_id,type,severity,title,message) VALUES(?,"guest_emergency","critical","Urgence client en chambre",?)')->execute([$establishmentId,"Chambre $room — $type — demande #$id"]);
    $pdo->prepare('INSERT INTO audit_logs(establishment_id,user_id,action,entity_type,entity_id,metadata,ip_address) VALUES(?,NULL,"guest_request.created","guest_emergency_request",?,?,?)')->execute([$establishmentId,(string)$id,json_encode(['room'=>$room,'phone'=>$phone,'type'=>$type],JSON_UNESCAPED_UNICODE),$_SERVER['REMOTE_ADDR'] ?? null]);
    $pdo->commit(); Response::json(['success'=>true,'data'=>['id'=>$id,'reference'=>'URG-'.str_pad((string)$id,6,'0',STR_PAD_LEFT)]],201);
} catch (Throwable $e) { if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack(); Response::error('Unable to process guest request',500); }
