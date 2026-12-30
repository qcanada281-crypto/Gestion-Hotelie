<?php
declare(strict_types=1);

$root = dirname(__DIR__, 2);
require_once $root.'/config/database.php';
foreach (['Response','Auth','Csrf','MiaAccess','WorkOrderLifecycle'] as $class) {
    require_once $root.'/app/Core/'.$class.'.php';
}

try {
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') Response::error('GET only',405);
    $pdo = database('mia_hotels');
    $user = MiaAccess::superAdmin($pdo);
    $eid = (int)$user['establishment_id'];
    $csrf = Csrf::token();
    session_write_close();
    $read = static function(string $sql, array $args = []) use ($pdo,$eid): array {
        $query = $pdo->prepare($sql);
        $query->execute([$eid,...$args]);
        return $query->fetchAll();
    };
    if (isset($_GET['guests'])) {
        $since = max(0, (int)($_GET['since'] ?? 0));
        $fresh=$read("SELECT id,room_number,incident_type,status FROM guest_emergency_requests
            WHERE establishment_id=? AND status='new' AND id>? ORDER BY id DESC",[$since]);
        Response::json(['user'=>$user['id'],'guests'=>$fresh]);
    }
    $site = $read('SELECT e.name,s.timezone FROM establishments e LEFT JOIN establishment_settings s
        ON s.establishment_id=e.id WHERE e.id=?')[0];
    $hotel = $site['name'];
    try {
        $zone = new DateTimeZone($site['timezone'] ?: 'Africa/Casablanca');
    } catch (Exception $e) {
        $zone = new DateTimeZone('Africa/Casablanca');
    }
    $now = new DateTimeImmutable('now',$zone);
    $today = $now->format('Y-m-d');
    $day = (int)$now->format('N');
    $time = $now->format('H:i:s');
    // Include every open job, resolutions awaiting review and the last week of activity.
    $orders = $read("SELECT w.id,w.number,w.title,w.description,w.priority,w.status,w.created_at,
        w.resolved_at,w.closed_at,w.assigned_technician_id,w.response_due_at,w.resolution_due_at,
        w.accepted_at,w.started_at,l.name location_name,e.name equipment_name,u.name technician_name
        FROM work_orders w
        LEFT JOIN locations l ON l.id=w.location_id AND l.establishment_id=w.establishment_id
        LEFT JOIN equipment e ON e.id=w.equipment_id AND e.establishment_id=w.establishment_id
        LEFT JOIN users u ON u.id=w.assigned_technician_id
        WHERE w.establishment_id=? AND (w.status NOT IN ('closed','cancelled')
            OR w.created_at>=? OR w.resolved_at>=? OR w.closed_at>=?)
        ORDER BY FIELD(w.priority,'P1','P2','P3'),w.created_at DESC,w.id DESC",
        array_fill(0,3,$now->modify('-7 days')->format('Y-m-d')));
    $missions = [];
    foreach ($orders as &$order) {
        $order['late'] = WorkOrderLifecycle::slaStatus($order,$now)['sla_state']==='overdue';
        unset($order['response_due_at'], $order['resolution_due_at'], $order['accepted_at'], $order['started_at']);
        if (!in_array($order['status'],['closed','resolved','cancelled'],true)) {
            $tech = (int)$order['assigned_technician_id'];
            $missions[$tech] = ($missions[$tech] ?? 0)+1;
        }
    }
    unset($order);
    $unavailable = [];
    $optional = static function(string $key,string $sql,array $args=[],bool $count=false) use ($read,&$unavailable) {
        try {
            $rows=$read($sql,$args);
            return $count ? (int)$rows[0]['n'] : $rows;
        } catch (PDOException $error) {
            $unavailable[]=$key;
            error_log('Home '.$key.' unavailable: '.$error->getCode());
            return $count ? null : [];
        }
    };
    $shifts = $optional('shifts',"SELECT u.id,u.name,u.specialty,u.phone,s.start_time,s.end_time
        FROM weekly_staff_shifts s JOIN weekly_staff_shift_members m ON m.shift_id=s.id
        JOIN users u ON u.id=m.user_id AND u.status='active'
        JOIN establishment_users eu ON eu.user_id=u.id AND eu.establishment_id=s.establishment_id AND eu.active=1
        JOIN roles r ON r.id=eu.role_id AND r.code='technician'
        WHERE s.establishment_id=? AND s.active=1 AND
        ((s.weekday=? AND s.start_time<=? AND (s.end_time>? OR s.start_time>s.end_time))
          OR (s.weekday=? AND s.start_time>s.end_time AND s.end_time>?))
        ORDER BY u.name,s.start_time",[$day,$time,$time,$day===1?7:$day-1,$time]);
    $shifts = array_values(array_column($shifts,null,'id'));
    foreach ($shifts as &$shift) $shift['missions']=$missions[$shift['id']]??0;
    unset($shift);
    $guests = $optional('guests',"SELECT id,room_number,incident_type,status,created_at FROM guest_emergency_requests
        WHERE establishment_id=? AND status IN ('new','acknowledged','in_progress') ORDER BY created_at DESC,id DESC");
    $alerts = $optional('alerts',"SELECT c.guest_request_id,g.room_number,g.incident_type,u.name technician_name
        FROM incident_escalation_log l JOIN incident_conversations c ON c.id=l.conversation_id
        JOIN guest_emergency_requests g ON g.id=c.guest_request_id AND g.establishment_id=c.establishment_id
        JOIN users u ON u.id=c.assigned_user_id WHERE c.establishment_id=? AND c.acknowledged_at IS NULL
        AND g.status IN ('new','acknowledged','in_progress') ORDER BY l.detected_at DESC");
    $pending = $optional('pending',"SELECT COUNT(*) n FROM employee_registration_requests WHERE establishment_id=? AND status='pending'",[],true);
    $lowStock = $optional('lowStock','SELECT COUNT(*) n FROM inventory_items WHERE establishment_id=? AND quantity<=min_threshold',[],true);
    $due = $optional('due',"SELECT COUNT(*) n FROM preventive_maintenance_occurrences o
        JOIN preventive_maintenance_plans p ON p.id=o.plan_id WHERE p.establishment_id=?
        AND p.active=1 AND o.status='scheduled' AND o.scheduled_date<=?",[$today],true);
    require_once $root.'/app/Core/UnreadMessages.php';
    try {
        $unread = unreadMessageSummary($pdo, (int)$user['id'], $eid, MiaAccess::can($user, 'work_orders.manage'))['unread_count'];
    } catch (PDOException $error) {
        $unread = null;
        $unavailable[] = 'unread';
    }
    Response::json(['success'=>true,'csrf'=>$csrf,'data'=>compact('user','hotel','today','orders','shifts','guests','alerts','pending','lowStock','due','unread','unavailable')]);
} catch (Throwable $e) {
    error_log('Home unavailable: '.$e->getCode());
    Response::error('Tableau de bord indisponible',503);
}
