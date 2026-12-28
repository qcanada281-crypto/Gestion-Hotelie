<?php
declare(strict_types=1);

return static function (PDO $pdo): void {
    $pdo->exec('CREATE TABLE IF NOT EXISTS weekly_staff_shifts (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        establishment_id INT UNSIGNED NOT NULL,
        title VARCHAR(120) NOT NULL,
        weekday TINYINT UNSIGNED NOT NULL,
        start_time TIME NOT NULL,
        end_time TIME NOT NULL,
        notes VARCHAR(500) NOT NULL DEFAULT "",
        active TINYINT(1) NOT NULL DEFAULT 1,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (establishment_id) REFERENCES establishments(id) ON DELETE CASCADE,
        INDEX idx_shift_est_day (establishment_id, active, weekday)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci');
    $pdo->exec('CREATE TABLE IF NOT EXISTS weekly_staff_shift_members (
        shift_id INT UNSIGNED NOT NULL,
        user_id INT UNSIGNED NOT NULL,
        PRIMARY KEY (shift_id, user_id),
        FOREIGN KEY (shift_id) REFERENCES weekly_staff_shifts(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci');
};
