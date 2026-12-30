(() => {
  const copy = {
    fr: {brand:'Service Technique',home:'Vue générale',planning:'Planning',audit:'Audit & activité',settings:'Paramètres',language:'AR'},
    ar: {brand:'الخدمة التقنية',home:'نظرة عامة',planning:'التخطيط',audit:'التدقيق والنشاط',settings:'الإعدادات',language:'FR'}
  };
  const arabic = {'Service Technique':'الخدمة التقنية','Vue générale':'نظرة عامة','Planning':'التخطيط','Paramètres':'الإعدادات','Audit & activité':'التدقيق والنشاط',
    'Planning opérationnel':'التخطيط التشغيلي','Planifiez les contrôles et maintenances à venir.':'خطط لعمليات الفحص والصيانة القادمة.','MAINTENANCE PRÉVENTIVE':'الصيانة الوقائية','Nouveau plan':'خطة جديدة','Période':'الفترة','au':'إلى','Statut':'الحالة','Tous':'الكل','À réaliser':'قيد التنفيذ','Terminées':'مكتملة','Ignorées':'متجاوزة','Actualiser':'تحديث','Nouveau plan préventif':'خطة صيانة وقائية جديدة','Intitulé':'العنوان','Récurrence':'التكرار','Hebdomadaire':'أسبوعي','Mensuelle':'شهري','Trimestrielle':'ربع سنوي','Annuelle':'سنوي','Première échéance':'أول موعد استحقاق','Technicien':'الفني','Non assigné':'غير مكلّف','Description':'الوصف','Annuler':'إلغاء','Créer le plan':'إنشاء الخطة',
    'Audit & activité':'التدقيق والنشاط','Historique sécurisé des actions administratives.':'سجل آمن للعمليات الإدارية.','TRAÇABILITÉ':'قابلية التتبع','Du':'من','Au':'إلى','Acteur':'المنفذ','Filtrer':'تصفية','Charger plus':'تحميل المزيد',
    'Paramètres établissement':'إعدادات المؤسسة','Identité, préférences et gouvernance opérationnelle.':'الهوية والتفضيلات والحوكمة التشغيلية.','ADMINISTRATION':'الإدارة','Accès sécurisé · Administration':'وصول آمن · الإدارة','Établissement MIA':'مؤسسة ميا','Configuration opérationnelle centralisée':'إعدادات تشغيلية مركزية','Établissement actif':'المؤسسة النشطة','CONFIGURATION PRINCIPALE':'الإعدادات الرئيسية','Identité & préférences':'الهوية والتفضيلات','Administrateur':'مسؤول النظام','Établissement':'المؤسسة','Nom':'الاسم','Code':'الرمز','Ville':'المدينة','Préférences':'التفضيلات','Langue':'اللغة','Fuseau horaire':'المنطقة الزمنية','E-mail notifications':'البريد الإلكتروني للتنبيهات','Enregistrer les paramètres':'حفظ الإعدادات','CENTRE D’ADMINISTRATION':'مركز الإدارة','Gérer l’organisation':'إدارة المؤسسة','Utilisateurs & rôles':'المستخدمون والأدوار','Comptes, accès et affectations.':'الحسابات والصلاحيات والتعيينات.','Notifications':'التنبيهات','Adresse de réception des alertes.':'عنوان استلام التنبيهات.','Maintenance préventive':'الصيانة الوقائية','Plans récurrents et échéances.':'خطط دورية ومواعيد استحقاق.','Données & traçabilité':'البيانات والتتبع','Journal sécurisé des actions.':'سجل آمن للعمليات.','Sécurité':'الأمان','Rôles, sessions, CSRF et journal d’audit actifs.':'الأدوار والجلسات وحماية CSRF وسجل التدقيق مفعلة.','Protégé':'محمي','scheduled':'مجدولة','completed':'مكتملة','skipped':'متجاوزة','Terminer':'إنهاء','Sans localisation':'بدون موقع','Aucune maintenance planifiée sur cette période.':'لا توجد صيانة مجدولة خلال هذه الفترة.','Système':'النظام','Journalisé':'مسجل','Aucune activité trouvée.':'لم يتم العثور على أي نشاط.','Paramètres enregistrés.':'تم حفظ الإعدادات.','Lecture seule : réservé à l’administration.':'وضع القراءة فقط: مخصص للإدارة.','Lots techniques':'الأقسام التقنية','Équipements':'المعدات','RÉFÉRENTIEL TECHNIQUE':'المرجع التقني','Organisez les spécialités et suivez leur activité.':'نظّم التخصصات التقنية وتابع نشاطها.','Nouveau lot':'قسم تقني جديد','Rechercher':'بحث','Code ou nom':'الرمز أو الاسم','Aucun lot trouvé.':'لم يتم العثور على أي قسم تقني.','Lot technique':'قسم تقني','Nom français':'الاسم بالفرنسية','Enregistrer':'حفظ','Modifier':'تعديل','équipements':'معدات','ordres ouverts':'أوامر عمل مفتوحة','PARC TECHNIQUE':'المعدات التقنية','Inventaire, état de service et interventions associées.':'جرد المعدات وحالة الخدمة والتدخلات المرتبطة بها.','Ajouter un équipement':'إضافة معدة','Recherche':'بحث','Code, nom, marque':'الرمز أو الاسم أو العلامة','Lot':'القسم','État':'الحالة','Criticité':'درجة الأهمية','Toutes':'الكل','En service':'في الخدمة','Maintenance':'صيانة','Hors service':'خارج الخدمة','Retiré':'مسحوب من الخدمة','Critique':'حرجة','Importante':'مهمة','Standard':'عادية','Aucun équipement trouvé.':'لم يتم العثور على أي معدة.','Équipement':'معدة','Code interne':'الرمز الداخلي','Localisation':'الموقع','Non défini':'غير محدد','Non définie':'غير محددة','Marque':'العلامة','Modèle':'الطراز','N° série':'الرقم التسلسلي','Aucune référence':'لا توجد بيانات مرجعية','Sans lot':'بدون قسم','OT ouverts':'أوامر عمل مفتوحة'
  };
  Object.assign(arabic, {
    'Historique':'السجل','Générer OT dus':'إنشاء أوامر العمل المستحقة','En cours':'قيد التنفيذ الآن','Reportées':'مؤجلة',
    'Quotidienne':'يومية','Toutes les 48h':'كل 48 ساعة','Tous les 15 jours':'كل 15 يوماً','Semestrielle':'نصف سنوية',
    'Aucun':'لا يوجد','Aucune':'لا توجد','Checklist (1 étape par ligne)':'قائمة الفحص (خطوة في كل سطر)',
    'Photo obligatoire':'صورة إلزامية','Valeurs obligatoires':'قيم إلزامية','Rotation des chambres':'تناوب الغرف',
    'Année de mise en service':'سنة بدء التشغيل','Composants associés':'المكونات المرتبطة','Entreprise prestataire':'الشركة الموردة للخدمة',
    'Contrat de maintenance':'عقد الصيانة','Pièces de rechange':'قطع الغيار','Coût total (MAD)':'التكلفة الإجمالية بالدرهم',
    "Temps d'arrêt (min)":"مدة التوقف بالدقائق",'Compresseur, filtre, sonde...':'ضاغط، فلتر، مجس...'
  });
  const fr = Object.fromEntries(Object.entries(arabic).map(([key, value]) => [value, key]));
  const translateStatic = () => {
    const map = language === 'ar' ? arabic : fr;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, node => node.parentElement.closest(".ops-page,dialog") ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT);
    const nodes=[]; let node;
    while ((node=walker.nextNode())) nodes.push(node);
    nodes.forEach(text => { const raw=text.nodeValue; const trimmed=raw.trim(); if(map[trimmed]) text.nodeValue=raw.replace(trimmed,map[trimmed]); });
    document.querySelectorAll('.ops-page [placeholder], dialog [placeholder]').forEach(el => {
      el.placeholder = map[el.placeholder] || el.placeholder;
    });
    document.title = language === 'ar' ? document.title.replace('Planning','التخطيط').replace('Audit','التدقيق').replace('Paramètres','الإعدادات') : document.title.replace('التخطيط','Planning').replace('التدقيق','Audit').replace('الإعدادات','Paramètres');
  };
  let language = (localStorage.getItem('miaLanguage') || localStorage.getItem('mia-ops-language')) === 'ar' ? 'ar' : 'fr';
  const setLanguage = next => {
    language = next === 'ar' ? 'ar' : 'fr';
    localStorage.setItem('mia-ops-language', language);
    localStorage.setItem('miaLanguage', language);
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
    document.querySelectorAll('[data-i18n]').forEach(node => {
      const value = copy[language][node.dataset.i18n];
      if (value) node.textContent = value;
    });
    document.querySelectorAll('[data-ops-lang]').forEach(button => button.textContent = copy[language].language);
    translateStatic();
    document.dispatchEvent(new CustomEvent('ops-language-change', {detail: {language}}));
  };
  window.opsI18n = {get language(){ return language; }, setLanguage, t: key => copy[language][key] || key, label: value => language === 'ar' ? (arabic[value] || value) : (fr[value] || value)};
  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('.ops-page > header').forEach(header => { if(!header.querySelector('[data-ops-lang]')) { const button=document.createElement('button'); button.type='button'; button.className='ops-language'; button.dataset.opsLang=''; header.append(button); } });
    document.querySelectorAll('[data-ops-lang]').forEach(button => button.addEventListener('click', () => setLanguage(language === 'fr' ? 'ar' : 'fr')));
    setLanguage(language);
  });
})();
