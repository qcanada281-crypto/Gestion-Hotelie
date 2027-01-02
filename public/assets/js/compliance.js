(() => {
  let csrf = '', tab = 'readings', data = {};
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let lang = localStorage.getItem('miaLanguage') === 'ar' ? 'ar' : 'fr';
  const t = (fr, ar) => lang === 'ar' ? ar : fr;
  function applyLang() {
    document.documentElement.lang = lang;
    document.documentElement.dir = t('ltr', 'rtl');
    $('#langButton').textContent = t('FR / AR', 'AR / FR');
    document.querySelectorAll('[data-ar]').forEach(el => {
      el.dataset.fr ??= el.textContent;
      el.textContent = t(el.dataset.fr, el.dataset.ar);
    });
    if (data.readings) render();
  }
  $('#langButton').onclick = () => {
    lang = t('ar', 'fr');
    localStorage.setItem('miaLanguage', lang);
    applyLang();
    void refreshOfflineBadge();
  };

  async function refreshOfflineBadge() {
    const status = $('#offlineStatus');
    const state = navigator.onLine ? t('En ligne', 'متصل') : t('Hors ligne', 'غير متصل');
    try {
      const queued = await window.MiaOfflineQueue.listAll();
      status.textContent = `${state} · ${queued.length} ${t('en attente', 'في الانتظار')}`;
    } catch {
      status.textContent = `${state} · ${t('Stockage local indisponible', 'التخزين المحلي غير متاح')}`;
    }
  }

  async function sendOrQueue(kind, payload) {
    const clientUuid = window.miaClientId();
    const full = { ...payload, kind, client_uuid: clientUuid };
    if (!navigator.onLine) {
      await window.MiaOfflineQueue.enqueue(full);
      await refreshOfflineBadge();
      $('#message').textContent = t('Enregistré hors ligne. Synchronisation automatique au retour du réseau.', 'تم الحفظ محليًا. ستتم المزامنة عند عودة الاتصال.');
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
        $('#message').textContent = t('Valeur hors norme. Un ordre de travail a été créé automatiquement.', 'القيمة خارج النطاق. تم إنشاء أمر عمل تلقائيًا.');
      }
    } catch (err) {
      await window.MiaOfflineQueue.enqueue(full);
      await refreshOfflineBadge();
      $('#message').textContent = t('Enregistré localement en attente de synchronisation.', 'تم الحفظ محليًا في انتظار المزامنة.');
      return;
    }
    await load();
  }

  function render() {
    const box = $('#tabContent');
    if (tab === 'readings') {
      box.innerHTML = (data.readings || []).map(r => `
        <article class="ops-row">
          <time>${esc(r.recorded_at)}</time>
          <div>
            <strong>${esc($('#readingForm').elements.metric_type.querySelector(`option[value="${CSS.escape(r.metric_type)}"]`)?.textContent || r.metric_type)} · ${esc(r.measured_value)}</strong>
            <small>${t('Plage', 'النطاق')} [${esc(r.min_ref)} – ${esc(r.max_ref)}] · ${esc(r.location_name || t('Général', 'عام'))} ${r.work_order_number ? '· ' + esc(r.work_order_number) : ''}</small>
          </div>
          <span class="tag">${Number(r.is_out_of_range) ? t('Hors norme', 'خارج النطاق') : t('Conforme', 'مطابق')}</span>
        </article>`).join('') || `<div class="ops-empty"><span>${t('Aucun relevé enregistré.', 'لا توجد قياسات مسجلة.')}</span><button type="button" data-trigger="newReadingBtn">${$('#newReadingBtn').textContent}</button></div>`;
    } else if (tab === 'rounds') {
      box.innerHTML = (data.rounds || []).map(r => `
        <article class="ops-row">
          <time>${esc(r.round_date)}</time>
          <div><strong>${r.round_type === 'morning' ? t('Ronde du matin', 'جولة الصباح') : t('Ronde du soir', 'جولة المساء')}</strong><small>${esc(r.inspector_name || '')} · ${esc(r.notes || '')}</small></div>
          <span class="tag">${esc(r.status)}</span>
        </article>`).join('') || `<div class="ops-empty"><span>${t('Aucune ronde enregistrée.', 'لا توجد جولات مسجلة.')}</span><button type="button" data-trigger="newRoundBtn">${$('#newRoundBtn').textContent}</button></div>`;
    } else if (tab === 'contracts') {
      const cHtml = (data.contracts || []).map(c => `<article class="ops-row"><time>${esc(c.end_date)}</time><div><strong>${esc(c.contractor_name)} — ${esc(c.contract_number)}</strong><small>${esc(c.scope)}</small></div><span class="tag">${esc(c.status)}</span></article>`).join('');
      const oHtml = (data.obligations || []).map(o => `<article class="ops-row"><time>${esc(o.due_date)}</time><div><strong>${esc(o.title)}</strong><small>${esc(o.authority || '')}</small></div><span class="tag">${esc(o.status)}</span></article>`).join('');
      box.innerHTML = `<h3>${t('Contrats de maintenance', 'عقود الصيانة')}</h3>${cHtml || `<p class="ops-empty">${t('Aucun contrat.', 'لا توجد عقود.')}</p>`}
        <h3>${t('Échéances légales', 'الآجال القانونية')}</h3>${oHtml || `<p class="ops-empty">${t('Aucune échéance.', 'لا توجد آجال.')}</p>`}`;
    } else if (tab === 'permits') {
      box.innerHTML = (data.permits || []).map(p => `
        <article class="ops-row">
          <time>${esc(p.permit_number)}</time>
          <div><strong>${esc(p.contractor_name)} (${esc(p.permit_type)})</strong><small>${t('Du', 'من')} ${esc(p.valid_from)} ${t('au', 'إلى')} ${esc(p.valid_to)}</small></div>
          <span class="tag">${esc(p.status)}</span>
        </article>`).join('') || `<p class="ops-empty">${t('Aucun permis de travail.', 'لا توجد تصاريح عمل.')}</p>`;
    }
  }

  const load = () => MiaOps.load(fetchData);

  async function fetchData() {
    await refreshOfflineBadge();
    if (!navigator.onLine) return;
    const r = await fetch('api/mia_compliance.php');
    const j = await r.json();
    if (!r.ok) throw Error(j.error);
    data = j.data;
    csrf = data.csrf;
    $('#readingLocation').innerHTML = `<option value="" data-ar="بدون" data-fr="Aucune">${t('Aucune', 'بدون')}</option>` + (data.locations || []).map(l => `<option value="${l.id}">${esc(l.name)}</option>`).join('');
    render();
  }

  document.querySelectorAll('.tab-btn').forEach(b => b.onclick = () => {
    document.querySelectorAll('.tab-btn').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    tab = b.dataset.tab;
    if (data.readings) render();
  });
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());
  $('#newRoundBtn').onclick = () => { $('#roundForm').elements.round_date.value = new Date().toISOString().slice(0, 10); $('#roundDialog').showModal(); };
  $('#newReadingBtn').onclick = () => $('#readingDialog').showModal();

  for (const kind of ['round', 'reading']) {
    const form = $(`#${kind}Form`);
    const dialog = $(`#${kind}Dialog`);
    const saveError = form.querySelector('[data-save-error]');
    dialog.addEventListener('close', () => { saveError.textContent = ''; });
    form.onsubmit = async event => {
      event.preventDefault();
      saveError.textContent = '';
      const submit = event.submitter;
      if (submit?.disabled) return;
      const payload = Object.fromEntries(new FormData(form));
      if (submit) submit.disabled = true;
      try {
        await sendOrQueue(kind, payload);
        dialog.close();
        form.reset();
      } catch (error) {
        const feedback = dialog.open ? saveError : $('#message');
        feedback.textContent = error.message || t('Enregistrement impossible.', 'تعذر الحفظ.');
      } finally {
        if (submit) submit.disabled = false;
      }
    };
  }

  $('#syncBtn').onclick = async () => {
    try {
      const res = await window.MiaOfflineQueue.flush(csrf);
      $('#message').textContent = t(`${res.synced} élément(s) synchronisé(s).`, `عدد العناصر التي تمت مزامنتها ${res.synced}`);
      await load();
    } catch (err) {
      $('#message').textContent = err.message;
    }
  };

  window.addEventListener('online', () => {
    window.MiaOfflineQueue.flush(csrf).then(res => {
      if (res.synced > 0) $('#message').textContent = t(`${res.synced} élément(s) hors ligne synchronisé(s).`, `عدد العناصر التي تمت مزامنتها ${res.synced}`);
      return load();
    }).catch(() => {
      $('#message').textContent = t('Synchronisation impossible.', 'تعذرت المزامنة.');
    });
  });
  window.addEventListener('offline', refreshOfflineBadge);

  applyLang();
  void load();
})();
