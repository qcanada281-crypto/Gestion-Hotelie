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

try {
    $pdo = database('mia_hotels');
    $user = MiaAccess::user($pdo);
    if ($_SERVER['REQUEST_METHOD'] === 'POST') MiaAccess::requireCsrf();

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $establishmentId = max(1, (int) ($_GET['establishment_id'] ?? $user['establishment_id']));
        if ($user['role'] !== 'super_admin' && $establishmentId !== (int)$user['establishment_id']) Response::error('Accès interdit',403);
        $status = trim((string) ($_GET['status'] ?? ''));
        $priority = trim((string) ($_GET['priority'] ?? ''));

        $where = ['wo.establishment_id = :establishment_id'];
        $params = ['establishment_id' => $establishmentId];
        if ($status !== '' && $status !== 'all') { $where[] = 'wo.status = :status'; $params['status'] = $status; }
        if ($priority !== '' && $priority !== 'all') { $where[] = 'wo.priority = :priority'; $params['priority'] = $priority; }

        $sql = 'SELECT wo.*, l.name AS location_name, e.name AS equipment_name, tl.code AS lot_code, gp.work_order_id AS guest_photo_order_id
                FROM work_orders wo
                LEFT JOIN locations l ON l.id=wo.location_id AND l.establishment_id=wo.establishment_id
                LEFT JOIN equipment e ON e.id=wo.equipment_id AND e.establishment_id=wo.establishment_id
                LEFT JOIN technical_lots tl ON tl.id=wo.lot_id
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
        }
        unset($order);
        Response::json(['success'=>true,'data'=>['work_orders'=>$orders,'summary'=>$summaryStmt->fetch()]]);
    }

    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $body = json_decode(file_get_contents('php://input'), true) ?: $_POST;
        $establishmentId = max(1, (int) ($body['establishment_id'] ?? $user['establishment_id']));
        if ($user['role'] !== 'super_admin' && $establishmentId !== (int)$user['establishment_id']) Response::error('Accès interdit',403);
        $title = trim((string) ($body['title'] ?? ''));
        $description = trim((string) ($body['description'] ?? ''));
        $guestPhone = trim((string) ($body['guest_phone'] ?? ''));
        $guestPhoto = trim((string) ($body['guest_photo'] ?? ''));
        $source = trim((string) ($body['source'] ?? ''));
        $priority = (string) ($body['priority'] ?? 'P3');
        $locationId = isset($body['location_id']) ? (int) $body['location_id'] : null;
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
            if (!preg_match('#^data:(image/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$#', $guestPhoto, $match)) Response::error('Invalid image format',422);
            $binary = base64_decode($match[2], true);
            if ($binary === false || strlen($binary) > 5 * 1024 * 1024) Response::error('Image is too large',422);
            $imageInfo = @getimagesizefromstring($binary);
            if (!is_array($imageInfo) || ($imageInfo['mime'] ?? '') !== $match[1]) Response::error('Invalid image content',422);
            $extension = ['image/jpeg'=>'jpg','image/png'=>'png','image/webp'=>'webp'][$match[1]];
            $directory = dirname(__DIR__) . '/public/uploads/guest-reports';
            if (!is_dir($directory) && !mkdir($directory,0755,true) && !is_dir($directory)) Response::error('Unable to store image',500);
            $photoPath = 'uploads/guest-reports/' . bin2hex(random_bytes(16)) . '.' . $extension;
            if (file_put_contents(dirname(__DIR__) . '/public/' . $photoPath,$binary) === false) Response::error('Unable to store image',500);
        }
        if ($source === 'guest_room') $description = "Origine : Demande client — Landing\n" . $description;

        if ($locationId === null) {
            $locationStmt = $pdo->prepare('SELECT id FROM locations WHERE establishment_id=? AND name=? LIMIT 1');
            $locationStmt->execute([$establishmentId,$location]);
            $locationId = $locationStmt->fetchColumn();
            if ($locationId === false) {
                $locationStmt = $pdo->prepare('INSERT INTO locations(establishment_id,name,location_type) VALUES(?,?,?)');
                $locationStmt->execute([$establishmentId,$location,$location === 'Chambres' ? 'room' : 'zone']);
                $locationId = (int) $pdo->lastInsertId();
            } else {
                $locationId = (int) $locationId;
            }
        }

        $pdo->beginTransaction();
        $year = date('Y');
        $stmt = $pdo->prepare('SELECT COUNT(*) FROM work_orders WHERE establishment_id=? AND number LIKE ?');
        $stmt->execute([$establishmentId, "MIA-$year-%"]);
        $number = 'MIA-' . $year . '-' . str_pad((string) ($stmt->fetchColumn()+1),6,'0',STR_PAD_LEFT);

        $stmt = $pdo->prepare("INSERT INTO work_orders(establishment_id,number,title,description,location_id,priority,status) VALUES(?,?,?,?,?,?, 'new')");
        $stmt->execute([$establishmentId,$number,$title,$description,$locationId,$priority]);
        $id = (int) $pdo->lastInsertId();
        if ($photoPath !== null) {
            $pdo->prepare('INSERT INTO work_order_guest_photos(work_order_id,photo_path) VALUES(?,?)')->execute([$id,$photoPath]);
        }
        $pdo->prepare('INSERT INTO work_order_events(work_order_id,user_id,to_status,comment) VALUES(?,?,"new","Demande créée")')->execute([$id,$user['id']]);
        $pdo->prepare('INSERT INTO audit_logs(establishment_id,user_id,action,entity_type,entity_id,metadata,ip_address) VALUES(?,?,"work_order.created","work_order",?,? ,?)')->execute([$establishmentId,$user['id'],(string)$id,json_encode(['number'=>$number,'priority'=>$priority],JSON_UNESCAPED_UNICODE),$_SERVER['REMOTE_ADDR'] ?? null]);

        if ($priority === 'P1') {
            $notificationTitle = $source === 'guest_room' ? 'Urgence client en chambre' : 'Intervention P1';
            $notificationMessage = $source === 'guest_room' ? 'Nouvelle demande urgente reçue depuis la landing page.' : 'Une intervention critique a été créée.';
            $pdo->prepare('INSERT INTO notifications(establishment_id,type,severity,title,message,work_order_id) VALUES(?,"p1_created","critical",?,?,?)')->execute([$establishmentId,$notificationTitle,$notificationMessage,$id]);
        }
        $pdo->commit();
        Response::json(['success'=>true,'data'=>['id'=>$id,'number'=>$number]],201);
    }

    Response::error('Method not allowed',405);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
    Response::error('Unable to process request',500);
}

