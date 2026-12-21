(() => {
  'use strict';
  let lang = localStorage.getItem('miaLanguage') || 'fr';

  const FR_TO_AR = {
    'Service Technique': 'الخدمة الفنية',
    'Vue générale': 'نظرة عامة',
    'Compteurs électriques': 'عدادات الكهرباء',
    'Relevés quotidiens': 'القراءات اليومية (ماء، غاز، بستنة، مسبح)',
    'Stock & Achats': 'المخزون والمشتريات',
    'Rapports & KPI': 'التقارير ومؤشرات الأداء',
    'Employés': 'الموظفون',
    'Se déconnecter': 'تسجيل الخروج',
    'Énergie & exploitation': 'الطاقة والتشغيل',
    '● Données sécurisées': '● بيانات مؤمنة',
    'SUIVI ÉNERGÉTIQUE': 'المتابعة الطاقية',
    'Relevés électriques': 'قراءات عدادات الكهرباء',
    'Les consommations sont calculées à partir des index enregistrés. Aucun relevé manquant n’est estimé.': 'يتم احتساب الاستهلاك انطلاقاً من القراءات المسجلة فقط دون أي تقدير للقراءات المفقودة.',
    'Gérer les compteurs': 'إدارة العدادات',
    'Imprimer / télécharger le PDF': 'طباعة / تحميل PDF',
    '+ Ajouter un compteur': '+ إضافة عداد',
    '+ Enregistrer un relevé': '+ تسجيل قراءة',
    'Eau / Gaz / Jardin / Piscine': 'الماء / الغاز / البستنة / المسبح',
    'Jour': 'يوم',
    'Semaine': 'أسبوع',
    'Mois': 'شهر',
    'Date de référence': 'التاريخ المرجعي',
    'Actualiser': 'تحديث',
    'Consommation de la période': 'استهلاك الفترة',
    'Somme des relevés exploitables': 'مجموع القراءات الصالحة',
    'Relevés reçus': 'القراءات المستلمة',
    'compteurs renseignés': 'عدادات مسجلة',
    'À compléter': 'قيد الاستكمال',
    'compteurs sans relevé': 'عدادات بدون قراءة',
    'Plus forte consommation': 'أعلى استهلاك',
    'Aucune donnée disponible': 'لا توجد بيانات متاحة',
    'RÉPARTITION': 'التوزيع',
    'Consommation par zone': 'الاستهلاك حسب المنطقة',
    'kWh calculés': 'كيلوواط ساعة محسوبة',
    'CONTRÔLE': 'المراقبة',
    'État des relevés': 'حالة القراءات',
    'COMPLÉTUDE QUOTIDIENNE': 'الاكتمال اليومي',
    'Suivi des relevés attendus': 'تتبع القراءات المنتظرة',
    'COMPARAISON': 'المقارنة',
    'Écart avec la période précédente': 'الفرق مقارنة بالفترة السابقة',
    'HISTORIQUE VÉRIFIABLE': 'السجل الموثق',
    'Relevés de la période': 'قراءات الفترة',
    'Tous les compteurs': 'جميع العدادات',
    'Toutes les zones': 'جميع المناطق',
    'Date': 'التاريخ',
    'Compteur': 'العداد',
    'Zone': 'المنطقة',
    'Index précédent': 'القراءة السابقة',
    'Nouvel index': 'القراءة الجديدة',
    'Consommation': 'الاستهلاك',
    'Photo': 'الصورة',
    'Saisi par': 'سُجّل بواسطة',
    'Action': 'إجراء',
    'RÉFÉRENTIEL': 'المرجع',
    'Fermer': 'إغلاق',
    'CORRECTION TRAÇABLE': 'تصحيح موثق',
    'Corriger un relevé': 'تصحيح قراءة',
    'Nouvel index (kWh)': 'القراءة الجديدة (kWh)',
    'Motif de correction': 'سبب التصحيح',
    'Annuler': 'إلغاء',
    'Valider la correction': 'تأكيد التصحيح',
    'Ajouter un compteur': 'إضافة عداد',
    'Créez l’identifiant stable du compteur avant de saisir ses index quotidiens.': 'أنشئ معرف العداد قبل تسجيل القراءات اليومية.',
    'Code compteur': 'رمز العداد',
    'Créer le compteur': 'إنشاء العداد',
    'RELEVÉ QUOTIDIEN': 'قراءة يومية',
    'Enregistrer un index': 'تسجيل قراءة',
    'Saisissez le nombre affiché par le compteur. La consommation est calculée automatiquement.': 'أدخل الرقم الظاهر على العداد. يتم حساب الاستهلاك تلقائياً.',
    'Date du relevé': 'تاريخ القراءة',
    'Index affiché (kWh)': 'القراءة الظاهرة (kWh)',
    'Choisissez un compteur': 'اختر عداداً',
    'Consommation estimée': 'الاستهلاك المقدر',
    'Enregistrer le relevé': 'حفظ القراءة'
  };

  const AR_TO_FR = Object.fromEntries(Object.entries(FR_TO_AR).map(([fr, ar]) => [ar, fr]));

  function walkAndTranslate(root, map) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    let n;
    while ((n = walker.nextNode())) nodes.push(n);
    for (const node of nodes) {
      const raw = node.nodeValue;
      const trimmed = raw.trim();
      if (!trimmed) continue;
      if (map[trimmed]) {
        node.nodeValue = raw.replace(trimmed, map[trimmed]);
      }
    }
  }

  function apply() {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    const btn = document.getElementById('langButton');
    if (btn) btn.textContent = lang === 'ar' ? 'AR / FR' : 'FR / AR';
    walkAndTranslate(document.body, lang === 'ar' ? FR_TO_AR : AR_TO_FR);
  }

  document.addEventListener('DOMContentLoaded', () => {
    const btn = document.getElementById('langButton');
    if (btn) {
      btn.addEventListener('click', () => {
        lang = lang === 'fr' ? 'ar' : 'fr';
        localStorage.setItem('miaLanguage', lang);
        apply();
      });
    }
    apply();
  });
})();
