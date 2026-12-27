<?php
declare(strict_types=1);

/** Server-side checks for MIA sessions. Roles are always reloaded from the database. */
final class MiaAccess
{
    public const ROLE_PERMISSIONS = [
        'super_admin' => ['*'],
        // Canonical DB role codes from database/mia_schema.sql
        'group_admin' => ['reports.view', 'reports.export', 'reports.all_hotels', 'work_orders.manage', 'procurement.approve', 'audit.view'],
        'technical_responsible' => ['work_orders.manage', 'equipment.manage', 'planning.manage', 'inventory.manage', 'procurement.manage', 'compliance.manage', 'reports.view', 'reports.export', 'audit.view'],
        'accounting' => ['inventory.view', 'procurement.manage', 'procurement.view', 'reports.view', 'reports.export'],
        // Backward-compatible aliases
        'general_manager' => ['reports.view', 'reports.export', 'reports.all_hotels', 'work_orders.manage', 'procurement.approve', 'audit.view'],
        'tech_manager' => ['work_orders.manage', 'equipment.manage', 'planning.manage', 'inventory.manage', 'procurement.manage', 'compliance.manage', 'reports.view', 'reports.export', 'audit.view'],
        'procurement' => ['inventory.manage', 'procurement.manage', 'reports.view', 'reports.export'],
        'technician' => ['work_orders.execute', 'compliance.record', 'planning.execute'],
        'requester' => ['work_orders.create', 'work_orders.reception_approve'],
        'contractor' => ['work_orders.execute', 'permits.view'],
    ];

    public static function user(PDO $pdo): array
    {
        Auth::start();
        if (!empty($_SESSION['mia_local_admin']) && (
            !in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1', '::1'], true)
            || !in_array(strtolower((string) ($_SERVER['HTTP_HOST'] ?? '')), ['localhost:8080', '127.0.0.1:8080', '[::1]:8080'], true)
        )) Response::error('Accès local uniquement', 403);
        $session = $_SESSION['mia_user'] ?? null;
        if (!is_array($session) || empty($session['id']) || empty($session['establishment_id'])) {
            Response::error('Authentification requise', 401);
        }

        $query = $pdo->prepare('SELECT u.id, u.name, u.email, u.language, u.admin_profile, eu.establishment_id, r.code AS role
            FROM users u
            JOIN establishment_users eu ON eu.user_id = u.id AND eu.active = 1
            JOIN establishments e ON e.id = eu.establishment_id AND e.status = "active"
            JOIN roles r ON r.id = eu.role_id
            WHERE u.id = ? AND eu.establishment_id = ? AND u.status = "active"');
        $query->execute([(int) $session['id'], (int) $session['establishment_id']]);
        $user = $query->fetch();
        if (!$user) Response::error('Authentification requise', 401);
        return $user;
    }

    public static function can(array $user, string $permission): bool
    {
        $role = (string) ($user['role'] ?? '');
        $perms = self::ROLE_PERMISSIONS[$role] ?? [];
        return in_array('*', $perms, true) || in_array($permission, $perms, true);
    }

    public static function requirePermission(PDO $pdo, string $permission): array
    {
        $user = self::user($pdo);
        if (!self::can($user, $permission)) {
            Response::error('Accès interdit', 403);
        }
        return $user;
    }

    public static function superAdmin(PDO $pdo): array
    {
        $user = self::user($pdo);
        if ($user['role'] !== 'super_admin') Response::error('Accès interdit', 403);
        return $user;
    }

    public static function requireCsrf(): void
    {
        if (!Csrf::validate((string) ($_SERVER['HTTP_X_CSRF_TOKEN'] ?? ''))) {
            Response::error('Session expirée. Actualisez la page.', 403);
        }
    }
}
