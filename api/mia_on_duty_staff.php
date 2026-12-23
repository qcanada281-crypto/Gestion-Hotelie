<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/app/Core/Response.php';
require_once dirname(__DIR__) . '/app/Core/Auth.php';
require_once dirname(__DIR__) . '/app/Core/Csrf.php';
require_once dirname(__DIR__) . '/app/Core/MiaAccess.php';

try {
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') Response::error('Méthode non autorisée', 405);
    $pdo = database('mia_hotels');
    $user = MiaAccess::requirePermission($pdo, 'work_orders.manage');
    $establishmentId = (int) $user['establishment_id'];

    $tz = $pdo->prepare('SELECT timezone FROM establishment_settings WHERE establishment_id = ?');
    $tz->execute([$establishmentId]);
    try {
        $zone = new DateTimeZone((string) ($tz->fetchColumn() ?: 'Africa/Casablanca'));
    } catch (Throwable) {
        $zone = new DateTimeZone('Africa/Casablanca');
    }
    $now = new DateTimeImmutable('now', $zone);
    $day = (int) $now->format('N');
    $previousDay = $day === 1 ? 7 : $day - 1;
    $time = $now->format('H:i:s');
    $query = $pdo->prepare('SELECT DISTINCT u.id, u.name, u.specialty
        FROM weekly_staff_shifts s
        JOIN weekly_staff_shift_members m ON m.shift_id = s.id
        JOIN users u ON u.id = m.user_id AND u.status = "active"
        JOIN establishment_users eu ON eu.user_id = u.id AND eu.establishment_id = s.establishment_id AND eu.active = 1
        JOIN roles r ON r.id = eu.role_id
        WHERE s.establishment_id = ? AND s.active = 1 AND r.code = "technician"
        AND ((s.weekday = ? AND s.start_time < s.end_time AND s.start_time <= ? AND s.end_time > ?)
          OR (s.weekday = ? AND s.start_time > s.end_time AND s.start_time <= ?)
          OR (s.weekday = ? AND s.start_time > s.end_time AND s.end_time > ?))
        ORDER BY u.name, u.id');
    $query->execute([$establishmentId, $day, $time, $time, $day, $time, $previousDay, $time]);
    Response::json(['success' => true, 'data' => [
        'staff' => $query->fetchAll(),
        'checked_at' => $now->format(DATE_ATOM),
        'timezone' => $zone->getName(),
    ]]);
} catch (Throwable $e) {
    error_log('On-duty staff: ' . $e->getMessage());
    Response::error('Employés de garde indisponibles', 503);
}
