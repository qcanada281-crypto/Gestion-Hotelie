(() => {
  'use strict';
  const mobile = matchMedia('(max-width: 1059px)');
  const root = document.documentElement;
  const body = document.body;
  const slug = location.pathname.split('/').pop() || 'index.html';
  const page = slug === 'index.html' ? 'dashboard.html' : slug;
  const read = key => localStorage.getItem(key);
  const isArabic = () => root.lang === 'ar' || root.dir === 'rtl';
  const label = (fr, ar) => isArabic() ? ar : fr;

  const icons = {
    home: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    orders: 'M8 5H5v16h14V5h-3M9 3h6v4H9zM9 12h6M9 16h4',
    calendar: 'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18m-13 5h2m4 0h2',
    chat: 'M21 4H3v14h4v4l5-4h9zM7 9h10m-10 4h6',
    tool: 'M14 5a5 5 0 0 0-2 6L3 19l2 2 9-8a5 5 0 0 0 7-6l-4 3-3-3 3-4z',
    layers: 'M2 8l10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5',
    box: 'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M8 5l9 5',
    bolt: 'M14 2 4 14h7l-1 8 10-12h-7z',
    drop: 'M12 2Q5 11 5 14a7 7 0 0 0 14 0Q19 11 12 2Z',
    leaf: 'M3 21 16 8M6 18C0 5 14 6 21 3c0 12-3 19-15 15Z',
    people: 'M13 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 21v-1a7 5 0 0 1 14 0v1M17 5a3 3 0 0 1 0 6m1 4q4 1 4 6',
    chart: 'M4 3v17h17M9 15v-4m5 4V5m5 10V8',
    shield: 'M12 2 3 6v6q1 7 9 10 8-3 9-10V6zM8 12l3 3 5-6',
    settings: 'M4 7h6m4 0h6M4 17h9m4 0h3M10 4h4v6h-4zM13 14h4v6h-4z',
    logout: 'M11 4H4v16h7M10 12h11l-4-4m4 4-4 4',
    menu: 'M3 6h18M3 12h18M3 18h18',
    close: 'M6 6l12 12M6 18 18 6',
    alert: 'M12 3 2 21h20zM12 9v5m0 3v.1',
    clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
  };
  const groups = [
    ['Opérations','العمليات',[
    ['orders','Ordres de travail','أوامر العمل','dashboard.html#work-orders'],
    ['alert','Incidents clients','بلاغات النزلاء','home.html#guests'],
    ['calendar','Planning préventif','الصيانة الوقائية','planning.html'],
    ['shield','Rondes & conformité','الجولات والمطابقة','compliance.html']]],
    ['Maintenance','الصيانة',[
    ['layers','Lots techniques','الأقسام التقنية','lots.html'],
    ['tool','Équipements','المعدات','equipment.html'],
    ['leaf','Jardin & piscine','الحديقة والمسبح','garden-pool.html']]],
    ['Ressources','الموارد',[
    ['box','Stock & achats','المخزون والمشتريات','inventory.html'],
    ['bolt','Compteurs électriques','عدادات الكهرباء','electricity-meters.html'],
    ['drop','Eau · Électricité · Gaz','الماء والكهرباء والغاز','utilities.html']]],
    ['Personnel','الموظفون',[
    ['people','Employés','الموظفون','employees.html'],
    ['orders','Demandes de comptes','طلبات الحسابات','employee-requests.html'],
    ['clock','Équipes & gardes','الفرق والمناوبات','staff-shifts.html'],
    ['chat','Messages','الرسائل','messages.html']]],
    ['Supervision','الإشراف',[
    ['chart','Rapports & KPI','التقارير والمؤشرات','reports.html'],
    ['clock','Traçabilité','سجل تتبع التدخلات','traceability.html'],
    ['shield','Audit & activité','سجل النشاط','admin-activity.html']]]
 ];
  const icon = key => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[key]}"/></svg>`;
  const link = ([key,fr,ar,href]) => {
    const active = href.split('#')[0] === page;
    return `<a href="${href}" ${active ? 'aria-current="page"' : ''} data-fr="${fr}" data-arabic="${ar}">${icon(key)}<span>${label(fr,ar)}</span></a>`;
  };

  function mount({user,csrf}) {
    if (user?.role !== 'super_admin' || body.classList.contains('mia-admin')) return;
    body.insertAdjacentHTML('afterbegin', `
      <div id="miaMobile">
        <button type="button" aria-controls="miaRail" aria-expanded="false" aria-label="Menu / القائمة">${icon('menu')}</button>
        <strong></strong>
        <a href="home.html" aria-label="MIA Hotels"><b class="mia-mark">MIA</b></a>
      </div>
      <div id="miaShade" hidden></div>
      <div id="miaRail" role="navigation" aria-label="Menu / القائمة">
        <div class="mia-brand">
          <a href="home.html"><b class="mia-mark" aria-hidden="true">MIA</b><span>MIA HOTELS<small></small></span></a>
          <button type="button" aria-label="Menu / القائمة">${icon('menu')}</button>
        </div>
        <div class="mia-sections">
          ${link(['home','Vue générale','نظرة عامة','home.html'])}
          ${groups.map(([fr,ar,links],index) => `<details data-key="miaGroup${index}">
            <summary data-fr="${fr}" data-arabic="${ar}">${label(fr,ar)}</summary>
            ${links.map(link).join('')}
          </details>`).join('')}
        </div>
        <div class="mia-account">
          ${link(['settings','Paramètres','الإعدادات','settings.html'])}
          <div>
            <a href="employee-profile.html" ${page === 'employee-profile.html' ? 'aria-current="page"' : ''}>${icon('people')}<span></span></a>
            <button type="button">${icon('logout')}</button>
          </div>
          <div role="alert" hidden></div>
        </div>
      </div>`);
    const rail = document.getElementById('miaRail');
    const shade = document.getElementById('miaShade');
    const open = document.querySelector('#miaMobile button');
    const toggle = rail.querySelector('.mia-brand button');
    const profile = rail.querySelector('.mia-account div a');
    const logout = rail.querySelector('.mia-account button');
    const sections = rail.querySelectorAll('details');
    const active = rail.querySelector('[aria-current]');
    const compact = () => !mobile.matches && read('miaCompact') === '1';

    function translate() {
      rail.querySelector('.mia-brand small').textContent = label('Service technique','القسم التقني');
      rail.querySelectorAll('[data-arabic]').forEach(el => {
        const name = label(el.dataset.fr, el.dataset.arabic);
        (el.querySelector('span') || el).textContent = name;
        if (el.matches('a')) el.title = el.ariaLabel = name;
      });
      profile.querySelector('span').textContent = profile.title = profile.ariaLabel = user.name || label('Mon profil','ملفي');
      logout.title = logout.ariaLabel = label('Déconnexion','تسجيل الخروج');
      document.querySelector('#miaMobile strong').textContent = active?.title || 'MIA HOTELS';
    }
    function layout() {
      const reduced = compact();
      body.classList.toggle('mia-compact', reduced);
      toggle.innerHTML = icon(mobile.matches ? 'close' : 'menu');
      toggle.setAttribute('aria-expanded', String(!reduced));
      for (const group of sections) {
        group.open = reduced || group.contains(active) || read(group.dataset.key) !== '0';
      }
      if (active) {
        const list = rail.querySelector('.mia-sections');
        if (list.contains(active) && active.offsetTop + active.offsetHeight > list.clientHeight)
          list.scrollTop = active.offsetTop - list.clientHeight / 2;
      }
    }
    function drawer(show) {
      body.classList.toggle('mia-drawer',show);
      shade.hidden = !show;
      open.setAttribute('aria-expanded', String(show));
      if (show) toggle.focus({preventScroll:true});
      else if (mobile.matches) open.focus({preventScroll:true});
    }
    open.onclick = () => drawer(true);
    shade.onclick = () => drawer(false);
    toggle.onclick = () => {
      if (mobile.matches) return drawer(false);
      localStorage.setItem('miaCompact', compact() ? '0' : '1');
      layout();
    };
    rail.addEventListener('click', event => {
      if (mobile.matches && event.target.closest('a')) drawer(false);
    });
    document.addEventListener('keydown', event => {
      if (shade.hidden) return;
      if (event.key === 'Escape') drawer(false);
      if (event.key === 'Tab') {
        const first = rail.querySelector('a');
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault(); logout.focus();
        } else if (!event.shiftKey && document.activeElement === logout) {
          event.preventDefault(); first.focus();
        }
      }
    });
    logout.onclick = async () => {
      const error = rail.querySelector('[role=alert]');
      error.hidden = true;
      logout.disabled = true;
      try {
        const response = await fetch('api/mia_auth.php?action=logout', {method:'POST', headers:{'X-CSRF-Token':csrf}});
        if (!response.ok) throw Error();
        location.replace('login.html');
      } catch {
        logout.disabled = false;
        error.textContent = label('Déconnexion impossible. Réessayez.','تعذر تسجيل الخروج. حاول مرة أخرى.');
        error.hidden = false;
      }
    };
    for (const group of sections) {
      group.querySelector('summary').addEventListener('click', () => {
        if (!compact()) localStorage.setItem(group.dataset.key,group.open?'0':'1');
      });
    }
    body.classList.add('mia-admin');
    translate();
    layout();
    mobile.addEventListener('change', () => { if (!shade.hidden) drawer(false); layout(); });
    new MutationObserver(translate).observe(root,{attributes:true,attributeFilter:['lang','dir']});
  }

  // Keep the page's original navigation if the session cannot be confirmed.
  fetch('api/mia_auth.php?action=session',{cache:'no-store'})
    .then(response => response.ok ? response.json() : null)
    .then(session => { if (session) mount(session); })
    .catch(() => console.warn('Navigation administrateur indisponible.'));
})();
