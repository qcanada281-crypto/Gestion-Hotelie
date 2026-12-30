(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const state = { lang: localStorage.getItem('miaLanguage') || 'fr', data: null, details: new Map(), pages: { security: 1, changes: 1, operations: 1, system: 1 }, filters: null, busy: false, category: null };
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
  function renderSection(category, items) {
    const key = category;
    const mark = $('.summary-card.' + key + ' .summary-icon').innerHTML; const count=state.data.totals[category]; const visible=items; const signal='';
    const columns = category === 'security' ? `<th>${t('time')}</th><th>${t('person')}</th><th>${t('event')}</th><th>${t('origin')}</th><th>${t('result')}</th><th class="sr-only">${t('detail')}</th>` : `<th>${t('time')}</th><th>${t('person')}</th><th>${t('event')}</th><th>${t('target')}</th><th>${t('result')}</th><th class="sr-only">${t('detail')}</th>`;
    const body = visible.length ? visible.map(item => `<tr data-detail-id="${esc(item.id)}"><td>${esc(time(item.created_at))}</td><td>${esc(item.actor_name || t('unknown'))}</td><td class="event-main"><b>${esc(label(item.action))}</b><small>${esc(item.action)}</small></td><td>${category==='security'?esc(item.ip_address || '—'):esc(target(item))}</td><td><span class="event-result ${item.action==='auth.login_failed'?'failed':''}">${esc(result(item))}</span></td><td><button class="event-detail" type="button" data-detail-id="${esc(item.id)}">${t('detail')}</button></td></tr>`).join('') : `<tr><td class="panel-empty" colspan="6">${t('empty')}</td></tr>`;
    return `<article class="activity-panel panel-${category}" id="panel-${category}"><header class="panel-heading"><span class="category-mark category-${key}" aria-hidden="true">${mark}</span><div><h2>${t(key)}</h2><p>${t(`${key}Desc`)}</p></div>${signal}<span class="category-count">${count}</span></header><div class="activity-table-wrap"><table class="activity-table"><thead><tr>${columns}</tr></thead><tbody>${body}</tbody></table></div>${count>items.length?`<button class="panel-more" type="button" data-more="${category}">${t('more')} (${count-items.length})</button>`:''}</article>`;
  }
  function render() {
    if(!state.data) return; const categories={};
    state.details=new Map(); Object.entries(state.data.categories).forEach(([key,items])=>{categories[key]=items;items.forEach(item=>state.details.set(String(item.id),item));});
    ['security','changes','operations','system'].forEach(key=>{ $(`#${key}Total`).textContent=state.data.totals[key]; });
    $('#activitySections').innerHTML=cards.map(({dataset:{category}})=>renderSection(category,categories[category])).join('');
    cards.forEach(card=>card.disabled=false);
    selectCategory(state.category);
  }
  function openDetail(id) {
    const item=state.details.get(String(id)); if(!item) return; $('#detailTitle').textContent=label(item.action);
    const info=[[t('time'),time(item.created_at)],[t('actorDetail'),item.actor_name||t('unknown')],[t('reference'),target(item)],[t('raw'),item.action]];
    if(item.ip_address)info.push([t('origin'),item.ip_address]); const metadata=Object.entries(item.metadata||{}).filter(([key])=>!['password','token','csrf'].includes(key));
    if(metadata.length)metadata.forEach(([key,value])=>info.push([key.replace(/[_-]/g,' '),typeof value==='object'?JSON.stringify(value):String(value)])); else info.push([t('metadata'),t('limited')]);
    $('#detailBody').innerHTML=info.map(([key,value])=>`<div><dt>${esc(key)}</dt><dd>${esc(value)}</dd></div>`).join(''); $('#activityDetail').showModal();
  }
  async function load() {
    $('#message').textContent=''; const query=new URLSearchParams({view:'grouped',limit:'20'}); ['from','to','actor','search'].forEach(key=>{const value=$(`#${key}`).value.trim();if(value)query.set(key==='actor'?'actor_id':key,value);});
    const response=await fetch(`api/mia_audit.php?${query}`); const json=await response.json(); if(!response.ok)throw new Error(json.error||'Audit indisponible'); state.data=json.data;state.filters=query;state.pages={security:1,changes:1,operations:1,system:1};
    const actor=$('#actor'), selected=actor.value; actor.innerHTML=`<option value="">${esc(t('all'))}</option>`+(json.data.actors||[]).map(person=>`<option value="${person.id}">${esc(person.name)}</option>`).join(''); actor.value=selected; render();
  }
  $('#activityFilters').addEventListener('submit', event=>{event.preventDefault();load().catch(error=>$('#message').textContent=error.message);});
  $('#langButton').addEventListener('click',()=>{state.lang=state.lang==='ar'?'fr':'ar';localStorage.setItem('miaLanguage',state.lang);setLanguage();render();});
  $('#activitySections').addEventListener('click',async event=>{const more=event.target.closest('[data-more]');if(more){if(state.busy)return;const category=more.dataset.more,query=new URLSearchParams(state.filters);query.set('category',category);query.set('page',String(state.pages[category]+1));state.busy=true;more.disabled=true;try{const response=await fetch(`api/mia_audit.php?${query}`),json=await response.json();if(!response.ok)throw new Error(json.error||'Audit indisponible');state.data.categories[category].push(...json.data.categories[category]);state.pages[category]++;state.data.totals=json.data.totals;render();}catch(error){$('#message').textContent=error.message;more.disabled=false;}finally{state.busy=false;}return;}const detail=event.target.closest('[data-detail-id]');const row=event.target.closest('tr[data-detail-id]');const id=detail?.dataset.detailId || row?.dataset.detailId;if(id)openDetail(id);});
  $('#closeDetail').addEventListener('click',()=>$('#activityDetail').close()); $('#activityDetail').addEventListener('click',event=>{if(event.target===$('#activityDetail'))$('#activityDetail').close();});
  setLanguage(); load().catch(error=>$('#message').textContent=error.message);
})();
