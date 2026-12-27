<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/app/Core/MiaAccess.php';

function assertTrue(bool $cond, string $msg): void {
    if (!$cond) {
        fwrite(STDERR, "FAIL: $msg\n");
        exit(1);
    }
}

// 1. Role permissions matrix (canonical DB roles + aliases)
assertTrue(MiaAccess::can(['role' => 'super_admin'], 'anything.at.all'), 'super_admin wildcard');
assertTrue(MiaAccess::can(['role' => 'group_admin'], 'reports.all_hotels'), 'group_admin can view all hotels');
assertTrue(MiaAccess::can(['role' => 'group_admin'], 'procurement.approve'), 'group_admin can approve procurement');
assertTrue(MiaAccess::can(['role' => 'technical_responsible'], 'equipment.manage'), 'technical_responsible can manage equipment');
assertTrue(MiaAccess::can(['role' => 'technical_responsible'], 'planning.manage'), 'technical_responsible can manage planning');
assertTrue(MiaAccess::can(['role' => 'technical_responsible'], 'inventory.manage'), 'technical_responsible can manage inventory');
assertTrue(MiaAccess::can(['role' => 'technical_responsible'], 'compliance.manage'), 'technical_responsible can manage compliance');
assertTrue(MiaAccess::can(['role' => 'accounting'], 'procurement.manage'), 'accounting can manage procurement');
assertTrue(!MiaAccess::can(['role' => 'accounting'], 'inventory.manage'), 'accounting cannot modify stock directly');
assertTrue(MiaAccess::can(['role' => 'general_manager'], 'reports.all_hotels'), 'GM alias can view all hotels');
assertTrue(!MiaAccess::can(['role' => 'technician'], 'reports.all_hotels'), 'technician cannot view all hotels');
assertTrue(!MiaAccess::can(['role' => 'technician'], 'equipment.manage'), 'technician cannot manage equipment');
assertTrue(MiaAccess::can(['role' => 'procurement'], 'inventory.manage'), 'procurement alias can manage inventory');
assertTrue(MiaAccess::can(['role' => 'requester'], 'work_orders.reception_approve'), 'requester can approve reception');
assertTrue(MiaAccess::can(['role' => 'contractor'], 'permits.view'), 'contractor can view permits');

// 2. Security check: spec PDFs moved out of public/uploads/
$root = dirname(__DIR__);
assertTrue(!file_exists($root . '/public/uploads/guest-requests/cahier charge en arabe.pdf'), 'Arabic spec removed from public');
assertTrue(!file_exists($root . '/public/uploads/guest-requests/cahiers charge projects jestion hotels.pdf'), 'French spec removed from public');
assertTrue(file_exists($root . '/storage/docs/cahier charge en arabe.pdf'), 'Arabic spec stored in storage/docs');
assertTrue(file_exists($root . '/storage/docs/cahiers charge projects jestion hotels.pdf'), 'French spec stored in storage/docs');

echo "Passed: RBAC permissions and public uploads hardening checks.\n";
