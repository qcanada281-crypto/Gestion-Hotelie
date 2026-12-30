(() => {
  const back = document.createElement('a');
  back.href = 'home.html';
  back.className = 'ops-back';
  back.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7"/></svg><span lang="fr">Vue générale</span><span lang="ar">نظرة عامة</span>';
  document.querySelector('.ops-page > header').prepend(back);
  const pages = [
    ['home', 'Vue générale', 'نظرة عامة'],
    ['equipment', 'Équipements', 'المعدات'],
    ['planning', 'Planning', 'التخطيط'],
    ['utilities', 'Compteurs', 'العدادات'],
    ['garden-pool', 'Jardin & Piscine', 'الحديقة والمسبح'],
    ['inventory', 'Stock & Achats', 'المخزون والمشتريات'],
    ['compliance', 'Rondes & Conformité', 'الجولات والمطابقة'],
    ['reports', 'Rapports & KPI', 'التقارير والمؤشرات']
  ];
  const nav = document.getElementById('opsNav');
  for (const [slug, fr, ar] of (nav.childElementCount ? [] : pages)) {
    const link = document.createElement('a');
    link.href = slug + '.html';
    if (link.pathname === location.pathname) {
      link.className = 'active';
      link.setAttribute('aria-current', 'page');
    }
    link.innerHTML = `<span lang="fr">${fr}</span><span lang="ar">${ar}</span>`;
    nav.append(link);
  }

  const menu = document.getElementById('opsMenu');
  const expanded = () => menu.getAttribute('aria-expanded') === 'true';
  const open = value => menu.setAttribute('aria-expanded', String(value));
  menu.onclick = () => open(!expanded());
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && expanded()) {
      open(false);
      menu.focus();
    }
  });
  for (const type of ['click', 'focusin']) {
    document.addEventListener(type, event => {
      if (!event.target.closest('#opsMenu, #opsNav')) open(false);
    });
  }

  const icons = {
    water: 'M12 2C10 6 5 10 5 15a7 7 0 0 0 14 0c0-5-5-9-7-13ZM9 15q0 2 2 3',
    electricity: 'M14 2 3 14h8l-1 8 11-12h-8Z',
    gas: 'M11 2q8 6 8 13a7 7 0 0 1-14 0q0-4 2-6l2 4q4-4 2-11Z',
    garden_product: 'M3 21 14 10M7 17C1 6 15 6 21 3c0 9-3 20-14 14Z',
    pool_product: 'M2 14q3-3 6 0t6 0 7 0M2 19q3-3 6 0t6 0 7 0M6 12V6a2 2 0 0 1 4 0M14 13V6a2 2 0 0 1 4 0M6 9h8',
    items: 'M3 7 12 2l9 5v10l-9 5-9-5ZM3 7l9 5 9-5M12 12v10M7 5l10 5',
    movements: 'M3 7h18l-4-4M21 17H3l4 4',
    loans: 'M15 3a6 6 0 0 0-7 7l-6 7 4 4 7-7a6 6 0 0 0 7-7l-4 4-4-4Z',
    counts: 'M4 5h16v16H4ZM8 3v4M16 3v4M4 10h16M9 15l2 2 4-4',
    purchases: 'M2 3h3l3 13h11l2-9H6M10 20h1M17 20h1',
    readings: 'M4 18a10 10 0 1 1 16 0ZM12 15l4-6',
    rounds: 'M20 9a8 8 0 1 0-1 9M20 4v5h-5M12 7v5l3 2',
    contracts: 'M5 2h10l4 4v16H5ZM9 10h6M9 14h6M9 18h3',
    permits: 'M12 2 3 6q0 12 9 16 9-4 9-16ZM8 12l3 3 5-6'
  };
  const tabs = document.querySelectorAll('button[data-tab]');
  for (const tab of tabs) {
    tab.insertAdjacentHTML('afterbegin', `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" fill="none"><path d="${icons[tab.dataset.tab]}"/></svg>`);
    tab.setAttribute('aria-pressed', String(tab.classList.contains('active')));
    tab.addEventListener('click', () => {
      for (const other of tabs) other.setAttribute('aria-pressed', String(other === tab));
    });
  }
})();
