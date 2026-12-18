<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/app/Core/Response.php';
require_once dirname(__DIR__) . '/app/Core/Auth.php';

$user = Auth::requireLogin();
$hotelId = (int) $user['hotel_id'];
$pdo = database();

$stats = $pdo->prepare('SELECT COUNT(*) total_rooms,
 SUM(status="occupied") occupied_rooms,
 SUM(status="available") available_rooms,
 SUM(status="cleaning") cleaning_rooms,
 SUM(status="maintenance") maintenance_rooms
 FROM rooms WHERE hotel_id=?');
$stats->execute([$hotelId]);
$rooms = $stats->fetch();

$occupied = (int) $rooms['occupied_rooms'];
$total = (int) $rooms['total_rooms'];

Response::json([
 'success' => true,
 'data' => [
   'rooms' => $rooms,
   'occupancy' => $total > 0 ? round($occupied * 100 / $total, 1) : 0,
   'hotel' => ['id' => $hotelId],
 ]
]);
