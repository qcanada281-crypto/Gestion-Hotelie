<?php
declare(strict_types=1);
require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/app/Core/Response.php';
require_once dirname(__DIR__) . '/app/Core/Auth.php';
require_once dirname(__DIR__) . '/app/Core/Csrf.php';
require_once dirname(__DIR__) . '/app/Core/MiaAccess.php';
try {
    $pdo = database('mia_hotels'); $user = MiaAccess::user($pdo); $eid = (int)$user['establishment_id'];
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $q = $pdo->prepare('SELECT l.id,l.code,l.name_fr,l.name_ar, COUNT(DISTINCT e.id) equipment_count, COUNT(DISTINCT CASE WHEN w.status NOT IN ("closed","cancelled","resolved") THEN w.id END) open_orders FROM technical_lots l LEFT JOIN equipment e ON e.lot_id=l.id AND e.establishment_id=? LEFT JOIN work_orders w ON w.lot_id=l.id AND w.establishment_id=? GROUP BY l.id ORDER BY l.code');
        $q->execute([$eid,$eid]); Response::json(['success'=>true,'data'=>['items'=>$q->fetchAll(),'csrf'=>Csrf::token(),'can_manage'=>$user['role']==='super_admin']]);
    }
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') Response::error('Méthode non autorisée',405);
    MiaAccess::requireCsrf(); $admin=MiaAccess::superAdmin($pdo); $b=json_decode(file_get_contents('php://input'),true)?:[];
    $id=(int)($b['id']??0); $code=strtoupper(trim((string)($b['code']??''))); $fr=trim((string)($b['name_fr']??'')); $ar=trim((string)($b['name_ar']??''));
    if(!preg_match('/^[A-Z0-9_-]{2,20}$/',$code)||mb_strlen($fr)<2||mb_strlen($fr)>120||mb_strlen($ar)>120) Response::error('Informations de lot invalides',422);
    if($id){$s=$pdo->prepare('UPDATE technical_lots SET code=?,name_fr=?,name_ar=? WHERE id=?');$s->execute([$code,$fr,$ar?:null,$id]);if(!$s->rowCount())Response::error('Lot introuvable',404);$action='technical_lot.updated';}
    else {$s=$pdo->prepare('INSERT INTO technical_lots(code,name_fr,name_ar) VALUES(?,?,?)');$s->execute([$code,$fr,$ar?:null]);$id=(int)$pdo->lastInsertId();$action='technical_lot.created';}
    $pdo->prepare('INSERT INTO audit_logs(establishment_id,user_id,action,entity_type,entity_id,metadata,ip_address) VALUES(?,?,?,?,?,?,?)')->execute([$eid,$admin['id'],$action,'technical_lot',(string)$id,json_encode(['code'=>$code],JSON_UNESCAPED_UNICODE),$_SERVER['REMOTE_ADDR']??null]); Response::json(['success'=>true]);
} catch(PDOException $e) { Response::error($e->getCode()==='23000'?'Code de lot déjà utilisé':'Lots indisponibles',$e->getCode()==='23000'?409:500); } catch(Throwable $e){Response::error('Lots indisponibles',500);}
