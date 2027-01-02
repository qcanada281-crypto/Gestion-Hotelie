(()=>{
'use strict';
const root=document.querySelector('#hm'), $=s=>root.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
let ar=localStorage.getItem('miaLanguage')==='ar', data, filter='open',page=1,query='',busy=false,stamp,tour=0;
const t=(fr,arabic)=>ar?arabic:fr;
const icons={
home:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
orders:'M8 5H5v16h14V5h-3M9 3h6v4H9zM9 12h6M9 16h4',
calendar:'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18m-13 5h2m4 0h2',
chat:'M21 4H3v14h4v4l5-4h9zM7 9h10m-10 4h6',
tool:'M14 5a5 5 0 0 0-2 6L3 19l2 2 9-8a5 5 0 0 0 7-6l-4 3-3-3 3-4z',
layers:'M2 8l10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5',
box:'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M8 5l9 5',
bolt:'M14 2 4 14h7l-1 8 10-12h-7z',
drop:'M12 2Q5 11 5 14a7 7 0 0 0 14 0Q19 11 12 2Z',
leaf:'M3 21 16 8M6 18C0 5 14 6 21 3c0 12-3 19-15 15Z',
people:'M13 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 21v-1a7 5 0 0 1 14 0v1M17 5a3 3 0 0 1 0 6m1 4q4 1 4 6',
chart:'M4 3v17h17M9 15v-4m5 4V5m5 10V8',
shield:'M12 2 3 6v6q1 7 9 10 8-3 9-10V6zM8 12l3 3 5-6',
settings:'M4 7h6m4 0h6M4 17h9m4 0h3M10 4h4v6h-4zM13 14h4v6h-4z',
logout:'M11 4H4v16h7M10 12h11l-4-4m4 4-4 4',
menu:'M3 6h18M3 12h18M3 18h18',plus:'M4 12h16M12 4v16',
bell:'M3 17h18l-2-4v-3a7 7 0 1 0-14 0v3zM10 20q2 3 4 0',
help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2l-2 2v1m0 3v.1',
alert:'M12 3 2 21h20zM12 9v5m0 3v.1',clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
check:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M7 12l3 3 7-7',
arrow:'M5 12h14m-6-6 6 6-6 6',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
refresh:'M20 9a8 8 0 1 0 0 6m0-11v5h-5',close:'M6 6l12 12M6 18 18 6'
};
const i=k=>`<svg class="i-${k}" viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[k]}"/></svg>`;
const btn=(cmd,text,icon,cls='')=>`<button type="button" class="${cls}" data-cmd="${cmd}" title="${esc(text)}" aria-label="${esc(text)}">${icon?i(icon):''}<span>${esc(text)}</span></button>`;
const count=n=>n==null?'—':Number(n);
const link=(href,icon,title,n)=>`<a title="${esc(title)}" href="${href}">${i(icon)}<span>${esc(title)}</span>${n?`<b>${count(n)}</b>`:''}</a>`;
const guest=g=>`dashboard.html?guest_request=${Number(g.guest_request_id||g.id)}`;
const premium=window.MiaPremium;
const sidebarBreakpoint=premium ? 1199 : 980;
const open=o=>!['closed','cancelled','resolved'].includes(o.status);
const today=o=>o.resolved_at?.slice(0,10)===data.today;
const match={
 open,high:o=>open(o)&&o.priority==='P2',urgent:o=>open(o)&&o.priority==='P1',waiting:o=>o.status==='waiting',late:o=>open(o)&&o.late,
 done:today,review:o=>o.status==='resolved',new:o=>o.status==='new',progress:o=>o.status==='in_progress',all:()=>true
};
function sidebar(){
 const groups=[
 ['Opérations','العمليات',[
 ['orders','Ordres de travail','أوامر العمل','dashboard.html#work-orders',data.orders.filter(open).length],
 ['alert','Incidents clients','بلاغات النزلاء','#guests',data.guests?.length],
 ['plus','Signalement rapide','بلاغ عطل سريع','quick-report.html'],
 ['calendar','Planning préventif','الصيانة الوقائية','planning.html'],
 ['shield','Rondes & conformité','الجولات والمطابقة','compliance.html']]],
 ['Maintenance','الصيانة',[
 ['layers','Lots techniques','الأقسام التقنية','lots.html'],['tool','Équipements','المعدات','equipment.html'],['leaf','Jardin & piscine','الحديقة والمسبح','garden-pool.html']]],
 ['Ressources','الموارد',[
 ['box','Stock & achats','المخزون والمشتريات','inventory.html'],['bolt','Compteurs électriques','عدادات الكهرباء','electricity-meters.html'],['drop','Eau · Électricité · Gaz','الماء والكهرباء والغاز','utilities.html']]],
 ['Personnel','الموظفون',[
 ['people','Employés','الموظفون','employees.html'],['orders','Demandes de comptes','طلبات الحسابات','employee-requests.html',data.pending],['clock','Équipes & gardes','الفرق والمناوبات','staff-shifts.html']]],
 ['Supervision','الإشراف',[
 ['chart','Rapports & KPI','التقارير والمؤشرات','reports.html'],['clock','Traçabilité','سجل تتبع التدخلات','traceability.html'],['shield','Audit & activité','سجل النشاط','admin-activity.html']]]
 ];
 return `<div class="brand"><img src="assets/mia-premium-192.png" width="40" height="40" alt="MIA"><span>MIA HOTELS<small>${t('Service technique','القسم التقني')}</small></span>${btn('menu',t('Menu','القائمة'),'menu','icon')}</div>
 <nav>${link('#top','home',t('Vue générale','نظرة عامة'))}
 ${groups.map(([fr,arabic,rows],index)=>`<details data-group="${index}" ${localStorage.getItem('miaGroup'+index)!=='0'?'open':''}><summary>${t(fr,arabic)}</summary>${rows.map(([icon,f,a,page,n])=>link(page,icon,t(f,a),n)).join('')}</details>`).join('')}</nav>
 <footer>${link('settings.html','settings',t('Paramètres','الإعدادات'))}
 <div>${btn('profile',data.user.name,'people')+btn('logout',t('Déconnexion','خروج'),'logout','icon')}</div></footer>`;
}
function filters(){
 if(premium)return premium.filters;
 return [
 ['urgent','P1 critiques','حرجة P1','alert','red'],['waiting','En attente','في الانتظار','clock','amber'],
 ['open','Ouvertes','مفتوحة','orders','blue'],['done','Résolues ce jour','تم حلها اليوم','check','teal'],
 ['staff','De garde','في المناوبة','people','violet'],['late','En retard','متأخرة','calendar','orange']
 ];
}
function renderWork(){
 const names={new:t('Nouveau','جديد'),assigned:t('Affecté','مُسند'),accepted:t('Accepté','مقبول'),waiting:t('En attente','في الانتظار'),in_progress:t('En cours','قيد التنفيذ'),closed:t('Clôturé','مغلق'),resolved:t('Résolu','تم الحل'),cancelled:t('Annulé','ملغى')};
 const results=data.orders.filter(o=>match[filter](o)&&[o.title,o.number,o.location_name,o.equipment_name,o.technician_name,o.description].join(' ').toLowerCase().includes(query.toLowerCase().trim()));
 const pages=Math.max(1,Math.ceil(results.length/7));
 page=Math.min(page,pages);
 const tabs=[['open',t('Ouvertes','مفتوحة')],['new',t('À affecter','للتعيين')],['progress',names.in_progress],['review',t('À valider','للمراجعة')],['all',t('Toutes','الكل')]];
 if(premium)tabs.splice(3,0,['waiting',names.waiting]);
 if(!tabs.some(([key])=>key===filter))tabs.unshift([filter,t(...filters().find(r=>r[0]===filter).slice(1,3))]);
 root.querySelectorAll('.metric,.priority-pill').forEach(m=>m.setAttribute('aria-pressed',m.dataset.cmd==='filter:'+filter));
 $('#work').innerHTML=`<header><h2>${t('Interventions','التدخلات')} <small>${results.length}</small></h2>${link('dashboard.html#work-orders','arrow',t('Voir tout','عرض الكل'))}</header>
 <div class="tabs">${tabs.map(([key,label])=>btn('filter:'+key,label,null,filter===key?'active':'')).join('')}</div>
 ${query?btn('clear',query,'close','chip'):''}
 ${results.length?`<table><thead><tr><th>${t('Intervention','التدخل')}</th><th>${t('Technicien','التقني')}</th><th>${t('Statut','الحالة')}</th><th>${t('Action','الإجراء')}</th></tr></thead>
 <tbody>${results.slice((page-1)*7,page*7).map(o=>`<tr data-cmd="detail:${+o.id}">
 <td><div class="order"><b class="${o.priority==='P1'?'red':o.priority==='P2'?'amber':'blue'}">${esc(o.priority)}</b>
 <div><strong>${esc(o.title)}</strong><small>${esc([o.number,o.location_name].filter(Boolean).join(' · '))}</small></div></div></td>
 <td>${esc(o.technician_name||t('Non affecté','غير مسند'))}</td>
 <td><span class="status ${o.late&&open(o)?'red':o.status==='waiting'?'amber':open(o)?'blue':'teal'}">${esc(names[o.status]||o.status)}${o.late&&open(o)?' · '+t('Retard','متأخر'):''}</span></td>
 <td>${o.status==='new'?btn('assign:'+o.id,t('Assigner','تعيين')):''}${btn('detail:'+o.id,t('Détails','التفاصيل'),'arrow','icon')}</td></tr>`).join('')}</tbody></table>`:`<p class="empty">${t('Aucune intervention pour cette sélection.','لا توجد تدخلات لهذا الاختيار.')}</p>`}
 ${pages>1?`<div class="pager">${page>1?btn('prev',t('Précédent','السابق')):''} ${page} / ${pages} ${page<pages?btn('next',t('Suivant','التالي')):''}</div>`:''}`;
}

const unavailable=key=>data.unavailable?.includes(key)||data[key]==null;
function activity(){
 const week=Array.from({length:7},(_,k)=>{
  const day=new Date(data.today+'T12:00:00Z');
  day.setUTCDate(day.getUTCDate()+k-6);
  return [new Intl.DateTimeFormat(ar?'ar-MA':'fr-FR',{weekday:'short'}).format(day),data.orders.filter(o=>o.created_at?.slice(0,10)===day.toISOString().slice(0,10)).length];
 });
 const max=Math.max(1,...week.map(x=>x[1]));
 return `<section class="panel"><header><h2>${t('Créations sur 7 jours','التدخلات المسجلة في أسبوع')}</h2></header><div class="chart">${week.map(([label,n])=>`<div>${n}<b style="height:${2+48*n/max}px"></b>${label}</div>`).join('')}</div></section>`;
}
function render(){
 const {orders,alerts,shifts,guests,hotel}=data;
 const notice=(data.pending||0)+new Set([...alerts.map(a=>a.guest_request_id),...guests.map(g=>g.id)].map(String)).size;
 const countOrders=key=>orders.filter(match[key]).length;
 const missing=t('Données indisponibles','البيانات غير متاحة');
 const guestLink=g=>`<a href="${guest(g)}"><strong>${esc(g.incident_type)}</strong> · ${t('Chambre','غرفة')} ${esc(g.room_number)}<small>${esc(g.created_at)}</small>${i('arrow')}</a>`;
 const tasks=[
 [countOrders('urgent'),t('Urgences P1','تدخلات حرجة'),'filter:urgent','red'],
 [countOrders('new'),t('À affecter','تدخلات للتعيين'),'filter:new','amber'],
 [countOrders('review'),t('À valider','تدخلات للمراجعة'),'filter:review','teal'],
 [data.pending,t('Demandes de comptes','طلبات الحسابات'),'employee-requests.html','violet'],
 [data.due,t('Maintenances prévues','صيانة مبرمجة'),'planning.html','blue'],
 [data.lowStock,t('Articles en stock faible','مخزون منخفض'),'inventory.html','orange']
 ];
 const role=data.user.admin_profile==='principal'?t('Admin principal','المسؤول الرئيسي'):data.user.admin_profile==='secondary'?t('Admin secondaire','المسؤول الثانوي'):data.user.name;
 const locale=ar?'ar-MA':'fr-FR';
 const date=new Date(data.today+'T12:00:00').toLocaleDateString(locale,{weekday:'long',day:'numeric',month:'long',year:'numeric'});
 const actions=[['employee','people','Ajouter un employé','إضافة موظف'],['equipment','tool','Ajouter un équipement','إضافة معدة'],['reading','bolt','Nouveau relevé','قراءة جديدة'],['planning','calendar','Planifier','جدولة صيانة'],['stock','box','Mouvement de stock','حركة المخزون']];
 const ot=t('Interventions','التدخلات'), chat=t('Messages','الرسائل'),create=t('Créer une intervention','إنشاء تدخل');
 const ui={t,esc,btn,i,role,hotel,create,date,stamp,locale,counts:countOrders,shifts,unavailable};
 if(premium)actions.unshift(['create','plus','Intervention','تدخل']);
 root.classList.toggle('compact',localStorage.getItem('miaCompact')==='1');
 root.innerHTML=`<aside>${sidebar()}</aside><button class="shade" data-cmd="menu" aria-label="${t('Fermer','إغلاق')}"></button>
 <div class="main" id="top">
 <div class="bar">${btn('menu',t('Menu','القائمة'),'menu','icon mobile')}${premium ? premium.hotel(ui) : `<strong>${i('home')}${esc(hotel)}</strong>`}
 <form role="search">${i('search')}<input type="search" placeholder="${t('OT, équipement, chambre…','أمر عمل، معدة، غرفة…')}" value="${esc(query)}" aria-label="${t('Rechercher une intervention','البحث عن تدخل')}"><kbd>Ctrl K</kbd></form>
 ${link('admin-activity.html','shield',t('Activité','النشاط'))+link('messages.html','chat',chat,data.unread)}
 ${premium ? premium.profile(ui) : ''}
 ${btn('help',t('Aide','المساعدة'),'help','icon')+btn('lang',ar?'FR':'AR')}
 <div class="notifications">${btn('notify',t('Notifications','الإشعارات'),'bell','icon')+ (notice?`<b>${notice}</b>`:'')}
 <div class="panel dropdown" hidden>
 <h2>${t('Notifications','الإشعارات')}</h2>
 ${link('employee-requests.html','people',t('Demandes de comptes','طلبات الحسابات'),data.pending)}
 ${link('messages.html','chat',chat,data.unread)}
 <a class="notif-urgent${guests.length?' has-urgent':''}" href="#guests" data-cmd="jumpGuests">${i('alert')}<span>${t('Signalements urgents','بلاغات الأعطال العاجلة')}</span>${guests.length?`<b class="badge-red">${guests.length}</b>`:`<b class="badge-zero">0</b>`}</a>
 ${guests.length?`<div class="notif-urgent-list">${guests.slice(0,3).map(guestLink).join('')}</div>`:''}
 ${['guests','pending','unread'].some(unavailable)?`<small>— ${missing}</small>`:''}
 ${typeof Notification!=='undefined'&&Notification.permission==='default'?btn('enableNotify',t('Activer les notifications bureau','تفعيل الإشعارات الفورية'),'bell','primary notif-enable'):typeof Notification!=='undefined'&&Notification.permission==='granted'?`<small class="notif-enabled">✓ ${t('Notifications activées','الإشعارات الفورية مفعّلة')}</small>`:''}
 </div></div></div>
 <main>
 ${premium ? '' : `<div class="welcome"><div><small>${esc(date)}</small><h1>${t('Bonjour, ','مرحبا، ')}${esc(role)}</h1></div>
 <div><small>${t('Mis à jour à ','آخر تحديث ')}${stamp.toLocaleTimeString(locale,{hour:'2-digit',minute:'2-digit'})}</small>
 ${btn('reload',t('Actualiser','تحديث'),'refresh','icon')+btn('create',create,'plus','primary')}</div></div>`}
 <div id="error" role="alert"></div>
 ${!localStorage.getItem('miaGuideSeen')?`<div class="guide">${btn('help',t('Découvrir le tableau de bord','تعرّف على لوحة التحكم'),'help')+btn('dismiss',t('Plus tard','لاحقا'),'close')}</div>`:''}
 ${unavailable('alerts')?`<p>${t('Alertes indisponibles','التنبيهات غير متاحة')}</p>`:''}
 <div class="alerts">${alerts.map(a=>`<a href="${guest(a)}" class="alert red">${i('alert')}<strong>${t('Sans confirmation depuis 5 min','دون تأكيد منذ 5 دقائق')}</strong> ${esc(a.incident_type)} · ${t('Chambre','غرفة')} ${esc(a.room_number)} · ${esc(a.technician_name)} ${i('arrow')}</a>`).join('')}</div>
 ${premium ? premium.overview(ui) : `<section class="metrics">${filters().map(([key,fr,arabic,icon,cls])=>`<button class="metric ${cls}" data-cmd="${key==='staff'?'team':'filter:'+key}"><span>${i(icon)}</span><b>${key==='staff'?unavailable('shifts')?'—':shifts.length:countOrders(key)}</b>${i('arrow')}<strong>${t(fr,arabic)}</strong></button>`).join('')}</section>`}
 <nav class="quick">${actions.map(([cmd,icon,f,a])=>btn(cmd,t(f,a),icon)).join('')}</nav>
 <div class="columns">
 <div><section class="panel" id="work"></section>
 <section class="panel" id="guests"><header><h2>${t('Incidents clients en attente','بلاغات النزلاء المعلقة')}</h2></header>
 ${unavailable('guests')?missing:guests.map(guestLink).join('')||`<p class="empty">${t('Aucun incident en attente.','لا توجد بلاغات معلقة.')}</p>`}</section></div>
 <div><section class="panel" id="tasks"><header><h2>${t('À faire aujourd’hui','مهام اليوم')}</h2>${i('orders')}</header>
 ${tasks.map(([n,label,cmd,cls])=>`<${cmd.includes(':')?'button data-cmd':'a href'}="${cmd}" title="${n==null?missing:label}"><b class="${cls}">${count(n)}</b>${label}${i('arrow')}</${cmd.includes(':')?'button':'a'}>`).join('')}
 ${tasks.some(([n])=>n==null)?`<small>— ${missing}</small>`:''}</section>
 <section class="panel" id="team"><header><h2>${t('Équipe de garde','فريق المناوبة')}</h2>${link('staff-shifts.html','arrow',t('Planning','الجدول'))}</header>
 ${unavailable('shifts')?missing:shifts.map(s=>`<button type="button" class="person" aria-haspopup="dialog" data-cmd="person:${+s.id}"><b class="teal">${esc(s.name.slice(0,1))}</b><span>${esc(s.name)}<small>${esc(s.specialty)} · ${esc(s.start_time?.slice(0,5))} – ${esc(s.end_time?.slice(0,5))}</small></span><small>${count(s.missions)} ${t('OT','مهمة')}</small></button>`).join('')||`<p class="empty">${t('Aucune garde programmée en ce moment.','لا توجد مناوبة مبرمجة الآن.')}</p>`}</section>${activity()}</div></div>
 </main></div>
 <nav class="bottom">${link('#top','home',t('Accueil','الرئيسية'))+link('#work','orders',t('OT','المهام'))+btn('create',t('Créer','إنشاء'),'plus')+link('messages.html','chat',chat,data.unread)+btn('menu',t('Plus','المزيد'),'menu')}</nav>
 <dialog id="tour"></dialog><dialog id="personDetails" aria-labelledby="personName"></dialog>`;
 renderWork();
 root.querySelectorAll('[data-group]').forEach(d=>{
   if(root.classList.contains('compact')&&innerWidth>sidebarBreakpoint)d.open=true;
   d.ontoggle=()=>{
     if(!root.classList.contains('compact')||innerWidth<=sidebarBreakpoint)localStorage.setItem('miaGroup'+d.dataset.group,d.open?'1':'0');
   };
 });
 $('form').onsubmit=e=>{e.preventDefault();$('#work').scrollIntoView();};
 $('input').oninput=e=>{query=e.target.value;page=1;renderWork();};
}
function showPerson(id){
 const s=data.shifts.find(row=>Number(row.id)===id);
 if(!s)return;
 const jobs=data.orders.filter(o=>open(o)&&Number(o.assigned_technician_id)===id);
 const phone=String(s.phone||'').replace(/[() .-]/g,'');
 const contact=/^[+]?[0-9]{6,15}$/.test(phone)?`<a href="tel:${phone}" dir="ltr">${esc(s.phone)}</a>`:'—';
 const dialog=$('#personDetails');
 dialog.innerHTML=`<header><h2 id="personName">${esc(s.name)}</h2>${btn('closePerson',t('Fermer','إغلاق'),'close','icon')}</header>
   <p>${esc(s.specialty||'—')} · <bdi>${esc(s.start_time?.slice(0,5))} – ${esc(s.end_time?.slice(0,5))}</bdi></p>
   <p>${t('Téléphone','الهاتف')} · ${contact}</p>
   <h3>${t('Missions en cours','المهام الحالية')} (${jobs.length})</h3>
   ${jobs.map(o=>btn('detail:'+Number(o.id),o.number+' · '+o.title,'arrow','job')).join('')||`<p>${t('Aucune mission en cours.','لا توجد مهام حالية.')}</p>`}
   ${link('messages.html','chat',t('Ouvrir la messagerie','فتح الرسائل'))}`;
 dialog.showModal();
}
function guide(){
 const steps=[
 [t('Vos priorités','الأولويات'),t('Sélectionnez une carte pour filtrer les interventions. Cliquez à nouveau pour revenir aux ordres ouverts.','اختر بطاقة لتصفية التدخلات. اضغط عليها مجدداً للعودة إلى الأوامر المفتوحة.')],
 [t('À faire aujourd’hui','مهام اليوم'),t('Choisissez une tâche pour consulter les demandes, valider les réparations ou programmer la maintenance.','اختر مهمة لعرض الطلبات أو مراجعة الإصلاحات أو جدولة الصيانة.')],
 [t('Suivre une intervention','تتبّع تدخل'),t('Ouvrez une ligne pour consulter son dossier. Le bouton Assigner permet de choisir un technicien pour un nouvel ordre.','افتح السطر لعرض التفاصيل، أو اضغط على تعيين لاختيار تقني لأمر عمل جديد.')],
 [t('Votre équipe','فريقك'),t('Consultez les gardes programmées et la charge en cours. Le menu Personnel donne accès aux employés et aux horaires.','راجع المناوبات المبرمجة والمهام الجارية. في قائمة الموظفين ستجد الحسابات والجداول.')]];
 $('#tour').innerHTML=`<small>${tour+1} / ${steps.length}</small><h2>${steps[tour][0]}</h2><p>${steps[tour][1]}</p>${btn('dismiss',t('Fermer','إغلاق'))+btn(tour===steps.length-1?'dismiss':'nextTour',tour===steps.length-1?t('Terminer','إنهاء'):t('Suivant','التالي'),'arrow','primary')}`;
 if(!$('#tour').open)$('#tour').showModal();
}
function language(){
 document.documentElement.lang=ar?'ar':'fr';
 document.documentElement.dir=ar?'rtl':'ltr';
 document.title=t('Vue générale','نظرة عامة')+' · MIA Hotels';
}
async function reload(){
 if(busy)return;
 busy=true;
 try{
   data=await window.MiaHome.load();
   stamp=new Date();
   render();
 }catch(e){
   ($('#error')||root).innerHTML=`<p>${t('Actualisation impossible. Vérifiez votre connexion.','تعذر التحديث. تحقق من الاتصال.')}</p>${btn('reload',t('Réessayer','إعادة المحاولة'),'refresh')}`;
 }finally{busy=false;}
}
root.addEventListener('click',async e=>{
 const link=e.target.closest('a');
 if(link)root.classList.remove('menuOpen');
 const c=e.target.closest('[data-cmd]')?.dataset.cmd;
 if($('.dropdown')&&c!=='notify')$('.dropdown').hidden=true;
 if(!c)return;
 const [cmd,v]=c.split(':');
 if(cmd==='menu'){
   if(innerWidth<=sidebarBreakpoint)root.classList.toggle('menuOpen');
   else{
     const compact=root.classList.toggle('compact');
     localStorage.setItem('miaCompact',compact?'1':'0');
     root.querySelectorAll('[data-group]').forEach(d=>d.open=compact||localStorage.getItem('miaGroup'+d.dataset.group)!=='0');
   }
 }else if(cmd==='notify')$('.dropdown').hidden=!$('.dropdown').hidden;
 else if(cmd==='jumpGuests'){$('.dropdown').hidden=true;$('#guests')?.scrollIntoView({behavior:'smooth'});}
 else if(cmd==='enableNotify'){
   try{
     if(typeof Notification!=='undefined'){
       const perm=await Notification.requestPermission();
       render();
       if(perm==='granted')window.showGuestNotificationToast?.([{id:0,room_number:'MIA',incident_type:t('Notifications activées','تم تفعيل الإشعارات')}],ar?'ar':'fr');
     }
   }catch{}
 }
 else if(cmd==='lang'){ar=!ar;localStorage.setItem('miaLanguage',ar?'ar':'fr');language();render();}
 else if(cmd==='reload')await reload();
 else if(cmd==='person')showPerson(+v);
 else if(cmd==='closePerson')$('#personDetails').close();
 else if(cmd==='team')$('#team').scrollIntoView();
 else if(cmd==='filter'||cmd==='prev'||cmd==='next'||cmd==='clear'){
   if(cmd==='clear')query=$('input').value='';
   if(cmd==='filter')filter=filter===v&&e.target.closest('.metric,.priority-pill')?'open':v;
   page=cmd==='next'?page+1:cmd==='prev'?page-1:1;
   renderWork();
   if(premium||innerWidth<=sidebarBreakpoint||!e.target.closest('.metric'))$('#work').scrollIntoView();
 }else if(cmd==='help'||cmd==='nextTour'){tour=cmd==='help'?0:tour+1;guide();}
 else if(cmd==='dismiss'){localStorage.setItem('miaGuideSeen','1');$('.guide')?.remove();$('#tour').close();}
 else{
   root.classList.remove('menuOpen');
   if($('#personDetails').open)$('#personDetails').close();
   try{await window.MiaHome.action(cmd,data.orders.find(o=>+o.id===+v));}
   catch(err){$('#error').textContent=err.message;$('#error').scrollIntoView();}
 }
});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){root.classList.remove('menuOpen');if($('.dropdown'))$('.dropdown').hidden=true;}
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&!document.querySelector('dialog[open]')){e.preventDefault();$('input')?.focus();}
});
document.addEventListener('mia:reload',reload);
language();
void reload();
setInterval(()=>{
 if(!document.hidden&&!document.querySelector('dialog[open]')&&!root.contains(document.activeElement)&&!root.classList.contains('menuOpen')&&$('.dropdown')?.hidden)void reload();
},60000);
})();
