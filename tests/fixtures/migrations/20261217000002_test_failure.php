<?php
declare(strict_types=1);

return static function (PDO $pdo): void {
    throw new RuntimeException('Expected fixture failure');
};
