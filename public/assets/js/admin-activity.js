(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const state = { lang: localStorage.getItem('miaLanguage') || 'fr', data: null, details: new Map(), limits: { security: 8, changes: 8, operations: 8, system: 8 } };
  const copy = {
    fr: { title:'Centre de contrôle',back:'← Vue générale',home:'Accueil',kicker:'ADMINISTRATION SÉCURISÉE',heading:'Centre de contrôle d’activité',intro:'Les accès, modifications et opérations sont séparés pour une lecture immédiate.',lock:'Journal protégé',lockCopy:'Lecture seule · Super admin',from:'Du',to:'Au',actor:'Utilisateur',search:'Rechercher',searchPlace:'Action, référence…',refresh:'Actualiser',all:'Tous',security:'Accès & sécurité',changes:'Modifications',operations:'Opérations terrain',system:'Clients & système',securityDesc:'Connexions, sorties et événements de sécurité.',changesDesc:'Créations, mises à jour et changements de statut.',operationsDesc:'Maintenance, stock, relevés et opérations de terrain.',systemDesc:'Demandes clients et événements système.',time:'Date & heure',person:'Utilisateur',event:'Événement',target:'Cible / référence',result:'Résultat',origin:'Origine',detail:'Détail',more:'Afficher plus',empty:'Aucune activité dans cette section.',success:'Réussi',failed:'Échec',limited:'Information limitée',detailKicker:'DÉTAIL DE L’ÉVÉNEMENT',actorDetail:'Exécuté par',reference:'Référence',raw:'Code système',metadata:'Informations',close:'Fermer',unknown:'Système' },
    ar: { title:'مركز التحكم',back:'الرئيسية ←',home:'الرئيسية',kicker:'إدارة محمية',heading:'مركز مراقبة النشاط',intro:'تم فصل الولوج والتعديلات والعمليات لقراءة واضحة وفورية.',lock:'سجل محمي',lockCopy:'للقراءة فقط · مسؤول رئيسي',from:'من',to:'إلى',actor:'المستخدم',search:'بحث',searchPlace:'عملية أو مرجع…',refresh:'تحديث',all:'الكل',security:'الدخول والأمان',changes:'التعديلات',operations:'العمليات الميدانية',system:'العملاء والنظام',securityDesc:'الدخول والخروج وأحداث الأمان.',changesDesc:'الإنشاء والتحديث وتغيير الحالة.',operationsDesc:'الصيانة والمخزون والقراءات والعمليات الميدانية.',systemDesc:'طلبات الضيوف وأحداث النظام.',time:'التاريخ والوقت',person:'المستخدم',event:'الحدث',target:'العنصر / المرجع',result:'النتيجة',origin:'المصدر',detail:'التفاصيل',more:'إظهار المزيد',empty:'لا يوجد نشاط في هذا القسم.',success:'ناجح',failed:'فشل',limited:'معلومات محدودة',detailKicker:'تفاصيل الحدث',actorDetail:'تم بواسطة',reference:'المرجع',raw:'رمز النظام',metadata:'معلومات',close:'إغلاق',unknown:'النظام' }
  };
  const t = key => copy[state.lang][key] || key;
  const labels = {
    'auth.login_succeeded':['Connexion réussie','تم تسجيل الدخول'], 'auth.login_failed':['Tentative de connexion refusée','محاولة دخول مرفوضة'], 'auth.logout':['Déconnexion','تم تسجيل الخروج'],
    'settings.updated':['Paramètres mis à jour','تم تحديث الإعدادات'], 'stock.movement':['Mouvement de stock','حركة مخزون'], 'utility_reading.recorded':['Relevé de compteur enregistré','تم تسجيل قراءة العداد'],
    'guest_request.created':['Demande client créée','تم إنشاء طلب عميل'], 'pms.event':['Événement PMS','حدث نظام PMS'], 'field_round.started':['Ronde terrain démarrée','تم بدء جولة ميدانية']
  };
  const categoryInfo = { security:['◉','security'], changes:['✦','changes'], operations:['↗','operations'], system:['◌','system'] };
  function label(action) { const known=labels[action]; if(known) return known[state.lang==='ar'?1:0]; return action.replace(/[._]/g,' ').replace(/\b\w/g, letter => letter.toUpperCase()); }
  function setLanguage() {
    const ar = state.lang === 'ar'; document.documentElement.lang = ar ? 'ar' : 'fr'; document.documentElement.dir = ar ? 'rtl' : 'ltr'; document.title = `${t('heading')} · MIA HOTELS`;
    $('#pageTitle').textContent=t('title'); $('#backHome').textContent=t('back'); $('#returnHome').textContent=t('home'); $('#introKicker').textContent=t('kicker'); $('#activityHeading').textContent=t('heading'); $('#introCopy').textContent=t('intro'); $('#lockTitle').textContent=t('lock'); $('#lockCopy').textContent=t('lockCopy'); $('#fromLabel').textContent=t('from'); $('#toLabel').textContent=t('to'); $('#actorLabel').textContent=t('actor'); $('#searchLabel').textContent=t('search'); $('#search').placeholder=t('searchPlace'); $('#refreshLabel').textContent=t('refresh'); $('#langButton').textContent=ar?'FR':'AR'; $('#detailKicker').textContent=t('detailKicker');
    ['security','changes','operations','system'].forEach(key => { $(`#${key}Summary`).textContent=t(key); });
  }
  function result(item) { return item.action === 'auth.login_failed' ? t('failed') : t('success'); }
  function target(item) { return item.entity_id ? `${item.entity_type || '—'} #${item.entity_id}` : (item.entity_type || '—'); }
  function time(value) { try { return new Intl.DateTimeFormat(state.lang==='ar'?'ar-MA':'fr-FR',{dateStyle:'short',timeStyle:'medium'}).format(new Date(value)); } catch { return value || '—'; } }
  function renderSection(category, items) {
    const [mark, key] = categoryInfo[category]; const count=items.length; const visible=items.slice(0,state.limits[category]); const failed=items.filter(item=>item.action==='auth.login_failed').length; const workOrders=items.filter(item=>item.action.startsWith('work_order.')).length; const stock=items.filter(item=>item.action.startsWith('stock.')).length; const readings=items.filter(item=>item.action.startsWith('utility_')).length; const signal=category==='security'?`<div class="panel-signal security-signal"><span>${failed} ${t('failed').toLowerCase()}</span><i></i><span>${count-failed} ${t('success').toLowerCase()}</span></div>`:category==='operations'?`<div class="panel-signal operations-signal"><span>OT ${workOrders}</span><span>Stock ${stock}</span><span>Relevés ${readings}</span></div>`:'';
    const columns = category === 'security' ? `<th>${t('time')}</th><th>${t('person')}</th><th>${t('event')}</th><th>${t('result')}</th><th>${t('origin')}</th><th class="sr-only">${t('detail')}</th>` : `<th>${t('time')}</th><th>${t('person')}</th><th>${t('event')}</th><th>${t('target')}</th><th>${t('result')}</th><th class="sr-only">${t('detail')}</th>`;
    const body = visible.length ? visible.map(item => `<tr data-detail-id="${esc(item.id)}"><td>${esc(time(item.created_at))}</td><td>${esc(item.actor_name || t('unknown'))}</td><td class="event-main"><b>${esc(label(item.action))}</b><small>${esc(item.action)}</small></td><td>${category==='security'?esc(item.ip_address || '—'):esc(target(item))}</td><td><span class="event-result ${item.action==='auth.login_failed'?'failed':''}">${esc(result(item))}</span></td><td><button class="event-detail" type="button" data-detail-id="${esc(item.id)}">${t('detail')}</button></td></tr>`).join('') : `<tr><td class="panel-empty" colspan="6">${t('empty')}</td></tr>`;
    return `<article class="activity-panel panel-${category}" id="panel-${category}"><header class="panel-heading"><span class="category-mark category-${key}" aria-hidden="true">${mark}</span><div><h2>${t(key)}</h2><p>${t(`${key}Desc`)}</p></div>${signal}<span class="category-count">${count}</span></header><div class="activity-table-wrap"><table class="activity-table"><thead><tr>${columns}</tr></thead><tbody>${body}</tbody></table></div>${count>state.limits[category]?`<button class="panel-more" type="button" data-more="${category}">${t('more')} (${count-state.limits[category]})</button>`:''}</article>`;
  }
  function passesSearch(item) { const search=$('#search').value.trim().toLocaleLowerCase(); if(!search) return true; return [item.action,item.actor_name,item.entity_type,item.entity_id,JSON.stringify(item.metadata||{})].join(' ').toLocaleLowerCase().includes(search); }
  function render() {
    if(!state.data) return; const categories={};
    state.details=new Map(); Object.entries(state.data.categories).forEach(([key,items])=>{categories[key]=items.filter(passesSearch);categories[key].forEach(item=>state.details.set(String(item.id),item));});
    ['security','changes','operations','system'].forEach(key=>{ $(`#${key}Total`).textContent=categories[key].length; });
    $('#activitySections').innerHTML=['security','changes','operations','system'].map(key=>renderSection(key,categories[key])).join('');
  }
  function openDetail(id) {
    const item=state.details.get(String(id)); if(!item) return; $('#detailTitle').textContent=label(item.action);
    const info=[[t('time'),time(item.created_at)],[t('actorDetail'),item.actor_name||t('unknown')],[t('reference'),target(item)],[t('raw'),item.action]];
    if(item.ip_address)info.push([t('origin'),item.ip_address]); const metadata=Object.entries(item.metadata||{}).filter(([key])=>!['password','token','csrf'].includes(key));
    if(metadata.length)metadata.forEach(([key,value])=>info.push([key.replace(/[_-]/g,' '),typeof value==='object'?JSON.stringify(value):String(value)])); else info.push([t('metadata'),t('limited')]);
    $('#detailBody').innerHTML=info.map(([key,value])=>`<div><dt>${esc(key)}</dt><dd>${esc(value)}</dd></div>`).join(''); $('#activityDetail').showModal();
  }
  async function load() {
    $('#message').textContent=''; const query=new URLSearchParams({view:'grouped',limit:'80'}); ['from','to','actor'].forEach(key=>{const value=$(`#${key}`).value;if(value)query.set(key,key==='actor'?'actor_id':value);});
    const response=await fetch(`api/mia_audit.php?${query}`); const json=await response.json(); if(!response.ok)throw new Error(json.error||'Audit indisponible'); state.data=json.data;
    const actor=$('#actor'), selected=actor.value; actor.innerHTML=`<option value="">${esc(t('all'))}</option>`+(json.data.actors||[]).map(person=>`<option value="${person.id}">${esc(person.name)}</option>`).join(''); actor.value=selected; render();
  }
  $('#activityFilters').addEventListener('submit', event=>{event.preventDefault();load().catch(error=>$('#message').textContent=error.message);});
  $('#search').addEventListener('input', render); $('#langButton').addEventListener('click',()=>{state.lang=state.lang==='ar'?'fr':'ar';localStorage.setItem('miaLanguage',state.lang);setLanguage();render();});
  $('#activitySections').addEventListener('click',event=>{const more=event.target.closest('[data-more]');if(more){state.limits[more.dataset.more]+=8;render();return;}const detail=event.target.closest('[data-detail-id]');const row=event.target.closest('tr[data-detail-id]');const id=detail?.dataset.detailId || row?.dataset.detailId;if(id)openDetail(id);});
  $('#closeDetail').addEventListener('click',()=>$('#activityDetail').close()); $('#activityDetail').addEventListener('click',event=>{if(event.target===$('#activityDetail'))$('#activityDetail').close();});
  setLanguage(); load().catch(error=>$('#message').textContent=error.message);
})();
