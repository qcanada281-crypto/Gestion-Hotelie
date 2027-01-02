(() => {
  let csrf = '', items = [], lots = [], locations = [], can = false;
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const label = v => ({ in_service: 'En service', maintenance: 'Maintenance', out_of_service: 'Hors service', retired: 'Retiré', critical: 'Critique', important: 'Importante', standard: 'Standard' }[v] || v);

  const tr = text => window.opsI18n.label(text);
  function refreshOptions() {
    const lotName = x => window.opsI18n.language === 'ar' && x.name_ar ? x.name_ar : x.name_fr;
    for (const [selector, placeholder, list, describe] of [
      ['#lot', 'Tous', lots, lotName],
      ['#formLot', 'Non défini', lots, x => x.code + ' — ' + lotName(x)],
      ['#formLocation', 'Non définie', locations, x => x.name]
    ]) {
      const field = $(selector), current = field.value;
      field.replaceChildren(new Option(tr(placeholder), ''), ...list.map(x => new Option(describe(x), x.id)));
      field.value = current;
      if (field.selectedIndex < 0) field.selectedIndex = 0;
    }
  }

  function render() {
    const q = $('#search').value.toLowerCase();
    const lot = $('#lot').value;
    const st = $('#status').value;
    const cr = $('#criticality').value;
    const rows = items.filter(x =>
      (!q || [x.internal_code, x.name, x.brand, x.model, x.qr_code, x.contractor_name].join(' ').toLowerCase().includes(q))
      && (!lot || x.lot_id == lot)
      && (!st || x.status === st)
      && (!cr || x.criticality === cr)
    );
    $('#equipmentList').innerHTML = rows.length ? rows.map(x => `
      <article class="asset-card">
        <div class="asset-card-top"><b dir="ltr">${esc(x.internal_code)}</b><span class="tag" data-state="${esc(x.status)}">${esc(tr(label(x.status)))}</span></div>
        <h2>${esc(x.name)}</h2>
        <p>${esc(x.lot_code || tr('Sans lot'))} · ${esc(x.location_name || tr('Sans localisation'))}</p>
        <small>${esc([x.brand, x.model, x.serial_number, x.commissioning_year || ''].filter(Boolean).join(' · ') || tr('Aucune référence'))}</small>
        <small>QR: <code>${esc(x.qr_code || ('MIA-EQ-' + x.internal_code))}</code>${x.contractor_name ? ' · ' + esc(x.contractor_name) : ''}</small>
        <footer>
          <span>${esc(tr(label(x.criticality)))} · ${Number(x.open_orders || 0)} OT · ${Number(x.total_cost || 0).toFixed(0)} MAD</span>
          <div>
            <button type="button" data-qr-id="${x.id}">QR</button>
            <button type="button" data-history-id="${x.id}">${tr('Historique')}</button>
            ${can ? `<button type="button" data-id="${x.id}">${tr('Modifier')}</button>` : ''}
          </div>
        </footer>
      </article>`).join('') : `<p>${tr('Aucun équipement trouvé.')}</p>`;
  }

  async function load() {
    const r = await fetch('api/mia_equipment.php');
    const j = await r.json();
    if (!r.ok) throw Error(j.error);
    ({ items, lots, locations } = j.data);
    csrf = j.data.csrf;
    can = j.data.can_manage;
    $('#newEquipment').hidden = !can;
    refreshOptions();
    render();
  }

  document.addEventListener('ops-language-change', () => { refreshOptions(); render(); });
  ['search', 'lot', 'status', 'criticality'].forEach(id => $('#' + id).oninput = render);
  $('#newEquipment').onclick = () => { $('#equipmentForm').reset(); $('#equipmentForm').elements.id.value = ''; $('#equipmentDialog').showModal(); };

  $('#equipmentList').onclick = async e => {
    const qrBtn = e.target.closest('[data-qr-id]');
    if (qrBtn) {
      const x = items.find(i => i.id == qrBtn.dataset.qrId);
      if (!x) return;
      const code = x.qr_code || ('MIA-EQ-' + x.internal_code);
      const qrMarkup = window.MiaQR ? window.MiaQR.svg(code, 180) : `<p><code>${esc(code)}</code></p>`;
      const w = window.open('', '_blank', 'width=360,height=440');
      if (w) {
        w.document.write(`<!doctype html><html><body style="font-family:sans-serif;text-align:center;padding:24px"><h3>${esc(x.name)}</h3><p>${esc(x.internal_code)} · ${esc(x.location_name || '')}</p><div style="display:inline-block;padding:8px;border:1px solid #e5e7eb;border-radius:8px;background:#fff">${qrMarkup}</div><p><code>${esc(code)}</code></p><button onclick="window.print()">Imprimer</button></body></html>`);
        w.document.close();
      }
      return;
    }

    const histBtn = e.target.closest('[data-history-id]');
    if (histBtn) {
      try {
        const r = await fetch(`api/mia_equipment.php?id=${histBtn.dataset.historyId}`);
        const j = await r.json();
        if (!r.ok) throw Error(j.error);
        const hist = j.data.history || [];
        const lines = hist.length
          ? hist.map(h => `• ${h.created_at.slice(0, 10)} [${h.number}] ${h.title} (${h.status})`).join('\n')
          : 'Aucune intervention enregistrée sur cet équipement.';
        alert(`Historique — ${j.data.item.name}\n\n${lines}`);
      } catch (err) {
        $('#message').textContent = err.message;
      }
      return;
    }

    const editBtn = e.target.closest('[data-id]');
    if (!editBtn) return;
    const x = items.find(i => i.id == editBtn.dataset.id);
    if (!x) return;
    Object.entries(x).forEach(([k, v]) => {
      if ($('#equipmentForm').elements[k]) $('#equipmentForm').elements[k].value = v ?? '';
    });
    $('#equipmentDialog').showModal();
  };

  document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());
  $('#equipmentDialog').addEventListener('close', () => { $('#equipmentError').textContent = ''; });
  $('#equipmentForm').onsubmit = async e => {
    e.preventDefault();
    $('#equipmentError').textContent = '';
    try {
      const r = await fetch('api/mia_equipment.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
        body: JSON.stringify(Object.fromEntries(new FormData(e.target)))
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Enregistrement impossible.');
      $('#equipmentDialog').close();
      await load();
    } catch (error) {
      const feedback = $('#equipmentDialog').open ? $('#equipmentError') : $('#message');
      feedback.textContent = error.message;
    }
  };
  load().then(()=>{
    const url=new URL(location.href);
    if(url.searchParams.get('quick')!=='add')return;
    url.searchParams.delete('quick');
    history.replaceState(history.state,'',url);
    if(can)$('#newEquipment').click();
  }).catch(e => $('#message').textContent = e.message);
})();
