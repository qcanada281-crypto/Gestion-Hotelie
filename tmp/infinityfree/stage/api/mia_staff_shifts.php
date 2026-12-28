<?php
declare(strict_types=1);
require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/app/Core/Response.php';
require_once dirname(__DIR__) . '/app/Core/Auth.php';
require_once dirname(__DIR__) . '/app/Core/Csrf.php';
require_once dirname(__DIR__) . '/app/Core/MiaAccess.php';
require_once dirname(__DIR__) . '/app/Core/EstablishmentScope.php';

try {
    $pdo = database('mia_hotels');
    $user = MiaAccess::user($pdo);
    $eid = (int) $user['establishment_id'];
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $stmt = $pdo->prepare('SELECT id, title, weekday, start_time, end_time, notes FROM weekly_staff_shifts WHERE establishment_id=? AND active=1 ORDER BY weekday,start_time,id');
        $stmt->execute([$eid]);
        $shifts = $stmt->fetchAll();
        $members = $pdo->prepare('SELECT m.shift_id, u.id, u.name, u.specialty FROM weekly_staff_shift_members m JOIN weekly_staff_shifts s ON s.id=m.shift_id JOIN establishment_users eu ON eu.user_id=m.user_id AND eu.establishment_id=s.establishment_id AND eu.active=1 JOIN users u ON u.id=m.user_id AND u.status="active" WHERE s.establishment_id=? AND s.active=1 ORDER BY u.name');
        $members->execute([$eid]);
        $byShift = [];
        foreach ($members->fetchAll() as $member) $byShift[$member['shift_id']][] = $member;
        foreach ($shifts as &$shift) $shift['members'] = $byShift[$shift['id']] ?? [];
        unset($shift);
        $people = $pdo->prepare('SELECT u.id,u.name,u.specialty FROM users u JOIN establishment_users eu ON eu.user_id=u.id WHERE eu.establishment_id=? AND eu.active=1 AND u.status="active" ORDER BY u.name');
        $people->execute([$eid]);
        $tz = $pdo->prepare('SELECT timezone FROM establishment_settings WHERE establishment_id=?');
        $tz->execute([$eid]);
        $timezone = $tz->fetchColumn() ?: 'Africa/Casablanca';
        try { $clock = new DateTimeImmutable('now', new DateTimeZone((string) $timezone)); }
        catch (Throwable $e) { $timezone = 'Africa/Casablanca'; $clock = new DateTimeImmutable('now', new DateTimeZone($timezone)); }
        Response::json(['success'=>true,'data'=>['shifts'=>$shifts,'people'=>$people->fetchAll(),'can_manage'=>$user['role']==='super_admin','now'=>$clock->format(DATE_ATOM),'timezone'=>$timezone]]);
    }
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') Response::error('Méthode non autorisée',405);
    MiaAccess::requireCsrf();
    MiaAccess::superAdmin($pdo);
    $body = json_decode(file_get_contents('php://input'), true);
    if (!is_array($body)) Response::error('Données invalides',422);
    $action = (string)($body['action'] ?? 'save');
    $id = (int)($body['id'] ?? 0);
    if (!in_array($action,['save','archive'],true)) Response::error('Action invalide',422);
    $pdo->beginTransaction();
    if ($id) {
        $lookup = $pdo->prepare('SELECT id FROM weekly_staff_shifts WHERE id=? AND establishment_id=? AND active=1 FOR UPDATE');
        $lookup->execute([$id,$eid]);
        if (!$lookup->fetch()) { $pdo->rollBack(); Response::error('Planning introuvable',404); }
    }
    if ($action === 'archive') {
        if (!$id) { $pdo->rollBack(); Response::error('Planning requis',422); }
        $stmt = $pdo->prepare('UPDATE weekly_staff_shifts SET active=0 WHERE id=? AND establishment_id=?');
        $stmt->execute([$id,$eid]);
    } else {
        $title=trim((string)($body['title'] ?? '')); $weekday=filter_var($body['weekday'] ?? null,FILTER_VALIDATE_INT);
        $start=(string)($body['start_time'] ?? ''); $end=(string)($body['end_time'] ?? '');
        $notes=trim((string)($body['notes'] ?? '')); $rawMembers=$body['members'] ?? [];
        if (mb_strlen($title)<2 || mb_strlen($title)>120 || $weekday===false || $weekday<1 || $weekday>7 || !preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d$/D',$start) || !preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d$/D',$end) || $start===$end || mb_strlen($notes)>500 || !is_array($rawMembers) || count($rawMembers)>100) { $pdo->rollBack(); Response::error('Vérifiez le nom, le jour et les horaires.',422); }
        $memberIds=[];
        foreach ($rawMembers as $raw) {
            $memberId=filter_var($raw,FILTER_VALIDATE_INT);
            if (!$memberId || !EstablishmentScope::hasActiveUser($pdo,$eid,$memberId)) { $pdo->rollBack(); Response::error('Employé invalide pour cet établissement',422); }
            $memberIds[$memberId]=$memberId;
        }
        if ($id) {
            $stmt=$pdo->prepare('UPDATE weekly_staff_shifts SET title=?,weekday=?,start_time=?,end_time=?,notes=? WHERE id=? AND establishment_id=?');
            $stmt->execute([$title,$weekday,$start,$end,$notes,$id,$eid]);
            $pdo->prepare('DELETE FROM weekly_staff_shift_members WHERE shift_id=?')->execute([$id]);
        } else {
            $stmt=$pdo->prepare('INSERT INTO weekly_staff_shifts(establishment_id,title,weekday,start_time,end_time,notes) VALUES(?,?,?,?,?,?)');
            $stmt->execute([$eid,$title,$weekday,$start,$end,$notes]); $id=(int)$pdo->lastInsertId();
        }
        $insert=$pdo->prepare('INSERT INTO weekly_staff_shift_members(shift_id,user_id) VALUES(?,?)');
        foreach ($memberIds as $memberId) $insert->execute([$id,$memberId]);
    }
    $audit=$pdo->prepare('INSERT INTO audit_logs(establishment_id,user_id,action,entity_type,entity_id,metadata,ip_address) VALUES(?,?,?,?,?,?,?)');
    $audit->execute([$eid,$user['id'],'weekly_shift.'.$action,'weekly_staff_shift',(string)$id,json_encode(['id'=>$id],JSON_UNESCAPED_UNICODE),$_SERVER['REMOTE_ADDR'] ?? null]);
    $pdo->commit();
    Response::json(['success'=>true,'data'=>['id'=>$id]]);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
    error_log('Staff shifts: '.$e->getMessage());
    Response::error('Planning des équipes indisponible',503);
}
