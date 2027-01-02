<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/app/Core/Response.php';
require_once dirname(__DIR__) . '/app/Core/Auth.php';
require_once dirname(__DIR__) . '/app/Core/Csrf.php';
require_once dirname(__DIR__) . '/app/Core/MiaAccess.php';

const E_MAX_KWH = 99999999999.999;
const E_MAX_IMAGE_BYTES = 5242880;
const E_UPLOAD_DIRECTORY = 'uploads/electricity-readings';

function ee(string $message, int $status = 422): never { Response::error($message, $status); }
function ebody(): array {
    if (str_contains(strtolower((string) ($_SERVER['CONTENT_TYPE'] ?? '')), 'application/json')) {
        $body = json_decode((string) file_get_contents('php://input'), true);
        return is_array($body) ? $body : [];
    }
    return $_POST;
}
function edate(string $value): DateTimeImmutable {
    $date = DateTimeImmutable::createFromFormat('!Y-m-d', $value);
    $errors = DateTimeImmutable::getLastErrors();
    if (!$date || ($errors !== false && ($errors['warning_count'] || $errors['error_count'])) || $date > new DateTimeImmutable('today')) ee('Date invalide');
    return $date;
}
function enumber(mixed $value, string $label, float $minimum = 0): float {
    if (!is_scalar($value) || !is_numeric((string) $value)) ee("$label invalide");
    $number = (float) $value;
    if (!is_finite($number) || $number < $minimum || $number > E_MAX_KWH) ee("$label invalide");
    return $number;
}
function eperiod(string $type, string $date): array {
    $reference = edate($date);
    if ($type === 'day') return ['day', $reference, $reference, $reference->format('d/m/Y')];
    if ($type === 'week') {
        $start = $reference->modify('monday this week');
        return ['week', $start, $start->modify('+6 days'), $start->format('d/m/Y').' — '.$start->modify('+6 days')->format('d/m/Y')];
    }
    if ($type === 'month') return ['month', $reference->modify('first day of this month'), $reference->modify('last day of this month'), $reference->format('m/Y')];
    ee('Période invalide');
}
function emeters(PDO $pdo, int $establishmentId): array {
    $query = $pdo->prepare('SELECT id,code,zone_name,rated_power_kw,active,created_at,deactivated_at FROM electricity_meters WHERE establishment_id=? ORDER BY active DESC,zone_name,code');
    $query->execute([$establishmentId]);
    return $query->fetchAll();
}
function eaudit(PDO $pdo, array $user, string $action, string $type, string $id, array $metadata = []): void {
    $query = $pdo->prepare('INSERT INTO audit_logs(establishment_id,user_id,action,entity_type,entity_id,metadata,ip_address) VALUES(?,?,?,?,?,?,?)');
    $query->execute([(int)$user['establishment_id'], (int)$user['id'], $action, $type, $id, json_encode($metadata, JSON_UNESCAPED_UNICODE), $_SERVER['REMOTE_ADDR'] ?? null]);
}
function ephoto(array $file): ?string {
    if (($file['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE) return null;
    if (($file['error'] ?? UPLOAD_ERR_OK) !== UPLOAD_ERR_OK || !is_uploaded_file((string)($file['tmp_name'] ?? ''))) ee('Échec de l’envoi de la photo');
    if ((int)($file['size'] ?? 0) > E_MAX_IMAGE_BYTES) ee('La photo dépasse 5 Mo');
    $tmp = (string)$file['tmp_name'];
    $mime = (new finfo(FILEINFO_MIME_TYPE))->file($tmp);
    $extensions = ['image/jpeg'=>'jpg','image/png'=>'png','image/webp'=>'webp'];
    if (!isset($extensions[$mime]) || !is_array(@getimagesize($tmp))) ee('Format de photo non pris en charge');
    $directory = dirname(__DIR__).'/public/'.E_UPLOAD_DIRECTORY;
    if (!is_dir($directory) && !mkdir($directory, 0755, true) && !is_dir($directory)) ee('Dossier photo indisponible', 500);
    $path = E_UPLOAD_DIRECTORY.'/'.bin2hex(random_bytes(18)).'.'.$extensions[$mime];
    if (!move_uploaded_file($tmp, dirname(__DIR__).'/public/'.$path)) ee('Impossible d’enregistrer la photo', 500);
    return $path;
}
function erange(PDO $pdo, int $meterId, string $date, float $value): void {
    $previous = $pdo->prepare('SELECT reading_kwh FROM electricity_meter_readings WHERE meter_id=? AND status="active" AND reading_date<? ORDER BY reading_date DESC,id DESC LIMIT 1 FOR UPDATE');
    $previous->execute([$meterId, $date]);
    if (($old = $previous->fetchColumn()) !== false && $value < (float)$old) ee('Index inférieur au relevé précédent');
    $next = $pdo->prepare('SELECT reading_kwh FROM electricity_meter_readings WHERE meter_id=? AND status="active" AND reading_date>? ORDER BY reading_date,id LIMIT 1 FOR UPDATE');
    $next->execute([$meterId, $date]);
    if (($following = $next->fetchColumn()) !== false && $value > (float)$following) ee('Index supérieur à un relevé ultérieur');
}
function eexpectedRange(array $meter, DateTimeImmutable $start, DateTimeImmutable $end, DateTimeImmutable $today): array {
    $created = (new DateTimeImmutable((string)$meter['created_at']))->setTime(0, 0);
    $rangeStart = $created > $start ? $created : $start;
    $rangeEnd = $today < $end ? $today : $end;
    if (!empty($meter['deactivated_at'])) {
        $deactivated = (new DateTimeImmutable((string)$meter['deactivated_at']))->setTime(0, 0)->modify('-1 day');
        if ($deactivated < $rangeEnd) $rangeEnd = $deactivated;
    }
    return [$rangeStart, $rangeEnd];
}
function eoverview(PDO $pdo, int $establishmentId, array $period): array {
    [$type, $start, $end, $label] = $period;
    $meters = emeters($pdo, $establishmentId);
    $query = $pdo->prepare('SELECT r.id,r.meter_id,r.reading_date,r.reading_kwh,r.photo_path,r.corrects_reading_id,u.name AS entered_by,m.code,m.zone_name FROM electricity_meter_readings r JOIN electricity_meters m ON m.id=r.meter_id JOIN users u ON u.id=r.entered_by WHERE m.establishment_id=? AND r.status="active" AND r.reading_date<=? ORDER BY r.meter_id,r.reading_date,r.id');
    $query->execute([$establishmentId, $end->format('Y-m-d')]);
    $previous = []; $readings = []; $recorded = []; $meterTotals = []; $zoneTotals = []; $total = 0.0;
    foreach ($query->fetchAll() as $row) {
        $meterId = (int)$row['meter_id'];
        $old = $previous[$meterId] ?? null;
        $previous[$meterId] = (float)$row['reading_kwh'];
        if ($row['reading_date'] < $start->format('Y-m-d')) continue;
        $consumption = $old === null ? null : round((float)$row['reading_kwh'] - $old, 3);
        $row['previous_kwh'] = $old;
        $row['consumption_kwh'] = $consumption;
        if (!empty($row['photo_path'])) $row['photo_path'] = 'api/mia_media.php?type=reading&id=' . (int)$row['id'];
        $readings[] = $row;
        $recorded[$meterId][$row['reading_date']] = true;
        if ($consumption !== null) {
            $total += $consumption;
            $meterTotals[$meterId] = ($meterTotals[$meterId] ?? 0) + $consumption;
            $zoneTotals[$row['zone_name']] = ($zoneTotals[$row['zone_name']] ?? 0) + $consumption;
        }
    }
    $today = new DateTimeImmutable('today'); $rows = []; $days = []; $expected = 0; $received = 0; $missing = []; $missingMeters = [];
    foreach ($meters as $meter) {
        [$from, $to] = eexpectedRange($meter, $start, $end, $today);
        $state = [];
        if ($from <= $to) for ($day = $from; $day <= $to; $day = $day->modify('+1 day')) {
            $key = $day->format('Y-m-d'); $ok = isset($recorded[(int)$meter['id']][$key]);
            $state[$key] = $ok; $days[$key] = true; $expected++; $received += $ok ? 1 : 0;
            if (!$ok) {
                $entry = ['meter_id'=>(int)$meter['id'], 'code'=>$meter['code'], 'zone_name'=>$meter['zone_name'], 'date'=>$key];
                $missing[] = $entry; $missingMeters[(int)$meter['id']] = ['id'=>(int)$meter['id'], 'code'=>$meter['code'], 'zone_name'=>$meter['zone_name']];
            }
        }
        $rows[] = ['meter_id'=>(int)$meter['id'], 'code'=>$meter['code'], 'zone_name'=>$meter['zone_name'], 'active'=>(bool)$meter['active'], 'days'=>$state];
    }
    arsort($meterTotals); $top = null; $topId = array_key_first($meterTotals);
    if ($topId !== null) foreach ($meters as $meter) if ((int)$meter['id'] === (int)$topId) $top = ['code'=>$meter['code'], 'zone_name'=>$meter['zone_name'], 'consumption_kwh'=>round($meterTotals[$topId], 3)];
    ksort($days);
    $historyQuery = $pdo->prepare('SELECT r.id,r.meter_id,r.reading_date,r.reading_kwh,r.status,r.corrected_at,r.correction_reason,r.corrects_reading_id,u.name AS corrected_by_name FROM electricity_meter_readings r LEFT JOIN users u ON u.id=r.corrected_by JOIN electricity_meters m ON m.id=r.meter_id WHERE m.establishment_id=? AND r.reading_date BETWEEN ? AND ? AND (r.status="corrected" OR r.corrects_reading_id IS NOT NULL) ORDER BY r.reading_date DESC,r.id DESC');
    $historyQuery->execute([$establishmentId, $start->format('Y-m-d'), $end->format('Y-m-d')]);
    $establishment = $pdo->prepare('SELECT name FROM establishments WHERE id=?'); $establishment->execute([$establishmentId]);
    usort($readings, static fn(array $a, array $b): int => strcmp($b['reading_date'], $a['reading_date']) ?: ((int)$b['id'] <=> (int)$a['id']));
    return [
        'establishment_name'=>$establishment->fetchColumn() ?: 'MIA HOTELS',
        'period'=>['type'=>$type,'start'=>$start->format('Y-m-d'),'end'=>$end->format('Y-m-d'),'label'=>$label],
        'meters'=>$meters,'readings'=>$readings,'correction_history'=>$historyQuery->fetchAll(),'missing_meters'=>array_values($missingMeters),
        'completeness'=>['days'=>array_keys($days),'rows'=>$rows,'expected'=>$expected,'received'=>$received,'missing'=>$missing],
        'summary'=>['consumption_kwh'=>round($total,3),'active_meters'=>count(array_filter($meters,static fn(array $m):bool=>(int)$m['active']===1)),'recorded_meters'=>count(array_unique(array_column($readings,'meter_id'))),'expected_readings'=>$expected,'received_readings'=>$received,'missing_count'=>count($missing),'top_meter'=>$top],
        'zones'=>array_map(static fn(string $zone,float $value):array=>['zone_name'=>$zone,'consumption_kwh'=>round($value,3)],array_keys($zoneTotals),$zoneTotals),
        'meter_totals'=>$meterTotals,'zone_totals'=>$zoneTotals
    ];
}
function epreviousPeriod(array $current): array {
    $start = new DateTimeImmutable($current['period']['start']);
    $date = match($current['period']['type']) {'day'=>$start->modify('-1 day'),'week'=>$start->modify('-7 days'),'month'=>$start->modify('-1 month')};
    return eperiod($current['period']['type'], $date->format('Y-m-d'));
}
function ecomparison(array $current, array $previous): array {
    $currentTotal = (float)$current['summary']['consumption_kwh']; $previousTotal = (float)$previous['summary']['consumption_kwh'];
    $complete = $current['completeness']['expected'] > 0 && $current['completeness']['expected'] === $current['completeness']['received'] && $previous['completeness']['expected'] > 0 && $previous['completeness']['expected'] === $previous['completeness']['received'];
    $alerts = [];
    if ($complete) foreach (['meter'=>'meter_totals','zone'=>'zone_totals'] as $scope=>$field) foreach ($current[$field] as $key=>$value) {
        $before = $previous[$field][$key] ?? null; $value = (float)$value;
        if ($before === null || (float)$before <= 0 || $value < 10) continue;
        $percent = (($value - (float)$before) * 100) / (float)$before;
        if ($percent >= 30) $alerts[] = ['scope'=>$scope,'key'=>(string)$key,'current_kwh'=>round($value,3),'previous_kwh'=>round((float)$before,3),'change_percent'=>round($percent,1)];
    }
    return ['available'=>$complete && $previousTotal > 0,'previous_kwh'=>round($previousTotal,3),'change_kwh'=>round($currentTotal-$previousTotal,3),'change_percent'=>$previousTotal>0?round((($currentTotal-$previousTotal)*100)/$previousTotal,1):null,'alerts'=>$alerts];
}
function ecreateMeter(PDO $pdo,array $user,array $body):never {
    $code=strtoupper(trim((string)($body['code']??'')));$zone=trim((string)($body['zone_name']??''));$power=trim((string)($body['rated_power_kw']??''));
    if(!preg_match('/^[A-Z0-9][A-Z0-9._-]{0,39}$/',$code)||mb_strlen($zone)<2||mb_strlen($zone)>160) ee('Compteur invalide');
    try{$q=$pdo->prepare('INSERT INTO electricity_meters(establishment_id,code,zone_name,rated_power_kw)VALUES(?,?,?,?)');$q->execute([(int)$user['establishment_id'],$code,$zone,$power===''?null:enumber($power,'Puissance',.001)]);}catch(PDOException $e){if($e->getCode()==='23000')ee('Code compteur déjà utilisé',409);throw $e;}
    eaudit($pdo,$user,'electricity_meter.created','electricity_meter',(string)$pdo->lastInsertId());Response::json(['success'=>true],201);
}
function eupdateMeter(PDO $pdo,array $user,array $body):never {
    $id=(int)($body['id']??0);$code=strtoupper(trim((string)($body['code']??'')));$zone=trim((string)($body['zone_name']??''));$power=trim((string)($body['rated_power_kw']??''));
    if($id<1||!preg_match('/^[A-Z0-9][A-Z0-9._-]{0,39}$/',$code)||mb_strlen($zone)<2||mb_strlen($zone)>160)ee('Compteur invalide');
    try{$q=$pdo->prepare('UPDATE electricity_meters SET code=?,zone_name=?,rated_power_kw=? WHERE id=? AND establishment_id=?');$q->execute([$code,$zone,$power===''?null:enumber($power,'Puissance',.001),$id,(int)$user['establishment_id']]);}catch(PDOException $e){if($e->getCode()==='23000')ee('Code compteur déjà utilisé',409);throw $e;}
    if(!$q->rowCount())ee('Compteur introuvable',404);eaudit($pdo,$user,'electricity_meter.updated','electricity_meter',(string)$id);Response::json(['success'=>true]);
}
function etoggle(PDO $pdo,array $user,array $body):never {
    $id=(int)($body['id']??0);$active=filter_var($body['active']??null,FILTER_VALIDATE_BOOLEAN,FILTER_NULL_ON_FAILURE);if($id<1||$active===null)ee('Action invalide');
    $q=$pdo->prepare('UPDATE electricity_meters SET active=?,deactivated_at=IF(?,NULL,NOW()) WHERE id=? AND establishment_id=?');$q->execute([$active?1:0,$active?1:0,$id,(int)$user['establishment_id']]);
    if(!$q->rowCount())ee('Compteur introuvable',404);eaudit($pdo,$user,$active?'electricity_meter.reactivated':'electricity_meter.deactivated','electricity_meter',(string)$id);Response::json(['success'=>true]);
}
function ereading(PDO $pdo,array $user,array $body,bool $correction=false):never {
    $value=enumber($body['reading_kwh']??null,'Index');$photoPath=null;$pdo->beginTransaction();
    try {
        if($correction){
            $id=(int)($body['id']??0);$reason=trim((string)($body['reason']??''));if($id<1||mb_strlen($reason)<3||mb_strlen($reason)>500)ee('Motif de correction requis');
            $q=$pdo->prepare('SELECT r.*,m.code FROM electricity_meter_readings r JOIN electricity_meters m ON m.id=r.meter_id WHERE r.id=? AND m.establishment_id=? AND r.status="active" FOR UPDATE');$q->execute([$id,(int)$user['establishment_id']]);$old=$q->fetch();if(!$old)ee('Relevé introuvable',404);
            $meterId=(int)$old['meter_id'];$date=$old['reading_date'];erange($pdo,$meterId,$date,$value);
            $pdo->prepare('UPDATE electricity_meter_readings SET status="corrected",corrected_at=NOW(),corrected_by=?,correction_reason=? WHERE id=?')->execute([(int)$user['id'],$reason,$id]);
            $q=$pdo->prepare('INSERT INTO electricity_meter_readings(meter_id,reading_date,reading_kwh,photo_path,entered_by,corrects_reading_id) VALUES(?,?,?,?,?,?)');$q->execute([$meterId,$date,$value,$old['photo_path'],(int)$user['id'],$id]);$newId=(int)$pdo->lastInsertId();
            eaudit($pdo,$user,'electricity_reading.corrected','electricity_meter_reading',(string)$newId,['old_id'=>$id,'old_kwh'=>$old['reading_kwh'],'new_kwh'=>$value,'reason'=>$reason]);
        } else {
            $meterId=(int)($body['meter_id']??0);$date=edate((string)($body['reading_date']??''))->format('Y-m-d');
            $q=$pdo->prepare('SELECT id FROM electricity_meters WHERE id=? AND establishment_id=? AND active=1 FOR UPDATE');$q->execute([$meterId,(int)$user['establishment_id']]);if(!$q->fetch())ee('Compteur introuvable ou inactif',404);
            erange($pdo,$meterId,$date,$value);$photoPath=isset($_FILES['photo'])?ephoto($_FILES['photo']):null;
            $q=$pdo->prepare('INSERT INTO electricity_meter_readings(meter_id,reading_date,reading_kwh,photo_path,entered_by) VALUES(?,?,?,?,?)');$q->execute([$meterId,$date,$value,$photoPath,(int)$user['id']]);$newId=(int)$pdo->lastInsertId();
            eaudit($pdo,$user,'electricity_reading.created','electricity_meter_reading',(string)$newId,['meter_id'=>$meterId,'reading_date'=>$date,'reading_kwh'=>$value]);
        }
        $prevStmt=$pdo->prepare('SELECT reading_kwh FROM electricity_meter_readings WHERE meter_id=? AND status="active" AND reading_date<? ORDER BY reading_date DESC,id DESC LIMIT 1');
        $prevStmt->execute([$meterId,$date]);
        $prevVal=$prevStmt->fetchColumn();
        $consumption=$prevVal===false?null:round($value-(float)$prevVal,3);
        $pdo->commit();Response::json(['success'=>true,'data'=>['id'=>$newId,'consumption_kwh'=>$consumption]],201);
    } catch(Throwable $e) {
        if($pdo->inTransaction())$pdo->rollBack();if($photoPath!==null){$file=dirname(__DIR__).'/public/'.$photoPath;if(is_file($file))@unlink($file);}
        if($e instanceof PDOException&&$e->getCode()==='23000')ee('Un relevé actif existe déjà pour ce compteur et cette date',409);throw $e;
    }
}
try {
    $pdo=database('mia_hotels');$user=MiaAccess::user($pdo);
    $canManage=MiaAccess::can($user,'compliance.manage')||MiaAccess::can($user,'equipment.manage')||MiaAccess::can($user,'reports.view');
    $canRecord=$canManage||MiaAccess::can($user,'compliance.record')||MiaAccess::can($user,'work_orders.execute');
    if(!$canRecord)ee('Accès interdit',403);
    if($_SERVER['REQUEST_METHOD']==='GET'){
        if(($_GET['action']??'')==='previous'){$q=$pdo->prepare('SELECT r.reading_date,r.reading_kwh FROM electricity_meter_readings r JOIN electricity_meters m ON m.id=r.meter_id WHERE r.meter_id=? AND m.establishment_id=? AND r.status="active" AND r.reading_date<? ORDER BY r.reading_date DESC,id DESC LIMIT 1');$q->execute([(int)($_GET['meter_id']??0),(int)$user['establishment_id'],edate((string)($_GET['date']??''))->format('Y-m-d')]);Response::json(['success'=>true,'data'=>$q->fetch()?:null]);}
        $current=eoverview($pdo,(int)$user['establishment_id'],eperiod((string)($_GET['period']??'day'),(string)($_GET['date']??date('Y-m-d'))));$previous=eoverview($pdo,(int)$user['establishment_id'],epreviousPeriod($current));$current['comparison']=ecomparison($current,$previous);$current['can_manage']=$canManage;Response::json(['success'=>true,'data'=>$current,'user'=>['name'=>$user['name']]]);
    }
    if($_SERVER['REQUEST_METHOD']!=='POST')ee('Méthode non autorisée',405);MiaAccess::requireCsrf();$body=ebody();
    $action=$body['action']??'';
    if(in_array($action,['create_meter','update_meter','toggle_meter','correct_reading'],true)&&!$canManage)ee('Accès interdit',403);
    match($action){'create_meter'=>ecreateMeter($pdo,$user,$body),'update_meter'=>eupdateMeter($pdo,$user,$body),'toggle_meter'=>etoggle($pdo,$user,$body),'create_reading'=>ereading($pdo,$user,$body),'correct_reading'=>ereading($pdo,$user,$body,true),default=>ee('Action inconnue')};
} catch(Throwable $e) {
    error_log('MIA electricity meters: ' . get_class($e) . ' [' . $e->getCode() . '] ' . $e->getMessage());
    $suffix = (isset($user) && ($user['role'] ?? '') === 'super_admin') ? ' (' . (new ReflectionClass($e))->getShortName() . ':' . $e->getCode() . ')' : '';
    Response::error('Impossible de traiter la demande' . $suffix, 500);
}
