<?php
declare(strict_types=1);

// Runs real HTTP endpoints with synthetic accounts in a disposable database.
if (PHP_SAPI !== 'cli') exit(1);
require_once dirname(__DIR__) . '/config/database.php';

$root = dirname(__DIR__);
$name = 'mia_chat_test_' . bin2hex(random_bytes(6));
$stage = $root . '/tmp/' . $name;
$pdo = database('mia_hotels');
$created = false;
$server = null;

function expect(bool $condition, string $message): void {
    if (!$condition) throw new RuntimeException($message);
}
function request(string $url, string $cookie, string $method = 'GET', ?array $body = null, ?string $csrf = null): array {
    $curl = curl_init($url);
    $headers = ['Accept: application/json'];
    if ($body !== null) $headers[] = 'Content-Type: application/json';
    if ($csrf !== null) $headers[] = 'X-CSRF-Token: ' . $csrf;
    curl_setopt_array($curl, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 5, CURLOPT_HTTPHEADER => $headers,
        CURLOPT_COOKIEFILE => $cookie, CURLOPT_COOKIEJAR => $cookie, CURLOPT_CUSTOMREQUEST => $method]);
    if ($body !== null) curl_setopt($curl, CURLOPT_POSTFIELDS, json_encode($body));
    $response = curl_exec($curl);
    if ($response === false) throw new RuntimeException('HTTP test unavailable: ' . curl_error($curl));
    $status = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
    curl_close($curl);
    $data = json_decode($response, true);
    if (!is_array($data)) throw new RuntimeException('Unexpected HTTP response, status ' . $status);
    return [$status, $data];
}
function cleanTestStage(string $path, string $root, string $name): void {
    $base = realpath($root . '/tmp');
    $resolved = realpath($path);
    if (!$base || !$resolved || !preg_match('/^mia_chat_test_[a-f0-9]{12}$/D', $name)
        || $resolved !== $base . DIRECTORY_SEPARATOR . $name) throw new RuntimeException('Unsafe test cleanup target');
    $items = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($resolved, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::CHILD_FIRST);
    foreach ($items as $item) {
        if ($item->isLink()) throw new RuntimeException('Unexpected link in test directory');
        if ($item->isDir()) rmdir($item->getPathname()); else unlink($item->getPathname());
    }
    rmdir($resolved);
}
function runEscalationCheck(string $stage): void {
    $process = proc_open([PHP_BINARY, $stage . '/scripts/check_incident_escalations.php'],
        [0=>['pipe','r'],1=>['pipe','w'],2=>['pipe','w']], $pipes, $stage, null, ['bypass_shell'=>true]);
    if (!is_resource($process)) throw new RuntimeException('Cannot run escalation check');
    fclose($pipes[0]); $output=stream_get_contents($pipes[1]); fclose($pipes[1]);
    $error=stream_get_contents($pipes[2]); fclose($pipes[2]);
    if (proc_close($process) !== 0) throw new RuntimeException('Escalation check failed: ' . $error . $output);
}

try {
    expect((bool)preg_match('/^mia_chat_test_[a-f0-9]{12}$/D', $name), 'Invalid test database');
    $pdo->exec("CREATE DATABASE `$name` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
    $created = true;
    $test = database($name);
    foreach (['users','roles','establishments','establishment_users','establishment_settings','guest_emergency_requests','audit_logs','weekly_staff_shifts','weekly_staff_shift_members','incident_conversations','incident_messages','incident_escalation_log'] as $table) {
        $definition = $pdo->query("SHOW CREATE TABLE `$table`")->fetch(PDO::FETCH_NUM);
        $test->exec($definition[1]);
    }
    $test->exec('CREATE TABLE notifications (id INTEGER PRIMARY KEY AUTO_INCREMENT, establishment_id INTEGER NOT NULL, type VARCHAR(60), severity VARCHAR(20), title VARCHAR(200), message VARCHAR(500))');
    $test->exec("INSERT INTO establishments(id,code,name,status) VALUES(1,'TEST','Test Hotel','active')");
    $test->exec("INSERT INTO roles(id,code,name) VALUES(1,'super_admin','Manager'),(2,'technician','Technician')");
    $password = bin2hex(random_bytes(16));
    $hash = password_hash($password, PASSWORD_DEFAULT);
    $stmt = $test->prepare('INSERT INTO users(id,name,email,password_hash,specialty,status) VALUES(?,?,?,?,?,?)');
    $stmt->execute([1,'Test manager','manager@example.test',$hash,null,'active']);
    $stmt->execute([2,'Test technician','technician@example.test',$hash,'Plomberie','active']);
    $stmt->execute([3,'Other technician','other@example.test',$hash,'Electricite','active']);
    $test->exec('INSERT INTO establishment_users(establishment_id,user_id,role_id,active) VALUES(1,1,1,1),(1,2,2,1),(1,3,2,1)');
    $test->exec("INSERT INTO establishment_settings(establishment_id,timezone) VALUES(1,'Africa/Casablanca')");
    $now = new DateTimeImmutable('now', new DateTimeZone('Africa/Casablanca'));
    $start = $now->modify('-1 hour'); $end = $now->modify('+1 hour');
    $shift = $test->prepare('INSERT INTO weekly_staff_shifts(establishment_id,title,weekday,start_time,end_time) VALUES(1,?,?,?,?)');
    $shift->execute(['Test shift',(int)$start->format('N'),$start->format('H:i:s'),$end->format('H:i:s')]);
    $shiftId = (int)$test->lastInsertId();
    $test->prepare('INSERT INTO weekly_staff_shift_members(shift_id,user_id) VALUES(?,2)')->execute([$shiftId]);
    $test->exec("INSERT INTO guest_emergency_requests(id,establishment_id,room_number,incident_type,description,requester_phone) VALUES(1,1,'TEST-CHAT','Plomberie','Test uniquement','0000000000')");

    foreach (['api','app/Core','config','sessions','scripts'] as $dir) {
        if (!mkdir($stage . '/' . $dir, 0700, true) && !is_dir($stage . '/' . $dir)) throw new RuntimeException('Unable to create staging directory');
    }
    foreach (['api/mia_auth.php','api/mia_guest_assignment.php','api/mia_incident_chat.php','api/mia_incident_alerts.php','scripts/check_incident_escalations.php','app/Core/Response.php','app/Core/Auth.php','app/Core/Csrf.php','app/Core/MiaAccess.php','app/Core/OnDutyStaff.php','app/Core/IncidentAcknowledgement.php'] as $file) {
        if (!copy($root . '/' . $file, $stage . '/' . $file)) throw new RuntimeException('Unable to stage ' . $file);
    }
    $config = file_get_contents($root . '/config/database.php');
    $sourcePath = "dirname(__DIR__) . DIRECTORY_SEPARATOR . '.env'";
    $config = str_replace($sourcePath, var_export($root . DIRECTORY_SEPARATOR . '.env', true), $config, $pathChanges);
    $config = str_replace("\$databaseName ??= (string) envValue('DB_DATABASE', 'hotel_saas');", "\$databaseName = " . var_export($name, true) . ';', $config, $dbChanges);
    expect($pathChanges === 1 && $dbChanges === 1, 'Could not isolate database configuration');
    file_put_contents($stage . '/config/database.php', $config, LOCK_EX);

    $socket = stream_socket_server('tcp://127.0.0.1:0', $errno, $error);
    if (!$socket) throw new RuntimeException('Cannot allocate local test port');
    $address = stream_socket_get_name($socket, false); fclose($socket);
    $port = (int)substr(strrchr($address, ':'), 1);
    $server = proc_open([PHP_BINARY,'-d','session.save_path=' . $stage . '/sessions','-S','127.0.0.1:' . $port,'-t',$stage],
        [0=>['pipe','r'],1=>['file',$stage . '/server.log','a'],2=>['file',$stage . '/server.log','a']], $pipes, $stage, null, ['bypass_shell'=>true]);
    if (!is_resource($server)) throw new RuntimeException('Cannot start isolated PHP server');
    fclose($pipes[0]);
    $ready = false;
    for ($i=0; $i<40; $i++) { $probe = @fsockopen('127.0.0.1',$port,$errno,$error,0.2); if ($probe) { fclose($probe); $ready=true; break; } usleep(100000); }
    expect($ready, 'Isolated PHP server did not start');
    $base = 'http://127.0.0.1:' . $port . '/api/';
    $manager = $stage . '/manager.cookie'; $technician = $stage . '/technician.cookie'; $other = $stage . '/other.cookie';
    foreach ([[$manager,'manager@example.test'],[$technician,'technician@example.test'],[$other,'other@example.test']] as [$cookie,$email]) {
        [$status] = request($base . 'mia_auth.php?action=login',$cookie,'POST',['email'=>$email,'password'=>$password]);
        expect($status === 200, 'Test account login failed: ' . $email);
    }
    [, $adminSession] = request($base . 'mia_auth.php?action=session',$manager);
    [, $techSession] = request($base . 'mia_auth.php?action=session',$technician);
    [$status,$available] = request($base . 'mia_guest_assignment.php?request_id=1',$manager);
    expect($status === 200 && count($available['data']['staff']) === 1 && (int)$available['data']['staff'][0]['id'] === 2, 'On-duty list incorrect');
    [$status] = request($base . 'mia_guest_assignment.php',$manager,'POST',['request_id'=>1,'staff_id'=>2],$adminSession['csrf']);
    expect($status === 201, 'Assignment failed: HTTP ' . $status);
    [$status,$conversations] = request($base . 'mia_incident_chat.php',$technician);
    expect($status === 200 && count($conversations['data']['conversations']) === 1, 'Technician cannot see assigned mission');
    $id = (int)$conversations['data']['conversations'][0]['id'];
    [$status] = request($base . 'mia_incident_chat.php?id=' . $id,$other);
    expect($status === 404, 'Unassigned technician can access conversation');
    [$status] = request($base . 'mia_incident_chat.php',$manager,'POST',['id'=>$id,'action'=>'acknowledge'],$adminSession['csrf']);
    expect($status === 403, 'Manager incorrectly confirmed the mission');
    [$status] = request($base . 'mia_incident_chat.php',$technician,'POST',['id'=>$id,'action'=>'acknowledge'],'invalid');
    expect($status === 403, 'Invalid CSRF token accepted');
    [$status] = request($base . 'mia_incident_chat.php',$technician,'POST',['id'=>$id,'action'=>'message','message'=>'Test local'], $techSession['csrf']);
    expect($status === 201, 'Message send failed');
    [$status,$confirmation] = request($base . 'mia_incident_chat.php',$technician,'POST',['id'=>$id,'action'=>'acknowledge'],$techSession['csrf']);
    expect($status === 200 && !empty($confirmation['data']['acknowledged_at']), 'Confirmation failed');
    [$status,$assignment] = request($base . 'mia_guest_assignment.php?request_id=1',$manager);
    expect($status === 200 && !empty($assignment['data']['assignment']['acknowledged_at']), 'Manager cannot see confirmation');
    [$status,$chat] = request($base . 'mia_incident_chat.php?id=' . $id,$manager);
    expect($status === 200 && count($chat['data']['messages']) === 1 && $chat['data']['messages'][0]['body'] === 'Test local', 'Manager cannot read chat message');
    $stmt = $test->prepare('SELECT escalation_status,acknowledged_at FROM incident_conversations WHERE id=?'); $stmt->execute([$id]); $row=$stmt->fetch();
    expect($row['escalation_status'] === 'cancelled' && !empty($row['acknowledged_at']), 'Confirmation did not cancel pending escalation');
    expect((int)$test->query("SELECT COUNT(*) FROM audit_logs WHERE action='incident.acknowledged'")->fetchColumn() === 1, 'Confirmation audit missing');
    echo "Passed: real HTTP login, on-duty assignment, chat, confirmation, manager view, access control and CSRF.\n";

    $test->exec("INSERT INTO guest_emergency_requests(id,establishment_id,room_number,incident_type,description,requester_phone) VALUES(2,1,'TEST-LATE','Plomberie','Test uniquement','0000000000'),(3,1,'TEST-CLOSED','Plomberie','Test uniquement','0000000000')");
    foreach ([2,3] as $requestId) {
        [$status] = request($base . 'mia_guest_assignment.php',$manager,'POST',['request_id'=>$requestId,'staff_id'=>2],$adminSession['csrf']);
        expect($status === 201, 'Escalation fixture assignment failed');
    }
    $test->exec('UPDATE incident_conversations SET escalation_due_at=DATE_SUB(NOW(), INTERVAL 1 MINUTE) WHERE guest_request_id IN (1,2,3)');
    $test->exec('UPDATE guest_emergency_requests SET status="resolved" WHERE id=3');
    runEscalationCheck($stage);
    runEscalationCheck($stage);
    expect((int)$test->query('SELECT COUNT(*) FROM incident_escalation_log')->fetchColumn() === 1, 'Escalation duplicated or included confirmed/closed requests');
    expect((int)$test->query('SELECT COUNT(*) FROM notifications')->fetchColumn() === 1, 'Notification duplicated');
    [$status,$alerts] = request($base . 'mia_incident_alerts.php',$manager);
    expect($status === 200 && count($alerts['data']['alerts']) === 1 && (int)$alerts['data']['alerts'][0]['guest_request_id'] === 2, 'Manager alert missing');
    [$status] = request($base . 'mia_incident_alerts.php',$technician);
    expect($status === 403, 'Technician accessed management alerts');
    $lateId = (int)$alerts['data']['alerts'][0]['conversation_id'];
    $test->exec("INSERT INTO establishments(id,code,name,status) VALUES(2,'OTHER','Other Hotel','active')");
    $test->exec("INSERT INTO guest_emergency_requests(id,establishment_id,room_number,incident_type,description,requester_phone) VALUES(4,2,'OTHER','Plomberie','Test uniquement','0000000000')");
    $test->exec('INSERT INTO incident_conversations(establishment_id,guest_request_id,assigned_user_id,assigned_by,escalation_due_at) VALUES(2,4,3,1,NOW())');
    $otherId = (int)$test->lastInsertId();
    $test->prepare('INSERT INTO incident_escalation_log(conversation_id) VALUES(?)')->execute([$otherId]);
    [$status,$isolatedAlerts] = request($base . 'mia_incident_alerts.php',$manager);
    expect($status === 200 && count($isolatedAlerts['data']['alerts']) === 1 && (int)$isolatedAlerts['data']['alerts'][0]['guest_request_id'] === 2, 'Another hotel alert leaked');
    [$status] = request($base . 'mia_incident_chat.php',$technician,'POST',['id'=>$lateId,'action'=>'acknowledge'],$techSession['csrf']);
    expect($status === 200, 'Late confirmation failed');
    [$status,$alerts] = request($base . 'mia_incident_alerts.php',$manager);
    expect($status === 200 && count($alerts['data']['alerts']) === 0, 'Confirmed alert remains active');
    expect((int)$test->query('SELECT COUNT(*) FROM incident_escalation_log')->fetchColumn() === 2, 'Alert history was removed');
    echo "Passed: overdue detection, no duplicates, closed/confirmed exclusion, alert access and late confirmation.\n";
} finally {
    if (is_resource($server)) { proc_terminate($server); proc_close($server); }
    if (is_dir($stage)) cleanTestStage($stage, $root, $name);
    if ($created && preg_match('/^mia_chat_test_[a-f0-9]{12}$/D', $name)) { $test = null; $pdo->exec("DROP DATABASE `$name`"); }
}
