<?php
declare(strict_types=1);
require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/app/Core/Response.php';
require_once dirname(__DIR__) . '/app/Core/Auth.php';
require_once dirname(__DIR__) . '/app/Core/Csrf.php';
require_once dirname(__DIR__) . '/app/Core/MiaAccess.php';
require_once dirname(__DIR__) . '/app/Core/EmployeePassword.php';

try {
    $pdo = database('mia_hotels');
    $admin = MiaAccess::superAdmin($pdo);
    $adminEstablishmentId = (int)$admin['establishment_id'];

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $establishmentId = $adminEstablishmentId;
        $allEstablishments = ($_GET['scope'] ?? '') === 'all' && ($admin['admin_profile'] ?? null) === 'principal';
        $sql = 'SELECT u.id,u.name,u.email,u.phone,u.whatsapp,u.city,u.specialty,u.language,u.status,u.created_at,
                       EXISTS (SELECT 1 FROM users WHERE users.id=u.id AND ' . EmployeePassword::ELIGIBLE . ') AS can_reset_password,
                       u.profile_photo_path IS NOT NULL AS has_photo,
                       r.code AS role_code,r.name AS role_name,eu.establishment_id,e.name AS establishment_name,
                       CASE WHEN EXISTS (SELECT 1 FROM employee_registration_requests req WHERE req.created_user_id=u.id AND req.status="approved")
                            THEN "self_registered" ELSE "admin" END AS registration_source
                FROM users u
                JOIN establishment_users eu ON eu.user_id=u.id
                JOIN roles r ON r.id=eu.role_id
                JOIN establishments e ON e.id=eu.establishment_id
                WHERE eu.active=1' . ($allEstablishments ? '' : ' AND eu.establishment_id=?') . '
                ORDER BY u.name,e.name';
        $params = [$admin['id'], EmployeePassword::allowed($admin) ? $admin['establishment_id'] : 0];
        if (!$allEstablishments) $params[] = $establishmentId;
        $stmt = $pdo->prepare($sql); $stmt->execute($params);
        $users = $stmt->fetchAll();
        Response::json(['success'=>true,'data'=>$users]);
    }

    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        MiaAccess::requireCsrf();
        $body = json_decode(file_get_contents('php://input'), true) ?: $_POST;
        $establishmentId = $adminEstablishmentId;

        if (($body['action'] ?? '') === 'reset_password') {
            $id = filter_var($body['id'] ?? null, FILTER_VALIDATE_INT);
            $password = $body['password'] ?? null;
            if (!$id || !is_string($password)) Response::error('Données invalides.', 422);
            try {
                $changed = EmployeePassword::reset($pdo, $admin, $id, $password);
            } catch (InvalidArgumentException $error) {
                Response::error($error->getMessage(), 422);
            }
            if (!$changed) Response::error('Modification non autorisée.', 403);
            Response::json(['success'=>true]);
        }

        if (($body['action'] ?? '') === 'status') {
            $id = (int)($body['id'] ?? 0);
            $status = (string)($body['status'] ?? '');
            if (!in_array($status,['active','inactive','locked'],true)) Response::error('Statut invalide',422);
            if (!$id) Response::error('Employé requis',422);
            if ($id === (int)$admin['id'] && $status !== 'active') Response::error('Vous ne pouvez pas suspendre votre propre compte.',422);
            $pdo->beginTransaction();
            $targetStmt = $pdo->prepare('SELECT u.status FROM users u JOIN establishment_users eu ON eu.user_id=u.id WHERE u.id=? AND eu.establishment_id=? AND eu.active=1 FOR UPDATE');
            $targetStmt->execute([$id,$establishmentId]);
            $targetRow = $targetStmt->fetch();
            if (!$targetRow) { $pdo->rollBack(); Response::error('Employé introuvable dans cet établissement',404); }
            $otherHotelStmt = $pdo->prepare('SELECT 1 FROM establishment_users WHERE user_id=? AND establishment_id<>? AND active=1 LIMIT 1');
            $otherHotelStmt->execute([$id,$establishmentId]);
            if ($otherHotelStmt->fetch()) { $pdo->rollBack(); Response::error('Action non autorisée sur un compte multi-établissements.',403); }
            $stmt = $pdo->prepare('UPDATE users SET status=? WHERE id=?');
            $stmt->execute([$status,$id]);
            $pdo->prepare('INSERT INTO audit_logs(establishment_id,user_id,action,entity_type,entity_id,metadata,ip_address) VALUES(?,?,"employee.status_changed","user",?,?,?)')
                ->execute([$establishmentId,$admin['id'],(string)$id,json_encode(['previous'=>$targetRow['status'],'status'=>$status],JSON_UNESCAPED_UNICODE),$_SERVER['REMOTE_ADDR'] ?? null]);
            $pdo->commit();
            Response::json(['success'=>true,'data'=>['id'=>$id,'status'=>$status]]);
        }

        $id = (int)($body['id'] ?? 0);
        $name = trim((string)($body['name'] ?? ''));
        $email = strtolower(trim((string)($body['email'] ?? '')));
        $phone = trim((string)($body['phone'] ?? ''));
        $whatsapp = trim((string)($body['whatsapp'] ?? ''));
        $city = trim((string)($body['city'] ?? ''));
        $specialty = trim((string)($body['specialty'] ?? ''));
        $roleName = trim((string)($body['role'] ?? 'Technicien'));
        $language = in_array(($body['language'] ?? 'fr'),['fr','ar'],true) ? $body['language'] : 'fr';
        $status = (string)($body['status'] ?? 'active');
        if (!in_array($status,['active','inactive','locked'],true)) Response::error('Statut invalide',422);

        if (mb_strlen($name)<3 || !filter_var($email,FILTER_VALIDATE_EMAIL)) {
            Response::error('Nom et email valide requis',422);
        }

        $photo = $_FILES['photo'] ?? null;
        $photoExtension = null;
        if (is_array($photo) && $photo['error'] !== UPLOAD_ERR_NO_FILE) {
            if ($photo['error'] !== UPLOAD_ERR_OK || $photo['size'] <= 0 || $photo['size'] > 5 * 1024 * 1024) {
                Response::error('Photo invalide ou trop volumineuse (5 Mo maximum).',422);
            }
            $mime = (new finfo(FILEINFO_MIME_TYPE))->file($photo['tmp_name']);
            $extensions = ['image/jpeg'=>'jpg','image/png'=>'png','image/webp'=>'webp'];
            if (!isset($extensions[$mime]) || !@getimagesize($photo['tmp_name'])) Response::error('Photo JPG, PNG ou WebP requise.',422);
            $photoExtension = $extensions[$mime];
        }

        $pdo->beginTransaction();
        $roleMap = [
            'Technicien'=>'technician','Responsable Technique'=>'technical_responsible',
            'Prestataire externe'=>'contractor','Service demandeur'=>'requester',
            'Super Administrateur'=>'super_admin','Administration Groupe'=>'group_admin','Achats & Comptabilité'=>'accounting'
        ];
        if (!isset($roleMap[$roleName])) { $pdo->rollBack(); Response::error('Rôle invalide',422); }
        $roleCode = $roleMap[$roleName];
        if ($id === (int)$admin['id'] && ($status !== 'active' || $roleCode !== 'super_admin')) {
            $pdo->rollBack(); Response::error('Vous ne pouvez pas suspendre votre compte ni retirer votre propre rôle Super Admin.',422);
        }
        $role = $pdo->prepare('SELECT id FROM roles WHERE code=?'); $role->execute([$roleCode]);
        $roleRow = $role->fetch();
        if (!$roleRow) { $pdo->rollBack(); Response::error('Rôle invalide',422); }

        $oldPhoto = null;
        if ($id > 0) {
            $existing = $pdo->prepare('SELECT u.profile_photo_path FROM users u JOIN establishment_users eu ON eu.user_id=u.id WHERE eu.establishment_id=? AND eu.user_id=? AND eu.active=1 FOR UPDATE');
            $existing->execute([$establishmentId,$id]);
            $existingRow = $existing->fetch();
            if (!$existingRow) { $pdo->rollBack(); Response::error('Employé introuvable dans cet établissement',404); }
            $otherHotelStmt = $pdo->prepare('SELECT 1 FROM establishment_users WHERE user_id=? AND establishment_id<>? AND active=1 LIMIT 1');
            $otherHotelStmt->execute([$id,$establishmentId]);
            if ($otherHotelStmt->fetch()) { $pdo->rollBack(); Response::error('Modification non autorisée sur un compte multi-établissements.',403); }
            $oldPhoto = $existingRow['profile_photo_path'] ?? null;
            $check = $pdo->prepare('SELECT id FROM users WHERE email=? AND id<>?'); $check->execute([$email,$id]);
            if ($check->fetch()) { $pdo->rollBack(); Response::error('Cet email est déjà utilisé',409); }
            $update = $pdo->prepare('UPDATE users SET name=?,email=?,phone=?,whatsapp=?,city=?,specialty=?,language=?,status=? WHERE id=?');
            $update->execute([$name,$email,$phone,$whatsapp,$city,$specialty,$language,$status,$id]);
            $link = $pdo->prepare('UPDATE establishment_users SET role_id=? WHERE establishment_id=? AND user_id=?');
            $link->execute([(int)$roleRow['id'],$establishmentId,$id]);
            $userId = $id;
        } else {
            $password = (string)($body['password'] ?? bin2hex(random_bytes(8)));
            if (mb_strlen($password)<8) { $pdo->rollBack(); Response::error('Mot de passe d’au moins 8 caractères requis',422); }
            $check = $pdo->prepare('SELECT id FROM users WHERE email=?'); $check->execute([$email]);
            if ($check->fetch()) { $pdo->rollBack(); Response::error('Cet email est déjà utilisé',409); }
            $insert = $pdo->prepare('INSERT INTO users(name,email,password_hash,phone,whatsapp,city,specialty,status,language) VALUES(?,?,?,?,?,?,?,?,?)');
            $insert->execute([$name,$email,password_hash($password,PASSWORD_DEFAULT),$phone,$whatsapp,$city,$specialty,$status,$language]);
            $userId = (int)$pdo->lastInsertId();
            $link = $pdo->prepare('INSERT INTO establishment_users(establishment_id,user_id,role_id,active) VALUES(?,?,?,1)');
            $link->execute([$establishmentId,$userId,(int)$roleRow['id']]);
        }

        if ($photoExtension !== null) {
            $directory = dirname(__DIR__) . '/storage/employee-photos';
            if (!is_dir($directory) && !mkdir($directory,0700,true) && !is_dir($directory)) throw new RuntimeException('Photo storage unavailable');
            $filename = bin2hex(random_bytes(24)) . '.' . $photoExtension;
            $uploadedPhoto = $directory . '/' . $filename;
            if (!move_uploaded_file($photo['tmp_name'],$uploadedPhoto)) throw new RuntimeException('Photo upload failed');
            $pdo->prepare('UPDATE users SET profile_photo_path=? WHERE id=?')->execute([$filename,$userId]);
        }

        $pdo->prepare('INSERT INTO audit_logs(establishment_id,user_id,action,entity_type,entity_id,metadata,ip_address) VALUES(?,?,?,"user",?, ?, ?)')
            ->execute([$establishmentId,$admin['id'],$id>0?'employee.updated':'employee.created',(string)$userId,json_encode(['name'=>$name,'role'=>$roleName,'city'=>$city,'specialty'=>$specialty],JSON_UNESCAPED_UNICODE),$_SERVER['REMOTE_ADDR'] ?? null]);
        $pdo->commit();
        if ($photoExtension !== null && is_string($oldPhoto) && $oldPhoto !== '') {
            $oldPath = dirname(__DIR__) . '/storage/employee-photos/' . basename($oldPhoto);
            if (is_file($oldPath)) @unlink($oldPath);
        }

        Response::json(['success'=>true,'data'=>['id'=>$userId,'name'=>$name,'email'=>$email]],$id>0?200:201);
    }

    Response::error('Méthode non autorisée',405);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
    if (isset($uploadedPhoto) && is_file($uploadedPhoto)) unlink($uploadedPhoto);
    Response::error('Impossible de traiter les employés',500);
}
