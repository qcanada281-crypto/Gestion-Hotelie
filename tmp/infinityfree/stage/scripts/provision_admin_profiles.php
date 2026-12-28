<?php
declare(strict_types=1);

/**
 * CLI-only provisioning for the two requested MIA administrator profiles.
 *
 * Usage (PowerShell):
 *   $env:MIA_ADMIN_INITIAL_PASSWORD = '<set-a-private-password>'
 *   php scripts/provision_admin_profiles.php
 *
 * The password is read only from the process environment and is never stored
 * in this repository or emitted by this script.
 */
if (PHP_SAPI !== 'cli') {
    fwrite(STDERR, "This provisioning script can only run from the CLI.\n");
    exit(1);
}

$password = getenv('MIA_ADMIN_INITIAL_PASSWORD');
if (!is_string($password) || $password === '') {
    fwrite(STDERR, "Set MIA_ADMIN_INITIAL_PASSWORD before running this script.\n");
    exit(1);
}

require_once dirname(__DIR__) . '/config/database.php';

$accounts = [
    ['name' => 'Abdelilah', 'email' => 'abdelilah@gmail.com', 'profile' => 'principal'],
    ['name' => 'Mohamed', 'email' => 'mohamed@gmail.com', 'profile' => 'secondary'],
];

$pdo = database('mia_hotels');
$establishmentId = (int) $pdo->query('SELECT id FROM establishments WHERE status="active" ORDER BY id LIMIT 1')->fetchColumn();
$roleId = (int) $pdo->query('SELECT id FROM roles WHERE code="super_admin" LIMIT 1')->fetchColumn();
if ($establishmentId < 1 || $roleId < 1) {
    throw new RuntimeException('An active establishment and the super_admin role are required.');
}

$passwordHash = password_hash($password, PASSWORD_DEFAULT);
if ($passwordHash === false) throw new RuntimeException('Unable to hash the initial password.');

$findUser = $pdo->prepare('SELECT id FROM users WHERE email=? LIMIT 1');
$createUser = $pdo->prepare('INSERT INTO users(name,email,password_hash,status,language,admin_profile) VALUES(?,?,?,"active","fr",?)');
$updateUser = $pdo->prepare('UPDATE users SET name=?, password_hash=?, status="active", admin_profile=? WHERE id=?');
$linkUser = $pdo->prepare('INSERT INTO establishment_users(establishment_id,user_id,role_id,active) VALUES(?,?,?,1) ON DUPLICATE KEY UPDATE role_id=VALUES(role_id),active=1');

$pdo->beginTransaction();
try {
    foreach ($accounts as $account) {
        $findUser->execute([$account['email']]);
        $userId = (int) $findUser->fetchColumn();
        if ($userId > 0) {
            $updateUser->execute([$account['name'], $passwordHash, $account['profile'], $userId]);
        } else {
            $createUser->execute([$account['name'], $account['email'], $passwordHash, $account['profile']]);
            $userId = (int) $pdo->lastInsertId();
        }
        $linkUser->execute([$establishmentId, $userId, $roleId]);
    }
    $pdo->commit();
    fwrite(STDOUT, "Administrator profiles provisioned.\n");
} catch (Throwable $error) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    throw $error;
}
