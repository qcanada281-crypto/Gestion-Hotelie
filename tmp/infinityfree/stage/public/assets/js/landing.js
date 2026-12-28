(() => {
  const translations = {
    fr: {
      brandSub:'Service Technique', navPlatform:'Plateforme', navModules:'Modules', footerWorkflow:'Parcours', footerNav:'Navigation de pied de page', officialSite:'Site officiel', navSecurity:'Accès', navLogin:'Connexion', kicker:'Maintenance hôtelière',
      heroTitle:'La maintenance hôtelière, <em>du signalement à la résolution.</em>', heroLead:'Une plateforme pour organiser les interventions, suivre les équipements et coordonner les équipes techniques.', ctaStart:'Accès employés', ctaExploreSafe:'Découvrir la plateforme', installApp:'Installer l’application',
      heroFoot:'UNE PLATEFORME · POUR LES ÉQUIPES HÔTELIÈRES', heroImageAlt:'Technicien de maintenance intervenant dans une chambre d’hôtel', visualTitle:'Un quotidien mieux coordonné', visualText:'Pour les équipes techniques et les établissements',
      marqueeItems:'<span>Maintenance Hôtelière</span><i>◆</i><span>Interventions P1–P3</span><i>◆</i><span>Équipements &amp; QR Code</span><i>◆</i><span>Eau · Électricité · Gaz</span><i>◆</i><span>Maintenance Préventive</span><i>◆</i><span>Jardin &amp; Piscine</span><i>◆</i><span>Stock &amp; Achats</span><i>◆</i><span>Rapports &amp; KPI</span><i>◆</i><span>Confort Client 24/7</span><i>◆</i>',
      solutionEyebrow:'Une vision claire', solutionTitle:'Chaque intervention commence par une information claire.', solutionLead:'Du signalement à la prise en charge, les équipes disposent d’un espace commun pour organiser le travail et suivre les demandes.',
      workflowEyebrow:'Du signal à la solution', workflowTitle:'Un parcours, quatre étapes.', workflowLead:'Une méthode simple pour coordonner chaque intervention.',
      step1:'Signalement', step1Text:'Un incident est décrit avec son emplacement.', step2:'Affectation', step2Text:'Le responsable attribue la mission à un technicien.', step3:'Intervention', step3Text:'Le technicien confirme et suit sa mission.', step4:'Documentation', step4Text:'Les informations de l’intervention restent accessibles.',
      modulesEyebrow:'L’espace technique', modulesTitle:'Les outils de vos équipes, réunis au même endroit.', modulesLead:'Un espace pour suivre l’essentiel de la maintenance de votre établissement.', module1:'Interventions', module1Text:'Demandes, affectations et suivi des missions.', module2:'Maintenance préventive', module2Text:'Planification et contrôles des équipements.', module3:'Équipements / QR', module3Text:'Identification et fiches des équipements.', module4:'Stock et achats', module4Text:'Pièces, mouvements et demandes d’achat.', module6:'Rondes / relevés', module6Text:'Contrôles terrain et suivi des relevés.', module8:'Rapports', module8Text:'Informations utiles au suivi des opérations.',
      accessEyebrow:'Pensé pour le terrain', securityTitle:'Votre espace technique, à portée de main.', securityLead:'Accédez à la plateforme depuis un téléphone ou un ordinateur. La consultation des données et l’envoi des demandes nécessitent une connexion au serveur.', securitySubTitle:'Accès selon les rôles', auditTitle:'Suivi des interventions', ctaEyebrow:'MIA HOTELS · SERVICE TECHNIQUE', ctaTitle:'Prêts à mieux coordonner vos interventions ?', footerText:'La plateforme de suivi de la maintenance hôtelière.', employeeAccount:'Compte employé',
      roomUrgentCta:'Signaler une urgence en chambre', roomUrgentEyebrow:'Assistance chambre', roomUrgentTitle:'Signaler un incident', roomUrgentLead:'Votre demande est envoyée à notre équipe technique.', hotel:'Hôtel', propertyScope:'Cette assistance est réservée aux clients de MIA Mazagan.', closeReport:'Fermer', roomNumber:'Numéro de chambre', incidentType:'Type d’incident', chooseIncident:'Choisissez un incident', incidentTv:'Télévision', incidentWifi:'Wi-Fi', incidentWater:'Eau / plomberie', incidentToilet:'Toilettes', incidentDoor:'Porte', incidentAc:'Climatisation', incidentElectricity:'Électricité / éclairage', incidentSafe:'Coffre-fort', incidentSafety:'Incendie / sécurité', incidentOther:'Autre', incidentDetails:'Décrivez le problème', incidentDetailsPlaceholder:'Ex. L’eau coule sous le lavabo depuis plusieurs minutes.', guestPhone:'Numéro de téléphone', guestPhonePlaceholder:'Ex. +212 6 00 00 00 00', guestPhoto:'Photo de l’incident (facultatif)', cancelReport:'Annuler', sendUrgentReport:'Envoyer la demande urgente', sendingReport:'Envoi de votre demande…', reportSuccess:'Demande enregistrée. Référence : {number}.', reportFailure:'Impossible d’envoyer la demande pour le moment. Veuillez réessayer ou contacter la réception.'
    },
    ar: {
      brandSub:'الخدمة التقنية', navPlatform:'المنصة', navModules:'الوحدات', footerWorkflow:'مراحل العمل', footerNav:'روابط أسفل الصفحة', officialSite:'الموقع الرسمي', navSecurity:'الوصول', navLogin:'تسجيل الدخول', kicker:'الصيانة الفندقية',
      heroTitle:'الصيانة الفندقية، <em>من البلاغ حتى الحل.</em>', heroLead:'منصة واحدة لتنظيم التدخلات، متابعة المعدات، وتنسيق عمل الفرق التقنية.', ctaStart:'دخول الموظفين', ctaExploreSafe:'اكتشف المنصة', installApp:'تثبيت التطبيق',
      heroFoot:'منصة واحدة · للفرق الفندقية', heroImageAlt:'تقني صيانة يتدخل في غرفة فندقية', visualTitle:'عمل يومي أكثر تنظيماً', visualText:'للفرق التقنية والمؤسسات الفندقية',
      marqueeItems:'<span>الصيانة الفندقية</span><i>◆</i><span>تدخلات عاجلة P1–P3</span><i>◆</i><span>المعدات ورموز QR</span><i>◆</i><span>الماء · الكهرباء · الغاز</span><i>◆</i><span>الصيانة الوقائية</span><i>◆</i><span>البستنة والمسبح</span><i>◆</i><span>المخزون والمشتريات</span><i>◆</i><span>التقارير ومؤشرات الأداء</span><i>◆</i><span>راحة النزلاء 24/7</span><i>◆</i>',
      solutionEyebrow:'رؤية واضحة', solutionTitle:'كل تدخل يبدأ بمعلومة واضحة.', solutionLead:'من البلاغ إلى التكفل، يجد الفريق مساحة مشتركة لتنظيم العمل ومتابعة الطلبات.',
      workflowEyebrow:'من البلاغ إلى الحل', workflowTitle:'مسار واحد، أربع مراحل.', workflowLead:'طريقة بسيطة لتنسيق كل تدخل.',
      step1:'البلاغ', step1Text:'وصف العطل وتحديد مكانه.', step2:'التعيين', step2Text:'يسند المسؤول المهمة إلى تقني.', step3:'التدخل', step3Text:'يؤكد التقني الاستلام ويتابع مهمته.', step4:'التوثيق', step4Text:'تبقى معلومات التدخل متاحة للمتابعة.',
      modulesEyebrow:'المساحة التقنية', modulesTitle:'أدوات فرقكم مجتمعة في مكان واحد.', modulesLead:'مساحة لمتابعة أهم أعمال الصيانة داخل مؤسستكم.', module1:'التدخلات', module1Text:'الطلبات، التعيينات ومتابعة المهام.', module2:'الصيانة الوقائية', module2Text:'برمجة فحوصات المعدات ومتابعتها.', module3:'المعدات / QR', module3Text:'التعريف بالمعدات وبطاقاتها.', module4:'المخزون والمشتريات', module4Text:'القطع، الحركات وطلبات الشراء.', module6:'الجولات / القراءات', module6Text:'الفحوصات الميدانية ومتابعة القراءات.', module8:'التقارير', module8Text:'معلومات مفيدة لمتابعة العمليات.',
      accessEyebrow:'مصممة للعمل الميداني', securityTitle:'مساحتكم التقنية في متناول اليد.', securityLead:'ادخلوا إلى المنصة من الهاتف أو الحاسوب. يتطلب الاطلاع على البيانات وإرسال الطلبات اتصالاً بالخادم.', securitySubTitle:'وصول حسب الأدوار', auditTitle:'متابعة التدخلات', ctaEyebrow:'MIA HOTELS · الخدمة التقنية', ctaTitle:'مستعدون لتنظيم التدخلات بشكل أفضل؟', footerText:'منصة متابعة الصيانة الفندقية.', employeeAccount:'حساب موظف',
      roomUrgentCta:'الإبلاغ عن عطل عاجل بالغرفة', roomUrgentEyebrow:'مساعدة الغرف', roomUrgentTitle:'الإبلاغ عن عطل', roomUrgentLead:'سيتم إرسال طلبكم إلى الفريق التقني.', hotel:'الفندق', propertyScope:'هذه المساعدة مخصصة لنزلاء ميا مازاغان.', closeReport:'إغلاق', roomNumber:'رقم الغرفة', incidentType:'نوع العطل', chooseIncident:'اختاروا نوع العطل', incidentTv:'التلفاز', incidentWifi:'الواي فاي', incidentWater:'الماء / السباكة', incidentToilet:'المرحاض', incidentDoor:'الباب', incidentAc:'التكييف', incidentElectricity:'الكهرباء / الإنارة', incidentSafe:'الخزنة', incidentSafety:'الحريق / السلامة', incidentOther:'أخرى', incidentDetails:'صفوا المشكلة', incidentDetailsPlaceholder:'مثال: الماء يتسرب تحت المغسلة منذ عدة دقائق.', guestPhone:'رقم الهاتف', guestPhonePlaceholder:'مثال: +212 6 00 00 00 00', guestPhoto:'صورة العطل (اختياري)', cancelReport:'إلغاء', sendUrgentReport:'إرسال الطلب العاجل', sendingReport:'يتم إرسال طلبكم…', reportSuccess:'تم تسجيل الطلب. المرجع: {number}.', reportFailure:'تعذر إرسال الطلب حالياً. يرجى المحاولة مرة أخرى أو الاتصال بالاستقبال.'
    }
  };

  let currentLang = 'fr';
  const text = key => translations[currentLang][key] || key;
  function setMenuLabel(open) {
    const button = document.getElementById('mobileMenu');
    if (!button) return;
    button.setAttribute('aria-expanded', String(open));
    button.setAttribute('aria-label', currentLang === 'ar' ? (open ? 'إغلاق القائمة' : 'فتح القائمة') : (open ? 'Fermer le menu' : 'Ouvrir le menu'));
    button.textContent = open ? '×' : '☰';
  }
  let heroTypingTimer = 0;
  function typeHeroTitle(html) {
    const el = document.querySelector('[data-i18n="heroTitle"]');
    if (!el || !html) return;
    clearTimeout(heroTypingTimer);
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.innerHTML = html;
      return;
    }
    const parts = html.split(/<em>(.*?)<\/em>/i);
    const plainPrefix = parts[0] || '';
    const emText = parts[1] || '';
    const total = plainPrefix.length + emText.length;
    let index = 0;
    const step = () => {
      index += 1;
      const pre = plainPrefix.slice(0, index);
      const emCount = Math.max(0, index - plainPrefix.length);
      const em = emCount > 0 ? `<em>${emText.slice(0, emCount)}</em>` : '';
      const cursor = index < total ? '<span class="mia-typing-cursor" aria-hidden="true">|</span>' : '';
      el.innerHTML = pre + em + cursor;
      if (index < total) {
        heroTypingTimer = setTimeout(step, 38);
      }
    };
    el.innerHTML = '<span class="mia-typing-cursor" aria-hidden="true">|</span>';
    heroTypingTimer = setTimeout(step, 180);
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
    document.querySelectorAll('[data-i18n]').forEach(el => {
      if (el.dataset.i18n === 'heroTitle') return;
      const value = translations[lang][el.dataset.i18n];
      if (value) el.innerHTML = value;
    });
    typeHeroTitle(translations[lang].heroTitle);
    document.querySelectorAll('[data-i18n-placeholder]').forEach(el => { const value = translations[lang][el.dataset.i18nPlaceholder]; if (value) el.placeholder = value; });
    document.querySelectorAll('[data-i18n-aria-label]').forEach(el => { const value = translations[lang][el.dataset.i18nAriaLabel]; if (value) el.setAttribute('aria-label', value); });
    document.querySelectorAll('[data-i18n-alt]').forEach(el => { const value = translations[lang][el.dataset.i18nAlt]; if (value) el.setAttribute('alt', value); });
    setMenuLabel(document.getElementById('mainNav')?.classList.contains('open') || false);
    localStorage.setItem('mia-public-lang', lang);
  };

  document.querySelectorAll('[data-lang]').forEach(button => button.addEventListener('click', () => setLang(button.dataset.lang)));
  setLang(localStorage.getItem('mia-public-lang') === 'ar' ? 'ar' : 'fr');

  const menu = document.getElementById('mainNav');
  const menuButton = document.getElementById('mobileMenu');
  if (menu && menuButton) {
    menuButton.addEventListener('click', () => {
      const open = menu.classList.toggle('open');
      setMenuLabel(open);
    });
    menu.querySelectorAll('a').forEach(link => link.addEventListener('click', () => {
      menu.classList.remove('open'); setMenuLabel(false);
    }));
  }

  window.addEventListener('resize', () => {
    if (window.innerWidth > 900 && menu && menuButton) {
      menu.classList.remove('open');
      setMenuLabel(false);
    }
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu && menuButton && menu.classList.contains('open')) {
      menu.classList.remove('open');
      setMenuLabel(false);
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

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
})();
