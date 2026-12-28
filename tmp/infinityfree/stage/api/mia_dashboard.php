<?php
declare(strict_types=1);
require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/app/Core/Response.php';
require_once dirname(__DIR__) . '/app/Core/Auth.php';
require_once dirname(__DIR__) . '/app/Core/Csrf.php';
require_once dirname(__DIR__) . '/app/Core/MiaAccess.php';

try {
    $pdo = database('mia_hotels');
    $user = MiaAccess::user($pdo);
    $establishmentId = max(1,(int)($_GET['establishment_id'] ?? $user['establishment_id']));
    if ($user['role'] !== 'super_admin' && $establishmentId !== (int)$user['establishment_id']) Response::error('Accès interdit',403);

    $establishment = $pdo->prepare('SELECT id,code,name,city,status FROM establishments WHERE id=?');
    $establishment->execute([$establishmentId]);

    $summary = $pdo->prepare('SELECT
      COUNT(*) AS open_total,
      SUM(priority="P1" AND status NOT IN ("closed","cancelled","resolved")) AS p1,
      SUM(priority="P2" AND status NOT IN ("closed","cancelled","resolved")) AS p2,
      SUM(status="waiting") AS waiting,
      SUM(status="closed" AND DATE(closed_at)=CURDATE()) AS closed_today
      FROM work_orders WHERE establishment_id=?');
    $summary->execute([$establishmentId]);

    $lots = $pdo->prepare('SELECT tl.code, tl.name_fr, COUNT(wo.id) open_count
      FROM technical_lots tl
      LEFT JOIN work_orders wo ON wo.lot_id=tl.id AND wo.establishment_id=? AND wo.status NOT IN ("closed","cancelled")
      GROUP BY tl.id,tl.code,tl.name_fr HAVING open_count>0 ORDER BY open_count DESC LIMIT 6');
    $lots->execute([$establishmentId]);

    $notifications = $pdo->prepare('SELECT id,type,severity,title,message,created_at FROM notifications WHERE establishment_id=? ORDER BY created_at DESC LIMIT 8');
    $notifications->execute([$establishmentId]);

    Response::json(['success'=>true,'data'=>[
      'establishment'=>$establishment->fetch(),
      'summary'=>$summary->fetch(),
      'lots'=>$lots->fetchAll(),
      'notifications'=>$notifications->fetchAll()
    ]]);
} catch (Throwable $e) { Response::error('Unable to load dashboard',500); }
