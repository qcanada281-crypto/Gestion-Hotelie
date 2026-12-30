<?php
declare(strict_types=1);

final class EmployeePassword
{
    // The password is shared by all memberships. Never reset a privileged
    // account through an ordinary employee membership at another hotel.
    public const ELIGIBLE = "users.admin_profile IS NULL AND users.id <> ?
        AND EXISTS (SELECT 1 FROM establishment_users m
                    WHERE m.user_id=users.id AND m.active=1 AND m.establishment_id=?)
        AND NOT EXISTS (SELECT 1 FROM establishment_users m JOIN roles r ON r.id=m.role_id
                        WHERE m.user_id=users.id AND r.code NOT IN
                        ('technician','technical_responsible','contractor','requester','accounting'))";

    public static function allowed(array $admin): bool
    {
        return $admin['role'] === 'super_admin' && ($admin['admin_profile'] ?? null) === 'principal';
    }

    public static function reset(PDO $pdo, array $admin, int $id, string $password): bool
    {
        if (!self::allowed($admin) || $id < 1) return false;
        if (mb_strlen($password, 'UTF-8') < 8 || strlen($password) > 72 ||
            trim($password) === '' || str_contains($password, "\0")) {
            throw new InvalidArgumentException('8 caractères minimum, 72 octets maximum.');
        }
        $hash = password_hash($password, PASSWORD_DEFAULT);
        $pdo->beginTransaction();
        try {
            $stmt = $pdo->prepare('UPDATE users SET password_hash=? WHERE id=? AND ' . self::ELIGIBLE);
            $stmt->execute([$hash, $id, $admin['id'], $admin['establishment_id']]);
            if ($stmt->rowCount() !== 1) {
                $pdo->rollBack();
                return false;
            }
            $pdo->prepare("INSERT INTO audit_logs(establishment_id,user_id,action,entity_type,entity_id,metadata,ip_address)
                VALUES(?,?,'employee.password_reset','user',?,'{}',?)")
                ->execute([$admin['establishment_id'], $admin['id'], (string)$id, $_SERVER['REMOTE_ADDR'] ?? null]);
            $pdo->commit();
            return true;
        } catch (Throwable $error) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            throw $error;
        }
    }
}
