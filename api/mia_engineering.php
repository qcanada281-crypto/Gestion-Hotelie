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
    $lots = $pdo->query('SELECT id,code,name_fr,name_ar FROM technical_lots ORDER BY name_fr')->fetchAll();
    Response::json(['success'=>true,'data'=>['lots'=>$lots,'establishment_id'=>$establishmentId]]);
} catch (Throwable $e) { Response::error('Référentiel indisponible',500); }
