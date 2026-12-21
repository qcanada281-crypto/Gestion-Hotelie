(()=>{'use strict';
const $=(s,r=document)=>r.querySelector(s);const $$=(s,r=document)=>[...r.querySelectorAll(s)];
const state={language:localStorage.getItem('miaLanguage')||'fr',orders:[],registrationRequests:[]};
const escapeHtml=v=>String(v??'').replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
const guestPhotoUrl=path=>new URL(String(path||'').replace(/^\/+/,''),window.location.href).href;
const demo=[
{id:18,number:'MIA-2026-000018',title:'Fuite eau sous évier',priority:'P1',location_name:'Chambre 412',equipment_name:'Évier & siphon',status:'waiting',assignee:'H. Amrani',due:'08:45',description:'Fuite persistante sous l’évier de la salle de bain.'},
{id:17,number:'MIA-2026-000017',title:'Climatisation hors service',priority:'P1',location_name:'Suite 308',equipment_name:'Climatiseur VRV',status:'progress',assignee:'S. Benali',due:'10:15',description:'La climatisation ne démarre pas et affiche une erreur interne.'},
{id:16,number:'MIA-2026-000016',title:'Éclairage corridor intermittent',priority:'P2',location_name:'4e étage',equipment_name:'Éclairage LED',status:'progress',assignee:'M. Tahiri',due:'12:30',description:'Plusieurs luminaires clignotent dans le couloir.'}
];

function applyLanguage(){
 const ar=state.language==='ar';document.documentElement.lang=ar?'ar':'fr';document.documentElement.dir=ar?'rtl':'ltr';$('#langButton').textContent=ar?'AR':'FR';
 const t={overview:['Vue générale','نظرة عامة'],orders:['Ordres de travail','أوامر العمل'],lots:['Lots techniques','الأقسام الفنية'],equipment:['Équipements','المعدات'],employees:['Employés','الموظفون'],planning:['Planning','التخطيط'],audit:['Audit & activité','التدقيق والنشاط'],settings:['Paramètres','الإعدادات'],brandSub:['Service Technique','الخدمة الفنية'],profile:['Mon profil','ملفي الشخصي'],logout:['Se déconnecter','تسجيل الخروج'],establishment:['Établissement','المؤسسة'],notifications:['Notifications','الإشعارات'],markRead:['Tout marquer lu','تحديد الكل كمقروء'],heroAr:['خدمة الصيانة جاهزة — كل شيء تحت السيطرة.','خدمة الصيانة جاهزة — كل شيء تحت السيطرة.'],critical:['critiques','حرجة'],high:['élevées','مرتفعة'],openLabel:['Interventions ouvertes','التدخلات المفتوحة'],todayLower:['aujourd’hui','اليوم'],criticalLabel:['P1 critiques','P1 حرجة'],highLabel:['P2 élevées','P2 مرتفعة'],immediate:['À traiter immédiatement','معالجة فورية'],available:['Techniciens disponibles','الفنيون المتاحون'],of:['sur 9 techniciens','من أصل 9 فنيين'],shiftToReview:['À valider dans le poste','للمراجعة خلال الوردية'],shortcut:['Raccourcis','اختصارات'],quickActions:['Actions rapides','إجراءات سريعة'],create:['Créer une intervention','إنشاء تدخل'],createDesc:['Déclarer un problème','الإبلاغ عن مشكلة'],addEmployee:['Ajouter un employé','إضافة موظف'],addEmployeeDesc:['Compte et affectation','الحساب والتعيين'],equipmentQr:['QR équipement','رمز QR للمعدة'],equipmentQrDesc:['Scanner ou rechercher','مسح أو بحث'],preventive:['Planification préventive','التخطيط الوقائي'],preventiveDesc:['Tâches programmées','مهام مجدولة'],today:['Aujourd’hui','اليوم'],shifts:['Postes en cours','الورديات الجارية'],viewPlanning:['Voir planning →','عرض التخطيط ←'],morningShift:['Poste matin','وردية الصباح'],afternoonShift:['Poste après-midi','وردية بعد الظهر'],active:['En cours','جارية'],startsLater:['Commence plus tard','تبدأ لاحقا'],attention:['À surveiller','تتطلب الانتباه'],urgentOrders:['Ordres urgents récents','أوامر عاجلة حديثة'],viewAll:['Tout voir →','عرض الكل ←'],viewOrders:['Voir les ordres','عرض الأوامر'],home:['Accueil','الرئيسية'],ordersShort:['OT','أوامر'],planningShort:['Planning','التخطيط'],more:['Plus','المزيد'],newRequest:['Nouvelle demande','طلب جديد'],titleLabel:['Titre','العنوان'],priorityLabel:['Priorité','الأولوية'],locationLabel:['Localisation','الموقع'],descriptionLabel:['Description','الوصف'],cancel:['Annuler','إلغاء'],workOrder:['Ordre de travail','أمر عمل'],technicalSpaces:['Locaux techniques','المحلات التقنية']};
 $$('[data-i18n]').forEach(el=>{const pair=t[el.dataset.i18n];if(pair)el.textContent=pair[ar?1:0];});
 $$('[data-i18n-label]').forEach(el=>{const pair=t[el.dataset.i18nLabel];if(pair)el.label=pair[ar?1:0];});
 renderUrgent();
 renderRegistrationNotifications();
}

function setSidebar(open){$('#sidebar').classList.toggle('open',open);$('#sidebarBackdrop').hidden=!open;}
function openDialog(id){const d=$('#'+id);if(d&&typeof d.showModal==='function')d.showModal();}

function renderUrgent(){
 const ar=state.language==='ar',local={"Fuite eau sous évier":"تسرب ماء تحت المغسلة","Climatisation hors service":"مكيف الهواء خارج الخدمة","Éclairage corridor intermittent":"إضاءة الممر متقطعة","Chambre 412":"الغرفة 412","Suite 308":"الجناح 308","4e étage":"الطابق الرابع"},text=v=>ar?(local[v]||v):v;
 $('#urgentList').innerHTML=state.orders.map(o=>`<button class="urgent-row" type="button" data-order="${escapeHtml(o.id)}">${o.photo_path?`<span class="urgent-photo"><img src="${guestPhotoUrl(o.photo_path)}" alt="Photo envoyée par le client"></span>`:`<span class="priority-tag ${escapeHtml(o.priority)}">${escapeHtml(o.priority)}</span>`}<span class="urgent-copy"><strong>${escapeHtml(text(o.title))}</strong><small>${escapeHtml(o.number||'MIA-2026')}</small></span><span class="urgent-location">${escapeHtml(text(o.location_name||'—'))}<br>${escapeHtml(o.due|| (ar?'اليوم':'Aujourd’hui'))}</span><b>›</b></button>`).join('');
}

async function loadOrders(){
 try{const guest=await fetch('../api/mia_guest_requests.php?establishment_id=1',{headers:{'Accept':'application/json'}});if(guest.ok){const data=await guest.json(),requests=data.data?.requests||[];if(Array.isArray(requests)&&requests.length){state.orders=requests.filter(item=>item.status!=='cancelled').map(item=>({id:'guest-'+item.id,number:`URG-${String(item.id).padStart(6,'0')}`,title:`${item.incident_type} — chambre ${item.room_number}`,priority:'P1',location_name:`Chambre ${item.room_number}`,status:item.status,assignee:'Équipe technique',due:item.created_at,description:`Téléphone client : ${item.requester_phone}\n${item.description}`,photo_path:item.photo_path,guest:true})).slice(0,4);renderUrgent();return;}}const r=await fetch('../api/mia_work_orders.php?establishment_id=1',{headers:{'Accept':'application/json'}});if(r.ok){const j=await r.json();const list=j.data?.work_orders||j.work_orders||[];if(Array.isArray(list)&&list.length){state.orders=list.slice(0,4);renderUrgent();return;}}}catch(e){}
 state.orders=demo;renderUrgent();
}

function renderRegistrationNotifications(){
 const list=$('#registrationNotifications'),count=$('#notificationCount');if(!list||!count)return;
 const ar=state.language==='ar',pending=state.registrationRequests;
 count.hidden=pending.length===0;count.textContent=String(pending.length);count.setAttribute('aria-label',ar?`${pending.length} طلبات تسجيل جديدة`:`${pending.length} nouvelles demandes d’inscription`);
 const viewAll=$('.notification-view-all');if(viewAll)viewAll.textContent=ar?'عرض الطلبات':'Voir les demandes';
 if(!pending.length){list.innerHTML=`<p class="notification-empty">${ar?'لا توجد طلبات تسجيل معلّقة.':'Aucune demande d’inscription en attente.'}</p>`;return;}
 list.innerHTML=pending.slice(0,5).map(request=>{const date=request.created_at?new Date(request.created_at).toLocaleDateString(ar?'ar-MA':'fr-FR',{day:'numeric',month:'short'}):'';const specialty=request.specialty||(ar?'عضو جديد':'Nouveau membre');return `<a class="notice registration-notice" href="employee-requests.html"><span class="notice-icon registration-icon" aria-hidden="true">+</span><span><strong>${escapeHtml(ar?'طلب تسجيل جديد':'Nouvelle demande d’inscription')}</strong><small>${escapeHtml(request.name||'—')} · ${escapeHtml(specialty)}${date?` · ${escapeHtml(date)}`:''}</small></span></a>`;}).join('');
}

async function loadRegistrationNotifications(){
 try{const response=await fetch('api/mia_employee_requests.php',{cache:'no-store'});if(!response.ok){state.registrationRequests=[];renderRegistrationNotifications();return;}const result=await response.json();state.registrationRequests=Array.isArray(result.data)?result.data.filter(request=>request.status==='pending'):[];renderRegistrationNotifications();}catch{state.registrationRequests=[];renderRegistrationNotifications();}
}

$('#langButton').addEventListener('click',()=>{state.language=state.language==='fr'?'ar':'fr';localStorage.setItem('miaLanguage',state.language);applyLanguage();});
$('#menuButton').addEventListener('click',()=>setSidebar(true));$('#mobileMenuButton').addEventListener('click',()=>setSidebar(true));$('#sidebarClose').addEventListener('click',()=>setSidebar(false));$('#sidebarBackdrop').addEventListener('click',()=>setSidebar(false));

$('#profileButton').addEventListener('click',e=>{e.stopPropagation();const m=$('#profileMenu');m.hidden=!m.hidden;$('#profileButton').setAttribute('aria-expanded',String(!m.hidden));});
$('#estateButton').addEventListener('click',e=>{e.stopPropagation();const m=$('#estateMenu');m.hidden=!m.hidden;$('#estateButton').setAttribute('aria-expanded',String(!m.hidden));});
$$('#estateMenu button').forEach(b=>b.addEventListener('click',()=>{$('#estateButton').innerHTML=escapeHtml(b.dataset.estate)+' <b>⌄</b>';$('#estateMenu').hidden=true;}));
$('#notificationButton').addEventListener('click',e=>{e.stopPropagation();const m=$('#notificationMenu');m.hidden=!m.hidden;$('#notificationButton').setAttribute('aria-expanded',String(!m.hidden));if(!m.hidden)loadRegistrationNotifications();});

document.addEventListener('click',e=>{if(!e.target.closest('.sidebar-footer'))$('#profileMenu').hidden=true;if(!e.target.closest('.estate-wrap'))$('#estateMenu').hidden=true;if(!e.target.closest('#notificationMenu')&&!e.target.closest('#notificationButton'))$('#notificationMenu').hidden=true;});

const searchable=[['MIA-2026-000018','Fuite eau sous évier','Chambre 412'],['MIA-2026-000017','Climatisation hors service','Suite 308'],['Climatiseur VRV','Équipement','Lot CLIM'],['Chambre 412','Emplacement','4e étage']];
$('#globalSearch').addEventListener('input',e=>{const q=e.target.value.trim().toLowerCase(),r=$('#searchResults');if(!q){r.hidden=true;return;}const hits=searchable.filter(x=>x.join(' ').toLowerCase().includes(q)).slice(0,5);r.innerHTML=hits.length?hits.map(x=>`<button type="button" data-result="${escapeHtml(x[1])}"><strong>${escapeHtml(x[1])}</strong><small>${escapeHtml(x[2])}</small></button>`).join(''):`<button type="button" disabled>${state.language==='ar'?'لا توجد نتائج':'Aucun résultat'}</button>`;r.hidden=false;});
$('#searchForm').addEventListener('submit',e=>e.preventDefault());$('#searchResults').addEventListener('click',e=>{const b=e.target.closest('button');if(b&&!b.disabled){$('#globalSearch').value=b.dataset.result||b.textContent;$('#searchResults').hidden=true;}});
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();$('#globalSearch').focus();}if(e.key==='Escape'){setSidebar(false);$('#searchResults').hidden=true;$$('dialog[open]').forEach(d=>d.close());}});

$('#createButton').addEventListener('click',()=>openDialog('createDialog'));$('#mobileCreate').addEventListener('click',()=>openDialog('createDialog'));$('#quickCreate').addEventListener('click',()=>openDialog('createDialog'));
$('#viewOrdersButton')?.addEventListener('click',()=>location.href='dashboard.html#work-orders');$('#panelViewOrders')?.addEventListener('click',()=>location.href='dashboard.html#work-orders');
$('#planningButton').addEventListener('click',()=>$('#shifts').scrollIntoView({behavior:'smooth',block:'start'}));
$('#equipmentQr').addEventListener('click',()=>{const q=$('#globalSearch');q.focus();q.value='';q.placeholder='Scanner ou rechercher un équipement…';});

$$('[data-close]').forEach(b=>b.addEventListener('click',()=>$('#'+b.dataset.close).close()));
$('#urgentList').addEventListener('click',e=>{const row=e.target.closest('[data-order]');if(!row)return;const o=state.orders.find(x=>String(x.id)===row.dataset.order)||demo[0];$('#detailNumber').textContent=o.number||'MIA-2026';$('#detailContent').innerHTML=`<div class="detail-grid"><div class="detail-block"><span>Priorité</span><strong><span class="priority-tag ${escapeHtml(o.priority)}">${escapeHtml(o.priority)}</span></strong></div><div class="detail-block"><span>Statut</span><strong>${o.status==='progress'?'En cours':'En attente'}</strong></div><div class="detail-block"><span>Localisation</span><strong>${escapeHtml(o.location_name||'—')}</strong></div><div class="detail-block"><span>Équipement</span><strong>${escapeHtml(o.equipment_name||'—')}</strong></div><div class="detail-block"><span>Technicien</span><strong>${escapeHtml(o.assignee||'Non assigné')}</strong></div><div class="detail-block"><span>Échéance</span><strong>${escapeHtml(o.due||'—')}</strong></div></div><div class="detail-description"><strong>${escapeHtml(o.title)}</strong><br>${escapeHtml(o.description||'Aucune description disponible.')}</div>`;openDialog('detailDialog');});
$('#urgentList').addEventListener('click',event=>{const row=event.target.closest('[data-order]');const order=row&&state.orders.find(item=>String(item.id)===row.dataset.order);if(!order?.guest_photo_url)return;const link=document.createElement('a');link.href=guestPhotoUrl(order.guest_photo_url);link.target='_blank';link.rel='noopener';link.textContent=state.language==='ar'?'عرض صورة العميل':'Voir la photo du client';$('#detailContent').append(link);});

$('#createForm').addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget,fd=new FormData(form),location=(fd.get('custom_location')||'').trim()||fd.get('location');if(!location)return;const p=(fd.get('priority')||'P2').charAt(0);const payload={establishment_id:1,title:fd.get('title'),description:fd.get('description'),priority:p,location};try{const created=await fetch('../api/mia_work_orders.php',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});const createdData=await created.json();const workOrderId=createdData?.data?.id;if(!created.ok||!workOrderId)throw new Error('Unable to create work order');fd.set('work_order_id',String(workOrderId));const report=await fetch('../api/mia_work_order_report.php',{method:'POST',body:fd});if(!report.ok)throw new Error('Unable to send intervention report');$('#createDialog').close();form.reset();loadOrders();}catch(err){alert('L’intervention n’a pas pu être envoyée. Vérifiez les deux photos et réessayez.');}});

applyLanguage();loadOrders();loadRegistrationNotifications();setInterval(loadRegistrationNotifications,60000);
const today=new Intl.DateTimeFormat(state.language==='ar'?'ar-MA':'fr-FR',{weekday:'long',day:'numeric',month:'long'}).format(new Date());const label=today.charAt(0).toUpperCase()+today.slice(1);$('#todayLabel').textContent=label;
})();
