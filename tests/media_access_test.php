<?php
declare(strict_types=1);
require_once dirname(__DIR__) . '/app/Core/MediaAccess.php';

$pdo = new PDO('sqlite::memory:', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
$pdo->exec('CREATE TABLE guest_emergency_requests (id INTEGER, establishment_id INTEGER, photo_path TEXT)');
$pdo->exec('CREATE TABLE electricity_meters (id INTEGER, establishment_id INTEGER)');
$pdo->exec('CREATE TABLE electricity_meter_readings (id INTEGER, meter_id INTEGER, photo_path TEXT)');
$pdo->exec('CREATE TABLE work_orders (id INTEGER, establishment_id INTEGER)');
$pdo->exec('CREATE TABLE work_order_reports (id INTEGER, work_order_id INTEGER, before_image_path TEXT, after_image_path TEXT)');
$pdo->exec('CREATE TABLE work_order_guest_photos (work_order_id INTEGER, photo_path TEXT)');
$pdo->exec('CREATE TABLE utility_readings (id INTEGER, establishment_id INTEGER, photo_path TEXT)');
$pdo->exec('CREATE TABLE stock_movements (id INTEGER, establishment_id INTEGER, photo_path TEXT)');
$pdo->exec("INSERT INTO guest_emergency_requests VALUES (1, 1, 'guest')");
$pdo->exec('INSERT INTO electricity_meters VALUES (1, 1)');
$pdo->exec("INSERT INTO electricity_meter_readings VALUES (1, 1, 'reading')");
$pdo->exec('INSERT INTO work_orders VALUES (1, 1)');
$pdo->exec("INSERT INTO work_order_reports VALUES (1, 1, 'before', 'after')");
$pdo->exec("INSERT INTO work_order_guest_photos VALUES (1, 'order-guest')");
$pdo->exec("INSERT INTO utility_readings VALUES (1, 1, 'utility-reading')");
$pdo->exec("INSERT INTO stock_movements VALUES (1, 1, 'stock-movement')");
foreach (['guest'=>'guest', 'reading'=>'reading', 'report_before'=>'before', 'report_after'=>'after', 'order_guest'=>'order-guest', 'utility_reading'=>'utility-reading', 'stock_movement'=>'stock-movement'] as $type => $expected) {
    if (MediaAccess::path($pdo, $type, 1, 1) !== $expected) throw new RuntimeException("Allowed $type lookup failed");
    if (MediaAccess::path($pdo, $type, 1, 2) !== null) throw new RuntimeException("Cross-establishment $type lookup was allowed");
    if (MediaAccess::path($pdo, $type, 999, 1) !== null) throw new RuntimeException("Missing $type record returned a path");
}
if (MediaAccess::path($pdo, 'unknown', 1, 1) !== null) throw new RuntimeException('Unexpected media type was allowed');
echo "Passed: media ownership and cross-establishment checks.\n";
