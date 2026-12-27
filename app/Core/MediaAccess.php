<?php
declare(strict_types=1);

final class MediaAccess
{
    /** Resolve a media path only when its record belongs to the active establishment. */
    public static function path(PDO $pdo, string $type, int $id, int $establishmentId): ?string
    {
        $queries = [
            'guest' => 'SELECT photo_path FROM guest_emergency_requests WHERE id=? AND establishment_id=?',
            'reading' => 'SELECT r.photo_path FROM electricity_meter_readings r JOIN electricity_meters m ON m.id=r.meter_id WHERE r.id=? AND m.establishment_id=?',
            'report_before' => 'SELECT r.before_image_path FROM work_order_reports r JOIN work_orders w ON w.id=r.work_order_id WHERE r.id=? AND w.establishment_id=?',
            'report_after' => 'SELECT r.after_image_path FROM work_order_reports r JOIN work_orders w ON w.id=r.work_order_id WHERE r.id=? AND w.establishment_id=?',
            'order_guest' => 'SELECT p.photo_path FROM work_order_guest_photos p JOIN work_orders w ON w.id=p.work_order_id WHERE w.id=? AND w.establishment_id=?',
            'utility_reading' => 'SELECT photo_path FROM utility_readings WHERE id=? AND establishment_id=?',
            'stock_movement' => 'SELECT photo_path FROM stock_movements WHERE id=? AND establishment_id=?',
        ];
        if (!isset($queries[$type]) || $id < 1 || $establishmentId < 1) return null;
        $query = $pdo->prepare($queries[$type]);
        $query->execute([$id, $establishmentId]);
        $path = $query->fetchColumn();
        return is_string($path) && $path !== '' ? $path : null;
    }
}
