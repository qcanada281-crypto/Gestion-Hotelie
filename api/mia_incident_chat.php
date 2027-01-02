<?php
declare(strict_types=1);
require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/app/Core/Response.php';
require_once dirname(__DIR__) . '/app/Core/Auth.php';
require_once dirname(__DIR__) . '/app/Core/Csrf.php';
require_once dirname(__DIR__) . '/app/Core/MiaAccess.php';
require_once dirname(__DIR__) . '/app/Core/IncidentAcknowledgement.php';
require_once dirname(__DIR__) . '/app/Core/ChatAttachment.php';
require_once dirname(__DIR__) . '/app/Core/IncidentWorkflow.php';

require_once dirname(__DIR__) . '/app/Core/UnreadMessages.php';

try {
    $pdo = database('mia_hotels');
    $user = MiaAccess::user($pdo);
    $eid = (int)$user['establishment_id'];
    $uid = (int)$user['id'];
    $manager = MiaAccess::can($user, 'work_orders.manage');
    if (!$manager && !MiaAccess::can($user, 'work_orders.execute')) Response::error('Accès interdit', 403);
    // This is an additional consistency check, not an authentication mechanism.
    // Tabs in one browser profile share the same PHP session cookie.
    $expectedUser = $_SERVER['HTTP_X_MIA_EXPECTED_USER'] ?? null;
    if ($expectedUser !== null && (!ctype_digit($expectedUser) || (int)$expectedUser !== $uid)) {
        Response::json(['success'=>false,'code'=>'session_changed','error'=>'La session a changé. Rechargez la page.'], 409);
    }

    if ($_SERVER['REQUEST_METHOD'] === 'GET' && ($_GET['summary'] ?? '') === '1') {
        Response::json(['success'=>true,'data'=>unreadMessageSummary($pdo,$uid,$eid,$manager)+['user_id'=>$uid]]);
    }

    if ($_SERVER['REQUEST_METHOD'] === 'GET' && !isset($_GET['id'])) {
        $query = $pdo->prepare('SELECT c.id,c.guest_request_id,c.assigned_user_id,c.assigned_by,c.assigned_at,c.acknowledged_at,g.room_number,g.incident_type,g.description,g.status AS request_status,u.name AS technician_name,
            a.name AS assigned_by_name,a.admin_profile AS assigned_by_admin_profile,
            (SELECT LEFT(m.body, 200) FROM incident_messages m WHERE m.conversation_id=c.id ORDER BY m.id DESC LIMIT 1) AS last_message,
            (SELECT attachment.original_name FROM incident_messages m LEFT JOIN incident_message_attachments attachment ON attachment.message_id=m.id WHERE m.conversation_id=c.id ORDER BY m.id DESC LIMIT 1) AS last_attachment_name,
            (SELECT m.created_at FROM incident_messages m WHERE m.conversation_id=c.id ORDER BY m.id DESC LIMIT 1) AS last_message_at,
            (SELECT COUNT(*) FROM incident_messages m WHERE m.conversation_id=c.id AND m.sender_user_id<>? AND m.id>COALESCE(read_state.last_read_message_id,0)) AS unread_count
            FROM incident_conversations c JOIN guest_emergency_requests g ON g.id=c.guest_request_id AND g.establishment_id=c.establishment_id
            JOIN users u ON u.id=c.assigned_user_id
            LEFT JOIN users a ON a.id=c.assigned_by
            LEFT JOIN incident_message_reads read_state ON read_state.conversation_id=c.id AND read_state.user_id=?
            WHERE c.establishment_id=? AND (?=1 OR c.assigned_user_id=?) ORDER BY (unread_count>0) DESC,COALESCE(last_message_at,c.assigned_at) DESC,c.id DESC LIMIT 100');
        $query->execute([$uid,$uid,$eid,(int)$manager,$uid]);
        $unread=unreadMessageSummary($pdo,$uid,$eid,$manager);
        Response::json(['success'=>true,'data'=>['conversations'=>$query->fetchAll(),'total_unread'=>$unread['unread_count'],'user_id'=>$uid]]);
    }

    if ($_SERVER['REQUEST_METHOD'] === 'POST') MiaAccess::requireCsrf();
    $multipart = str_starts_with(strtolower((string)($_SERVER['CONTENT_TYPE'] ?? '')), 'multipart/form-data');
    if ($_SERVER['REQUEST_METHOD'] === 'POST' && $multipart && (int)($_SERVER['CONTENT_LENGTH'] ?? 0) > ChatAttachment::MAX_BYTES + 65536) {
        Response::json(['success'=>false,'code'=>'attachment_too_large','error'=>'Fichier supérieur à 5 Mo.'],413);
    }
    $body = $_SERVER['REQUEST_METHOD'] === 'POST' ? ($multipart ? $_POST : (json_decode(file_get_contents('php://input'),true) ?: [])) : [];
    $id = (int)($_GET['id'] ?? $body['id'] ?? 0);
    $query = $pdo->prepare('SELECT c.id,c.guest_request_id,c.assigned_user_id,c.assigned_by,c.assigned_at,c.acknowledged_at,g.room_number,g.incident_type,g.description,g.status AS request_status,u.name AS technician_name,a.name AS assigned_by_name,a.admin_profile AS assigned_by_admin_profile FROM incident_conversations c JOIN guest_emergency_requests g ON g.id=c.guest_request_id AND g.establishment_id=c.establishment_id JOIN users u ON u.id=c.assigned_user_id LEFT JOIN users a ON a.id=c.assigned_by WHERE c.id=? AND c.establishment_id=? AND (?=1 OR c.assigned_user_id=?)');
    $query->execute([$id,$eid,(int)$manager,$uid]);
    $conversation = $query->fetch();
    if (!$conversation) Response::error('Conversation introuvable',404);
    if ($_SERVER['REQUEST_METHOD'] === 'GET' && ($_GET['action'] ?? '') === 'parts') {
        try {
            Response::json(['success'=>true,'data'=>['parts'=>IncidentWorkflow::availableParts($pdo,$eid)]]);
        } catch (PDOException) {
            Response::json(['success'=>true,'data'=>['parts'=>[]]]);
        }
    }
    if ($_SERVER['REQUEST_METHOD'] === 'GET' && ($_GET['action'] ?? '') === 'profile') {
        if ($user['role'] !== 'super_admin') Response::error('Accès interdit',403);
        $profile = $pdo->prepare('SELECT u.id,u.name,u.email,u.phone,u.city,u.specialty,u.status,
                u.profile_photo_path IS NOT NULL AS has_photo,e.name AS establishment_name
            FROM incident_conversations c JOIN users u ON u.id=c.assigned_user_id
            JOIN establishments e ON e.id=c.establishment_id
            WHERE c.id=? AND c.establishment_id=?');
        $profile->execute([$id,$eid]);
        $employee = $profile->fetch();
        if (!$employee) Response::error('Profil introuvable',404);
        Response::json(['success'=>true,'data'=>['profile'=>$employee,'user_id'=>$uid,'conversation_id'=>$id]]);
    }
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $before=filter_var($_GET['before_id'] ?? 0,FILTER_VALIDATE_INT);
        if ($before===false || $before<0) Response::error('Curseur invalide',422);
        $messages = $pdo->prepare('SELECT m.id,m.sender_user_id,m.body,m.created_at,u.name AS sender_name,u.admin_profile AS sender_admin_profile,
            attachment.id AS attachment_id,attachment.original_name AS attachment_name,attachment.mime_type AS attachment_mime,attachment.byte_size AS attachment_size,attachment.kind AS attachment_kind,
            CASE WHEN m.sender_user_id=c.assigned_user_id THEN "technician" ELSE "management" END AS sender_kind
            FROM incident_messages m JOIN incident_conversations c ON c.id=m.conversation_id
            LEFT JOIN users u ON u.id=m.sender_user_id LEFT JOIN incident_message_attachments attachment ON attachment.message_id=m.id WHERE m.conversation_id=? AND (?=0 OR m.id<?) ORDER BY m.id DESC LIMIT 501');
        $messages->execute([$id,$before,$before]);
        $items=$messages->fetchAll();
        $hasMore=count($items)>500;
        if ($hasMore) array_pop($items);
        $read=$pdo->prepare('SELECT last_read_message_id FROM incident_message_reads WHERE conversation_id=? AND user_id=?');
        $read->execute([$id,$uid]);
        Response::json(['success'=>true,'data'=>['conversation'=>$conversation,'messages'=>array_reverse($items),'has_more'=>$hasMore,'read_cursor'=>(int)$read->fetchColumn(),'user_id'=>$uid]]);
    }
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') Response::error('Méthode non autorisée',405);
    $action = (string)($body['action'] ?? '');
    if ($action === 'mark_read') {
        $lastId=filter_var($body['last_message_id'] ?? null,FILTER_VALIDATE_INT);
        if ($lastId===false || $lastId<1) Response::error('Message invalide',422);
        $message=$pdo->prepare('SELECT id FROM incident_messages WHERE id=? AND conversation_id=?');
        $message->execute([$lastId,$id]);
        if (!$message->fetch()) Response::error('Message introuvable',404);
        $save=$pdo->prepare('INSERT INTO incident_message_reads(conversation_id,user_id,last_read_message_id) VALUES(?,?,?)
            ON DUPLICATE KEY UPDATE last_read_message_id=GREATEST(last_read_message_id,VALUES(last_read_message_id))');
        $save->execute([$id,$uid,$lastId]);
        Response::json(['success'=>true,'data'=>['last_message_id'=>$lastId]]);
    }
    if ($action === 'message') {
        $text = trim((string)($body['message'] ?? ''));
        if ($text === '' || mb_strlen($text)>4000) Response::error('Message invalide',422);
        $pdo->prepare('INSERT INTO incident_messages(conversation_id,sender_user_id,body) VALUES(?,?,?)')->execute([$id,$uid,$text]);
        Response::json(['success'=>true,'data'=>['id'=>(int)$pdo->lastInsertId()]],201);
    }
    if ($action === 'attachment') {
        if (!$multipart) Response::error('Téléversement requis',422);
        if (isset($body['message']) && !is_string($body['message'])) Response::error('Message invalide',422);
        $caption = trim((string)($body['message'] ?? ''));
        if (mb_strlen($caption)>4000) Response::error('Message invalide',422);
        $file = $_FILES['file'] ?? null;
        if (!is_array($file) || !isset($file['error'],$file['tmp_name'],$file['name']) || !is_int($file['error']) || !is_string($file['tmp_name']) || !is_string($file['name'])) Response::error('Fichier requis',422);
        if (in_array($file['error'], [UPLOAD_ERR_INI_SIZE,UPLOAD_ERR_FORM_SIZE], true)) Response::json(['success'=>false,'code'=>'attachment_too_large','error'=>'Fichier supérieur à 5 Mo.'],413);
        if ($file['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($file['tmp_name'])) Response::error('Téléversement invalide',422);
        if (filesize($file['tmp_name']) > ChatAttachment::MAX_BYTES) Response::json(['success'=>false,'code'=>'attachment_too_large','error'=>'Fichier supérieur à 5 Mo.'],413);
        try { $metadata = ChatAttachment::inspect($file['tmp_name'], $file['name']); }
        catch (InvalidArgumentException $error) { Response::json(['success'=>false,'code'=>'attachment_invalid','error'=>$error->getMessage()],422); }
        $stored = ChatAttachment::storeUpload($file['tmp_name']);
        try {
            $pdo->beginTransaction();
            $pdo->prepare('INSERT INTO incident_messages(conversation_id,sender_user_id,body) VALUES(?,?,?)')->execute([$id,$uid,$caption]);
            $messageId=(int)$pdo->lastInsertId();
            $pdo->prepare('INSERT INTO incident_message_attachments(message_id,stored_name,original_name,mime_type,byte_size,kind) VALUES(?,?,?,?,?,?)')->execute([$messageId,$stored['stored_name'],$metadata['original_name'],$metadata['mime_type'],$metadata['byte_size'],$metadata['kind']]);
            $pdo->commit();
        } catch (Throwable $error) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            if (is_file($stored['path']) && !unlink($stored['path'])) error_log('Unable to remove failed chat upload.');
            throw $error;
        }
        Response::json(['success'=>true,'data'=>['id'=>$messageId]],201);
    }
    if ($action === 'acknowledge') {
        if ((int)$conversation['assigned_user_id'] !== $uid) Response::error('Réservé au technicien affecté',403);
        $confirmedAt = IncidentAcknowledgement::confirm($pdo, $id, $eid, $uid, $_SERVER['REMOTE_ADDR'] ?? null);
        if ($confirmedAt === null) Response::error('Conversation introuvable',404);
        Response::json(['success'=>true, 'data'=>['acknowledged_at'=>$confirmedAt]]);
    }
    if ($action === 'update_progress') {
        if ((int)$conversation['assigned_user_id'] !== $uid && !$manager) Response::error('Réservé au technicien affecté ou au responsable',403);
        try {
            $result = IncidentWorkflow::updateProgress($pdo, $conversation, $user, (string)($body['status'] ?? ''), $body);
            Response::json(['success'=>true,'data'=>$result]);
        } catch (InvalidArgumentException $error) {
            Response::error($error->getMessage(), 422);
        }
    }
    Response::error('Action invalide',422);
} catch (Throwable $e) {
    error_log('Incident chat: ' . get_class($e) . ' [' . $e->getCode() . '] ' . $e->getMessage());
    $suffix = (isset($user) && ($user['role'] ?? '') === 'super_admin') ? ' (' . (new ReflectionClass($e))->getShortName() . ':' . $e->getCode() . ')' : '';
    Response::error('Messagerie indisponible' . $suffix, 503);
}
