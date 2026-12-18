(() => {
  let csrf = '', data = {};
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const typeLabel = t => ({ water: 'Eau potable', electricity: 'Électricité', gas: 'Gaz' }[t] || t);
  const uuid = () => (crypto?.randomUUID ? crypto.randomUUID() : 'u-' + Date.now() + '-' + Math.random().toString(16).slice(2));

  async function post(payload) {
    const r = await fetch('api/mia_utilities.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
      body: JSON.stringify(payload)
    });
    const j = await r.json();
    if (!r.ok) throw Error(j.error || 'Erreur');
    return j;
  }

  function render() {
    $('#metersList').innerHTML = (data.meters || []).map(m => `
      <article class="ops-row">
        <div>
          <strong>[${esc(typeLabel(m.meter_type))}] ${esc(m.code)} — ${esc(m.name)}</strong>
          <small>Dernier index : ${m.last_index !== null ? esc(m.last_index) + ' ' + esc(m.unit) : 'Aucun'} ${m.last_reading_date ? 'le ' + esc(m.last_reading_date) : ''}</small>
        </div>
        <div style="display:flex;gap:6px;align-items:center">
          <input type="number" step="0.001" placeholder="Nouvel index (${esc(m.unit)})" data-index-input="${m.id}" style="width:150px">
          <button type="button" data-save-reading="${m.id}">Enregistrer</button>
        </div>
      </article>`).join('') || '<p>Aucun compteur configuré.</p>';

    $('#readingsList').innerHTML = (data.readings || []).map(r => `
      <article class="ops-row">
        <time>${esc(r.reading_date)}</time>
        <div><strong>${esc(r.meter_code)} — ${esc(r.meter_name)}</strong><small>Index: ${esc(r.index_value)} (préc: ${esc(r.previous_index)}) · ${esc(r.recorded_by_name || '')}</small></div>
        <span class="tag">+${esc(r.consumption)} ${esc(r.unit)}</span>
      </article>`).join('') || '<p>Aucun relevé.</p>';
  }

  async function load() {
    const r = await fetch('api/mia_utilities.php');
    const j = await r.json();
    if (!r.ok) throw Error(j.error);
    data = j.data;
    csrf = data.csrf;
    $('#newMeterBtn').hidden = !data.can_manage;
    $('#meterLocation').innerHTML = '<option value="">Aucune</option>' + (data.locations || []).map(l => `<option value="${l.id}">${esc(l.name)}</option>`).join('');
    $('#gpItem').innerHTML = (data.garden_pool_items || []).map(i => `<option value="${i.id}">${esc(i.name)} (${esc(i.quantity)} ${esc(i.unit)})</option>`).join('');
    render();
  }

  document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());
  $('#newMeterBtn').onclick = () => $('#meterDialog').showModal();
  $('#consumeGpBtn').onclick = () => $('#gpDialog').showModal();

  $('#meterForm').onsubmit = async e => {
    e.preventDefault();
    try { await post({ action: 'save_meter', ...Object.fromEntries(new FormData(e.target)) }); $('#meterDialog').close(); e.target.reset(); load(); }
    catch (err) { $('#message').textContent = err.message; }
  };

  $('#gpForm').onsubmit = async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    try {
      await post({ action: 'record_consumable', item_id: +f.item_id, quantity: +f.quantity, note: f.note });
      $('#gpDialog').close(); e.target.reset();
      $('#message').textContent = 'Consommation enregistrée et déduite du stock.';
      load();
    } catch (err) { $('#message').textContent = err.message; }
  };

  $('#metersList').onclick = async e => {
    const btn = e.target.closest('[data-save-reading]');
    if (!btn) return;
    const meterId = +btn.dataset.saveReading;
    const input = document.querySelector(`[data-index-input="${meterId}"]`);
    const val = input?.value;
    if (val === '' || val === undefined) return;
    try {
      const res = await post({
        action: 'record_reading',
        meter_id: meterId,
        reading_date: new Date().toISOString().slice(0, 10),
        index_value: Number(val),
        client_uuid: uuid()
      });
      $('#message').textContent = `Relevé enregistré (+${res.data.consumption}).`;
      load();
    } catch (err) { $('#message').textContent = err.message; }
  };

  load().catch(e => $('#message').textContent = e.message);
})();
