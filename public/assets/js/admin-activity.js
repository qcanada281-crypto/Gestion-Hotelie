(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const state = { lang: localStorage.getItem('miaLanguage') === 'ar' ? 'ar' : 'fr', data: null, details: new Map(), pages: { security: 1, changes: 1, operations: 1, system: 1 }, filters: null, busy: false, category: null };
  const copy = {
    fr: { title:'Centre de contrôle',back:'← Vue générale',home:'Accueil',kicker:'ADMINISTRATION SÉCURISÉE',heading:'Centre de contrôle d’activité',intro:'Les accès, modifications et opérations sont séparés pour une lecture immédiate.',lock:'Journal protégé',lockCopy:'Lecture seule · Super admin',from:'Du',to:'Au',actor:'Utilisateur',search:'Rechercher',searchPlace:'Action, référence…',refresh:'Actualiser',all:'Tous',security:'Accès & sécurité',changes:'Modifications',operations:'Opérations terrain',system:'Clients & système',securityDesc:'Connexions, sorties et événements de sécurité.',changesDesc:'Créations, mises à jour et changements de statut.',operationsDesc:'Maintenance, stock, relevés et opérations de terrain.',systemDesc:'Demandes clients et événements système.',time:'Date & heure',person:'Utilisateur',event:'Événement',target:'Cible / référence',result:'Résultat',origin:'Origine',detail:'Détail',more:'Afficher plus',empty:'Aucune activité dans cette section.',success:'Réussi',failed:'Échec',limited:'Information limitée',detailKicker:'DÉTAIL DE L’ÉVÉNEMENT',actorDetail:'Exécuté par',reference:'Référence',raw:'Code système',metadata:'Informations',close:'Fermer',unknown:'Système' },
    ar: { title:'مركز التحكم',back:'الرئيسية ←',home:'الرئيسية',kicker:'إدارة محمية',heading:'مركز مراقبة النشاط',intro:'تم فصل الولوج والتعديلات والعمليات لقراءة واضحة وفورية.',lock:'سجل محمي',lockCopy:'للقراءة فقط · مسؤول رئيسي',from:'من',to:'إلى',actor:'المستخدم',search:'بحث',searchPlace:'عملية أو مرجع…',refresh:'تحديث',all:'الكل',security:'الدخول والأمان',changes:'التعديلات',operations:'العمليات الميدانية',system:'العملاء والنظام',securityDesc:'الدخول والخروج وأحداث الأمان.',changesDesc:'الإنشاء والتحديث وتغيير الحالة.',operationsDesc:'الصيانة والمخزون والقراءات والعمليات الميدانية.',systemDesc:'طلبات الضيوف وأحداث النظام.',time:'التاريخ والوقت',person:'المستخدم',event:'الحدث',target:'العنصر / المرجع',result:'النتيجة',origin:'المصدر',detail:'التفاصيل',more:'إظهار المزيد',empty:'لا يوجد نشاط في هذا القسم.',success:'ناجح',failed:'فشل',limited:'معلومات محدودة',detailKicker:'تفاصيل الحدث',actorDetail:'تم بواسطة',reference:'المرجع',raw:'رمز النظام',metadata:'معلومات',close:'إغلاق',unknown:'النظام' }
  };
  const t = key => copy[state.lang][key] || key;
  const labels = {
    'auth.login_succeeded':['Connexion réussie','تم تسجيل الدخول'], 'auth.login_failed':['Tentative de connexion refusée','محاولة دخول مرفوضة'], 'auth.logout':['Déconnexion','تم تسجيل الخروج'],
    'settings.updated':['Paramètres mis à jour','تم تحديث الإعدادات'], 'stock.movement':['Mouvement de stock','حركة مخزون'], 'utility_reading.recorded':['Relevé de compteur enregistré','تم تسجيل قراءة العداد'],
    'guest_request.created':['Demande client créée','تم إنشاء طلب عميل'], 'pms.event':['Événement PMS','حدث نظام PMS'], 'field_round.started':['Ronde terrain démarrée','تم بدء جولة ميدانية'],
    'equipment.created':['Équipement créé','تمت إضافة معدة'], 'equipment.updated':['Équipement modifié','تم تعديل معدة'], 'technical_lot.created':['Lot technique créé','تمت إضافة قسم تقني'], 'technical_lot.updated':['Lot technique modifié','تم تعديل قسم تقني'], 'weekly_shift.save':['Horaire hebdomadaire enregistré','تم حفظ وردية أسبوعية'], 'weekly_shift.archive':['Horaire hebdomadaire désactivé','تم تعطيل وردية أسبوعية']
  };
  const cards = [...document.querySelectorAll('.summary-card')];
  function selectCategory(category) {
    state.category = category;
    cards.forEach(card => {
      const key = card.dataset.category;
      card.setAttribute('aria-pressed', String(category === key));
      const panel = $('#panel-' + key);
      if (panel) panel.hidden = !!category && category !== key;
    });
    $('#showAll').setAttribute('aria-pressed', String(!category));
  }
  cards.forEach(card => card.addEventListener('click', () => {
    selectCategory(state.category === card.dataset.category ? null : card.dataset.category);
  }));
  $('#showAll').addEventListener('click', () => selectCategory(null));
  function label(action) { const known=labels[action]; if(known) return known[state.lang==='ar'?1:0]; return action.replace(/[._]/g,' ').replace(/\b\w/g, letter => letter.toUpperCase()); }
  function setLanguage() {
    const ar = state.lang === 'ar'; document.documentElement.lang = ar ? 'ar' : 'fr'; document.documentElement.dir = ar ? 'rtl' : 'ltr'; document.title = `${t('heading')} · MIA HOTELS`;
    $('#summaryTitle').textContent=ar?'السجل حسب الفئة':'Journal par catégorie';
    $('.summary-strip').setAttribute('aria-label',$('#summaryTitle').textContent);
    $('#showAll').textContent=ar?'جميع الفئات':'Toutes les catégories';
    const allActors = $('#actor option[value=""]');
    if (allActors) allActors.textContent = t('all');
    $('#pageTitle').textContent=t('title'); $('#backHome').textContent=t('back'); $('#returnHome').textContent=t('home'); $('#introKicker').textContent=t('kicker'); $('#activityHeading').textContent=t('heading'); $('#introCopy').textContent=t('intro'); $('#lockTitle').textContent=t('lock'); $('#lockCopy').textContent=t('lockCopy'); $('#fromLabel').textContent=t('from'); $('#toLabel').textContent=t('to'); $('#actorLabel').textContent=t('actor'); $('#searchLabel').textContent=t('search'); $('#search').placeholder=t('searchPlace'); $('#refreshLabel').textContent=t('refresh'); $('#langButton').textContent=ar?'FR':'AR'; $('#detailKicker').textContent=t('detailKicker');
    ['security','changes','operations','system'].forEach(key => { $(`#${key}Summary`).textContent=t(key); });
  }
  function result(item) { if (item.action === 'auth.login_failed') return t('failed'); if (item.action === 'auth.login_succeeded') return t('success'); return state.lang === 'ar' ? 'مسجّل' : 'Journalisé'; }
  function target(item) { return item.entity_id ? `${item.entity_type || '—'} #${item.entity_id}` : (item.entity_type || '—'); }
  function time(value) { try { return new Intl.DateTimeFormat(state.lang==='ar'?'ar-MA':'fr-FR',{dateStyle:'short',timeStyle:'medium'}).format(new Date(value)); } catch { return value || '—'; } }
  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function activityRow(item, security) {
    const row = element('tr');
    row.dataset.detailId = item.id;
    const event = element('td', null, 'event-main');
    event.append(element('b', label(item.action)), element('small', item.action));
    const outcome = element('td');
    const failed = item.action === 'auth.login_failed';
    outcome.append(element('span', result(item), failed ? 'event-result failed' : 'event-result'));
    const detail = element('td');
    const button = element('button', t('detail'), 'event-detail');
    button.type = 'button';
    button.dataset.detailId = item.id;
    detail.append(button);
    row.append(element('td', time(item.created_at)), element('td', item.actor_name || t('unknown')),
      event, element('td', security ? item.ip_address || '—' : target(item)), outcome, detail);
    return row;
  }
  function activityTable(items, security) {
    const table = element('table', null, 'activity-table');
    const columns = ['time', 'person', 'event', security ? 'origin' : 'target', 'result', 'detail'];
    const headings = element('tr');
    headings.append(...columns.map(key => element('th', t(key), key === 'detail' ? 'sr-only' : '')));
    const head = element('thead');
    head.append(headings);
    const body = element('tbody');
    if (items.length) {
      for (const item of items) body.append(activityRow(item, security));
    } else {
      const row = element('tr');
      const empty = element('td', t('empty'), 'panel-empty');
      empty.colSpan = columns.length;
      row.append(empty);
      body.append(row);
    }
    table.append(head, body);
    return table;
  }
  function renderSection(card) {
    const { category } = card.dataset;
    const items = state.data.categories[category] || [];
    const count = Number(state.data.totals[category]) || 0;
    const panel = element('article', null, `activity-panel panel-${category}`);
    panel.id = `panel-${category}`;
    const header = element('header', null, 'panel-heading');
    const mark = card.querySelector('.summary-icon').cloneNode(true);
    mark.className = `category-mark category-${category}`;
    const title = element('div');
    title.append(element('h2', t(category)), element('p', t(`${category}Desc`)));
    header.append(mark, title, element('span', count, 'category-count'));
    const wrap = element('div', null, 'activity-table-wrap');
    wrap.append(activityTable(items, category === 'security'));
    panel.append(header, wrap);
    if (count > items.length) {
      const more = element('button', `${t('more')} (${count - items.length})`, 'panel-more');
      more.type = 'button';
      more.dataset.more = category;
      panel.append(more);
    }
    return panel;
  }
  function render() {
    if (!state.data) return;
    state.details.clear();
    for (const card of cards) {
      const { category } = card.dataset;
      for (const item of state.data.categories[category] || []) state.details.set(String(item.id), item);
      $(`#${category}Total`).textContent = Number(state.data.totals[category]) || 0;
      card.disabled = false;
    }
    $('#activitySections').replaceChildren(...cards.map(renderSection));
    selectCategory(state.category);
  }
  function openDetail(id) {
    const item=state.details.get(String(id)); if(!item) return; $('#detailTitle').textContent=label(item.action);
    const info=[[t('time'),time(item.created_at)],[t('actorDetail'),item.actor_name||t('unknown')],[t('reference'),target(item)],[t('raw'),item.action]];
    if(item.ip_address)info.push([t('origin'),item.ip_address]); const metadata=Object.entries(item.metadata||{}).filter(([key])=>!['password','token','csrf'].includes(key));
    if(metadata.length)metadata.forEach(([key,value])=>info.push([key.replace(/[_-]/g,' '),typeof value==='object'?JSON.stringify(value):String(value)])); else info.push([t('metadata'),t('limited')]);
    $('#detailBody').replaceChildren(...info.map(([key, value]) => {
      const pair = element('div');
      pair.append(element('dt', key), element('dd', value));
      return pair;
    }));
    $('#activityDetail').showModal();
  }
  async function load() {
    $('#message').textContent=''; const query=new URLSearchParams({view:'grouped',limit:'20'}); ['from','to','actor','search'].forEach(key=>{const value=$(`#${key}`).value.trim();if(value)query.set(key==='actor'?'actor_id':key,value);});
    const response=await fetch(`api/mia_audit.php?${query}`); const json=await response.json(); if(!response.ok)throw new Error(json.error||'Audit indisponible'); state.data=json.data;state.filters=query;state.pages={security:1,changes:1,operations:1,system:1};
    const actor = $('#actor'), selected = actor.value;
    actor.replaceChildren(new Option(t('all'), ''), ...(json.data.actors || []).map(person =>
      new Option(person.name ?? '', String(person.id))));
    actor.value = selected;
    render();
  }
  $('#activityFilters').addEventListener('submit', event=>{event.preventDefault();load().catch(error=>$('#message').textContent=error.message);});
  $('#langButton').addEventListener('click',()=>{state.lang=state.lang==='ar'?'fr':'ar';localStorage.setItem('miaLanguage',state.lang);setLanguage();render();});
  $('#activitySections').addEventListener('click',async event=>{const more=event.target.closest('[data-more]');if(more){if(state.busy)return;const category=more.dataset.more,query=new URLSearchParams(state.filters);query.set('category',category);query.set('page',String(state.pages[category]+1));state.busy=true;more.disabled=true;try{const response=await fetch(`api/mia_audit.php?${query}`),json=await response.json();if(!response.ok)throw new Error(json.error||'Audit indisponible');state.data.categories[category].push(...json.data.categories[category]);state.pages[category]++;state.data.totals=json.data.totals;render();}catch(error){$('#message').textContent=error.message;more.disabled=false;}finally{state.busy=false;}return;}const detail=event.target.closest('[data-detail-id]');const row=event.target.closest('tr[data-detail-id]');const id=detail?.dataset.detailId || row?.dataset.detailId;if(id)openDetail(id);});
  $('#closeDetail').addEventListener('click',()=>$('#activityDetail').close()); $('#activityDetail').addEventListener('click',event=>{if(event.target===$('#activityDetail'))$('#activityDetail').close();});
  setLanguage(); load().catch(error=>$('#message').textContent=error.message);
})();
