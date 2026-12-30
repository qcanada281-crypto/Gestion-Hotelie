<?php
declare(strict_types=1);
require_once __DIR__.'/../app/Core/EmployeePassword.php';
if (PHP_SAPI !== 'cli') exit;
$db = new PDO('sqlite::memory:');
$db->exec("CREATE TABLE users(id INTEGER PRIMARY KEY,admin_profile TEXT,password_hash TEXT,status TEXT);
    CREATE TABLE roles(id INTEGER,code TEXT);
    CREATE TABLE establishment_users(user_id INTEGER,establishment_id INTEGER,role_id INTEGER,active INTEGER);
    CREATE TABLE audit_logs(establishment_id INTEGER,user_id INTEGER,action TEXT,entity_type TEXT,entity_id TEXT,metadata TEXT,ip_address TEXT);
    INSERT INTO users VALUES (1,'principal','','active'),(2,NULL,'old','inactive'),(3,NULL,'','active'),(4,NULL,'','active'),(5,'secondary','','active');
    INSERT INTO roles VALUES(1,'technician'),(2,'super_admin');
    INSERT INTO establishment_users VALUES (2,1,1,1),(3,2,1,1),(4,1,1,1),(4,2,2,1),(5,1,1,1)");
$admin = ['id'=>1,'role'=>'super_admin','admin_profile'=>'principal','establishment_id'=>1];
$password = bin2hex(random_bytes(12));
foreach ([1,3,4,5,99] as $id) {
    if (EmployeePassword::reset($db,$admin,$id,$password)) throw new Exception('Forbidden target');
}
foreach ([['role'=>'technician'],['admin_profile'=>'secondary'],['id'=>2]] as $override) {
    if (EmployeePassword::reset($db,$override+$admin,2,$password)) throw new Exception('Forbidden actor');
}
foreach (['short',str_repeat('a',73),'        '] as $invalid) {
    try {
        EmployeePassword::reset($db,$admin,2,$invalid);
        throw new Exception('Invalid password accepted');
    } catch (InvalidArgumentException $e) {}
}
if (!EmployeePassword::reset($db,$admin,2,$password)) throw new Exception('Reset failed');
$user = $db->query('SELECT * FROM users WHERE id=2')->fetch();
if (!password_verify($password,$user['password_hash']) || $user['status'] !== 'inactive') throw new Exception('Invalid state');
$logs = $db->query('SELECT * FROM audit_logs')->fetchAll();
if (count($logs)!==1 || $logs[0]['entity_id']!=='2' || str_contains(json_encode($logs),$password)) throw new Exception('Audit failed');
echo "Employee password tests passed\n";
