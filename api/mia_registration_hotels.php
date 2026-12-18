<?php
declare(strict_types=1);
require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/app/Core/Response.php';
try {
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') Response::error('Méthode non autorisée',405);
    $hotels = database('mia_hotels')->query('SELECT id,name FROM establishments WHERE status="active" ORDER BY name')->fetchAll();
    Response::json(['success'=>true,'data'=>$hotels]);
} catch (Throwable $e) { Response::error('Établissements indisponibles',503); }
