<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit(1);
require_once dirname(__DIR__, 2) . '/config/database.php';

function photoPlan(PDO $db, string $root, array $keys): array {
    if (!$keys || count($keys) > 100 || count(array_unique($keys)) !== count($keys)) {
        throw new InvalidArgumentException('Provide 1-100 distinct photo keys.');
    }
    $find = $db->prepare("SELECT id,photo_path FROM guest_emergency_requests
        WHERE LEFT(SHA2(CONCAT_WS('|',id,establishment_id,created_at,photo_path),256),32)=?");
    $folder = $root . '/public/uploads/guest-requests';
    if (realpath($folder) === false || str_replace('\\','/',realpath($folder)) !== str_replace('\\','/',$folder)) {
        throw new RuntimeException('Missing or linked photo folder.');
    }
    $types = ['jpg'=>'image/jpeg','png'=>'image/png','webp'=>'image/webp'];
    $plan = [];
    foreach ($keys as $key) {
        if (!preg_match('/^[a-f0-9]{32}$/D', $key)) throw new InvalidArgumentException('Invalid photo key.');
        $find->execute([$key]);
        $rows = $find->fetchAll(PDO::FETCH_ASSOC);
        if (count($rows) !== 1) throw new RuntimeException('No unique local match for a hosted record.');
        $path = $rows[0]['photo_path'] ?? '';
        if (!preg_match('#^uploads/guest-requests/[a-f0-9]{32}\.(jpg|png|webp)$#D', $path, $m) || isset($plan[$path])) {
            throw new RuntimeException('Unexpected or duplicate photo path.');
        }
        $file = $root . '/public/' . $path;
        if (!is_file($file) || is_link($file) || filesize($file) > 5*1024*1024 ||
            (@getimagesize($file)['mime'] ?? '') !== $types[$m[1]]) {
            throw new RuntimeException('Missing or invalid photo for request ' . (int)$rows[0]['id']);
        }
        $plan[$path] = ['id'=>(int)$rows[0]['id'],'path'=>'public/'.$path,'sha256'=>hash_file('sha256',$file)];
    }
    return array_values($plan);
}

if (realpath($_SERVER['SCRIPT_FILENAME']) === __FILE__) {
    echo json_encode(photoPlan(database(), dirname(__DIR__,2), array_slice($argv,1)), JSON_THROW_ON_ERROR);
}
