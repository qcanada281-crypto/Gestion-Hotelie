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
function request(string $url, string $cookie, string $method = 'GET', ?array $body = null, ?string $csrf = null, ?int $expectedUser = null): array {
    $curl = curl_init($url);
    $headers = ['Accept: application/json'];
    if ($body !== null) $headers[] = 'Content-Type: application/json';
    if ($csrf !== null) $headers[] = 'X-CSRF-Token: ' . $csrf;
    if ($expectedUser !== null) $headers[] = 'X-MIA-Expected-User: ' . $expectedUser;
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
function uploadAttachment(string $url, string $cookie, int $conversation, string $path, string $name, string $csrf, int $expectedUser, string $caption = ''): array {
    $curl=curl_init($url);
    curl_setopt_array($curl,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_TIMEOUT=>15,CURLOPT_COOKIEFILE=>$cookie,CURLOPT_COOKIEJAR=>$cookie,
        CURLOPT_POST=>true,CURLOPT_HTTPHEADER=>['Accept: application/json','X-CSRF-Token: '.$csrf,'X-MIA-Expected-User: '.$expectedUser],
        CURLOPT_POSTFIELDS=>['id'=>(string)$conversation,'action'=>'attachment','message'=>$caption,'file'=>new CURLFile($path,'application/octet-stream',$name)]]);
    $response=curl_exec($curl);
    if ($response===false) throw new RuntimeException('Upload test unavailable: '.curl_error($curl));
    $status=curl_getinfo($curl,CURLINFO_RESPONSE_CODE); curl_close($curl);
    $data=json_decode($response,true);
    if (!is_array($data)) throw new RuntimeException('Unexpected upload response, status '.$status);
    return [$status,$data];
}
function downloadAttachment(string $url, string $cookie): array {
    $headers=[]; $curl=curl_init($url);
    curl_setopt_array($curl,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_TIMEOUT=>10,CURLOPT_COOKIEFILE=>$cookie,CURLOPT_COOKIEJAR=>$cookie,
        CURLOPT_HEADERFUNCTION=>static function($curl,string $line) use (&$headers): int { $parts=explode(':',$line,2); if(count($parts)===2)$headers[strtolower(trim($parts[0]))]=trim($parts[1]); return strlen($line); }]);
    $body=curl_exec($curl);
    if ($body===false) throw new RuntimeException('Download test unavailable: '.curl_error($curl));
    $status=curl_getinfo($curl,CURLINFO_RESPONSE_CODE); curl_close($curl);
    return [$status,$headers,$body];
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
    foreach (['users','roles','establishments','establishment_users','establishment_settings','guest_emergency_requests','audit_logs','weekly_staff_shifts','weekly_staff_shift_members','incident_conversations','incident_messages','incident_escalation_log','incident_message_reads','incident_message_attachments'] as $table) {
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
    $stmt->execute([3,'Test technician','other@example.test',$hash,'Electricite','active']);
    $stmt->execute([4,'Second manager','manager2@example.test',$hash,null,'active']);
    $test->exec('UPDATE users SET admin_profile="principal" WHERE id=1');
    $test->exec('UPDATE users SET admin_profile="secondary" WHERE id=4');
    $test->exec('INSERT INTO establishment_users(establishment_id,user_id,role_id,active) VALUES(1,1,1,1),(1,2,2,1),(1,3,2,1),(1,4,1,1)');
    $test->exec("INSERT INTO establishment_settings(establishment_id,timezone) VALUES(1,'Africa/Casablanca')");
    $now = new DateTimeImmutable('now', new DateTimeZone('Africa/Casablanca'));
    $start = $now->modify('-1 hour'); $end = $now->modify('+1 hour');
    $shift = $test->prepare('INSERT INTO weekly_staff_shifts(establishment_id,title,weekday,start_time,end_time) VALUES(1,?,?,?,?)');
    $shift->execute(['Test shift',(int)$start->format('N'),$start->format('H:i:s'),$end->format('H:i:s')]);
    $shiftId = (int)$test->lastInsertId();
    $test->prepare('INSERT INTO weekly_staff_shift_members(shift_id,user_id) VALUES(?,2)')->execute([$shiftId]);
    $test->exec("INSERT INTO guest_emergency_requests(id,establishment_id,room_number,incident_type,description,requester_phone) VALUES(1,1,'TEST-CHAT','Plomberie','Test uniquement','0000000000')");

    foreach (['api','public/api','app/Core','config','sessions','scripts'] as $dir) {
        if (!mkdir($stage . '/' . $dir, 0700, true) && !is_dir($stage . '/' . $dir)) throw new RuntimeException('Unable to create staging directory');
    }
    foreach ([
        'api/mia_auth.php', 'api/mia_guest_assignment.php', 'api/mia_incident_chat.php',
        'api/mia_incident_attachment.php', 'api/mia_incident_alerts.php', 'scripts/check_incident_escalations.php',
        'app/Core/Response.php', 'app/Core/Auth.php', 'app/Core/Csrf.php', 'app/Core/MiaAccess.php',
        'app/Core/OnDutyStaff.php', 'app/Core/IncidentAcknowledgement.php', 'app/Core/ChatAttachment.php',
        'app/Core/UnreadMessages.php', 'app/Core/IncidentWorkflow.php', 'app/Core/InventoryService.php',
        'app/Core/EstablishmentScope.php', 'app/Core/WorkOrderLifecycle.php',
    ] as $file) {
        if (!copy($root . '/' . $file, $stage . '/' . $file)) throw new RuntimeException('Unable to stage ' . $file);
    }
    $config = file_get_contents($root . '/config/database.php');
    $sourcePath = "dirname(__DIR__) . DIRECTORY_SEPARATOR . '.env'";
    $config = str_replace($sourcePath, var_export($root . DIRECTORY_SEPARATOR . '.env', true), $config, $pathChanges);
    $config = str_replace('static $connections = [];', 'static $connections = []; $databaseName = ' . var_export($name, true) . ';', $config, $dbChanges);
    expect($pathChanges === 1 && $dbChanges === 1, 'Could not isolate database configuration');
    file_put_contents($stage . '/config/database.php', $config, LOCK_EX);

    $socket = stream_socket_server('tcp://127.0.0.1:0', $errno, $error);
    if (!$socket) throw new RuntimeException('Cannot allocate local test port');
    $address = stream_socket_get_name($socket, false); fclose($socket);
    $port = (int)substr(strrchr($address, ':'), 1);
    $server = proc_open([PHP_BINARY,'-d','session.save_path=' . $stage . '/sessions','-d','upload_tmp_dir='.$stage.'/sessions','-S','127.0.0.1:' . $port,'-t',$stage],
        [0=>['pipe','r'],1=>['file',$stage . '/server.log','a'],2=>['file',$stage . '/server.log','a']], $pipes, $stage, null, ['bypass_shell'=>true]);
    if (!is_resource($server)) throw new RuntimeException('Cannot start isolated PHP server');
    fclose($pipes[0]);
    $ready = false;
    for ($i=0; $i<40; $i++) { $probe = @fsockopen('127.0.0.1',$port,$errno,$error,0.2); if ($probe) { fclose($probe); $ready=true; break; } usleep(100000); }
    expect($ready, 'Isolated PHP server did not start');
    copy($root.'/public/api/mia_guest_assignment.php', $stage.'/public/api/mia_guest_assignment.php');
    $inbox = 'http://127.0.0.1:' . $port . '/public/api/mia_guest_assignment.php?resource=messages';
    $base = 'http://127.0.0.1:' . $port . '/api/';
    $manager = $stage . '/manager.cookie'; $manager2 = $stage . '/manager2.cookie'; $technician = $stage . '/technician.cookie'; $other = $stage . '/other.cookie';
    foreach ([[$manager,'manager@example.test'],[$manager2,'manager2@example.test'],[$technician,'technician@example.test'],[$other,'other@example.test']] as [$cookie,$email]) {
        [$status] = request($base . 'mia_auth.php?action=login',$cookie,'POST',['email'=>$email,'password'=>$password]);
        expect($status === 200, 'Test account login failed: ' . $email);
    }
    [, $adminSession] = request($base . 'mia_auth.php?action=session',$manager);
    [, $admin2Session] = request($base . 'mia_auth.php?action=session',$manager2);
    [, $techSession] = request($base . 'mia_auth.php?action=session',$technician);
    [, $otherSession] = request($base . 'mia_auth.php?action=session',$other);
    [$status,$available] = request($base . 'mia_guest_assignment.php?request_id=1',$manager);
    expect($status === 200 && count($available['data']['staff']) === 1 && (int)$available['data']['staff'][0]['id'] === 2, 'On-duty list incorrect');
    [$status] = request($base . 'mia_guest_assignment.php',$manager,'POST',['request_id'=>1,'staff_id'=>2],$adminSession['csrf']);
    expect($status === 201, 'Assignment failed: HTTP ' . $status);
    [$status,$conversations] = request($base . 'mia_incident_chat.php',$technician);
    expect($status === 200 && count($conversations['data']['conversations']) === 1, 'Technician cannot see assigned mission');
    $id = (int)$conversations['data']['conversations'][0]['id'];
    [$status,$hosted] = request($inbox,$technician,'GET',null,null,2);
    expect($status === 200 && (int)$hosted['data']['conversations'][0]['id'] === $id, 'Assignment inbox unavailable');
    [$status] = request($inbox.'&id='.$id,$other);
    expect($status === 404, 'Assignment inbox leaked a conversation');
    [$status] = request($inbox,$technician,'POST',['id'=>$id,'action'=>'message','message'=>'No CSRF'],'invalid');
    expect($status === 403, 'Assignment inbox missing CSRF check');
    expect((int)$conversations['data']['conversations'][0]['guest_request_id'] === 1, 'Conversation missing request identity');
    expect((int)$conversations['data']['user_id'] === 2, 'Conversation list viewer identity incorrect');
    expect($conversations['data']['conversations'][0]['assigned_by_name'] === 'Test manager' && $conversations['data']['conversations'][0]['assigned_by_admin_profile'] === 'principal', 'Technician cannot identify the assigning manager');
    [$status,$changed] = request($base . 'mia_incident_chat.php',$technician,'GET',null,null,1);
    expect($status === 409 && ($changed['code'] ?? '') === 'session_changed', 'Changed browser session was not detected');
    [$status] = request($base . 'mia_incident_chat.php',$technician,'POST',['id'=>$id,'action'=>'message','message'=>'Must not be saved'],$techSession['csrf'],1);
    expect($status === 409 && (int)$test->query('SELECT COUNT(*) FROM incident_messages')->fetchColumn() === 0, 'Changed session sent a message');
    [$status] = request($base . 'mia_incident_chat.php?id=' . $id,$other);
    expect($status === 404, 'Unassigned technician can access conversation');
    [$status] = request($base . 'mia_incident_chat.php',$manager,'POST',['id'=>$id,'action'=>'acknowledge'],$adminSession['csrf']);
    expect($status === 403, 'Manager incorrectly confirmed the mission');
    [$status] = request($base . 'mia_incident_chat.php',$technician,'POST',['id'=>$id,'action'=>'acknowledge'],'invalid');
    expect($status === 403, 'Invalid CSRF token accepted');
    [$status,$sent] = request($inbox,$technician,'POST',['id'=>$id,'action'=>'message','message'=>'Test local'], $techSession['csrf']);
    expect($status === 201, 'Message send failed');
    $firstMessageId=(int)$sent['data']['id'];
    [$status,$unreadAdmin] = request($base . 'mia_incident_chat.php?summary=1',$manager,'GET',null,null,1);
    [$status2,$unreadAdmin2] = request($base . 'mia_incident_chat.php?summary=1',$manager2,'GET',null,null,4);
    [$status3,$unreadTech] = request($base . 'mia_incident_chat.php?summary=1',$technician,'GET',null,null,2);
    [$status4,$unreadOther] = request($base . 'mia_incident_chat.php?summary=1',$other,'GET',null,null,3);
    expect($status===200 && $status2===200 && $status3===200 && $status4===200 && $unreadAdmin['data']['unread_count']===1 && $unreadAdmin2['data']['unread_count']===1 && $unreadTech['data']['unread_count']===0 && $unreadOther['data']['unread_count']===0, 'Unread messages are not isolated by recipient');
    [$status] = request($base . 'mia_incident_chat.php',$manager,'POST',['id'=>$id,'action'=>'mark_read','last_message_id'=>$firstMessageId],'invalid',1);
    expect($status===403, 'Read state accepted invalid CSRF');
    [$status] = request($base . 'mia_incident_chat.php',$manager,'POST',['id'=>$id,'action'=>'mark_read','last_message_id'=>$firstMessageId],$adminSession['csrf'],1);
    expect($status===200, 'Manager cannot mark a message read');
    [, $unreadAdmin] = request($base . 'mia_incident_chat.php?summary=1',$manager,'GET',null,null,1);
    [, $unreadAdmin2] = request($base . 'mia_incident_chat.php?summary=1',$manager2,'GET',null,null,4);
    expect($unreadAdmin['data']['unread_count']===0 && $unreadAdmin2['data']['unread_count']===1, 'Read status leaked between managers');
    [$status,$profile] = request($base . 'mia_incident_chat.php?id='.$id.'&action=profile',$manager,'GET',null,null,1);
    expect($status===200 && (int)$profile['data']['profile']['id']===2 && $profile['data']['profile']['email']==='technician@example.test', 'Manager cannot identify assigned employee profile');
    [$status,$sharedProfile] = request($base . 'mia_incident_chat.php?id='.$id.'&action=profile',$manager2,'GET',null,null,4);
    expect($status===200 && (int)$sharedProfile['data']['profile']['id']===2, 'Second manager must have the same profile access');
    [$status] = request($base . 'mia_incident_chat.php?id='.$id.'&action=profile',$technician,'GET',null,null,2);
    expect($status===403, 'Technician can access administrative profile details');
    [$status,$confirmation] = request($base . 'mia_incident_chat.php',$technician,'POST',['id'=>$id,'action'=>'acknowledge'],$techSession['csrf']);
    expect($status === 200 && !empty($confirmation['data']['acknowledged_at']), 'Confirmation failed');
    [$status,$assignment] = request($base . 'mia_guest_assignment.php?request_id=1',$manager);
    expect($status === 200 && !empty($assignment['data']['assignment']['acknowledged_at']), 'Manager cannot see confirmation');
    [$status,$chat] = request($base . 'mia_incident_chat.php?id=' . $id,$manager);
    expect($status === 200 && count($chat['data']['messages']) === 1 && $chat['data']['messages'][0]['body'] === 'Test local', 'Manager cannot read chat message');
    [$status,$sharedChat] = request($base . 'mia_incident_chat.php?id=' . $id,$manager2,'GET',null,null,4);
    expect($status === 200 && count($sharedChat['data']['messages']) === 1, 'Second manager must have the same access');
    expect($chat['data']['messages'][0]['sender_kind'] === 'technician' && (int)$chat['data']['conversation']['guest_request_id'] === 1, 'Technician identity or request reference missing');
    $test->exec("INSERT INTO guest_emergency_requests(id,establishment_id,room_number,incident_type,description,requester_phone) VALUES(5,1,'TEST-CHAT','Plomberie','Deuxième demande','0000000000')");
    [$status,$secondAssignment] = request($base . 'mia_guest_assignment.php',$manager2,'POST',['request_id'=>5,'staff_id'=>2],$admin2Session['csrf']);
    expect($status === 201, 'Second manager cannot assign');
    $secondId = (int)$secondAssignment['data']['id'];
    [$status,$techList] = request($base . 'mia_incident_chat.php',$technician,'GET',null,null,2);
    $byRequest = array_column($techList['data']['conversations'], null, 'guest_request_id');
    expect($status === 200 && $byRequest[1]['assigned_by_name'] === 'Test manager' && $byRequest[5]['assigned_by_name'] === 'Second manager', 'Different assigning managers are not distinguishable');
    [$status,$sent2] = request($base . 'mia_incident_chat.php',$manager2,'POST',['id'=>$secondId,'action'=>'message','message'=>'Second request only'],$admin2Session['csrf'],4);
    expect($status === 201, 'Second manager cannot message');
    $secondMessageId=(int)$sent2['data']['id'];
    [, $techUnread] = request($base . 'mia_incident_chat.php?summary=1',$technician,'GET',null,null,2);
    [, $adminUnread] = request($base . 'mia_incident_chat.php?summary=1',$manager,'GET',null,null,1);
    [, $admin2Unread] = request($base . 'mia_incident_chat.php?summary=1',$manager2,'GET',null,null,4);
    expect($techUnread['data']['unread_count']===1 && $adminUnread['data']['unread_count']===1 && $admin2Unread['data']['unread_count']===1, 'Unread recipients or self-message exclusion are incorrect');
    $test->prepare('UPDATE incident_messages SET created_at=DATE_ADD(NOW(),INTERVAL 1 HOUR) WHERE id=?')->execute([$firstMessageId]);
    [$status,$techList] = request($base . 'mia_incident_chat.php',$technician,'GET',null,null,2);
    expect((int)$techList['data']['conversations'][0]['guest_request_id']===5, 'Unread conversations should be shown first');
    [$status] = request($base . 'mia_incident_chat.php',$technician,'POST',['id'=>$id,'action'=>'mark_read','last_message_id'=>$secondMessageId],$techSession['csrf'],2);
    expect($status===404, 'Read cursor accepted a message from a different conversation');
    [$status] = request($base . 'mia_incident_chat.php',$technician,'POST',['id'=>$secondId,'action'=>'mark_read','last_message_id'=>$secondMessageId],$techSession['csrf'],2);
    expect($status===200, 'Technician cannot mark message read');
    [, $techUnread] = request($base . 'mia_incident_chat.php?summary=1',$technician,'GET',null,null,2);
    expect($techUnread['data']['unread_count']===0, 'Read technician message remains unread');
    [$status,$techList] = request($base . 'mia_incident_chat.php',$technician,'GET',null,null,2);
    $byRequest = array_column($techList['data']['conversations'], null, 'guest_request_id');
    expect($byRequest[5]['last_message'] === 'Second request only' && $byRequest[1]['last_message'] === 'Test local', 'Conversation previews crossed incidents');
    [$status,$secondChat] = request($base . 'mia_incident_chat.php?id='.$secondId,$technician,'GET',null,null,2);
    expect($status === 200 && count($secondChat['data']['messages']) === 1 && $secondChat['data']['messages'][0]['body'] === 'Second request only', 'Second request message missing');
    expect($secondChat['data']['messages'][0]['sender_kind'] === 'management' && $secondChat['data']['messages'][0]['sender_admin_profile'] === 'secondary', 'Manager role not identified');
    [$status,$firstChat] = request($base . 'mia_incident_chat.php?id='.$id,$technician,'GET',null,null,2);
    expect($status === 200 && count($firstChat['data']['messages']) === 1 && $firstChat['data']['messages'][0]['body'] === 'Test local', 'Messages crossed conversation boundaries');
    [$status] = request($base . 'mia_incident_chat.php?id='.$secondId,$other,'GET',null,null,3);
    expect($status === 404, 'Unassigned technician can read second conversation');
    [$status,$newer] = request($base . 'mia_incident_chat.php',$manager2,'POST',['id'=>$secondId,'action'=>'message','message'=>'New after read'],$admin2Session['csrf'],4);
    expect($status===201, 'Later manager message failed');
    $newerId=(int)$newer['data']['id'];
    [$status] = request($base . 'mia_incident_chat.php',$technician,'POST',['id'=>$secondId,'action'=>'mark_read','last_message_id'=>$secondMessageId],$techSession['csrf'],2);
    [, $techUnread] = request($base . 'mia_incident_chat.php?summary=1',$technician,'GET',null,null,2);
    expect($status===200 && $techUnread['data']['unread_count']===1 && $techUnread['data']['latest_unread_id']===$newerId, 'Late message was marked read by an older cursor');
    [$status] = request($base . 'mia_incident_chat.php',$technician,'POST',['id'=>$secondId,'action'=>'mark_read','last_message_id'=>$newerId],$techSession['csrf'],2);
    [$status] = request($base . 'mia_incident_chat.php',$technician,'POST',['id'=>$secondId,'action'=>'mark_read','last_message_id'=>$secondMessageId],$techSession['csrf'],2);
    [, $techUnread] = request($base . 'mia_incident_chat.php?summary=1',$technician,'GET',null,null,2);
    expect($techUnread['data']['unread_count']===0, 'Out-of-order cursor moved backwards');
    $test->prepare('INSERT INTO weekly_staff_shift_members(shift_id,user_id) VALUES(?,3)')->execute([$shiftId]);
    $test->exec("INSERT INTO guest_emergency_requests(id,establishment_id,room_number,incident_type,description,requester_phone) VALUES(6,1,'TEST-CHAT','Electricite','Autre technicien','0000000000')");
    [$status,$thirdAssignment] = request($base . 'mia_guest_assignment.php',$manager,'POST',['request_id'=>6,'staff_id'=>3],$adminSession['csrf'],1);
    expect($status===201, 'Second technician assignment failed');
    [$status,$sameNameProfile] = request($base . 'mia_incident_chat.php?id='.$thirdAssignment['data']['id'].'&action=profile',$manager,'GET',null,null,1);
    expect($status===200 && (int)$sameNameProfile['data']['profile']['id']===3 && $sameNameProfile['data']['profile']['name']===$profile['data']['profile']['name'] && $sameNameProfile['data']['profile']['email']!==$profile['data']['profile']['email'], 'Same-name employees were not distinguished by profile');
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
    [$status] = request($base . 'mia_incident_chat.php?id='.$otherId.'&action=profile',$manager,'GET',null,null,1);
    expect($status===404, 'Profile from another establishment was exposed');
    [$status,$isolatedAlerts] = request($base . 'mia_incident_alerts.php',$manager);
    expect($status === 200 && count($isolatedAlerts['data']['alerts']) === 1 && (int)$isolatedAlerts['data']['alerts'][0]['guest_request_id'] === 2, 'Another hotel alert leaked');
    [$status] = request($base . 'mia_incident_chat.php',$technician,'POST',['id'=>$lateId,'action'=>'acknowledge'],$techSession['csrf']);
    expect($status === 200, 'Late confirmation failed');
    [$status,$alerts] = request($base . 'mia_incident_alerts.php',$manager);
    expect($status === 200 && count($alerts['data']['alerts']) === 0, 'Confirmed alert remains active');
    expect((int)$test->query('SELECT COUNT(*) FROM incident_escalation_log')->fetchColumn() === 2, 'Alert history was removed');
    $bulk=$test->prepare('INSERT INTO incident_messages(conversation_id,sender_user_id,body) VALUES(?,4,?)');
    for($n=0;$n<501;$n++) $bulk->execute([$secondId,'History '.$n]);
    [$status,$latestPage] = request($base . 'mia_incident_chat.php?id='.$secondId,$technician,'GET',null,null,2);
    expect($status===200 && count($latestPage['data']['messages'])===500 && $latestPage['data']['has_more'], 'Recent page should expose older history');
    $oldestShown=(int)$latestPage['data']['messages'][0]['id'];
    [$status,$olderPage] = request($base . 'mia_incident_chat.php?id='.$secondId.'&before_id='.$oldestShown,$technician,'GET',null,null,2);
    expect($status===200 && count($olderPage['data']['messages'])>0 && (int)end($olderPage['data']['messages'])['id']<$oldestShown, 'Older message page is incorrect');
    echo "Passed: overdue detection, no duplicates, closed/confirmed exclusion, alert access and late confirmation.\n";

    $notePath=$stage.'/fixture.txt'; $noteBytes="Test attachment\n"; file_put_contents($notePath,$noteBytes);
    $imagePath=$stage.'/fixture.png'; $imageBytes=base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aS8AAAAASUVORK5CYII=',true); file_put_contents($imagePath,$imageBytes);
    $beforeMessages=(int)$test->query('SELECT COUNT(*) FROM incident_messages')->fetchColumn();
    [$status] = uploadAttachment($base.'mia_incident_chat.php',$other,$id,$notePath,'note.txt',$otherSession['csrf'],3);
    expect($status===404, 'Unassigned technician could upload');
    [$status] = uploadAttachment($base.'mia_incident_chat.php',$technician,$id,$notePath,'note.txt','invalid',2);
    expect($status===403, 'Upload accepted invalid CSRF');
    [$status] = uploadAttachment($base.'mia_incident_chat.php',$technician,$id,$notePath,'note.txt',$techSession['csrf'],1);
    expect($status===409, 'Upload accepted a changed session');
    [$status] = uploadAttachment($base.'mia_incident_chat.php',$technician,$id,$notePath,'file.php',$techSession['csrf'],2);
    expect($status===422, 'Executable attachment accepted');
    [$status] = uploadAttachment($base.'mia_incident_chat.php',$technician,$id,$notePath,'fake.png',$techSession['csrf'],2);
    expect($status===422, 'Disguised image accepted');
    $largePath=$stage.'/large.txt'; $large=fopen($largePath,'wb'); ftruncate($large,5*1024*1024+1); fclose($large);
    [$status] = uploadAttachment($base.'mia_incident_chat.php',$technician,$id,$largePath,'large.txt',$techSession['csrf'],2);
    expect($status===413, 'Oversized attachment accepted');
    expect((int)$test->query('SELECT COUNT(*) FROM incident_messages')->fetchColumn()===$beforeMessages, 'Rejected uploads created messages');
    [, $beforeAdminUnread] = request($base.'mia_incident_chat.php?summary=1',$manager,'GET',null,null,1);
    [$status,$uploaded] = uploadAttachment($base.'mia_incident_chat.php',$technician,$id,$notePath,'note.txt',$techSession['csrf'],2);
    expect($status===201, 'Document upload failed');
    [, $afterAdminUnread] = request($base.'mia_incident_chat.php?summary=1',$manager,'GET',null,null,1);
    expect($afterAdminUnread['data']['unread_count']===$beforeAdminUnread['data']['unread_count']+1, 'Document message did not notify the recipient');
    [$status,$withFile] = request($base.'mia_incident_chat.php?id='.$id,$manager,'GET',null,null,1);
    $last=end($withFile['data']['messages']);
    expect($status===200 && $last['body']==='' && $last['attachment_name']==='note.txt' && $last['attachment_kind']==='document', 'Attachment-only message missing');
    $attachmentId=(int)$last['attachment_id'];
    [$status,$headers,$bytes] = downloadAttachment($base.'mia_incident_attachment.php?id='.$attachmentId,$manager);
    expect($status===200 && $bytes===$noteBytes && str_starts_with($headers['content-disposition']??'','attachment') && ($headers['x-content-type-options']??'')==='nosniff', 'Document download is incorrect or unsafe');
    [$status,$headers] = downloadAttachment($base.'mia_incident_attachment.php?id='.$attachmentId.'&inline=1',$manager);
    expect($status===200 && str_starts_with($headers['content-disposition']??'','attachment'), 'Documents must not be displayed inline');
    [$status] = downloadAttachment($base.'mia_incident_attachment.php?id='.$attachmentId,$other);
    expect($status===404, 'Unassigned technician downloaded a private attachment');
    [$status] = downloadAttachment($base.'mia_incident_attachment.php?id='.$attachmentId,$stage.'/anonymous.cookie');
    expect($status===401, 'Anonymous attachment access was allowed');
    [$status,$uploadedImage] = uploadAttachment($base.'mia_incident_chat.php',$manager,$id,$imagePath,'photo.png',$adminSession['csrf'],1,'Caption');
    expect($status===201, 'Image upload failed');
    [$status,$withImage] = request($base.'mia_incident_chat.php?id='.$id,$technician,'GET',null,null,2);
    $last=end($withImage['data']['messages']);
    expect($last['body']==='Caption' && $last['attachment_kind']==='image' && $last['attachment_name']==='photo.png', 'Image message missing');
    [$status,$headers,$bytes] = downloadAttachment($base.'mia_incident_attachment.php?id='.(int)$last['attachment_id'].'&inline=1',$technician);
    expect($status===200 && $bytes===$imageBytes && ($headers['content-type']??'')==='image/png' && str_starts_with($headers['content-disposition']??'','inline'), 'Image preview is incorrect');
    [$status,$listWithImage] = request($base.'mia_incident_chat.php',$technician,'GET',null,null,2);
    $byRequest=array_column($listWithImage['data']['conversations'],null,'guest_request_id');
    expect($byRequest[1]['last_attachment_name']==='photo.png', 'Attachment preview missing in conversation list');
    foreach (['docx'=>'word/document.xml', 'xlsx'=>'xl/workbook.xml'] as $extension=>$mainEntry) {
        $officePath=$stage.'/fixture.'.$extension;
        $office=new ZipArchive();
        expect($office->open($officePath, ZipArchive::CREATE|ZipArchive::OVERWRITE)===true, 'Could not create Office fixture');
        foreach (['[Content_Types].xml', '_rels/.rels', $mainEntry] as $entry) $office->addFromString($entry, '<test/>');
        $office->close();
        [$status] = uploadAttachment($base.'mia_incident_chat.php',$manager,$id,$officePath,'fixture.'.$extension,$adminSession['csrf'],1);
        expect($status===201, 'Office upload failed: '.$extension);
        [$status,$officeChat] = request($base.'mia_incident_chat.php?id='.$id,$technician,'GET',null,null,2);
        $officeMessage=end($officeChat['data']['messages']);
        expect($status===200 && $officeMessage['attachment_name']==='fixture.'.$extension, 'Office message missing: '.$extension);
        [$status,$headers,$bytes] = downloadAttachment($base.'mia_incident_attachment.php?id='.(int)$officeMessage['attachment_id'].'&inline=1',$technician);
        expect($status===200 && $bytes===file_get_contents($officePath) && str_starts_with($headers['content-disposition']??'','attachment'), 'Office download failed: '.$extension);
    }
    $filesBefore=glob($stage.'/storage/chat-attachments/*') ?: [];
    $messageCountBefore=(int)$test->query('SELECT COUNT(*) FROM incident_messages')->fetchColumn();
    $test->exec('ALTER TABLE incident_message_attachments DROP COLUMN original_name');
    [$status] = uploadAttachment($base.'mia_incident_chat.php',$technician,$id,$notePath,'rollback.txt',$techSession['csrf'],2);
    expect($status===503, 'A failed metadata insert did not return an error');
    expect(count(glob($stage.'/storage/chat-attachments/*') ?: [])===count($filesBefore) && (int)$test->query('SELECT COUNT(*) FROM incident_messages')->fetchColumn()===$messageCountBefore, 'Failed upload left an orphan file or message');
    echo "Passed: private image and document uploads, unread notification, validation, download and access isolation.\n";
} finally {
    if (is_resource($server)) { proc_terminate($server); proc_close($server); }
    if (is_dir($stage)) cleanTestStage($stage, $root, $name);
    if ($created && preg_match('/^mia_chat_test_[a-f0-9]{12}$/D', $name)) { $test = null; $pdo->exec("DROP DATABASE `$name`"); }
}
