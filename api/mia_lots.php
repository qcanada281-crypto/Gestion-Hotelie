<?php
declare(strict_types=1);
require_once dirname(__DIR__) . '/config/database.php';
foreach (['Response','Auth','Csrf','MiaAccess'] as $class) {
    require_once dirname(__DIR__) . "/app/Core/$class.php";
}

try {
    $pdo = database('mia_hotels');
    $user = MiaAccess::user($pdo);
    $eid = (int)$user['establishment_id'];
    $admin = $user['role'] === 'super_admin';
    $query = static function (string $sql, array $values = []) use ($pdo): PDOStatement {
        $stmt = $pdo->prepare($sql);
        $stmt->execute($values);
        return $stmt;
    };
    $open = "w.status NOT IN ('closed','cancelled','resolved')";
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        if (!isset($_GET['id'])) {
            // Aggregate independently so an equipment join cannot multiply order costs.
            $items = $query("SELECT l.*, COALESCE(e.total,0) equipment_count,
                    COALESCE(e.faults,0) faults, COALESCE(e.fleet,0) fleet,
                    COALESCE(o.pending,0) open_orders, o.cost, COALESCE(o.priced,0) priced
                FROM technical_lots l
                LEFT JOIN (SELECT lot_id, COUNT(*) total, SUM(status='out_of_service') faults,
                    SUM(status<>'retired') fleet FROM equipment WHERE establishment_id=? GROUP BY lot_id) e ON e.lot_id=l.id
                LEFT JOIN (SELECT w.lot_id, SUM($open) pending, SUM(w.maintenance_cost) cost,
                    COUNT(w.maintenance_cost) priced FROM work_orders w
                    WHERE w.establishment_id=? GROUP BY w.lot_id) o ON o.lot_id=l.id
                ORDER BY l.code", [$eid,$eid])->fetchAll();
            $locations = $admin ? $query('SELECT id,name FROM locations WHERE establishment_id=? ORDER BY name',[$eid])->fetchAll() : [];
            $technicians = $admin ? $query("SELECT u.id,u.name,u.specialty FROM users u
                JOIN establishment_users eu ON eu.user_id=u.id JOIN roles r ON r.id=eu.role_id
                WHERE eu.establishment_id=? AND eu.active=1 AND u.status='active' AND r.code='technician'
                ORDER BY u.name",[$eid])->fetchAll() : [];
            Response::json(['success'=>true,'data'=>['items'=>$items,'csrf'=>Csrf::token(),
                'can_manage'=>$admin,'locations'=>$locations,'technicians'=>$technicians]]);
        }
        $id = (int)$_GET['id'];
        $item = $query('SELECT id,code,name_fr,name_ar FROM technical_lots WHERE id=?',[$id])->fetch();
        if (!$item) Response::error('Lot introuvable',404);
        $history = ($_GET['view'] ?? '') === 'history';
        $page = max(1,min(1000000,(int)($_GET['page'] ?? 1)));
        $offset = ($page-1)*25;
        $equipment = $query('SELECT e.id,e.internal_code,e.name,e.status,e.location_id,loc.name location_name
            FROM equipment e LEFT JOIN locations loc ON loc.id=e.location_id AND loc.establishment_id=e.establishment_id
            WHERE e.establishment_id=? AND e.lot_id=? ORDER BY e.internal_code',[$eid,$id])->fetchAll();
        $filter = $history ? '' : " AND $open";
        $sort = $history ? '' : "FIELD(w.priority,'P1','P2','P3'),";
        $orders = $query("SELECT w.id,w.number,w.title,w.priority,w.status,w.created_at,w.description,
                w.cause,w.action_done,w.closed_at,w.resolved_at,w.cancellation_reason,w.maintenance_cost,
                loc.name location_name,u.name technician,e.internal_code equipment_code
            FROM work_orders w LEFT JOIN locations loc ON loc.id=w.location_id AND loc.establishment_id=w.establishment_id
            LEFT JOIN users u ON u.id=w.assigned_technician_id
            LEFT JOIN equipment e ON e.id=w.equipment_id AND e.establishment_id=w.establishment_id
            WHERE w.establishment_id=? AND w.lot_id=? $filter
            ORDER BY $sort w.created_at DESC,w.id DESC LIMIT 26 OFFSET $offset",[$eid,$id])->fetchAll();
        $more = count($orders)>25;
        if ($more) array_pop($orders);
        if ($history && $orders) {
            $ids = array_column($orders,'id');
            $marks = implode(',',array_fill(0,count($ids),'?'));
            $events = $query("SELECT v.work_order_id,v.created_at,v.to_status,v.comment,u.name actor
                FROM work_order_events v LEFT JOIN users u ON u.id=v.user_id
                WHERE v.work_order_id IN ($marks) ORDER BY v.created_at,v.id",$ids)->fetchAll(PDO::FETCH_GROUP|PDO::FETCH_ASSOC);
            foreach ($orders as $i=>$order) $orders[$i]['events']=$events[$order['id']] ?? [];
        }
        Response::json(['success'=>true,'data'=>compact('item','equipment','orders','history','page','more')]);
    }
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') Response::error('Méthode non autorisée',405);
    MiaAccess::requireCsrf();
    if (!$admin) Response::error('Accès interdit',403);
    $b = json_decode(file_get_contents('php://input'),true) ?: [];
    $id = (int)($b['id'] ?? 0);
    $action = $b['action'] ?? 'save';
    $pdo->beginTransaction();
    if ($id || $action!=='save') {
        $lot = $query('SELECT code FROM technical_lots WHERE id=? FOR UPDATE',[$id])->fetch();
        if (!$lot) Response::error('Lot introuvable',404);
    }
    if ($action==='delete') {
        if (($b['code'] ?? '') !== $lot['code']) Response::error('Code modifié. Actualisez la page.',409);
        // Lots are global, including equipment with ON DELETE SET NULL.
        foreach (['equipment','work_orders'] as $table) {
            if ($query("SELECT id FROM $table WHERE lot_id=? LIMIT 1 FOR UPDATE",[$id])->fetch()) {
                Response::error('Lot lié à des équipements ou interventions. Suppression impossible.',409);
            }
        }
        $query('DELETE FROM technical_lots WHERE id=?',[$id]);
        $event='technical_lot.deleted';
        $metadata=$lot;
    } elseif ($action==='cost') {
        $orderId=(int)($b['order_id'] ?? 0);
        $amount=trim((string)($b['amount'] ?? ''));
        if (!preg_match('/^[0-9]{1,10}(?:[.][0-9]{1,2})?$/D',$amount)) Response::error('Montant invalide',422);
        $order=$query('SELECT maintenance_cost FROM work_orders WHERE id=? AND lot_id=? AND establishment_id=? FOR UPDATE',[$orderId,$id,$eid])->fetch();
        if (!$order) Response::error('OT introuvable',404);
        $query('UPDATE work_orders SET maintenance_cost=? WHERE id=?',[$amount,$orderId]);
        $event='technical_lot.cost_updated';
        $metadata=['order_id'=>$orderId,'previous'=>$order['maintenance_cost'],'amount'=>$amount];
    } elseif ($action==='save') {
        $code=strtoupper(trim((string)($b['code']??'')));
        $fr=trim((string)($b['name_fr']??''));
        $ar=trim((string)($b['name_ar']??''));
        if(!preg_match('/^[A-Z0-9_-]{2,20}$/',$code)||mb_strlen($fr)<2||mb_strlen($fr)>120||mb_strlen($ar)>120) Response::error('Informations de lot invalides',422);
        if ($id) {
            $query('UPDATE technical_lots SET code=?,name_fr=?,name_ar=? WHERE id=?',[$code,$fr,$ar?:null,$id]);
            $event='technical_lot.updated';
        } else {
            $query('INSERT INTO technical_lots(code,name_fr,name_ar) VALUES(?,?,?)',[$code,$fr,$ar?:null]);
            $id=(int)$pdo->lastInsertId();
            $event='technical_lot.created';
        }
        $metadata=['code'=>$code];
    } else Response::error('Action invalide',422);
    $query("INSERT INTO audit_logs(establishment_id,user_id,action,entity_type,entity_id,metadata,ip_address)
        VALUES(?,?,?,'technical_lot',?,?,?)",[$eid,$user['id'],$event,(string)$id,json_encode($metadata),$_SERVER['REMOTE_ADDR']??null]);
    $pdo->commit();
    Response::json(['success'=>true,'data'=>['id'=>$id]]);
} catch(Throwable $e) {
    if(isset($pdo)&&$pdo->inTransaction()) $pdo->rollBack();
    if($e instanceof PDOException && $e->getCode()==='23000') Response::error('Code déjà utilisé ou lot lié à des données.',409);
    Response::error('Lots indisponibles',500);
}
