(() => {
  let csrf = '', tab = 'readings', data = {};
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uuid = () => (crypto?.randomUUID ? crypto.randomUUID() : 'cli-' + Date.now() + '-' + Math.random().toString(16).slice(2));

  async function refreshOfflineBadge() {
    const queued = await window.MiaOfflineQueue.listAll();
    $('#offlineStatus').textContent = `${navigator.onLine ? 'En ligne' : 'Hors ligne (mode local)'} · ${queued.length} élément(s) en attente`;
  }

  async function sendOrQueue(kind, payload) {
    const clientUuid = uuid();
    const full = { ...payload, kind, client_uuid: clientUuid };
    if (!navigator.onLine) {
      await window.MiaOfflineQueue.enqueue(full);
      await refreshOfflineBadge();
      $('#message').textContent = 'Enregistré hors ligne dans IndexedDB. Synchronisation automatique au retour du réseau.';
      return;
    }
    try {
      const action = kind === 'round' ? 'start_round' : 'record_reading';
      const r = await fetch('api/mia_compliance.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
        body: JSON.stringify({ action, ...full })
      });
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        throw Error(j.error || 'Erreur serveur');
      }
      const j = await r.json();
      if (j.data?.is_out_of_range) {
        $('#message').textContent = 'Valeur hors norme détectée : un ordre de travail automatique a été créé.';
      }
      load();
    } catch (err) {
      await window.MiaOfflineQueue.enqueue(full);
      await refreshOfflineBadge();
      $('#message').textContent = 'Réseau indisponible : enregistré localement pour synchronisation.';
    }
  }

  function render() {
    const box = $('#tabContent');
    if (tab === 'readings') {
      box.innerHTML = (data.readings || []).map(r => `
        <article class="ops-row">
          <time>${esc(r.recorded_at)}</time>
          <div>
            <strong>${esc(r.metric_type)} : ${esc(r.measured_value)}</strong>
            <small>Plage [${esc(r.min_ref)} ; ${esc(r.max_ref)}] · ${esc(r.location_name || 'Général')} ${r.work_order_number ? '· OT auto: ' + esc(r.work_order_number) : ''}</small>
          </div>
          <span class="tag">${Number(r.is_out_of_range) ? '⚠ Hors norme' : 'Conforme'}</span>
        </article>`).join('') || '<p>Aucun relevé enregistré.</p>';
    } else if (tab === 'rounds') {
      box.innerHTML = (data.rounds || []).map(r => `
        <article class="ops-row">
          <time>${esc(r.round_date)}</time>
          <div><strong>Ronde ${esc(r.round_type === 'morning' ? 'matin' : 'soir')}</strong><small>${esc(r.inspector_name || '')} · ${esc(r.notes || '')}</small></div>
          <span class="tag">${esc(r.status)}</span>
        </article>`).join('') || '<p>Aucune ronde enregistrée.</p>';
    } else if (tab === 'contracts') {
      const cHtml = (data.contracts || []).map(c => `<article class="ops-row"><time>${esc(c.end_date)}</time><div><strong>${esc(c.contractor_name)} — ${esc(c.contract_number)}</strong><small>${esc(c.scope)}</small></div><span class="tag">${esc(c.status)}</span></article>`).join('');
      const oHtml = (data.obligations || []).map(o => `<article class="ops-row"><time>${esc(o.due_date)}</time><div><strong>${esc(o.title)}</strong><small>${esc(o.authority || '')}</small></div><span class="tag">${esc(o.status)}</span></article>`).join('');
      box.innerHTML = `<h3>Contrats de maintenance</h3>${cHtml || '<p>Aucun contrat.</p>'}<h3>Échéances légales</h3>${oHtml || '<p>Aucune échéance.</p>'}`;
    } else if (tab === 'permits') {
      box.innerHTML = (data.permits || []).map(p => `
        <article class="ops-row">
          <time>${esc(p.permit_number)}</time>
          <div><strong>${esc(p.contractor_name)} (${esc(p.permit_type)})</strong><small>Du ${esc(p.valid_from)} au ${esc(p.valid_to)}</small></div>
          <span class="tag">${esc(p.status)}</span>
        </article>`).join('') || '<p>Aucun permis de travail.</p>';
    }
  }

  async function load() {
    await refreshOfflineBadge();
    if (!navigator.onLine) return;
    const r = await fetch('api/mia_compliance.php');
    const j = await r.json();
    if (!r.ok) throw Error(j.error);
    data = j.data;
    csrf = data.csrf;
    $('#readingLocation').innerHTML = '<option value="">Aucune</option>' + (data.locations || []).map(l => `<option value="${l.id}">${esc(l.name)}</option>`).join('');
    render();
  }

  document.querySelectorAll('.tab-btn').forEach(b => b.onclick = () => {
    document.querySelectorAll('.tab-btn').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    tab = b.dataset.tab;
    render();
  });
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());
  $('#newRoundBtn').onclick = () => { $('#roundForm').elements.round_date.value = new Date().toISOString().slice(0, 10); $('#roundDialog').showModal(); };
  $('#newReadingBtn').onclick = () => $('#readingDialog').showModal();

  $('#roundForm').onsubmit = async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    $('#roundDialog').close();
    e.target.reset();
    await sendOrQueue('round', f);
  };
  $('#readingForm').onsubmit = async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    $('#readingDialog').close();
    e.target.reset();
    await sendOrQueue('reading', f);
  };

  $('#syncBtn').onclick = async () => {
    try {
      const res = await window.MiaOfflineQueue.flush(csrf);
      $('#message').textContent = `${res.synced} élément(s) synchronisé(s).`;
      load();
    } catch (err) {
      $('#message').textContent = err.message;
    }
  };

  window.addEventListener('online', () => {
    window.MiaOfflineQueue.flush(csrf).then(res => {
      if (res.synced > 0) $('#message').textContent = `${res.synced} élément(s) hors ligne synchronisé(s).`;
      load();
    }).catch(() => {});
  });
  window.addEventListener('offline', refreshOfflineBadge);

  load().catch(e => $('#message').textContent = e.message);
})();
