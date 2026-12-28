(() => {
  'use strict';
  if (localStorage.getItem('miaWelcomeDismissed') === '1') return;

  let lang = localStorage.getItem('miaLanguage') || 'fr';

  const COPY = {
    fr: {
      badge: 'PLATEFORME GMAO HÔTELIÈRE',
      heroTitle: 'MIA HOTELS — Gestion Technique & Opérationnelle Centralisée',
      heroDesc: 'Plateforme tout-en-un dédiée aux hôtels : gérez les pannes en temps réel, planifiez la maintenance préventive, suivez les compteurs (eau, électricité, gaz) et contrôlez votre stock depuis votre téléphone ou ordinateur.',
      highlight: 'Ex : Un client signale une fuite → ordre P1 créé avec SLA, assigné au technicien, suivi jusqu’à la clôture et rapport PDF.',
      chips: ['✦ Multi-Établissements', '● Relevés Eau / Élec / Gaz', '✓ Rapports PDF & Excel'],
      sectionTitle: 'Des Parcours Adaptés à Chaque Rôle',
      p1Title: 'Direction Générale',
      p1Sub: 'Pilotage & KPIs',
      p1Desc: 'Vue consolidée multi-hôtels, respect des délais SLA, suivi des coûts énergétiques et exports journaliers, hebdomadaires et mensuels.',
      p2Title: 'Équipe Technique',
      p2Sub: 'Terrain & Mobile',
      p2Desc: 'Saisie simplifiée sur téléphone : ordres de travail, QR équipements, relevés quotidiens des compteurs et produits jardin/piscine avec photo.',
      p3Title: 'Réception & Clients',
      p3Sub: 'Réactivité Immédiate',
      p3Desc: 'Déclaration rapide d’incidents en chambre avec photo, validation d’accès réception et suivi transparent jusqu’à la résolution.',
      dontShow: 'Ne plus afficher au démarrage',
      cta: 'Accéder à la Plateforme →'
    },
    ar: {
      badge: 'منصة إدارة الصيانة الفندقية',
      heroTitle: 'ميا هوتيلز — الإدارة التقنية والتشغيلية الموحدة',
      heroDesc: 'منصة متكاملة مخصصة للفنادق: تدبير الأعطال في الوقت الفعلي، برمجة الصيانة الوقائية، تتبع استهلاك الماء والكهرباء والغاز، ومراقبة المخزون ومواد البستنة والمسبح مباشرة من الهاتف أو الحاسوب.',
      highlight: 'مثال: يبلّغ النزيل عن تسرب ماء ← يُنشأ أمر عمل عاجل P1 بمؤقت SLA ويُعيّن للفني حتى الإغلاق مع تقرير PDF.',
      chips: ['✦ متعدد الفنادق', '● قراءات الماء والكهرباء والغاز', '✓ تقارير PDF و Excel'],
      sectionTitle: 'مسارات مصممة لكل دور داخل الفندق',
      p1Title: 'الإدارة العامة',
      p1Sub: 'القيادة ومؤشرات الأداء',
      p1Desc: 'رؤية شاملة لجميع الفنادق، مراقبة الالتزام بالآجال SLA، تتبع التكاليف الطاقية وتصدير التقارير اليومية والأسبوعية والشهرية.',
      p2Title: 'الفريق التقني',
      p2Sub: 'الميدان والهاتف',
      p2Desc: 'واجهة مبسطة للهاتف: تنفيذ أوامر العمل، مسح رموز QR للمعدات، إدخال قراءات العدادات واستهلاك البستنة والمسبح مع صورة.',
      p3Title: 'الاستقبال والنزلاء',
      p3Sub: 'استجابة فورية',
      p3Desc: 'إبلاغ سريع عن الأعطال داخل الغرف مع إرفاق صورة، وموافقة الاستقبال ومتابعة التدخل حتى الحل النهائي.',
      dontShow: 'لا تظهر مجدداً عند البدء',
      cta: 'الدخول إلى المنصة ←'
    }
  };

  const overlay = document.createElement('div');
  overlay.className = 'mia-welcome-backdrop';
  overlay.id = 'miaWelcomeModal';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');

  function render() {
    const c = COPY[lang] || COPY.fr;
    overlay.dir = lang === 'ar' ? 'rtl' : 'ltr';
    overlay.innerHTML = `
      <div class="mia-welcome-card">
        <div class="mia-welcome-top">
          <div class="mia-welcome-langs">
            <button type="button" data-wlang="fr" class="${lang === 'fr' ? 'active' : ''}">FR Français</button>
            <button type="button" data-wlang="ar" class="${lang === 'ar' ? 'active' : ''}">MA العربية</button>
          </div>
          <button type="button" class="mia-welcome-close" aria-label="Fermer">×</button>
        </div>
        <div class="mia-welcome-body">
          <section class="mia-welcome-hero">
            <div class="mia-welcome-hero-head">
              <div class="mia-welcome-icon">MIA</div>
              <div>
                <span class="mia-welcome-badge">${c.badge}</span>
                <h2>${c.heroTitle}</h2>
              </div>
            </div>
            <p>${c.heroDesc}</p>
            <div class="mia-welcome-highlight">${c.highlight}</div>
            <div class="mia-welcome-chips">${c.chips.map(x => `<span>${x}</span>`).join('')}</div>
          </section>

          <p class="mia-welcome-section-title">${c.sectionTitle}</p>
          <div class="mia-welcome-grid">
            <article class="mia-welcome-profile">
              <div class="mia-welcome-profile-head">
                <div class="mia-welcome-avatar">📊</div>
                <div><h3>${c.p1Title}</h3><small>${c.p1Sub}</small></div>
              </div>
              <p>${c.p1Desc}</p>
            </article>
            <article class="mia-welcome-profile">
              <div class="mia-welcome-profile-head">
                <div class="mia-welcome-avatar">🛠️</div>
                <div><h3>${c.p2Title}</h3><small>${c.p2Sub}</small></div>
              </div>
              <p>${c.p2Desc}</p>
            </article>
            <article class="mia-welcome-profile">
              <div class="mia-welcome-profile-head">
                <div class="mia-welcome-avatar">🏨</div>
                <div><h3>${c.p3Title}</h3><small>${c.p3Sub}</small></div>
              </div>
              <p>${c.p3Desc}</p>
            </article>
          </div>
        </div>
        <div class="mia-welcome-foot">
          <label class="mia-welcome-check">
            <input type="checkbox" id="miaWelcomeDontShow">
            <span>${c.dontShow}</span>
          </label>
          <button type="button" class="mia-welcome-cta" id="miaWelcomeEnter">${c.cta}</button>
        </div>
      </div>
    `;
  }

  function close() {
    const chk = overlay.querySelector('#miaWelcomeDontShow');
    if (chk && chk.checked) {
      localStorage.setItem('miaWelcomeDismissed', '1');
    }
    overlay.hidden = true;
    overlay.remove();
  }

  overlay.addEventListener('click', e => {
    const langBtn = e.target.closest('[data-wlang]');
    if (langBtn) {
      lang = langBtn.dataset.wlang;
      localStorage.setItem('miaLanguage', lang);
      const pageLangBtn = document.querySelector(`.lang-toggle button[data-lang="${lang}"]`);
      if (pageLangBtn) pageLangBtn.click();
      render();
      return;
    }
    if (e.target === overlay || e.target.closest('.mia-welcome-close') || e.target.closest('#miaWelcomeEnter')) {
      close();
    }
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && document.body.contains(overlay)) close();
  });

  render();
  document.body.appendChild(overlay);
})();
