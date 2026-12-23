<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit(1);
require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/app/Core/OnDutyStaff.php';
try {
    $pdo = database('mia_hotels');
    $hotels = $pdo->query('SELECT id, name FROM establishments WHERE status="active" ORDER BY id')->fetchAll();
    foreach ($hotels as $hotel) {
        $id = (int)$hotel['id'];
        $staff = OnDutyStaff::list($pdo, $id);
        $requests = $pdo->prepare('SELECT COUNT(*) FROM guest_emergency_requests g WHERE g.establishment_id=? AND g.status IN ("new","acknowledged","in_progress") AND NOT EXISTS (SELECT 1 FROM incident_conversations c WHERE c.guest_request_id=g.id AND c.establishment_id=g.establishment_id)');
        $requests->execute([$id]);
        printf("Hotel %d (%s): %d on-duty technicians; %d unassigned open guest requests\n", $id, $hotel['name'], count($staff), (int)$requests->fetchColumn());
        foreach ($staff as $person) printf("  Technician: %s; specialty: %s\n", $person['name'], $person['specialty'] ?: '(not set)');
        $latest = $pdo->prepare('SELECT id, room_number, incident_type, status, created_at FROM guest_emergency_requests WHERE establishment_id=? ORDER BY id DESC LIMIT 3');
        $latest->execute([$id]);
        foreach ($latest->fetchAll() as $request) printf("  Request URG-%06d: room %s; %s; %s; %s\n", $request['id'], $request['room_number'], $request['incident_type'], $request['status'], $request['created_at']);
    }
} catch (Throwable $e) { fwrite(STDERR, "Readiness check failed: " . $e->getMessage() . "\n"); exit(1); }
