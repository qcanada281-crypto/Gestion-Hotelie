(() => {
  let scope = 'current', lastKpiData = null, lastPeriodData = null;
  let lang = localStorage.getItem('miaLanguage') || 'fr';
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const I18N = {
    brandSub: ['Service Technique', 'الخدمة الفنية'],
    navOverview: ['Vue générale', 'نظرة عامة'],
    navEquipment: ['Équipements', 'المعدات'],
    navPlanning: ['Planning', 'التخطيط'],
    navInventory: ['Stock & Achats', 'المخزون والمشتريات'],
    navUtilities: ['Relevés quotidiens', 'القراءات اليومية'],
    navReports: ['Rapports & KPI', 'التقارير ومؤشرات الأداء'],
    kicker: ['DIRECTION & PERFORMANCE', 'الإدارة والأداء'],
    pageTitle: ['Indicateurs KPI & Exports', 'مؤشرات الأداء والتقارير'],
    pageSub: ['Synthèse technique, SLA, préventif, stock et conformité.', 'ملخص تقني شامل: الآجال، الصيانة الوقائية، المخزون والامتثال.'],
    btnAllHotels: ['Tous les hôtels', 'جميع الفنادق'],
    btnActiveHotel: ['Établissement actif', 'المؤسسة الحالية'],
    btnCsv: ['Export Excel (CSV)', 'تصدير Excel (CSV)'],
    btnJson: ['Export JSON', 'تصدير JSON'],
    btnPdf: ['Imprimer / PDF', 'طباعة / PDF'],
    lblPeriod: ['Période', 'الفترة'],
    optDaily: ['Rapport Journalier', 'التقرير اليومي'],
    optWeekly: ['Rapport Hebdomadaire', 'التقرير الأسبوعي'],
    optMonthly: ['Rapport Mensuel', 'التقرير الشهري'],
    lblRefDate: ['Date de référence', 'التاريخ المرجعي'],
    btnShowReport: ['Afficher le rapport', 'عرض التقرير'],
    btnExportPeriod: ['Exporter période (Excel CSV)', 'تصدير الفترة (Excel CSV)'],
    kpiOrders: ['Ordres de travail', 'أوامر العمل'],
    kpiSla: ['Conformité SLA', 'الالتزام بالآجال (SLA)'],
    kpiPreventive: ['Maintenance préventive', 'الصيانة الوقائية'],
    kpiStock: ['Valeur du stock', 'قيمة المخزون'],
    kpiAlerts: ['Alertes mesures terrain', 'تنبيهات القراءات الميدانية'],
    reportRange: ['Rapport du', 'تقرير من'],
    to: ['au', 'إلى'],
    reportDesc: ['Synthèse complète par domaine pour la direction.', 'ملخص شامل حسب كل مجال لفائدة الإدارة.'],
    sec1: ['1. Tâches réalisées', '1. المهام المنجزة'],
    sec2: ['2. Pièces de rechange consommées', '2. قطع الغيار المستهلكة'],
    sec3: ['3. Eau potable, Électricité & Gaz', '3. الماء الصالح للشرب، الكهرباء والغاز'],
    sec4: ['4. Produits de jardin consommés', '4. مواد البستنة المستهلكة'],
    sec5: ['5. Produits de piscine consommés', '5. مواد المسبح المستهلكة'],
    colRef: ['Référence', 'المرجع'],
    colInterv: ['Intervention', 'التدخل'],
    colLoc: ['Localisation', 'الموقع'],
    colTech: ['Technicien', 'الفني'],
    colDateTime: ['Date & Heure', 'التاريخ والتوقيت'],
    colStatus: ['Statut', 'الحالة'],
    colSku: ['SKU', 'الرمز'],
    colItem: ['Article', 'المادة'],
    colQtyCons: ['Quantité consommée', 'الكمية المستهلكة'],
    colCost: ['Coût', 'التكلفة'],
    colStockRem: ['Stock restant', 'المخزون المتبقي'],
    colResource: ['Ressource', 'المورد'],
    colConsPeriod: ['Consommation période', 'استهلاك الفترة'],
    colPrevPeriod: ['Période précédente', 'الفترة السابقة'],
    colVar: ['Variation %', 'التغيير %'],
    colProduct: ['Produit', 'المنتج'],
    colQtyUsed: ['Quantité utilisée', 'الكمية المستعملة'],
    water: ['💧 Eau potable', '💧 الماء الصالح للشرب'],
    electricity: ['⚡ Électricité', '⚡ الكهرباء'],
    gas: ['🔥 Gaz', '🔥 الغاز'],
    preventiveLabel: ['Préventif', 'وقائية'],
    doneLabel: ['Terminée', 'منجزة'],
    noTasks: ['Aucune tâche réalisée sur cette période.', 'لا توجد مهام منجزة في هذه الفترة.'],
    noParts: ['Aucune pièce consommée.', 'لم يتم استهلاك أي قطع غيار.'],
    noGarden: ['Aucune consommation de produits de jardin.', 'لا يوجد استهلاك لمواد البستنة.'],
    noPool: ['Aucune consommation de produits de piscine.', 'لا يوجد استهلاك لمواد المسبح.']
  };
  const t = k => (I18N[k] || [k, k])[lang === 'ar' ? 1 : 0];

  function applyLang() {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    $('#langButton').textContent = lang === 'ar' ? 'AR / FR' : 'FR / AR';
    $$('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
    if (lastKpiData) renderKpis(lastKpiData);
    if (lastPeriodData) renderPeriodic(lastPeriodData);
  }

  function renderKpis(data) {
    const k = data.kpis;
    $('#toggleScopeBtn').hidden = !data.can_all_hotels;
    $('#toggleScopeBtn').textContent = scope === 'all' ? t('btnActiveHotel') : t('btnAllHotels');
    $('#reportSubtitle').textContent = `${lang === 'ar' ? 'النطاق' : 'Périmètre'} : ${scope === 'all' ? (lang === 'ar' ? 'جميع الفنادق' : 'Consolidé multi-hôtels') : '#' + data.scope} · ${new Date().toLocaleString()}`;

    const cards = [
      [t('kpiOrders'), `${k.total_orders}`, `${k.open_orders} ${lang === 'ar' ? 'مفتوحة' : 'ouverts'} · ${k.open_p1} P1`],
      [t('kpiSla'), `${k.sla_compliance_pct}%`, `${lang === 'ar' ? 'متوسط الاستجابة' : 'Réponse moy.'} ${k.avg_response_min} min · ${lang === 'ar' ? 'الحل' : 'Résol.'} ${k.avg_resolution_min} min`],
      [t('kpiPreventive'), k.preventive?.completion_rate !== null ? `${k.preventive.completion_rate}%` : (lang === 'ar' ? 'متعدد الفنادق' : 'Multi-hôtels'), k.preventive?.total !== null ? `${k.preventive.completed}/${k.preventive.total} · ${k.preventive.postponed} ${lang === 'ar' ? 'مؤجلة' : 'reportées'}` : '—'],
      [t('kpiStock'), `${k.stock_value.toFixed(2)} MAD`, `${k.low_stock_count} ${lang === 'ar' ? 'تحت الحد الأدنى' : 'sous le seuil min'}`],
      [t('kpiAlerts'), `${k.out_of_range_readings}`, lang === 'ar' ? 'قيم خارج النطاق المرجعي' : 'Valeurs hors norme']
    ];

    $('#kpiGrid').innerHTML = cards.map(c => `
      <article class="asset-card">
        <div class="asset-card-top"><b>${esc(c[0])}</b></div>
        <h2>${esc(c[1])}</h2>
        <p>${esc(c[2])}</p>
      </article>`).join('');
  }

  function renderTable(headers, rows, emptyMsg) {
    if (!rows.length) return `<p class="ops-card-sub">${esc(emptyMsg)}</p>`;
    return `<div class="ops-table-wrap"><table class="ops-table"><thead><tr>${headers.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
  }

  function renderPeriodic(d) {
    const u = d.utilities;
    const taskRows = [
      ...d.completed_tasks.work_orders.map(w => `<tr><td><b>${esc(w.number)}</b></td><td>${esc(w.title)}</td><td>${esc(w.location_name || '—')}</td><td>${esc(w.technician_name || '—')}</td><td>${esc(w.done_at || '—')}</td><td><span class="tag">${esc(w.status)}</span></td></tr>`),
      ...d.completed_tasks.preventive.map(p => `<tr><td><b>${esc(t('preventiveLabel'))}</b></td><td>${esc(p.title)}</td><td>—</td><td>${esc(p.technician_name || '—')}</td><td>${esc(p.completed_at || '—')}</td><td><span class="tag">${esc(t('doneLabel'))}</span></td></tr>`)
    ];
    const partRows = d.spare_parts_consumed.map(s => `<tr><td><code>${esc(s.sku)}</code></td><td><b>${esc(s.name)}</b></td><td>${esc(s.qty_consumed)} ${esc(s.unit)}</td><td>${Number(s.total_cost).toFixed(2)} MAD</td><td>${esc(s.remaining_qty)} ${esc(s.unit)}</td></tr>`);
    const utilRows = [
      [t('water'), u.water],
      [t('electricity'), u.electricity],
      [t('gas'), u.gas]
    ].map(([label, item]) => {
      const delta = item.delta_pct !== null ? `${item.delta_pct >= 0 ? '+' : ''}${item.delta_pct}%` : '—';
      return `<tr><td><b>${esc(label)}</b></td><td><strong>${esc(item.consumption)} ${esc(item.unit)}</strong></td><td>${esc(item.previous)} ${esc(item.unit)}</td><td><span class="tag">${esc(delta)}</span></td></tr>`;
    });
    const gardenRows = d.garden_pool_consumed.filter(g => g.category === 'garden_product')
      .map(g => `<tr><td><code>${esc(g.sku)}</code></td><td><b>${esc(g.name)}</b></td><td>${esc(g.qty_consumed)} ${esc(g.unit)}</td><td>${esc(g.remaining_qty)} ${esc(g.unit)}</td></tr>`);
    const poolRows = d.garden_pool_consumed.filter(g => g.category === 'pool_product')
      .map(g => `<tr><td><code>${esc(g.sku)}</code></td><td><b>${esc(g.name)}</b></td><td>${esc(g.qty_consumed)} ${esc(g.unit)}</td><td>${esc(g.remaining_qty)} ${esc(g.unit)}</td></tr>`);

    $('#periodicReportBox').innerHTML = `
      <div class="ops-card">
        <h2>${esc(t('reportRange'))} ${esc(d.bounds.start_date)} ${esc(t('to'))} ${esc(d.bounds.end_date)}</h2>
        <p class="ops-card-sub">${esc(t('reportDesc'))}</p>
      </div>
      <div class="ops-card">
        <h2>${esc(t('sec1'))} (${d.completed_tasks.total_count})</h2>
        ${renderTable([t('colRef'), t('colInterv'), t('colLoc'), t('colTech'), t('colDateTime'), t('colStatus')], taskRows, t('noTasks'))}
      </div>
      <div class="ops-card">
        <h2>${esc(t('sec2'))}</h2>
        ${renderTable([t('colSku'), t('colItem'), t('colQtyCons'), t('colCost'), t('colStockRem')], partRows, t('noParts'))}
      </div>
      <div class="ops-card">
        <h2>${esc(t('sec3'))}</h2>
        ${renderTable([t('colResource'), t('colConsPeriod'), t('colPrevPeriod'), t('colVar')], utilRows, '—')}
      </div>
      <div class="ops-card">
        <h2>${esc(t('sec4'))}</h2>
        ${renderTable([t('colSku'), t('colProduct'), t('colQtyUsed'), t('colStockRem')], gardenRows, t('noGarden'))}
      </div>
      <div class="ops-card">
        <h2>${esc(t('sec5'))}</h2>
        ${renderTable([t('colSku'), t('colProduct'), t('colQtyUsed'), t('colStockRem')], poolRows, t('noPool'))}
      </div>
    `;
  }

  async function loadKpis() {
    const r = await fetch(`api/mia_reports.php?action=kpis&scope=${scope}`);
    const j = await r.json();
    if (!r.ok) throw Error(j.error || 'Erreur');
    lastKpiData = j.data;
    renderKpis(lastKpiData);
  }

  async function loadPeriodic() {
    const period = $('#periodSelect').value;
    const date = $('#periodDate').value;
    const r = await fetch(`api/mia_reports.php?action=periodic&period=${period}&date=${date}`);
    const j = await r.json();
    if (!r.ok) throw Error(j.error || 'Erreur');
    lastPeriodData = j.data;
    renderPeriodic(lastPeriodData);
  }

  $('#langButton').onclick = () => {
    lang = lang === 'fr' ? 'ar' : 'fr';
    localStorage.setItem('miaLanguage', lang);
    applyLang();
  };

  $('#periodDate').value = new Date().toISOString().slice(0, 10);
  $('#toggleScopeBtn').onclick = () => { scope = scope === 'all' ? 'current' : 'all'; loadKpis().catch(e => $('#message').textContent = e.message); };
  $('#csvBtn').onclick = () => { location.href = `api/mia_reports.php?action=export_csv&scope=${scope}`; };
  $('#jsonBtn').onclick = () => { location.href = `api/mia_reports.php?action=export_json&scope=${scope}`; };
  $('#pdfBtn').onclick = () => window.print();
  $('#loadPeriodBtn').onclick = () => loadPeriodic().catch(e => $('#message').textContent = e.message);
  $('#exportPeriodCsvBtn').onclick = () => { location.href = `api/mia_reports.php?action=export_periodic_csv&period=${$('#periodSelect').value}&date=${$('#periodDate').value}`; };

  applyLang();
  loadKpis().then(loadPeriodic).catch(e => $('#message').textContent = e.message);
})();
