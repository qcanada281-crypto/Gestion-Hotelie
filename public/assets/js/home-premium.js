(() => {
  'use strict';

  const artwork = document.getElementById('hotelArt').innerHTML;
  const filters = [
    ['open', 'Interventions ouvertes', 'تدخلات مفتوحة', 'orders', 'blue', 'Tous les OT actifs', 'كل الأوامر النشطة'],
    ['urgent', 'P1 critiques', 'حرجة P1', 'alert', 'red', 'Priorité immédiate', 'أولوية فورية'],
    ['high', 'P2 élevées', 'مرتفعة P2', 'bolt', 'amber', 'À traiter en priorité', 'تدخلات ذات أولوية'],
    ['staff', 'Techniciens de garde', 'تقنيو المناوبة', 'people', 'teal', 'Selon le planning', 'حسب الجدول'],
    ['done', 'Résolues ce jour', 'تم حلها اليوم', 'check', 'violet', 'Voir les résolutions', 'عرض الحلول'],
    ['late', 'En retard', 'متأخرة', 'clock', 'orange', 'Échéance dépassée', 'تجاوزت المهلة']
  ];

  function hotel({hotel, t, esc}) {
    const initials = hotel === 'MIA Mazagan' ? 'MZ' :
      hotel.split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();
    return `<strong class="hotel-label"><span>${esc(initials)}</span>
      <span><small>${t('Établissement', 'الفندق')}</small>${esc(hotel)}</span></strong>`;
  }

  function profile({btn, role}) {
    return btn('profile', role, null, 'role-chip');
  }

  function overview({t, esc, btn, i, role, date, create, stamp, locale, counts, shifts, unavailable}) {
    const values = Object.fromEntries(filters.map(([key]) => [
      key, key === 'staff' ? (unavailable('shifts') ? '—' : shifts.length) : counts(key)
    ]));
    const pill = (key, label) => `<button type="button" class="priority-pill ${key}"
      data-cmd="filter:${key}" aria-controls="work"><b>${values[key]}</b> ${label}</button>`;
    const cards = filters.map(([key, fr, ar, icon, color, hintFr, hintAr]) => {
      const team = key === 'staff';
      return `<button type="button" class="metric ${color}" data-cmd="${team ? 'team' : 'filter:'+key}"
        aria-controls="${team ? 'team' : 'work'}">
        <span>${i(icon)}</span><strong>${t(fr, ar)}</strong>
        <b>${values[key]}</b><small>${t(hintFr, hintAr)} ${i('arrow')}</small>
      </button>`;
    }).join('');
    const updated = stamp.toLocaleTimeString(locale, {hour:'2-digit', minute:'2-digit'});
    return `<section class="hotel-banner" aria-labelledby="hotelGreeting">
      <div class="banner-content">
        <p class="banner-date">${esc(date)}</p>
        <p class="banner-label">${t('Centre opérationnel','مركز العمليات')}</p>
        <h1 id="hotelGreeting">${t('Bonjour, ','مرحباً، ')}${esc(role)}</h1>
        <p class="banner-sub">${t('Votre service technique en un coup d’œil.', 'نظرة سريعة على أعمال الصيانة.')}</p>
        <div class="banner-pills">
          ${pill('urgent', t(values.urgent > 1 ? 'critiques' : 'critique','حرجة'))}
          ${pill('high', t(values.high > 1 ? 'élevées' : 'élevée','مرتفعة'))}
          ${pill('open', t(values.open > 1 ? 'ouvertes' : 'ouverte','مفتوحة'))}
        </div>
        <div class="banner-actions">
          ${btn('create', create, 'plus', 'primary')}
          ${btn('filter:open', t('Voir les ordres','عرض الأوامر'), 'arrow')}
        </div>
      </div>
      ${artwork}
    </section>
    <section class="metrics" aria-label="${t('Indicateurs du jour','مؤشرات اليوم')}">${cards}</section>
    <div class="quick-title"><h2>${t('Actions rapides','إجراءات سريعة')}</h2>
      <small>${t('Mis à jour à','آخر تحديث')} ${esc(updated)}</small>
      ${btn('reload', t('Actualiser','تحديث'), 'refresh', 'icon')}
    </div>`;
  }

  window.MiaPremium = {filters, hotel, profile, overview};
})();
