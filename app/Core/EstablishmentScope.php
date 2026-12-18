<?php
declare(strict_types=1);

final class EstablishmentScope
{
    public static function hasActiveUser(PDO $pdo, int $establishmentId, int $userId): bool
    {
        if ($establishmentId < 1 || $userId < 1) return false;
        $query = $pdo->prepare("SELECT 1 FROM establishment_users eu JOIN users u ON u.id=eu.user_id WHERE eu.establishment_id=? AND eu.user_id=? AND eu.active=1 AND u.status='active'");
        $query->execute([$establishmentId, $userId]);
        return (bool)$query->fetchColumn();
    }
}
