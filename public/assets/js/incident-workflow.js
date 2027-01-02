(() => {
  'use strict';

  const QUICK_ACTIONS = [
    { fr: 'Robinet remplacé', ar: 'تم استبدال الصنبور' },
    { fr: 'Joint changé', ar: 'تم استبدال مانع التسرب' },
    { fr: 'Débouchage effectué', ar: 'تم تسليك المجاري' },
    { fr: 'Électricité réparée', ar: 'تم إصلاح الكهرباء' },
    { fr: 'Ampoule remplacée', ar: 'تم استبدال المصباح' },
    { fr: 'Climatisation réparée', ar: 'تم إصلاح التكييف' },
  ];

  const WAIT_REASONS = [
    { key: 'missing_part', fr: '🔩 En attente de pièce', ar: '🔩 بانتظار قطعة غيار' },
    { key: 'external_contractor', fr: '🏢 Prestataire externe', ar: '🏢 بانتظار الشركة المتعاقدة' },
    { key: 'room_occupied', fr: '🚪 Chambre occupée / accès refusé', ar: '🚪 الغرفة مشغولة / تعذّر الدخول' },
    { key: 'other', fr: '📝 Autre motif (préciser ci-dessous)', ar: '📝 سبب آخر (وضّح في الأسفل)' },
  ];

  let currentConv = null;
  let currentViewer = null;
  let currentLang = 'fr';
  let partsCache = [];
  let selectedWaitReason = 'missing_part';
  let bar = null;
  let doneBadge = null;
  let waitDialog = null;
  let resolveDialog = null;
  let afterPhotoData = '';

  const useProxy = !!window.location.hostname && !['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
  const chatUrl = (query = '') => useProxy
    ? `api/mia_guest_assignment.php?resource=messages${query ? '&' + query : ''}`
    : `api/mia_incident_chat.php${query ? '?' + query : ''}`;
  const reqHeaders = extra => ({
    ...(currentViewer ? { 'X-MIA-Expected-User': String(currentViewer.id) } : {}),
    ...extra,
  });

  const tr = (fr, ar) => currentLang === 'ar' ? ar : fr;
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function ensureUI() {
    const task = document.querySelector('#task');
    if (!task || bar) return;

    bar = document.createElement('div');
    bar.className = 'iw-bar';
    bar.hidden = true;
    bar.innerHTML = `
      <button type="button" class="iw-btn iw-start" data-iw="start"></button>
      <button type="button" class="iw-btn iw-wait" data-iw="wait"></button>
      <button type="button" class="iw-btn iw-resolve" data-iw="resolve"></button>
    `;
    task.append(bar);

    doneBadge = document.createElement('div');
    doneBadge.className = 'iw-done';
    doneBadge.hidden = true;
    task.append(doneBadge);

    waitDialog = document.createElement('dialog');
    waitDialog.className = 'iw-dialog';
    waitDialog.innerHTML = `
      <form id="iwWaitForm">
        <div class="iw-head"><h3></h3><button type="button" class="iw-close" aria-label="Fermer">×</button></div>
        <div class="iw-reasons"></div>
        <div class="iw-field" style="margin-top:12px">
          <span data-lbl="waitNote"></span>
          <textarea name="waiting_note" rows="2" maxlength="500"></textarea>
        </div>
        <p class="iw-msg" role="alert"></p>
        <button type="submit" class="iw-submit iw-submit-wait"></button>
      </form>
    `;
    document.body.append(waitDialog);

    resolveDialog = document.createElement('dialog');
    resolveDialog.className = 'iw-dialog';
    resolveDialog.innerHTML = `
      <form id="iwResolveForm">
        <div class="iw-head"><h3></h3><button type="button" class="iw-close" aria-label="Fermer">×</button></div>
        <div class="iw-tech-pill" id="iwTechPill"></div>
        <div class="iw-grid-2">
          <label class="iw-field"><span data-lbl="location"></span><input type="text" name="location" maxlength="120" required></label>
          <label class="iw-field"><span data-lbl="service"></span><input type="text" name="service_type" maxlength="120" required></label>
        </div>
        <div class="iw-field">
          <span data-lbl="action"></span>
          <div class="iw-chips"></div>
          <textarea name="action_done" rows="2" maxlength="1000" required></textarea>
        </div>
        <div class="iw-field">
          <span data-lbl="parts"></span>
          <div id="iwPartsList"></div>
          <div class="iw-part-actions">
            <button type="button" class="iw-add-part" id="iwAddPart"></button>
            <button type="button" class="iw-add-part" id="iwAddManualPart"></button>
          </div>
        </div>
        <div class="iw-field">
          <span data-lbl="photo"></span>
          <input id="iwPhotoInput" type="file" accept="image/jpeg,image/png,image/webp" capture="environment">
        </div>
        <label class="iw-check"><input type="checkbox" name="zone_cleaned" checked><span data-lbl="clean"></span></label>
        <p class="iw-msg" role="alert"></p>
        <button type="submit" class="iw-submit"></button>
      </form>
    `;
    document.body.append(resolveDialog);

    waitDialog.querySelector('.iw-close').addEventListener('click', () => waitDialog.close());
    resolveDialog.querySelector('.iw-close').addEventListener('click', () => resolveDialog.close());

    bar.addEventListener('click', async e => {
      const btn = e.target.closest('[data-iw]');
      if (!btn || !currentConv) return;
      const mode = btn.dataset.iw;
      if (mode === 'start') await submitProgress({ status: 'in_progress' }, btn);
      if (mode === 'wait') openWait();
      if (mode === 'resolve') await openResolve();
    });

    waitDialog.querySelector('.iw-reasons').addEventListener('click', e => {
      const btn = e.target.closest('[data-reason]');
      if (!btn) return;
      selectedWaitReason = btn.dataset.reason;
      waitDialog.querySelectorAll('.iw-reason-btn').forEach(b => b.classList.toggle('active', b === btn));
    });

    waitDialog.querySelector('#iwWaitForm').addEventListener('submit', async e => {
      e.preventDefault();
      const form = e.currentTarget;
      const msg = waitDialog.querySelector('.iw-msg');
      msg.textContent = '';
      const note = form.elements.waiting_note.value.trim();
      const ok = await submitProgress({
        status: 'waiting',
        waiting_reason: selectedWaitReason || 'other',
        waiting_note: note,
      }, form.querySelector('.iw-submit'), msg);
      if (ok) waitDialog.close();
    });

    resolveDialog.querySelector('.iw-chips').addEventListener('click', e => {
      const chip = e.target.closest('.iw-chip');
      if (!chip) return;
      resolveDialog.querySelectorAll('.iw-chip').forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      resolveDialog.querySelector('[name="action_done"]').value = chip.textContent;
    });

    resolveDialog.querySelector('#iwAddPart').addEventListener('click', () => addPartRow());
    resolveDialog.querySelector('#iwAddManualPart').addEventListener('click', () => addManualPartRow());

    resolveDialog.querySelector('#iwPartsList').addEventListener('click', e => {
      if (e.target.closest('.iw-part-remove')) e.target.closest('.iw-part-row').remove();
    });

    resolveDialog.querySelector('#iwPhotoInput').addEventListener('change', e => {
      afterPhotoData = '';
      const file = e.target.files?.[0];
      if (!file) return;
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
        e.target.value = '';
        resolveDialog.querySelector('.iw-msg').textContent = tr('Photo JPG/PNG/WebP max 5 Mo.', 'صورة JPG/PNG/WebP بحد أقصى 5 ميغابايت.');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => { afterPhotoData = String(reader.result || ''); };
      reader.readAsDataURL(file);
    });

    resolveDialog.querySelector('#iwResolveForm').addEventListener('submit', async e => {
      e.preventDefault();
      const form = e.currentTarget;
      const msg = resolveDialog.querySelector('.iw-msg');
      msg.textContent = '';
      const actionDone = form.elements.action_done.value.trim();
      if (actionDone.length < 2) {
        msg.textContent = tr('Indiquez le travail effectué.', 'حدد العمل المنجز.');
        return;
      }
      const parts = [...resolveDialog.querySelectorAll('.iw-part-row[data-kind="stock"]')].map(row => ({
        item_id: Number(row.querySelector('select').value),
        quantity: Number(row.querySelector('input').value),
      })).filter(p => p.item_id > 0 && p.quantity > 0);
      const manualParts = [...resolveDialog.querySelectorAll('.iw-part-row[data-kind="manual"]')].map(row => ({
        name: row.querySelector('input[type="text"]').value.trim(),
        quantity: Number(row.querySelector('input[type="number"]').value) || 1,
      })).filter(p => p.name.length > 0 && p.quantity > 0);
      const ok = await submitProgress({
        status: 'resolved',
        location: form.elements.location.value.trim(),
        service_type: form.elements.service_type.value.trim(),
        action_done: actionDone,
        parts,
        manual_parts: manualParts,
        zone_cleaned: form.elements.zone_cleaned.checked,
        after_photo: afterPhotoData,
      }, form.querySelector('.iw-submit'), msg);
      if (ok) resolveDialog.close();
    });
  }

  function addPartRow() {
    const list = resolveDialog.querySelector('#iwPartsList');
    const row = document.createElement('div');
    row.className = 'iw-part-row';
    row.dataset.kind = 'stock';
    const opts = partsCache.map(p => `<option value="${Number(p.id)}">${esc(p.name)} (${Number(p.quantity)} ${esc(p.unit)})</option>`).join('');
    row.innerHTML = `<select><option value="">${tr('Choisir une pièce…', 'اختر قطعة…')}</option>${opts}</select><input type="number" min="0.1" step="0.1" value="1" aria-label="Quantité"><button type="button" class="iw-part-remove" aria-label="Retirer">×</button>`;
    list.append(row);
  }

  function addManualPartRow() {
    const list = resolveDialog.querySelector('#iwPartsList');
    const row = document.createElement('div');
    row.className = 'iw-part-row';
    row.dataset.kind = 'manual';
    row.innerHTML = `<input type="text" maxlength="120" placeholder="${tr('Nom de la pièce…', 'اسم القطعة المستعملة…')}"><input type="number" min="1" step="1" value="1" aria-label="Quantité"><button type="button" class="iw-part-remove" aria-label="Retirer">×</button>`;
    list.append(row);
  }

  function openWait() {
    selectedWaitReason = 'missing_part';
    waitDialog.querySelector('h3').textContent = tr('Motif d’attente', 'سبب الانتظار');
    waitDialog.querySelector('[data-lbl="waitNote"]').textContent = tr('Explication manuelle (optionnel)', 'توضيح إضافي (اختياري)');
    waitDialog.querySelector('[name="waiting_note"]').value = '';
    waitDialog.querySelector('[name="waiting_note"]').placeholder = tr('Ex. pièce non disponible au stock, chambre occupée jusqu’à 16h…', 'مثال: القطعة غير متوفرة حالياً أو الغرفة مشغولة حتى الساعة 16:00…');
    waitDialog.querySelector('.iw-submit-wait').textContent = tr('Confirmer la mise en attente', 'تأكيد حالة الانتظار');
    waitDialog.querySelector('.iw-msg').textContent = '';
    waitDialog.querySelector('.iw-reasons').innerHTML = WAIT_REASONS.map(r => `<button type="button" class="iw-reason-btn${r.key === selectedWaitReason ? ' active' : ''}" data-reason="${r.key}">${esc(tr(r.fr, r.ar))}</button>`).join('');
    waitDialog.showModal();
  }

  async function openResolve() {
    const techName = currentConv?.technician_name || currentViewer?.name || '';
    const room = currentConv?.room_number ? `${tr('Chambre', 'الغرفة')} ${currentConv.room_number}` : '';
    resolveDialog.querySelector('h3').textContent = tr('Terminer l’intervention', 'تأكيد إنجاز التدخل');
    resolveDialog.querySelector('#iwTechPill').textContent = `${tr('Intervenant :', 'الموظف المنفذ:')} ${techName}`;
    resolveDialog.querySelector('[data-lbl="location"]').textContent = tr('Lieu / Chambre', 'المكان / الغرفة');
    resolveDialog.querySelector('[data-lbl="service"]').textContent = tr('Type de service', 'نوع الخدمة');
    resolveDialog.querySelector('[name="location"]').value = room;
    resolveDialog.querySelector('[name="service_type"]').value = currentConv?.incident_type || '';
    resolveDialog.querySelector('[data-lbl="action"]').textContent = tr('Travail effectué', 'العمل المنجز');
    resolveDialog.querySelector('[data-lbl="parts"]').textContent = tr('Pièces de rechange utilisées', 'قطع الغيار المستعملة');
    resolveDialog.querySelector('#iwAddPart').textContent = tr('+ Du stock', '+ من المخزون');
    resolveDialog.querySelector('#iwAddManualPart').textContent = tr('+ Saisie manuelle', '+ إضافة قطعة يدوياً');
    resolveDialog.querySelector('[data-lbl="photo"]').textContent = tr('Photo après réparation (optionnel)', 'صورة بعد الإصلاح (اختياري)');
    resolveDialog.querySelector('[data-lbl="clean"]').textContent = tr('Zone nettoyée', 'تم تنظيف المكان');
    resolveDialog.querySelector('.iw-submit').textContent = tr('Confirmer la fin ✓', 'تأكيد الإنجاز ✓');
    resolveDialog.querySelector('[name="action_done"]').value = '';
    resolveDialog.querySelector('[name="action_done"]').placeholder = tr('Ex. joint changé...', 'مثال: تم استبدال الصنبور...');
    resolveDialog.querySelector('#iwPartsList').innerHTML = '';
    resolveDialog.querySelector('#iwPhotoInput').value = '';
    resolveDialog.querySelector('.iw-msg').textContent = '';
    afterPhotoData = '';
    resolveDialog.querySelector('.iw-chips').innerHTML = QUICK_ACTIONS.map(a => `<button type="button" class="iw-chip">${esc(tr(a.fr, a.ar))}</button>`).join('');

    try {
      const r = await fetch(chatUrl(`id=${encodeURIComponent(currentConv.id)}&action=parts`), {
        cache: 'no-store',
        headers: reqHeaders({}),
      });
      const j = await r.json();
      partsCache = Array.isArray(j.data?.parts) ? j.data.parts : [];
    } catch { partsCache = []; }
    resolveDialog.querySelector('#iwAddPart').hidden = partsCache.length === 0;
    resolveDialog.showModal();
  }

  async function submitProgress(payload, btn, errEl) {
    if (!currentConv) return false;
    if (btn) btn.disabled = true;
    try {
      const r = await fetch(chatUrl(''), {
        method: 'POST',
        headers: reqHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ action: 'update_progress', id: Number(currentConv.id), ...payload }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.success) {
        const msg = j.error || tr('Action impossible.', 'تعذر تنفيذ العملية.');
        if (errEl) errEl.textContent = msg;
        else alert(msg);
        return false;
      }
      location.reload();
      return true;
    } catch (ex) {
      const msg = (ex && ex.message && !/fetch/i.test(ex.message))
        ? ex.message
        : tr('Erreur réseau.', 'خطأ في الاتصال.');
      if (errEl) errEl.textContent = msg;
      else alert(msg);
      return false;
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function renderBar() {
    ensureUI();
    if (!bar || !currentConv || !currentViewer) return;
    const isManager = ['super_admin', 'general_manager', 'group_admin', 'tech_manager', 'technical_responsible'].includes(currentViewer.role);
    const isAssignee = Number(currentConv.assigned_user_id) === Number(currentViewer.id);
    const reqStatus = currentConv.request_status || 'new';
    const closed = ['resolved', 'cancelled'].includes(reqStatus);

    doneBadge.hidden = reqStatus !== 'resolved';
    doneBadge.textContent = tr('✓ Intervention terminée', '✓ تم إنجاز التدخل');

    const canAct = (isAssignee || isManager) && !closed && (!!currentConv.acknowledged_at || isManager);
    bar.hidden = !canAct;
    if (!canAct) return;

    const started = reqStatus === 'in_progress' || reqStatus === 'waiting';
    bar.querySelector('[data-iw="start"]').hidden = started;
    bar.querySelector('[data-iw="wait"]').hidden = !started;
    bar.querySelector('[data-iw="resolve"]').hidden = !started;
    bar.querySelector('[data-iw="start"]').textContent = tr('📋 Pris en charge — Démarrer', '📋 تم الاطلاع على الطلب — بدء العمل');
    bar.querySelector('[data-iw="wait"]').textContent = tr('🟠 En attente', '🟠 في الانتظار');
    bar.querySelector('[data-iw="resolve"]').textContent = tr('🟢 Terminé ✓', '🟢 تم الإنجاز ✓');
  }

  document.addEventListener('mia:conversation-rendered', e => {
    currentConv = e.detail?.conversation || null;
    currentViewer = e.detail?.viewer || null;
    currentLang = e.detail?.language === 'ar' ? 'ar' : 'fr';
    renderBar();
  });
})();
