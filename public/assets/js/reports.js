(() => {
  let scope = 'current';
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  async function loadKpis() {
    const r = await fetch(`api/mia_reports.php?action=kpis&scope=${scope}`);
    const j = await r.json();
    if (!r.ok) throw Error(j.error || 'Erreur');
    const k = j.data.kpis;
    $('#toggleScopeBtn').hidden = !j.data.can_all_hotels;
    $('#toggleScopeBtn').textContent = scope === 'all' ? 'Établissement actif' : 'Tous les hôtels';
    $('#reportSubtitle').textContent = `Périmètre : ${scope === 'all' ? 'Consolidé multi-hôtels' : 'Établissement #' + j.data.scope} · Généré le ${new Date().toLocaleString()}`;

    const cards = [
      ['Ordres de travail', `${k.total_orders}`, `${k.open_orders} ouverts · ${k.open_p1} P1 critiques`],
      ['Conformité SLA', `${k.sla_compliance_pct}%`, `Réponse moy. ${k.avg_response_min} min · Résol. ${k.avg_resolution_min} min`],
      ['Maintenance préventive', k.preventive?.completion_rate !== null ? `${k.preventive.completion_rate}%` : 'Multi-hôtels', k.preventive?.total !== null ? `${k.preventive.completed}/${k.preventive.total} · ${k.preventive.postponed} reportées` : 'Voir par hôtel'],
      ['Valeur du stock', `${k.stock_value.toFixed(2)} MAD`, `${k.low_stock_count} article(s) sous le seuil min`],
      ['Alertes mesures terrain', `${k.out_of_range_readings}`, 'Valeurs eau / T° / pression / pH hors norme'],
    ];

    $('#kpiGrid').innerHTML = cards.map(c => `
      <article class="asset-card">
        <div class="asset-card-top"><b>${esc(c[0])}</b></div>
        <h2>${esc(c[1])}</h2>
        <p>${esc(c[2])}</p>
      </article>`).join('');
  }

  async function loadPeriodic() {
    const period = $('#periodSelect').value;
    const date = $('#periodDate').value;
    const r = await fetch(`api/mia_reports.php?action=periodic&period=${period}&date=${date}`);
    const j = await r.json();
    if (!r.ok) throw Error(j.error || 'Erreur rapport');
    const d = j.data;
    const u = d.utilities;

    const tasksHtml = [
      ...d.completed_tasks.work_orders.map(w => `<article class="ops-row"><time>${esc(w.number)}</time><div><strong>${esc(w.title)}</strong><small>${esc(w.technician_name || '—')} · ${esc(w.location_name || '')}</small></div><span class="tag">${esc(w.status)}</span></article>`),
      ...d.completed_tasks.preventive.map(p => `<article class="ops-row"><time>${esc(p.scheduled_date)}</time><div><strong>[Préventif] ${esc(p.title)}</strong><small>${esc(p.technician_name || '—')}</small></div><span class="tag">Terminée</span></article>`)
    ].join('') || '<p>Aucune tâche réalisée sur cette période.</p>';

    const partsHtml = d.spare_parts_consumed.map(s => `<article class="ops-row"><time>${esc(s.sku)}</time><div><strong>${esc(s.name)}</strong><small>Restant: ${esc(s.remaining_qty)} ${esc(s.unit)}</small></div><span class="tag">${esc(s.qty_consumed)} ${esc(s.unit)} (${Number(s.total_cost).toFixed(2)} MAD)</span></article>`).join('') || '<p>Aucune pièce consommée.</p>';

    const utilHtml = `
      <article class="ops-row"><strong>Eau potable</strong><span class="tag">${esc(u.water.consumption)} ${esc(u.water.unit)} ${u.water.delta_pct !== null ? '(' + (u.water.delta_pct >= 0 ? '+' : '') + u.water.delta_pct + '%)' : ''}</span></article>
      <article class="ops-row"><strong>Électricité</strong><span class="tag">${esc(u.electricity.consumption)} ${esc(u.electricity.unit)} ${u.electricity.delta_pct !== null ? '(' + (u.electricity.delta_pct >= 0 ? '+' : '') + u.electricity.delta_pct + '%)' : ''}</span></article>
      <article class="ops-row"><strong>Gaz</strong><span class="tag">${esc(u.gas.consumption)} ${esc(u.gas.unit)} ${u.gas.delta_pct !== null ? '(' + (u.gas.delta_pct >= 0 ? '+' : '') + u.gas.delta_pct + '%)' : ''}</span></article>
    `;

    const gpHtml = d.garden_pool_consumed.map(g => `<article class="ops-row"><time>${esc(g.category === 'pool_product' ? 'Piscine' : 'Jardin')}</time><div><strong>${esc(g.name)}</strong><small>Restant: ${esc(g.remaining_qty)} ${esc(g.unit)}</small></div><span class="tag">${esc(g.qty_consumed)} ${esc(g.unit)}</span></article>`).join('') || '<p>Aucune consommation jardin/piscine.</p>';

    $('#periodicReportBox').innerHTML = `
      <h3>Période du ${esc(d.bounds.start_date)} au ${esc(d.bounds.end_date)}</h3>
      <h4>1. Tâches réalisées (${d.completed_tasks.total_count})</h4>${tasksHtml}
      <h4>2. Pièces de rechange consommées</h4>${partsHtml}
      <h4>3. Consommation énergétique & eau</h4>${utilHtml}
      <h4>4. Produits de jardin & piscine consommés</h4>${gpHtml}
    `;
  }

  $('#periodDate').value = new Date().toISOString().slice(0, 10);
  $('#toggleScopeBtn').onclick = () => { scope = scope === 'all' ? 'current' : 'all'; loadKpis().catch(e => $('#message').textContent = e.message); };
  $('#csvBtn').onclick = () => { location.href = `api/mia_reports.php?action=export_csv&scope=${scope}`; };
  $('#jsonBtn').onclick = () => { location.href = `api/mia_reports.php?action=export_json&scope=${scope}`; };
  $('#pdfBtn').onclick = () => window.print();
  $('#loadPeriodBtn').onclick = () => loadPeriodic().catch(e => $('#message').textContent = e.message);
  $('#exportPeriodCsvBtn').onclick = () => { location.href = `api/mia_reports.php?action=export_periodic_csv&period=${$('#periodSelect').value}&date=${$('#periodDate').value}`; };

  loadKpis().then(loadPeriodic).catch(e => $('#message').textContent = e.message);
})();
