<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/app/Core/Response.php';
require_once dirname(__DIR__) . '/app/Core/Auth.php';
require_once dirname(__DIR__) . '/app/Core/MiaAccess.php';

try {
    $pdo = database('mia_hotels');
    $user = MiaAccess::requirePermission($pdo, 'work_orders.manage');
    $eid = (int) $user['establishment_id'];

    if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
        Response::error('Méthode non autorisée', 405);
    }

    $period = (string) ($_GET['period'] ?? 'month');
    if (!in_array($period, ['today', 'week', 'month', 'custom', 'all'], true)) {
        $period = 'month';
    }

    $today = new DateTimeImmutable('today');
    $fromDate = null;
    $toDate = null;

    if ($period === 'today') {
        $fromDate = $today->format('Y-m-d');
        $toDate = $today->format('Y-m-d');
    } elseif ($period === 'week') {
        $fromDate = $today->modify('-6 days')->format('Y-m-d');
        $toDate = $today->format('Y-m-d');
    } elseif ($period === 'month') {
        $fromDate = $today->format('Y-m-01');
        $toDate = $today->format('Y-m-d');
    } elseif ($period === 'custom') {
        $rawFrom = (string) ($_GET['from'] ?? '');
        $rawTo = (string) ($_GET['to'] ?? '');
        if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $rawFrom)) {
            $fromDate = $rawFrom;
        }
        if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $rawTo)) {
            $toDate = $rawTo;
        }
    }

    $status = (string) ($_GET['status'] ?? 'all');
    if (!in_array($status, ['all', 'new', 'assigned', 'in_progress', 'waiting', 'resolved', 'closed'], true)) {
        $status = 'all';
    }

    $employeeId = filter_var($_GET['employee_id'] ?? 0, FILTER_VALIDATE_INT);
    if ($employeeId === false || $employeeId < 0) {
        $employeeId = 0;
    }

    $search = trim((string) ($_GET['q'] ?? ''));

    $tableCols = static function (PDO $db, string $table): array {
        $rows = $db->query("SHOW COLUMNS FROM `$table`")->fetchAll(PDO::FETCH_COLUMN);
        return array_flip(is_array($rows) ? $rows : []);
    };
    $cols = $tableCols($pdo, 'work_orders');
    $userCols = $tableCols($pdo, 'users');
    $convCols = $tableCols($pdo, 'incident_conversations');
    $has = static fn(string $name): bool => isset($cols[$name]);
    $colOrNull = static fn(string $name): string => $has($name) ? "w.$name" : "NULL AS $name";
    $userSpec = isset($userCols['specialty']) ? 'u.specialty AS technician_specialty' : 'NULL AS technician_specialty';
    $convAck = isset($convCols['acknowledged_at']) ? 'c.acknowledged_at' : 'NULL AS acknowledged_at';

    $dateExpr = $has('resolved_at') && $has('started_at')
        ? 'DATE(COALESCE(w.resolved_at, w.started_at, w.created_at))'
        : 'DATE(w.created_at)';
    $orderExpr = ($has('resolved_at') && $has('waiting_started_at') && $has('started_at'))
        ? 'COALESCE(w.resolved_at, w.waiting_started_at, w.started_at, w.created_at)'
        : 'w.created_at';

    $where = ['w.establishment_id = ?'];
    $params = [$eid];

    if ($fromDate !== null) {
        $where[] = "$dateExpr >= ?";
        $params[] = $fromDate;
    }
    if ($toDate !== null) {
        $where[] = "$dateExpr <= ?";
        $params[] = $toDate;
    }
    if ($status !== 'all') {
        $where[] = 'w.status = ?';
        $params[] = $status;
    }
    if ($employeeId > 0) {
        $where[] = 'w.assigned_technician_id = ?';
        $params[] = $employeeId;
    }
    if ($search !== '') {
        $like = '%' . $search . '%';
        $searchCols = ['w.number LIKE ?', 'w.title LIKE ?', 'COALESCE(u.name,"") LIKE ?'];
        array_push($params, $like, $like, $like);
        foreach (['cause', 'action_done', 'parts_used', 'waiting_reason'] as $optCol) {
            if ($has($optCol)) {
                $searchCols[] = "COALESCE(w.$optCol,\"\") LIKE ?";
                $params[] = $like;
            }
        }
        $where[] = '(' . implode(' OR ', $searchCols) . ')';
    }

    $sql = 'SELECT
                w.id,
                w.number,
                w.title,
                w.description,
                w.priority,
                w.status,
                ' . $colOrNull('cause') . ',
                ' . $colOrNull('action_done') . ',
                ' . $colOrNull('parts_used') . ',
                ' . $colOrNull('waiting_reason') . ',
                ' . $colOrNull('after_photo_path') . ',
                w.created_at,
                ' . $colOrNull('assigned_at') . ',
                ' . $colOrNull('started_at') . ',
                ' . $colOrNull('waiting_started_at') . ',
                ' . $colOrNull('resolved_at') . ',
                ' . $colOrNull('resolution_seconds') . ',
                u.id AS technician_id,
                u.name AS technician_name,
                ' . $userSpec . ',
                c.id AS conversation_id,
                ' . $convAck . ',
                g.room_number
            FROM work_orders w
            LEFT JOIN users u ON u.id = w.assigned_technician_id
            LEFT JOIN guest_emergency_requests g
                ON g.establishment_id = w.establishment_id
                AND w.number = CONCAT("URG-", LPAD(g.id, 6, "0"))
            LEFT JOIN incident_conversations c
                ON c.establishment_id = w.establishment_id
                AND c.guest_request_id = g.id
            WHERE ' . implode(' AND ', $where) . '
            ORDER BY ' . $orderExpr . ' DESC, w.id DESC
            LIMIT 300';

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    $empSpec = isset($userCols['specialty']) ? ', u.specialty' : '';
    $empStatus = isset($userCols['status']) ? ' AND u.status = "active"' : '';
    $empStmt = $pdo->prepare(
        "SELECT DISTINCT u.id, u.name{$empSpec}
         FROM users u
         JOIN establishment_users eu ON eu.user_id = u.id AND eu.establishment_id = ? AND eu.active = 1
         WHERE 1=1{$empStatus}
         ORDER BY u.name"
    );
    $empStmt->execute([$eid]);
    $employees = $empStmt->fetchAll();

    $summary = [
        'total' => count($rows),
        'resolved' => 0,
        'waiting' => 0,
        'in_progress' => 0,
        'with_parts' => 0,
    ];
    foreach ($rows as $row) {
        if ($row['status'] === 'resolved' || $row['status'] === 'closed') {
            $summary['resolved']++;
        } elseif ($row['status'] === 'waiting') {
            $summary['waiting']++;
        } elseif ($row['status'] === 'in_progress') {
            $summary['in_progress']++;
        }
        if (!empty($row['parts_used'])) {
            $summary['with_parts']++;
        }
    }

    Response::json([
        'success' => true,
        'data' => [
            'items' => $rows,
            'employees' => $employees,
            'summary' => $summary,
            'period' => $period,
            'from' => $fromDate,
            'to' => $toDate,
        ],
    ]);
} catch (Throwable $e) {
    error_log('Traceability API: ' . get_class($e) . ' [' . $e->getCode() . '] ' . $e->getMessage());
    $detail = '';
    if (isset($user) && ($user['role'] ?? '') === 'super_admin') {
        $msg = preg_replace('/\s+/', ' ', (string) $e->getMessage());
        $detail = ' (' . (new ReflectionClass($e))->getShortName() . ':' . $e->getCode() . ' - ' . mb_substr((string) $msg, 0, 120) . ')';
    }
    Response::error('Journal de traçabilité indisponible' . $detail, 503);
}
