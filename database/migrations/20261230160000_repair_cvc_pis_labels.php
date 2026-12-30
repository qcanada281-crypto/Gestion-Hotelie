<?php
declare(strict_types=1);

return static function (PDO $pdo): void {
    // The initial label repair omitted these two seed rows.
    $update = $pdo->prepare('UPDATE technical_lots SET name_ar = ? WHERE code = ? AND BINARY name_ar = BINARY ?');
    $update->execute(['التدفئة والتهوية والتكييف', 'CVC', '??????? ???????? ????????']);
    $update->execute(['المسبح', 'PIS', '??????']);
};
