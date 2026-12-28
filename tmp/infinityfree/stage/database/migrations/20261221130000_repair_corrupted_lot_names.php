<?php
declare(strict_types=1);

return static function (PDO $pdo): void {
    // Repair only the known corrupted seed values, leaving user-edited labels untouched.
    $repairs = [
        'CFO' => ['ar' => ['???? ???', 'تيار قوي']],
        'CFA' => ['ar' => ['???? ????', 'تيار ضعيف']],
        'PLO' => ['fr' => ["Plomberie et traitement d?eau", 'Plomberie et traitement d’eau'], 'ar' => ['??????? ??????? ??????', 'السباكة ومعالجة المياه']],
        'GEN' => ['fr' => ['Groupe ?lectrog?ne', 'Groupe électrogène'], 'ar' => ['?????? ?????????', 'المولد الكهربائي']],
        'INC' => ['fr' => ['S?curit? incendie', 'Sécurité incendie'], 'ar' => ['????? ??????? ???????', 'الأمن ومكافحة الحرائق']],
        'ASC' => ['ar' => ['???????', 'المصاعد']],
        'CUS' => ['ar' => ['??????', 'المطبخ']],
        'FNB' => ['ar' => ['???????', 'المطاعم']],
        'DECH' => ['fr' => ['D?chets', 'Déchets'], 'ar' => ['????????', 'النفايات']],
        'EV' => ['ar' => ['???????? ???????', 'المساحات الخضراء']],
        'SO' => ['fr' => ['Second ?uvre', 'Second œuvre'], 'ar' => ['??????? ????????', 'الأشغال الثانوية']],
    ];
    foreach ($repairs as $code => $languages) {
        foreach ($languages as $language => [$old, $new]) {
            $column = $language === 'ar' ? 'name_ar' : 'name_fr';
            $statement = $pdo->prepare("UPDATE technical_lots SET $column = ? WHERE code = ? AND BINARY $column = BINARY ?");
            $statement->execute([$new, $code, $old]);
        }
    }
};
