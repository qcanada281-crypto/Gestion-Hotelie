<?php
declare(strict_types=1);

final class OnDutyStaff
{
    public static function list(PDO $pdo, int $establishmentId): array
    {
        $tz = $pdo->prepare('SELECT timezone FROM establishment_settings WHERE establishment_id = ?');
        $tz->execute([$establishmentId]);
        try { $zone = new DateTimeZone((string) ($tz->fetchColumn() ?: 'Africa/Casablanca')); }
        catch (Throwable) { $zone = new DateTimeZone('Africa/Casablanca'); }
        $now = new DateTimeImmutable('now', $zone);
        $day = (int) $now->format('N');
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
        $query->execute([$establishmentId, $day, $time, $time, $day, $time, $day === 1 ? 7 : $day - 1, $time]);
        return $query->fetchAll();
    }
}
