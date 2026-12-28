<?php
declare(strict_types=1);
require_once dirname(__DIR__).'/config/database.php'; require_once dirname(__DIR__).'/app/Core/Response.php'; require_once dirname(__DIR__).'/app/Core/Auth.php'; require_once dirname(__DIR__).'/app/Core/Csrf.php'; require_once dirname(__DIR__).'/app/Core/MiaAccess.php';

function auditCategory(string $action): string {
    if (str_starts_with($action, 'auth.') || str_starts_with($action, 'security.')) return 'security';
    if (str_starts_with($action, 'guest_') || str_starts_with($action, 'pms.') || str_starts_with($action, 'system.')) return 'system';
    if (str_starts_with($action, 'stock.') || str_starts_with($action, 'utility_') || str_starts_with($action, 'field_round.') || str_starts_with($action, 'preventive_') || str_starts_with($action, 'work_order.')) return 'operations';
    return 'changes';
}
function auditSafeMetadata(mixed $metadata): array {
    if (!is_string($metadata) || $metadata === '') return [];
    $data = json_decode($metadata, true);
    if (!is_array($data)) return [];
    unset($data['password'], $data['password_hash'], $data['token'], $data['csrf'], $data['authorization']);
    return $data;
}
function auditMaskedIp(?string $ip): ?string {
    if (!$ip) return null;
    if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4)) return preg_replace('/(\\d+)$/', '•••', $ip);
    if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6)) return substr($ip, 0, 7) . '••••';
    return null;
}
try {
 $pdo=database('mia_hotels'); $user=MiaAccess::superAdmin($pdo);
 if($_SERVER['REQUEST_METHOD']!=='GET') Response::error('Méthode non autorisée',405);
 $eid=max(1,(int)($_GET['establishment_id']??$user['establishment_id'])); $page=max(1,min(10000,(int)($_GET['page']??1))); $limit=min(100,max(10,(int)($_GET['limit']??30))); $offset=($page-1)*$limit;
 $where=['a.establishment_id=:eid']; $params=['eid'=>$eid];
 foreach(['action'=>'action','entity_type'=>'entity'] as $column=>$key){$v=trim((string)($_GET[$key]??''));if($v!==''){if(!preg_match('/^[a-zA-Z0-9_.-]{1,100}$/',$v))Response::error('Filtre invalide',422);$where[]="a.$column=:$key";$params[$key]=$v;}}
 $actor=(int)($_GET['actor_id']??0);if($actor>0){$where[]='a.user_id=:actor';$params['actor']=$actor;}
 foreach(['from','to'] as $key){$v=(string)($_GET[$key]??'');if($v!==''){$date=DateTimeImmutable::createFromFormat('Y-m-d',$v);if(!$date||$date->format('Y-m-d')!==$v)Response::error('Date invalide',422);$where[]=$key==='from'?'a.created_at>=:from':'a.created_at<DATE_ADD(:to,INTERVAL 1 DAY)';$params[$key]=$v;}}
 $search=trim((string)($_GET['search']??''));
 if(mb_strlen($search)>100) Response::error('Recherche trop longue',422);
 if($search!==''){$term='%'.str_replace(['!','%','_'],['!!','!%','!_'],$search).'%';$where[]="(a.action LIKE :search1 ESCAPE '!' OR a.entity_type LIKE :search2 ESCAPE '!' OR a.entity_id LIKE :search3 ESCAPE '!' OR u.name LIKE :search4 ESCAPE '!')";foreach(range(1,4) as $n)$params['search'.$n]=$term;}
 $sql=' FROM audit_logs a LEFT JOIN users u ON u.id=a.user_id WHERE '.implode(' AND ',$where);
 $actors=$pdo->prepare('SELECT DISTINCT u.id,u.name FROM audit_logs a JOIN users u ON u.id=a.user_id WHERE a.establishment_id=? ORDER BY u.name');$actors->execute([$eid]);
 if (($_GET['view'] ?? '') === 'grouped') {
   $categorySql="CASE WHEN LEFT(a.action,5)='auth.' OR LEFT(a.action,9)='security.' THEN 'security' WHEN LEFT(a.action,6)='guest_' OR LEFT(a.action,4)='pms.' OR LEFT(a.action,7)='system.' THEN 'system' WHEN LEFT(a.action,6)='stock.' OR LEFT(a.action,8)='utility_' OR LEFT(a.action,12)='field_round.' OR LEFT(a.action,11)='preventive_' OR LEFT(a.action,11)='work_order.' THEN 'operations' ELSE 'changes' END";
   $groups=['security'=>[],'changes'=>[],'operations'=>[],'system'=>[]];
   $count=$pdo->prepare('SELECT '.$categorySql.' category,COUNT(*) total'.$sql.' GROUP BY category');$count->execute($params);
   $totals=array_fill_keys(array_keys($groups),0);foreach($count->fetchAll() as $row)$totals[$row['category']]=(int)$row['total'];
   $requested=(string)($_GET['category']??'');if($requested!==''&&!array_key_exists($requested,$groups))Response::error('Catégorie invalide',422);
   foreach (($requested!==''?[$requested]:array_keys($groups)) as $category) {
     $categoryParams=$params;$categoryParams['category']=$category;
     $query='SELECT a.id,a.action,a.entity_type,a.entity_id,a.metadata,a.ip_address,a.created_at,u.name AS actor_name'.$sql.' AND ('.$categorySql.')=:category ORDER BY a.created_at DESC,a.id DESC LIMIT '.$limit.' OFFSET '.($requested!==''?$offset:0);
     $q=$pdo->prepare($query);$q->execute($categoryParams);
     foreach($q->fetchAll() as $item){$item['category']=$category;$item['metadata']=auditSafeMetadata($item['metadata']);$item['ip_address']=auditMaskedIp($item['ip_address']??null);$groups[$category][]=$item;}
   }
   Response::json(['success'=>true,'data'=>['categories'=>$groups,'totals'=>$totals,'limit'=>$limit,'page'=>$page,'actors'=>$actors->fetchAll()]]);
 }
 $count=$pdo->prepare('SELECT COUNT(*)'.$sql);$count->execute($params);
 $q=$pdo->prepare('SELECT a.id,a.action,a.entity_type,a.entity_id,a.metadata,a.created_at,u.name AS actor_name'.$sql.' ORDER BY a.created_at DESC,a.id DESC LIMIT '.$limit.' OFFSET '.$offset);$q->execute($params);
 Response::json(['success'=>true,'data'=>['items'=>$q->fetchAll(),'total'=>(int)$count->fetchColumn(),'page'=>$page,'limit'=>$limit,'actors'=>$actors->fetchAll()]]);
}catch(Throwable $e){Response::error('Audit indisponible',500);}
