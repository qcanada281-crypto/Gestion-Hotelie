<?php
declare(strict_types=1);
require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/app/Core/Response.php';
require_once dirname(__DIR__) . '/app/Core/Auth.php';
require_once dirname(__DIR__) . '/app/Core/Csrf.php';
require_once dirname(__DIR__) . '/app/Core/MiaAccess.php';
require_once dirname(__DIR__) . '/app/Core/PreventiveService.php';
require_once dirname(__DIR__) . '/app/Core/UtilityService.php';

try {
    $pdo = database('mia_hotels');
    $user = MiaAccess::user($pdo);
    $eid = (int) $user['establishment_id'];
    $scopeAll = (($_GET['scope'] ?? '') === 'all') && MiaAccess::can($user, 'reports.all_hotels');

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $action = (string) ($_GET['action'] ?? 'kpis');
        $whereEst = $scopeAll ? '1=1' : 'wo.establishment_id = ?';
        $params = $scopeAll ? [] : [$eid];

        if ($action === 'periodic') {
            $period = (string) ($_GET['period'] ?? 'daily');
            $date = (string) ($_GET['date'] ?? date('Y-m-d'));
            $report = UtilityService::periodicReport($pdo, $eid, $period, $date);
            Response::json(['success' => true, 'data' => $report]);
        }

        if ($action === 'export_periodic_csv') {
            $period = (string) ($_GET['period'] ?? 'daily');
            $date = (string) ($_GET['date'] ?? date('Y-m-d'));
            $report = UtilityService::periodicReport($pdo, $eid, $period, $date);
            header('Content-Type: text/csv; charset=UTF-8');
            header('Content-Disposition: attachment; filename="mia_rapport_' . $period . '_' . $date . '.csv"');
            $out = fopen('php://output', 'wb');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, ['Section', 'Code / Numéro', 'Libellé', 'Quantité / Détail', 'Unité / Statut', 'Date / Coût'], ';');
            foreach ($report['completed_tasks']['work_orders'] as $wo) {
                fputcsv($out, ['Tâche OT', $wo['number'], $wo['title'], $wo['technician_name'] ?? '', $wo['status'], $wo['done_at']], ';');
            }
            foreach ($report['completed_tasks']['preventive'] as $pv) {
                fputcsv($out, ['Tâche Préventive', $pv['recurrence'], $pv['title'], $pv['technician_name'] ?? '', 'completed', $pv['completed_at']], ';');
            }
            foreach ($report['spare_parts_consumed'] as $sp) {
                fputcsv($out, ['Pièce de rechange', $sp['sku'], $sp['name'], $sp['qty_consumed'], $sp['unit'], $sp['total_cost']], ';');
            }
            foreach ($report['utilities'] as $type => $u) {
                fputcsv($out, ['Énergie / Eau', $type, 'Consommation période', $u['consumption'], $u['unit'], ($u['delta_pct'] !== null ? $u['delta_pct'] . '%' : '')], ';');
            }
            foreach ($report['garden_pool_consumed'] as $gp) {
                fputcsv($out, ['Jardin / Piscine', $gp['sku'], $gp['name'], $gp['qty_consumed'], $gp['unit'], $gp['total_cost']], ';');
            }
            fclose($out);
            exit;
        }

        if ($action === 'export_csv') {
            $stmt = $pdo->prepare(
                "SELECT wo.number, e.name AS establishment, wo.priority, wo.status, wo.title, l.name AS location_name,
                        u.name AS technician, wo.response_seconds, wo.resolution_seconds, wo.waiting_seconds,
                        wo.cause, wo.action_done, wo.parts_used, wo.created_at, wo.resolved_at, wo.closed_at
                 FROM work_orders wo
                 JOIN establishments e ON e.id = wo.establishment_id
                 LEFT JOIN locations l ON l.id = wo.location_id
                 LEFT JOIN users u ON u.id = wo.assigned_technician_id
                 WHERE $whereEst
                 ORDER BY wo.created_at DESC
                 LIMIT 2000"
            );
            $stmt->execute($params);
            header('Content-Type: text/csv; charset=UTF-8');
            header('Content-Disposition: attachment; filename="mia_work_orders_' . date('Ymd_His') . '.csv"');
            $out = fopen('php://output', 'wb');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, ['Numéro', 'Établissement', 'Priorité', 'Statut', 'Titre', 'Localisation', 'Technicien', 'Temps réponse (s)', 'Temps résolution net (s)', 'Temps attente (s)', 'Cause', 'Action', 'Pièces', 'Créé le', 'Résolu le', 'Clôturé le'], ';');
            while ($row = $stmt->fetch(PDO::FETCH_NUM)) {
                fputcsv($out, $row, ';');
            }
            fclose($out);
            exit;
        }

        if ($action === 'export_json') {
            $wo = $pdo->prepare("SELECT * FROM work_orders wo WHERE $whereEst ORDER BY created_at DESC LIMIT 1000");
            $wo->execute($params);
            $eqWhere = $scopeAll ? '1=1' : 'establishment_id = ?';
            $eq = $pdo->prepare("SELECT * FROM equipment WHERE $eqWhere");
            $eq->execute($params);
            $inv = $pdo->prepare("SELECT * FROM inventory_items WHERE $eqWhere");
            $inv->execute($params);

            header('Content-Type: application/json; charset=UTF-8');
            header('Content-Disposition: attachment; filename="mia_export_' . date('Ymd') . '.json"');
            echo json_encode([
                'exported_at' => date(DATE_ATOM),
                'scope' => $scopeAll ? 'all' : $eid,
                'work_orders' => $wo->fetchAll(),
                'equipment' => $eq->fetchAll(),
                'inventory_items' => $inv->fetchAll(),
            ], JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
            exit;
        }

        $kpiStmt = $pdo->prepare(
            "SELECT
                COUNT(*) AS total_orders,
                SUM(wo.status IN('resolved','closed')) AS resolved_orders,
                SUM(wo.status NOT IN('resolved','closed','cancelled')) AS open_orders,
                SUM(wo.priority = 'P1' AND wo.status NOT IN('resolved','closed','cancelled')) AS open_p1,
                AVG(wo.response_seconds) AS avg_response_seconds,
                AVG(wo.resolution_seconds) AS avg_resolution_seconds,
                SUM(wo.resolved_at IS NOT NULL AND wo.resolution_due_at IS NOT NULL AND wo.resolved_at <= wo.resolution_due_at) AS sla_met,
                SUM(wo.resolved_at IS NOT NULL AND wo.resolution_due_at IS NOT NULL) AS sla_total
             FROM work_orders wo
             WHERE $whereEst"
        );
        $kpiStmt->execute($params);
        $kpi = $kpiStmt->fetch() ?: [];
        $slaTotal = (int) ($kpi['sla_total'] ?? 0);
        $slaMet = (int) ($kpi['sla_met'] ?? 0);

        $invWhere = $scopeAll ? '1=1' : 'establishment_id = ?';
        $stockStmt = $pdo->prepare("SELECT COUNT(*) AS items_count, SUM(quantity <= min_threshold) AS low_stock_count, SUM(quantity * unit_cost) AS stock_value FROM inventory_items WHERE $invWhere");
        $stockStmt->execute($params);
        $stock = $stockStmt->fetch() ?: [];

        $alertStmt = $pdo->prepare("SELECT COUNT(*) FROM field_readings WHERE $invWhere AND is_out_of_range = 1");
        $alertStmt->execute($params);

        $preventive = $scopeAll
            ? ['completion_rate' => null, 'total' => null, 'completed' => null, 'postponed' => null]
            : PreventiveService::completionStats($pdo, $eid);

        Response::json(['success' => true, 'data' => [
            'scope' => $scopeAll ? 'all' : $eid,
            'can_all_hotels' => MiaAccess::can($user, 'reports.all_hotels'),
            'kpis' => [
                'total_orders' => (int) ($kpi['total_orders'] ?? 0),
                'resolved_orders' => (int) ($kpi['resolved_orders'] ?? 0),
                'open_orders' => (int) ($kpi['open_orders'] ?? 0),
                'open_p1' => (int) ($kpi['open_p1'] ?? 0),
                'avg_response_min' => $kpi['avg_response_seconds'] !== null ? round((float) $kpi['avg_response_seconds'] / 60, 1) : 0.0,
                'avg_resolution_min' => $kpi['avg_resolution_seconds'] !== null ? round((float) $kpi['avg_resolution_seconds'] / 60, 1) : 0.0,
                'sla_compliance_pct' => $slaTotal > 0 ? round(($slaMet / $slaTotal) * 100, 1) : 100.0,
                'stock_value' => round((float) ($stock['stock_value'] ?? 0), 2),
                'low_stock_count' => (int) ($stock['low_stock_count'] ?? 0),
                'out_of_range_readings' => (int) $alertStmt->fetchColumn(),
                'preventive' => $preventive,
            ],
            'csrf' => Csrf::token(),
        ]]);
    }

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        Response::error('Méthode non autorisée', 405);
    }
    MiaAccess::requireCsrf();
    $b = json_decode(file_get_contents('php://input'), true) ?: [];
    $action = (string) ($b['action'] ?? '');

    if ($action === 'pms_webhook') {
        $event = trim((string) ($b['event'] ?? ''));
        $room = trim((string) ($b['room_number'] ?? ''));
        if ($event === '' || $room === '') {
            Response::error('Événement PMS et numéro de chambre requis', 422);
        }
        $pdo->prepare('INSERT INTO audit_logs(establishment_id,user_id,action,entity_type,entity_id,metadata,ip_address) VALUES(?,?,"pms.event","room",?,?,?)')
            ->execute([$eid, $user['id'], $room, json_encode(['event' => $event, 'room' => $room], JSON_UNESCAPED_UNICODE), $_SERVER['REMOTE_ADDR'] ?? null]);
        Response::json(['success' => true, 'data' => ['event' => $event, 'room_number' => $room]]);
    }

    Response::error('Action inconnue', 422);
} catch (Throwable $e) {
    Response::error('Rapports indisponibles', 500);
}
