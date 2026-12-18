<?php
declare(strict_types=1);
require_once dirname(__DIR__) . '/app/Core/EstablishmentScope.php';

$pdo = new PDO('sqlite::memory:', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
$pdo->exec('CREATE TABLE users (id INTEGER PRIMARY KEY, status TEXT)');
$pdo->exec('CREATE TABLE establishment_users (establishment_id INTEGER, user_id INTEGER, active INTEGER)');
$pdo->exec("INSERT INTO users VALUES (1, 'active'), (2, 'inactive'), (3, 'active')");
$pdo->exec('INSERT INTO establishment_users VALUES (10,1,1), (10,2,1), (10,3,0), (20,3,1)');
if (!EstablishmentScope::hasActiveUser($pdo, 10, 1)) throw new RuntimeException('Active assignment rejected.');
foreach ([[20,1], [10,2], [10,3], [0,1], [10,0]] as [$hotel,$user]) {
    if (EstablishmentScope::hasActiveUser($pdo, $hotel, $user)) throw new RuntimeException('Invalid assignment was allowed.');
}
echo "Passed: active, cross-establishment and inactive-user assignment checks.\n";
