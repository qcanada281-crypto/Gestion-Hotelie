<?php
declare(strict_types=1);
require_once dirname(__DIR__).'/config/database.php'; require_once dirname(__DIR__).'/app/Core/Response.php'; require_once dirname(__DIR__).'/app/Core/Auth.php'; require_once dirname(__DIR__).'/app/Core/Csrf.php'; require_once dirname(__DIR__).'/app/Core/MiaAccess.php';
try {
 $pdo=database('mia_hotels'); $user=MiaAccess::superAdmin($pdo);
 if($_SERVER['REQUEST_METHOD']!=='GET') Response::error('Méthode non autorisée',405);
 $eid=max(1,(int)($_GET['establishment_id']??$user['establishment_id'])); $page=max(1,min(10000,(int)($_GET['page']??1))); $limit=min(100,max(10,(int)($_GET['limit']??30))); $offset=($page-1)*$limit;
 $where=['a.establishment_id=:eid']; $params=['eid'=>$eid];
 foreach(['action'=>'action','entity_type'=>'entity'] as $column=>$key){$v=trim((string)($_GET[$key]??''));if($v!==''){if(!preg_match('/^[a-zA-Z0-9_.-]{1,100}$/',$v))Response::error('Filtre invalide',422);$where[]="a.$column=:$key";$params[$key]=$v;}}
 $actor=(int)($_GET['actor_id']??0);if($actor>0){$where[]='a.user_id=:actor';$params['actor']=$actor;}
 foreach(['from','to'] as $key){$v=(string)($_GET[$key]??'');if($v!==''){$date=DateTimeImmutable::createFromFormat('Y-m-d',$v);if(!$date||$date->format('Y-m-d')!==$v)Response::error('Date invalide',422);$where[]=$key==='from'?'a.created_at>=:from':'a.created_at<DATE_ADD(:to,INTERVAL 1 DAY)';$params[$key]=$v;}}
 $sql=' FROM audit_logs a LEFT JOIN users u ON u.id=a.user_id WHERE '.implode(' AND ',$where);$count=$pdo->prepare('SELECT COUNT(*)'.$sql);$count->execute($params);
 $q=$pdo->prepare('SELECT a.id,a.action,a.entity_type,a.entity_id,a.metadata,a.created_at,u.name AS actor_name'.$sql.' ORDER BY a.created_at DESC,a.id DESC LIMIT '.$limit.' OFFSET '.$offset);$q->execute($params);
 $actors=$pdo->prepare('SELECT DISTINCT u.id,u.name FROM audit_logs a JOIN users u ON u.id=a.user_id WHERE a.establishment_id=? ORDER BY u.name');$actors->execute([$eid]);
 Response::json(['success'=>true,'data'=>['items'=>$q->fetchAll(),'total'=>(int)$count->fetchColumn(),'page'=>$page,'limit'=>$limit,'actors'=>$actors->fetchAll()]]);
}catch(Throwable $e){Response::error('Audit indisponible',500);}
