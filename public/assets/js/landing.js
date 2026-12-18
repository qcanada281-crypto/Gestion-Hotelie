(() => {
  const translations = {
    fr: {
      brandSub:'Service Technique',navPlatform:'Plateforme',navModules:'Modules',navSecurity:'Sécurité',navAbout:'À propos',navLogin:'Connexion',navDemo:'Démo',kicker:'Maintenance hôtelière intelligente',heroTitle:'Planifiez, gérez et suivez toutes vos <em>tâches de maintenance</em> en un seul endroit.',heroLead:'Un centre opérationnel unique pour coordonner les équipes techniques, sécuriser les équipements et garantir une expérience impeccable dans chaque établissement.',ctaStart:'Démarrer maintenant <span aria-hidden="true">→</span>',ctaExplore:'Découvrir la plateforme',ctaExploreSafe:'Découvrir les modules',installApp:'Installer l’application',installIos:'Pour installer MIA HOTELS : ouvrez Partager, puis « Sur l’écran d’accueil ». ',trustEst:'établissements',trustOps:'pilotage opérationnel',trustPriority:'priorités maîtrisées',operationsLive:'Opérations en direct',operationsTasks:'interventions suivies',trusted:'Déployé dans les établissements MIA',est8:'8 établissements',solutionEyebrow:'La maintenance sans friction',solutionTitle:'Une plateforme qui transforme chaque alerte en action maîtrisée',solutionLead:'Passez d’un suivi fragmenté à une chaîne opérationnelle claire, traçable et accessible à toute l’équipe.',value1Title:'Prioriser l’essentiel',value1Text:'Classes P1, P2 et P3, alertes instantanées et tableaux dédiés aux urgences.',value2Title:'Garder la maîtrise',value2Text:'Affectations, statuts, preuves, historique et responsabilités visibles en temps réel.',value3Title:'Anticiper les pannes',value3Text:'Programmes préventifs, rappels et échéances reliés à chaque équipement.',value4Title:'Sécuriser la clôture',value4Text:'Validation structurée, pièces utilisées et compte rendu complet à chaque intervention.',modulesEyebrow:'Écosystème complet',modulesTitle:'Tous les outils techniques, dans une seule solution',module1:'Interventions',module1Text:'Demandes, assignations, statuts et urgences.',module2:'Maintenance préventive',module2Text:'Plans récurrents, calendrier et contrôles.',module3:'Équipements / QR',module3Text:'Parc technique, identification et fiches.',module4:'Gestion de stock',module4Text:'Pièces, niveaux, mouvements et réservations.',module5:'Achats',module5Text:'Demandes, fournisseurs et suivi des commandes.',module6:'Rondes / relevés',module6Text:'Contrôles terrain et relevés normalisés.',module7:'Prestataires',module7Text:'Entreprises, contrats et interventions externes.',module8:'Rapports',module8Text:'Indicateurs, coûts, délais et exportabilité.',workflowEyebrow:'Du signal à la solution',workflowTitle:'Un workflow simple et traçable',step1:'Demande',step1Text:'Déclarer le problème et sa localisation.',step2:'Affectation',step2Text:'Prioriser puis nommer le technicien.',step3:'Intervention',step3Text:'Diagnostiquer et suivre l’avancement.',step4:'Clôture',step4Text:'Valider la solution et conserver les preuves.',securityTitle:'Opérationnel partout. Même hors ligne.',securityLead:'Conçue pour les équipes mobiles et les contraintes terrain, la plateforme protège les données, synchronise les interventions et reste disponible quand le réseau vacille.',offlineTitle:'Mode hors ligne / PWA',offlineText:'Accès mobile rapide et synchronisation différée.',securitySubTitle:'Rôles et permissions',securitySubText:'Accès par hôtel, service et responsabilité.',auditTitle:'Journal d’activité',auditText:'Traçabilité complète des actions critiques.',dataTitle:'Données isolées',dataText:'Séparation stricte des établissements.',ctaTitle:'Prêt à maîtriser votre maintenance ?',ctaText:'Centralisez vos interventions et donnez à vos équipes une vue opérationnelle complète.',ctaStart2:'Demander une démo',ctaTop:'Retour en haut',footerText:'La plateforme opérationnelle de maintenance préventive conçue pour les établissements hôteliers MIA.',footerPlatform:'Plateforme',footerWorkflow:'Workflow',footerAccess:'Accès',footerSupport:'Support',footerStatus:'Statut système',rights:'Tous droits réservés.',allSystems:'Tous les systèmes opérationnels'
    },
    ar: {
      brandSub:'الخدمة التقنية',navPlatform:'المنصة',navModules:'الوحدات',navSecurity:'الأمن',navAbout:'حولنا',navLogin:'تسجيل الدخول',navDemo:'عرض تجريبي',kicker:'صيانة فندقية ذكية',heroTitle:'خططوا وأديروا وتابعوا جميع <em>مهام الصيانة الفندقية</em> من مكان واحد.',heroLead:'مركز عمليات موحد لتنسيق الفرق التقنية وتأمين المعدات وضمان تجربة لا تشوبها شائبة في كل مؤسسة.',ctaStart:'ابدأ الآن <span aria-hidden="true">←</span>',ctaExplore:'اكتشف المنصة',ctaExploreSafe:'اكتشف الوحدات',installApp:'تثبيت التطبيق',installIos:'لتثبيت MIA HOTELS: افتحوا المشاركة ثم «إضافة إلى الشاشة الرئيسية».',trustEst:'مؤسسات فندقية',trustOps:'إدارة تشغيلية',trustPriority:'أولويات P1–P3',operationsLive:'العمليات مباشرة',operationsTasks:'تدخلات متتبعة',trusted:'معتمد في مؤسسات MIA',est8:'8 مؤسسات',solutionEyebrow:'صيانة بلا تعقيد',solutionTitle:'منصة تحول كل تنبيه إلى إجراء محكم',solutionLead:'انتقلوا من المتابعة المتفرقة إلى سلسلة تشغيلية واضحة وقابلة للتتبع ومتاحة لكل الفريق.',value1Title:'اعطوا الأولوية للأهم',value1Text:'تصنيف P1 وP2 وP3 وتنبيهات فورية ولوحات مخصصة للطوارئ.',value2Title:'حافظوا على التحكم',value2Text:'التكليف والحالات والأدلة والسجل والمسؤوليات مرئية في الوقت الحقيقي.',value3Title:'توقعوا الأعطال',value3Text:'برامج الوقاية والتذكيرات والمواعيد المرتبطة بكل معدة.',value4Title:'أمنوا الإقفال',value4Text:'اعتماد منظم وقطع مستخدمة وتقرير كامل لكل تدخل.',modulesEyebrow:'نظام متكامل',modulesTitle:'كل أدوات الصيانة الفنية في حل واحد',module1:'التدخلات',module1Text:'الطلبات والتكليف والحالات والاستعجال.',module2:'الصيانة الوقائية',module2Text:'خطط دورية وتقويم وفحوصات.',module3:'المعدات / QR',module3Text:'سجل تقني وتعريف وكشوفات.',module4:'إدارة المخزون',module4Text:'قطع ومستويات وحركات وحجزات.',module5:'المشتريات',module5Text:'طلبات وموردون ومتابعة الطلبات.',module6:'الجولات / القراءات',module6Text:'فحوصات ميدانية وقراءات موحدة.',module7:'المقاولون',module7Text:'شركات وعقود وتدخلات خارجية.',module8:'التقارير',module8Text:'مؤشرات وتكاليف ومواعيد وتصدير.',workflowEyebrow:'من التنبيه إلى الحل',workflowTitle:'سير عمل بسيط وقابل للتتبع',step1:'الطلب',step1Text:'تسجيل المشكلة ومكانها.',step2:'التكليف',step2Text:'تحديد الأولوية وتعيين التقني.',step3:'التدخل',step3Text:'تشخيص المشكلة ومتابعة التقدم.',step4:'الإقفال',step4Text:'اعتماد الحل وحفظ الأدلة.',securityTitle:'تعمل في كل مكان، حتى دون اتصال.',securityLead:'مصممة للفرق المتنقلة وظروف الميدان، تحمي المنصة البيانات وتزامن التدخلات وتبقى متاحة عند ضعف الشبكة.',offlineTitle:'الوضع دون اتصال / PWA',offlineText:'الوصول السريع عبر الهاتف والمزامنة المؤجلة.',securitySubTitle:'الأدوار والصلاحيات',offlineText:'الوصول السريع عبر الهاتف والمزامنة المؤجلة.',securitySubTitle:'الأدوار والصلاحيات',securitySubText:'صلاحيات حسب الفندق والخدمة والمسؤولية.',auditTitle:'سجل النشاط',auditText:'تتبع كامل للإجراءات الحساسة.',dataTitle:'عزل البيانات',dataText:'فصل صارم لبيانات كل مؤسسة.',ctaTitle:'هل أنتم مستعدون لإتقان الصيانة؟',ctaText:'ركزوا تدخلاتكم وأعطوا فرقكم رؤية تشغيلية كاملة.',ctaStart2:'اطلبوا عرضاً تجريبياً',ctaTop:'العودة للأعلى',footerText:'منصة تشغيلية للصيانة الوقائية مصممة لمؤسسات MIA الفندقية.',footerPlatform:'المنصة',footerWorkflow:'سير العمل',footerAccess:'الدخول',footerSupport:'الدعم',footerStatus:'حالة النظام',rights:'جميع الحقوق محفوظة.',allSystems:'جميع الأنظمة تعمل بشكل طبيعي'
    }
  };

  const emergencyTranslations = {
    fr:{roomUrgentCta:'Signaler une urgence en chambre',roomUrgentEyebrow:'Assistance chambre · 24/7',roomUrgentTitle:'Signaler un incident',roomUrgentLead:'Votre demande est envoyée immédiatement à notre équipe technique.',hotel:'Hôtel',propertyScope:'Cette assistance est réservée aux clients de MIA Mazagan.',closeReport:'Fermer',roomNumber:'Numéro de chambre',incidentType:'Type d’incident',chooseIncident:'Choisissez un incident',incidentTv:'Télévision',incidentWifi:'Wi-Fi',incidentWater:'Eau / plomberie',incidentToilet:'Toilettes',incidentDoor:'Porte',incidentAc:'Climatisation',incidentElectricity:'Électricité / éclairage',incidentSafe:'Coffre-fort',incidentSafety:'Incendie / sécurité',incidentOther:'Autre',incidentDetails:'Décrivez le problème',incidentDetailsPlaceholder:'Ex. L’eau coule sous le lavabo depuis plusieurs minutes.',cancelReport:'Annuler',sendUrgentReport:'Envoyer la demande urgente',sendingReport:'Envoi de votre demande…',reportSuccess:'Demande envoyée. Référence : {number}. Notre équipe arrive dès que possible.',reportFailure:'Impossible d’envoyer la demande pour le moment. Veuillez réessayer ou contacter la réception.'},
    ar:{roomUrgentCta:'الإبلاغ عن عطل عاجل بالغرفة',roomUrgentEyebrow:'مساعدة الغرف · على مدار الساعة',roomUrgentTitle:'الإبلاغ عن عطل',roomUrgentLead:'سيتم إرسال طلبكم فوراً إلى الفريق التقني.',hotel:'الفندق',propertyScope:'هذه المساعدة مخصصة لنزلاء ميا مازاغان.',closeReport:'إغلاق',roomNumber:'رقم الغرفة',incidentType:'نوع العطل',chooseIncident:'اختاروا نوع العطل',incidentTv:'التلفاز',incidentWifi:'الواي فاي',incidentWater:'الماء / السباكة',incidentToilet:'المرحاض',incidentDoor:'الباب',incidentAc:'التكييف',incidentElectricity:'الكهرباء / الإنارة',incidentSafe:'الخزنة',incidentSafety:'الحريق / السلامة',incidentOther:'أخرى',incidentDetails:'صفوا المشكلة',incidentDetailsPlaceholder:'مثال: الماء يتسرب تحت المغسلة منذ عدة دقائق.',cancelReport:'إلغاء',sendUrgentReport:'إرسال الطلب العاجل',sendingReport:'يتم إرسال طلبكم…',reportSuccess:'تم إرسال الطلب. المرجع: {number}. سيصل فريقنا في أقرب وقت.',reportFailure:'تعذر إرسال الطلب حالياً. يرجى المحاولة مرة أخرى أو الاتصال بالاستقبال.'}
  };
  let currentLang = 'fr';
  const text = key => emergencyTranslations[currentLang][key] || translations[currentLang][key] || key;
  let typewriterTimer = 0;
  function startTypewriter() {
    window.clearTimeout(typewriterTimer);
    const heading = document.querySelector('[data-typewriter-title]');
    const phrase = heading?.querySelector('em');
    if (!heading || !phrase) return;
    const completeTitle = heading.textContent.trim();
    heading.setAttribute('aria-label', completeTitle);
    const value = phrase.textContent.trim();
    phrase.textContent = '';
    phrase.classList.add('hero-typewriter');
    let index = 0;
    let deleting = false;
    const tick = () => {
      phrase.textContent = Array.from(value).slice(0, index).join('');
      if (!deleting && index < Array.from(value).length) { index += 1; typewriterTimer = window.setTimeout(tick, 62); return; }
      if (!deleting) { deleting = true; typewriterTimer = window.setTimeout(tick, 1450); return; }
      if (index > 0) { index -= 1; typewriterTimer = window.setTimeout(tick, 34); return; }
      deleting = false;
      typewriterTimer = window.setTimeout(tick, 420);
    };
    tick();
  }
  const setLang = lang => {
    currentLang = lang;
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.body.classList.toggle('is-ar', lang === 'ar');
    document.body.classList.toggle('is-fr', lang === 'fr');
    document.querySelectorAll('[data-lang]').forEach(button => {
      const active = button.dataset.lang === lang;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    document.querySelectorAll('[data-i18n]').forEach(el => { const value = translations[lang][el.dataset.i18n] || emergencyTranslations[lang][el.dataset.i18n]; if (value) el.innerHTML = value; });
    document.querySelectorAll('[data-i18n-placeholder]').forEach(el => { const value = emergencyTranslations[lang][el.dataset.i18nPlaceholder]; if (value) el.placeholder = value; });
    document.querySelectorAll('[data-i18n-aria-label]').forEach(el => { const value = emergencyTranslations[lang][el.dataset.i18nAriaLabel]; if (value) el.setAttribute('aria-label', value); });
    localStorage.setItem('mia-public-lang', lang);
    startTypewriter();
  };

  document.querySelectorAll('[data-lang]').forEach(button => button.addEventListener('click', () => setLang(button.dataset.lang)));
  setLang(localStorage.getItem('mia-public-lang') === 'ar' ? 'ar' : 'fr');

  const menu = document.getElementById('mainNav');
  const menuButton = document.getElementById('mobileMenu');
  if (menu && menuButton) {
    menuButton.addEventListener('click', () => {
      const open = menu.classList.toggle('open');
      menuButton.setAttribute('aria-expanded', String(open));
      menuButton.textContent = open ? '×' : '☰';
    });
    menu.querySelectorAll('a').forEach(link => link.addEventListener('click', () => {
      menu.classList.remove('open'); menuButton.setAttribute('aria-expanded','false'); menuButton.textContent='☰';
    }));
  }

  window.addEventListener('resize', () => {
    if (window.innerWidth > 900 && menu && menuButton) {
      menu.classList.remove('open');
      menuButton.setAttribute('aria-expanded', 'false');
      menuButton.textContent = '☰';
    }
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu && menuButton && menu.classList.contains('open')) {
      menu.classList.remove('open');
      menuButton.setAttribute('aria-expanded', 'false');
      menuButton.textContent = '☰';
      menuButton.focus();
    }
  });

  const reportDialog = document.getElementById('guestReportDialog');
  const reportButton = document.getElementById('roomUrgentButton');
  const reportForm = document.getElementById('guestReportForm');
  const reportStatus = document.getElementById('guestReportStatus');
  const successToast = document.getElementById('guestSuccessToast');
  const closeReport = () => { if (reportDialog?.open) reportDialog.close(); };
  const fileAsDataUrl = file => new Promise((resolve,reject)=>{if(!file)return resolve('');const reader=new FileReader();reader.onload=()=>resolve(String(reader.result||''));reader.onerror=reject;reader.readAsDataURL(file);});
  reportButton?.addEventListener('click', () => { reportStatus.textContent = ''; reportDialog?.showModal(); reportForm?.elements.room_number.focus(); });
  document.getElementById('guestReportClose')?.addEventListener('click', closeReport);
  document.getElementById('guestReportCancel')?.addEventListener('click', closeReport);
  reportDialog?.addEventListener('click', event => { if (event.target === reportDialog) closeReport(); });
  reportForm?.addEventListener('submit', async event => {
    event.preventDefault();
    const submit = reportForm.querySelector('[type="submit"]');
    const data = new FormData(reportForm);
    const establishmentId = Number(data.get('establishment_id') || 0);
    const room = String(data.get('room_number') || '').trim();
    const type = String(data.get('incident_type') || '').trim();
    const details = String(data.get('description') || '').trim();
    const phone = String(data.get('guest_phone') || '').trim();
    const photo = data.get('guest_photo');
    reportStatus.className = 'guest-report-status';
    reportStatus.textContent = text('sendingReport');
    submit.disabled = true;
    try {
      if (!establishmentId) throw new Error('missing establishment');
      if (photo instanceof File && photo.size > 5 * 1024 * 1024) throw new Error('photo too large');
      const guestPhoto = photo instanceof File && photo.size ? await fileAsDataUrl(photo) : '';
      const response = await fetch('../api/mia_guest_requests.php', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({establishment_id:establishmentId,room_number:room,incident_type:type,description:details,requester_phone:phone,photo:guestPhoto})});
      const result = await response.json();
      if (!response.ok || !result?.data?.reference) throw new Error('submission failed');
      reportStatus.classList.add('success');
      reportStatus.textContent = text('reportSuccess').replace('{number}', result.data.reference);
      reportForm.reset();
      setTimeout(()=>{closeReport();successToast.textContent='✓ ' + text('reportSuccess').replace('{number}', result.data.reference);successToast.hidden=false;setTimeout(()=>{successToast.hidden=true;},6500);},700);
    } catch (error) {
      reportStatus.classList.add('error');
      reportStatus.textContent = text('reportFailure');
    } finally { submit.disabled = false; }
  });

  const installButton = document.getElementById('installAppButton');
  const installHelp = document.getElementById('installAppHelp');
  const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  let installPrompt;
  const hideInstall = () => { if (installButton) installButton.hidden = true; if (installHelp) installHelp.hidden = true; };
  if (isStandalone) hideInstall();
  else if (isIos && installButton) installButton.hidden = false;
  window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); installPrompt = event; if (installButton) installButton.hidden = false; });
  window.addEventListener('appinstalled', hideInstall);
  installButton?.addEventListener('click', async () => {
    if (isIos) {
      installHelp.textContent = text('installIos');
      installHelp.hidden = false;
      return;
    }
    if (!installPrompt) return;
    installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    installPrompt = undefined;
    if (choice.outcome === 'accepted') hideInstall();
  });

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
})();
