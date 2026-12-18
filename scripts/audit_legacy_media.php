<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require_once dirname(__DIR__) . '/config/database.php';

try {
    $pdo = database('mia_hotels');
    $rows = $pdo->query('SELECT id, establishment_id, description FROM work_orders WHERE description IS NOT NULL')->fetchAll();
    $references = 0;
    $uniquePaths = [];
    $candidates = [];
    foreach ($rows as $row) {
        preg_match_all('#uploads/guest-reports/[a-f0-9]{32}\.(?:jpg|png|webp)#', (string)$row['description'], $matches);
        foreach ($matches[0] as $path) {
            $references++;
            $uniquePaths[$path] = true;
            $candidates[] = [
                'work_order_id' => (int)$row['id'],
                'establishment_id' => (int)$row['establishment_id'],
                'photo_path' => $path,
                'file_exists' => is_file(dirname(__DIR__) . '/public/' . $path),
            ];
        }
    }
    $files = glob(dirname(__DIR__) . '/public/uploads/guest-reports/*') ?: [];
    $images = array_filter($files, static fn(string $path): bool => is_file($path) && preg_match('/\.(jpg|png|webp)$/i', $path));
    echo 'Legacy description references: ' . $references . PHP_EOL;
    echo 'Unique referenced paths: ' . count($uniquePaths) . PHP_EOL;
    echo 'Guest-report image files: ' . count($images) . PHP_EOL;
    $directory = dirname(__DIR__) . '/storage/reports';
    if (!is_dir($directory) && !mkdir($directory, 0700, true) && !is_dir($directory)) throw new RuntimeException('Report directory unavailable.');
    $report = $directory . '/legacy-media-review-' . gmdate('Ymd_His') . '-' . bin2hex(random_bytes(4)) . '.json';
    $contents = json_encode(['note' => 'Candidates require ownership review; no database changes were made.', 'candidates' => $candidates], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    if (file_put_contents($report, $contents, LOCK_EX) === false) throw new RuntimeException('Unable to save review report.');
    echo 'Review report: ' . $report . PHP_EOL;
} catch (Throwable $error) {
    fwrite(STDERR, 'Audit failed: ' . $error->getMessage() . PHP_EOL);
    exit(1);
}
