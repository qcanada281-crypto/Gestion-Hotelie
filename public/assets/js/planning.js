(() => {
  let csrf = '', people = [], canManage = false;
  const $ = s => document.querySelector(s);
  const tr = v => window.opsI18n?.label(v) || v;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function dates() {
    const n = new Date(), e = new Date(n);
    e.setMonth(e.getMonth() + 2);
    $('#from').value = n.toISOString().slice(0, 10);
    $('#to').value = e.toISOString().slice(0, 10);
  }

  async function load() {
    const u = `api/mia_planning.php?from=${$('#from').value}&to=${$('#to').value}&status=${$('#status').value}`;
    const r = await fetch(u), j = await r.json();
    if (!r.ok) throw Error(j.error);
    csrf = j.data.csrf;
    people = j.data.people || [];
    canManage = Boolean(j.data.can_manage);
    $('#newPlan').hidden = !canManage;
    $('#generateDue').hidden = !canManage;
    $('#assignee').innerHTML = '<option value="">Non assigné</option>' + people.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('');
    $('#planEquipment').innerHTML = '<option value="">Aucun</option>' + (j.data.equipment || []).map(eq => `<option value="${eq.id}">${esc(eq.internal_code)} — ${esc(eq.name)}</option>`).join('');
    $('#planLocation').innerHTML = '<option value="">Aucune</option>' + (j.data.locations || []).map(l => `<option value="${l.id}">${esc(l.name)}</option>`).join('');

    const st = j.data.stats;
    if (st) {
      $('#message').textContent = `Taux de réalisation : ${st.completion_rate}% (${st.completed}/${st.total}) · Reportées : ${st.postponed}`;
    }

    $('#planningList').innerHTML = j.data.items.length ? j.data.items.map(x => `
      <article class="ops-row">
        <time>${esc(x.scheduled_date)}</time>
        <div>
          <strong>${esc(x.title)}</strong>
          <small>
            ${esc(x.assigned_name || tr('Non assigné'))} · ${esc(x.location_name || x.equipment_name || tr('Sans localisation'))}
            ${x.work_order_number ? ` · OT: ${esc(x.work_order_number)}` : ''}
            ${x.postpone_reason ? ` · Report (${esc(x.postponed_to || '')}): ${esc(x.postpone_reason)}` : ''}
          </small>
        </div>
        <div style="display:flex;gap:6px;align-items:center">
          <span class="tag">${esc(tr(x.status))}</span>
          ${(x.status === 'scheduled' || x.status === 'in_progress') ? `<button type="button" data-id="${x.id}" data-status="completed">Terminer</button>` : ''}
          ${(canManage && (x.status === 'scheduled' || x.status === 'in_progress')) ? `<button type="button" data-postpone="${x.id}">Reporter</button>` : ''}
        </div>
      </article>`).join('') : '<p>Aucune maintenance planifiée sur cette période.</p>';
  }

  async function post(b) {
    const r = await fetch('api/mia_planning.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
      body: JSON.stringify(b)
    });
    const j = await r.json();
    if (!r.ok) throw Error(j.error);
    return j;
  }

  dates();
  $('#refresh').onclick = () => load().catch(e => $('#message').textContent = e.message);
  $('#newPlan').onclick = () => $('#planDialog').showModal();
  $('#generateDue').onclick = async () => {
    try {
      const res = await post({ action: 'generate_due' });
      $('#message').textContent = `${res.data.count} ordre(s) de travail préventif(s) généré(s).`;
      load();
    } catch (err) {
      $('#message').textContent = err.message;
    }
  };
  $('#planForm').onsubmit = e => {
    e.preventDefault();
    const payload = Object.fromEntries(new FormData(e.target));
    post(payload).then(() => { $('#planDialog').close(); e.target.reset(); load(); }).catch(x => $('#message').textContent = x.message);
  };
  $('#planningList').onclick = e => {
    const pBtn = e.target.closest('button[data-postpone]');
    if (pBtn) {
      const newDate = prompt('Nouvelle date (YYYY-MM-DD) :', new Date(Date.now() + 86400000).toISOString().slice(0, 10));
      if (!newDate) return;
      const reason = prompt('Motif du report (obligatoire) :');
      if (!reason) return;
      post({ action: 'postpone', occurrence_id: +pBtn.dataset.postpone, new_date: newDate.trim(), reason: reason.trim() })
        .then(load)
        .catch(x => $('#message').textContent = x.message);
      return;
    }
    const b = e.target.closest('button[data-id]');
    if (b) {
      post({ action: 'status', occurrence_id: +b.dataset.id, status: b.dataset.status })
        .then(load)
        .catch(x => $('#message').textContent = x.message);
    }
  };
  load().then(()=>{
    const url=new URL(location.href);
    if(url.searchParams.get('quick')!=='add')return;
    url.searchParams.delete('quick');
    history.replaceState(history.state,'',url);
    if(canManage)$('#newPlan').click();
  }).catch(e => $('#message').textContent = e.message);
})();
