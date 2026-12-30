(() => {
  'use strict';
  const routes = {
    employee: 'employees', equipment: 'equipment', reading: 'electricity-meters',
    planning: 'planning', stock: 'inventory'
  };
  const ordersApi = 'api/mia_work_orders.php';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c =>
    ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
  const tr = (fr, ar) => document.documentElement.lang === 'ar' ? ar : fr;
  const status = code => ({
    new: tr('Nouveau','جديد'), assigned: tr('Affecté','مُسند'), accepted: tr('Accepté','مقبول'),
    in_progress: tr('En cours','قيد التنفيذ'), waiting: tr('En attente','في الانتظار'),
    resolved: tr('Résolu','تم الحل'), closed: tr('Clôturé','مغلق'), cancelled: tr('Annulé','ملغى')
  })[code] || code;
  const verb = code => ({
    assigned: tr('Assigner','تعيين تقني'), accepted: tr('Accepter','قبول'),
    in_progress: tr('Mettre en cours','بدء التنفيذ'), waiting: tr('Mettre en attente','وضع في الانتظار'),
    resolved: tr('Résoudre','تسجيل الحل'), closed: tr('Clôturer','إغلاق نهائي'),
    cancelled: tr('Annuler l’intervention','إلغاء التدخل')
  })[code] || code;

  async function request(url, options) {
    const response = await fetch(url, {cache:'no-store', ...options});
    const result = await response.json();
    if (!response.ok || !result.success) throw Error(result.error || tr('Opération impossible.','تعذرت العملية.'));
    return result.data;
  }

  function select(label, name, rows, display, required = false) {
    const empty = required ? tr('Choisir…','اختر…') : tr('Facultatif','اختياري');
    return `<label>${label}<select name="${name}" ${required?'required':''}>
      <option value="">${empty}</option>${rows.map(row =>
        `<option value="${Number(row.id)}">${esc(display(row))}</option>`).join('')}</select></label>`;
  }
  const technicians = (rows, required) => select(tr('Technicien','التقني'), 'assigned_technician_id',
    rows, p => [p.name, p.specialty].filter(Boolean).join(' · '), required);
  function createForm({items,locations,lots}, team) {
    return `<form class="ha-form">
      <label>${tr('Titre de l’intervention','عنوان التدخل')}<input name="title" minlength="3" maxlength="160" required></label>
      <label>${tr('Priorité','الأولوية')}<select name="priority">
        <option value="P1">P1 · ${tr('Critique','حرجة')}</option>
        <option value="P2" selected>P2 · ${tr('Élevée','عالية')}</option>
        <option value="P3">P3 · ${tr('Standard','عادية')}</option></select></label>
      ${select(tr('Équipement','المعدة'),'equipment_id',items,e=>e.internal_code+' · '+e.name)}
      ${select(tr('Lot technique','القسم التقني'),'lot_id',lots,l=>l.code+' · '+tr(l.name_fr,l.name_ar||l.name_fr))}
      ${locations.length ? select(tr('Localisation','الموقع'),'location_id',locations,l=>l.name,true) :
        `<label>${tr('Localisation','الموقع')}<select name="location"><option value="Chambres">${tr('Chambres','الغرف')}</option><option value="Réception">${tr('Réception','الاستقبال')}</option><option value="Restaurant">${tr('Restaurant','المطعم')}</option></select></label>`}
      ${technicians(team,false)}
      <label>${tr('Description et emplacement précis','الوصف والموقع الدقيق')}<textarea name="description" rows="3"></textarea></label>
      <button type="submit">${tr('Créer l’intervention','إنشاء التدخل')}</button>
    </form>`;
  }

  function transitionFields(code, team) {
    const note = (key,label) => `<label>${label}<textarea name="${key}" rows="2" required minlength="3"></textarea></label>`;
    if (code === 'assigned') return technicians(team,true) +
      (team.length ? '' : `<small>${tr('Aucun technicien actif.','لا يوجد تقني نشط.')}</small>`);
    if (code === 'waiting') return note('waiting_reason',tr('Motif de l’attente','سبب الانتظار'));
    if (code === 'cancelled') return note('cancellation_reason',tr('Motif de l’annulation','سبب الإلغاء'));
    if (code === 'resolved') return note('cause',tr('Cause de la panne','سبب العطل')) +
      note('action_done',tr('Travaux réalisés','الأعمال المنجزة')) +
      `<label>${tr('Pièces utilisées (facultatif)','قطع الغيار المستعملة (اختياري)')}<input name="parts_used"></label>`;
    return '';
  }

  function detailView(order, events) {
    const facts = [
      [tr('Localisation','الموقع'),order.location_name], [tr('Technicien','التقني'),order.technician_name || tr('Non affecté','غير مسند')],
      [tr('Équipement','المعدة'),order.equipment_name], [tr('Lot','القسم'),order.lot_code],
      [tr('Création','تاريخ الإنشاء'),order.created_at], [tr('Échéance','الموعد النهائي'),order.resolution_due_at],
      [tr('Motif de l’attente','سبب الانتظار'),order.waiting_reason], [tr('Cause','السبب'),order.cause],
      [tr('Travaux réalisés','الأشغال المنجزة'),order.action_done], [tr('Pièces','القطع'),order.parts_used],
      [tr('Motif de l’annulation','سبب الإلغاء'),order.cancellation_reason]
    ];
    const photo = order.guest_photo_url ? `<a href="api/mia_media.php?type=order_guest&id=${Number(order.id)}" target="_blank" rel="noopener">${tr('Photo du client','صورة الزبون')}</a>` : '';
    return `<div class="ha-summary"><strong>${esc(order.priority)} · ${esc(status(order.status))}</strong>
      <p dir="auto">${esc(order.description)}</p>${photo}</div>
      <dl>${facts.filter(([,v])=>v).map(([k,v])=>`<div><dt>${k}</dt><dd dir="auto">${esc(v)}</dd></div>`).join('')}</dl>
      ${order.allowed_transitions?.length ? `<form class="ha-form ha-transition">
        <label>${tr('Action','الإجراء')}<select name="to_status">${order.allowed_transitions.map(s=>
          `<option value="${esc(s)}">${esc(verb(s))}</option>`).join('')}</select></label>
        <div class="ha-fields"></div><button type="submit"></button></form>` : ''}
      <h3>${tr('Historique','السجل')}</h3>
      <ol>${events.map(e=>`<li><strong>${esc(status(e.to_status))}</strong>
        <small>${esc(e.created_at)} · ${esc(e.user_name||'—')}</small><span dir="auto">${esc(e.comment)}</span></li>`).join('') ||
          `<li>${tr('Aucun événement.','لا توجد أحداث.')}</li>`}</ol>
      <nav><a href="messages.html">${tr('Messages','الرسائل')}</a><a href="dashboard.html#work-orders">${tr('Tous les ordres','جميع الأوامر')}</a></nav>`;
  }

  window.MiaActions = async function(kind, order, context) {
    if (Object.hasOwn(routes,kind)) {
      location.href = routes[kind] + '.html?quick=add';
      return;
    }
    if (document.querySelector('.ha-drawer')) return;
    const create = kind === 'create';
    const drawer = document.createElement('dialog');
    drawer.className = 'ha-drawer';
    drawer.setAttribute('aria-labelledby','ha-title');
    drawer.innerHTML = `<div class="ha-head"><div>
        <small>${esc(create ? context.data.hotel : order.number)}</small>
        <h2 id="ha-title">${create ? tr('Créer une intervention','إنشاء تدخل') : esc(order.title)}</h2></div>
        <button type="button" aria-label="${tr('Fermer','إغلاق')}">×</button></div>
        <div class="ha-body"><div class="ha-content" aria-live="polite">${tr('Chargement…','جارٍ التحميل…')}</div>
        <p class="ha-error" role="alert"></p></div>`;
    document.body.append(drawer);
    const close = drawer.querySelector('button');
    let saving = false;
    close.onclick = () => drawer.close();
    drawer.oncancel = event => { if (saving) event.preventDefault(); };
    drawer.onclose = () => drawer.remove();
    drawer.showModal();
    const content = drawer.querySelector('.ha-content');
    const error = drawer.querySelector('.ha-error');
    const failure = e => {
      error.textContent = e instanceof TypeError || e instanceof SyntaxError
        ? tr('Vérifiez la connexion puis réessayez.','تحقق من الاتصال ثم أعد المحاولة.') : e.message;
      error.scrollIntoView({block:'nearest'});
    };
    try {
      if (create) {
        const [assets,lots] = await Promise.all([request('api/mia_equipment.php'),request('api/mia_lots.php')]);
        if (!drawer.open) return;
        content.innerHTML = createForm(assets,lots.technicians || []);
        const fields = content.querySelector('form').elements;
        fields.equipment_id.onchange = () => {
          const equipment = assets.items.find(x=>Number(x.id)===Number(fields.equipment_id.value));
          fields.lot_id.value = equipment?.lot_id || '';
          fields.lot_id.disabled = !!equipment;
          if (equipment?.location_id && fields.location_id) fields.location_id.value = equipment.location_id;
        };
        fields.namedItem('title').focus();
      } else {
        const data = await request(ordersApi+'?id='+Number(order.id));
        if (!drawer.open) return;
        content.innerHTML = detailView(data.work_order,data.events);
        const action = content.querySelector('[name=to_status]');
        if (action) {
          const team = data.technicians.filter(t=>t.role==='technician');
          action.onchange = () => {
            content.querySelector('.ha-fields').innerHTML = transitionFields(action.value,team);
            const button = content.querySelector('[type=submit]');
            button.textContent = verb(action.value);
            button.disabled = action.value==='assigned' && !team.length;
            button.classList.toggle('ha-danger', action.value==='cancelled');
          };
          action.onchange();
          if (kind==='assign') content.querySelector('[name=assigned_technician_id]')?.focus();
        }
      }
    } catch (e) {
      content.replaceChildren();
      failure(e);
      return;
    }
    const form = content.querySelector('form');
    if (!form) return;
    form.onsubmit = async event => {
      event.preventDefault();
      if (saving) return;
      const payload = Object.fromEntries(new FormData(form));
      if (!create) Object.assign(payload,{action:'transition',id:order.id});
      if (['closed','cancelled'].includes(payload.to_status) &&
          !confirm(tr('Confirmer cette action définitive ?','هل تؤكد هذا الإجراء النهائي؟'))) return;
      const freeze = lock => {
        saving = close.disabled = form.querySelector('[type=submit]').disabled = lock;
        if (form.elements.to_status) form.elements.to_status.disabled = lock;
      };
      freeze(true);
      error.textContent='';
      try {
        const result = await request(ordersApi,{method:'POST',body:JSON.stringify(payload),
          headers:{'Content-Type':'application/json','X-CSRF-Token':context.csrf}});
        document.dispatchEvent(new Event('mia:reload'));
        content.innerHTML = `<div class="ha-summary" role="status"><strong>${esc(result.number || order?.number)}</strong>
          <p>${create?tr('Intervention créée.','تم إنشاء التدخل.'):tr('Modification enregistrée.','تم حفظ التغيير.')}</p></div>`;
        close.focus();
        setTimeout(()=>drawer.close(),1300);
      } catch (e) { failure(e); }
      finally { freeze(false); }
    };
  };
})();
