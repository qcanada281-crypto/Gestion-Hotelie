<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/app/Core/MiaAccess.php';

function assertTrue(bool $cond, string $msg): void {
    if (!$cond) {
        fwrite(STDERR, "FAIL: $msg\n");
        exit(1);
    }
}

// 1. Role permissions matrix
assertTrue(MiaAccess::can(['role' => 'super_admin'], 'anything.at.all'), 'super_admin wildcard');
assertTrue(MiaAccess::can(['role' => 'general_manager'], 'reports.all_hotels'), 'GM can view all hotels');
assertTrue(!MiaAccess::can(['role' => 'technician'], 'reports.all_hotels'), 'technician cannot view all hotels');
assertTrue(MiaAccess::can(['role' => 'procurement'], 'inventory.manage'), 'procurement can manage inventory');
assertTrue(MiaAccess::can(['role' => 'requester'], 'work_orders.reception_approve'), 'requester can approve reception');

// 2. Security check: spec PDFs moved out of public/uploads/
$root = dirname(__DIR__);
assertTrue(!file_exists($root . '/public/uploads/guest-requests/cahier charge en arabe.pdf'), 'Arabic spec removed from public');
assertTrue(!file_exists($root . '/public/uploads/guest-requests/cahiers charge projects jestion hotels.pdf'), 'French spec removed from public');
assertTrue(file_exists($root . '/storage/docs/cahier charge en arabe.pdf'), 'Arabic spec stored in storage/docs');
assertTrue(file_exists($root . '/storage/docs/cahiers charge projects jestion hotels.pdf'), 'French spec stored in storage/docs');

echo "Passed: RBAC permissions and public uploads hardening checks.\n";
