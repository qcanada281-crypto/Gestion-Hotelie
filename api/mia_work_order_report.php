<?php
declare(strict_types=1);
require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/app/Core/Response.php';
require_once dirname(__DIR__) . '/app/Core/Auth.php';
require_once dirname(__DIR__) . '/app/Core/Csrf.php';
require_once dirname(__DIR__) . '/app/Core/MiaAccess.php';

function storeReportImage(string $field): ?string {
    if (empty($_FILES[$field]) || $_FILES[$field]['error'] === UPLOAD_ERR_NO_FILE) return null;
    $file = $_FILES[$field];
    if ($file['error'] !== UPLOAD_ERR_OK || $file['size'] > 5 * 1024 * 1024) throw new RuntimeException('Invalid image upload');
    $mime = (new finfo(FILEINFO_MIME_TYPE))->file($file['tmp_name']);
    $extensions = ['image/jpeg'=>'jpg','image/png'=>'png','image/webp'=>'webp'];
    if (!isset($extensions[$mime])) throw new RuntimeException('Only JPG, PNG or WEBP images are accepted');
    $directory = dirname(__DIR__) . '/public/uploads/work-orders';
    if (!is_dir($directory) && !mkdir($directory, 0755, true) && !is_dir($directory)) throw new RuntimeException('Unable to create upload directory');
    $name = bin2hex(random_bytes(16)) . '.' . $extensions[$mime];
    if (!move_uploaded_file($file['tmp_name'], $directory . '/' . $name)) throw new RuntimeException('Unable to save image');
    return 'uploads/work-orders/' . $name;
}

try {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') Response::error('Method not allowed', 405);
    $pdo = database('mia_hotels');
    $user = MiaAccess::user($pdo);
    MiaAccess::requireCsrf();
    $workOrderId = max(1, (int)($_POST['work_order_id'] ?? 0));
    $access = $pdo->prepare('SELECT establishment_id FROM work_orders WHERE id=?');
    $access->execute([$workOrderId]);
    $orderHotel = $access->fetchColumn();
    if (!$orderHotel || ($user['role'] !== 'super_admin' && (int)$orderHotel !== (int)$user['establishment_id'])) Response::error('Accès interdit',403);
    $reporter = trim((string)($_POST['reporter_name'] ?? ''));
    $location = trim((string)($_POST['exact_location'] ?? ''));
    $equipment = trim((string)($_POST['equipment_used'] ?? ''));
    $note = trim((string)($_POST['report_note'] ?? ''));
    if (!$workOrderId || $reporter === '' || $location === '') Response::error('Reporter and exact location are required', 422);
    $before = storeReportImage('before_photo');
    $after = storeReportImage('after_photo');
    if (!$before || !$after) Response::error('Before and after photos are required', 422);
    $pdo->beginTransaction();
    $stmt = $pdo->prepare('INSERT INTO work_order_reports(work_order_id,reporter_name,exact_location,equipment_used,report_note,before_image_path,after_image_path) VALUES(?,?,?,?,?,?,?)');
    $stmt->execute([$workOrderId,$reporter,$location,$equipment ?: null,$note ?: null,$before,$after]);
    $reportId = (int)$pdo->lastInsertId();
    $audit = $pdo->prepare('SELECT establishment_id FROM work_orders WHERE id=?'); $audit->execute([$workOrderId]); $establishmentId = (int)$audit->fetchColumn();
    $pdo->prepare('INSERT INTO audit_logs(establishment_id,user_id,action,entity_type,entity_id,metadata,ip_address) VALUES(?,?,"work_order.report_submitted","work_order",?, ?,?)')->execute([$establishmentId,$user['id'],(string)$workOrderId,json_encode(['reporter'=>$reporter,'location'=>$location,'equipment_used'=>$equipment,'submitted_at'=>date('c')],JSON_UNESCAPED_UNICODE),$_SERVER['REMOTE_ADDR'] ?? null]);
    $pdo->prepare('INSERT INTO notifications(establishment_id,type,severity,title,message,work_order_id) VALUES(?,"report_submitted","info","Nouveau relevé d’intervention",?,?)')->execute([$establishmentId,"Relevé envoyé par $reporter le " . date('d/m/Y H:i:s'),$workOrderId]);
    $pdo->commit();
    Response::json(['success'=>true,'data'=>['submitted_at'=>date(DATE_ATOM),'before_image'=>'api/mia_media.php?type=report_before&id='.$reportId,'after_image'=>'api/mia_media.php?type=report_after&id='.$reportId]],201);
} catch (Throwable $e) { if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack(); Response::error('Unable to submit report',500); }
