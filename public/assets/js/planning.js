(() => {
  let csrf = '', canManage = false;
  const $ = s => document.querySelector(s);
  const tr = v => window.opsI18n?.label(v) || v;
  function setOptions(selector, placeholder, items = [], label = item => item.name) {
    $(selector).replaceChildren(new Option(placeholder, ''),
      ...items.map(item => new Option(label(item) ?? '', String(item.id))));
  }

  function planRow(item) {
    const row = document.createElement('article');
    row.className = 'ops-row';
    const date = document.createElement('time');
    date.textContent = item.scheduled_date;
    const details = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = item.title;
    const summary = document.createElement('small');
    const parts = [item.assigned_name || tr('Non assigné'), item.location_name || item.equipment_name || tr('Sans localisation')];
    if (item.work_order_number) parts.push(`OT: ${item.work_order_number}`);
    if (item.postpone_reason) parts.push(`Report (${item.postponed_to || ''}): ${item.postpone_reason}`);
    summary.textContent = parts.join(' · ');
    details.append(title, summary);

    const actions = document.createElement('div');
    Object.assign(actions.style, { display: 'flex', gap: '6px', alignItems: 'center' });
    const tag = document.createElement('span');
    tag.className = 'tag';
    tag.textContent = tr(item.status);
    actions.append(tag);
    if (item.status === 'scheduled' || item.status === 'in_progress') {
      const complete = document.createElement('button');
      complete.type = 'button';
      complete.textContent = 'Terminer';
      complete.dataset.id = item.id;
      complete.dataset.status = 'completed';
      actions.append(complete);
      if (canManage) {
        const postpone = document.createElement('button');
        postpone.type = 'button';
        postpone.textContent = 'Reporter';
        postpone.dataset.postpone = item.id;
        actions.append(postpone);
      }
    }
    row.append(date, details, actions);
    return row;
  }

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
    canManage = Boolean(j.data.can_manage);
    $('#newPlan').hidden = !canManage;
    $('#generateDue').hidden = !canManage;
    setOptions('#assignee', 'Non assigné', j.data.people || []);
    setOptions('#planEquipment', 'Aucun', j.data.equipment || [], eq => `${eq.internal_code ?? ''} — ${eq.name ?? ''}`);
    setOptions('#planLocation', 'Aucune', j.data.locations || []);

    const st = j.data.stats;
    if (st) {
      $('#message').textContent = `Taux de réalisation : ${st.completion_rate}% (${st.completed}/${st.total}) · Reportées : ${st.postponed}`;
    }

    const list = $('#planningList');
    if (j.data.items.length) {
      list.replaceChildren(...j.data.items.map(planRow));
    } else {
      const empty = document.createElement('p');
      empty.textContent = 'Aucune maintenance planifiée sur cette période.';
      list.replaceChildren(empty);
    }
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
      await load();
    } catch (err) {
      $('#message').textContent = err.message;
    }
  };
  const dialog = $('#planDialog');
  $('#cancelPlan').onclick = () => dialog.close();
  dialog.addEventListener('close', () => { $('#planError').textContent = ''; });
  $('#planForm').onsubmit = async e => {
    e.preventDefault();
    const save = $('#savePlan');
    if (save.disabled) return;
    save.disabled = true;
    $('#planError').textContent = '';
    try {
      const payload = Object.fromEntries(new FormData(e.target));
      await post(payload);
      dialog.close();
      e.target.reset();
      await load();
    } catch (error) {
      const feedback = dialog.open ? $('#planError') : $('#message');
      feedback.textContent = error.message;
    } finally {
      save.disabled = false;
    }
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
