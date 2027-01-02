(()=>{'use strict';
const $=(selector,root=document)=>root.querySelector(selector);
const $$=(selector,root=document)=>[...root.querySelectorAll(selector)];
const state={language:localStorage.getItem('miaLanguage')||'fr',employees:[],establishment:0,hotels:[],csrf:'',photoVersion:Date.now(),ready:false};
const roleValues={technician:'Technicien',technical_responsible:'Responsable Technique',contractor:'Prestataire externe',requester:'Service demandeur',super_admin:'Super Administrateur',group_admin:'Administration Groupe',accounting:'Achats & Comptabilité'};
const escapeHtml=value=>String(value??'').replace(/[&<>'"]/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[char]));
const ar=()=>state.language==='ar';
const tr=(fr,arabic)=>ar()?arabic:fr;
const initials=name=>String(name||'?').trim().split(/\s+/).slice(0,2).map(word=>Array.from(word)[0]||'').join('').toLocaleUpperCase();
const dateLabel=value=>{const text=String(value||'');const match=/^(\d{4})-(\d{2})-(\d{2})/.exec(text);return match?`${match[3]}/${match[2]}/${match[1]}`:'—';};
const statusLabel=status=>status==='active'?tr('Actif','نشط'):status==='locked'?tr('Verrouillé','مقفل'):tr('Inactif','غير نشط');
const roleText=employee=>ar()?({technician:'تقني',technical_responsible:'مسؤول تقني',contractor:'مقاول خارجي',requester:'القسم الطالب',super_admin:'مشرف عام',group_admin:'إدارة المجموعة',accounting:'المشتريات والمحاسبة'}[employee.roleCode]||employee.role):employee.role;
const avatar=employee=>employee.hasPhoto?`<img src="api/mia_employee_photo.php?user_id=${encodeURIComponent(employee.id)}&amp;v=${state.photoVersion}" alt="">`:escapeHtml(initials(employee.name));
const selectEmployee=element=>state.employees[Number(element.dataset.index)];

function filteredEmployees(){
  const query=$('#employeeSearch').value.trim().toLocaleLowerCase(),status=$('#statusFilter').value,role=$('#roleFilter').value,specialty=$('#specialtyFilter').value;
  return state.employees.filter(employee=>(!query||[employee.name,employee.email,employee.phone,employee.city,employee.specialty,employee.role,employee.hotel].join(' ').toLocaleLowerCase().includes(query))
    &&(status==='all'||(status==='inactive'?employee.status!=='active':employee.status===status))
    &&(role==='all'||employee.role===role)&&(specialty==='all'||employee.specialty===specialty));
}
function actions(employee){
  const index=state.employees.indexOf(employee),statusAction=employee.status==='active'?tr('Suspendre','تعطيل'):tr('Activer','تفعيل');
  return `<div class="row-actions"><button class="row-action view-action" type="button" data-index="${index}" aria-label="${tr('Voir le profil de','عرض ملف')} ${escapeHtml(employee.name)}"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/></svg> ${tr('Voir','عرض')}</button><button class="row-action edit-action" type="button" data-index="${index}" aria-label="${tr('Modifier','تعديل')} ${escapeHtml(employee.name)}"><span aria-hidden="true">✎</span> ${tr('Modifier','تعديل')}</button><button class="row-action status-action ${employee.status==='active'?'is-suspend':'is-activate'}" type="button" data-index="${index}" aria-label="${statusAction} ${escapeHtml(employee.name)}">${statusAction}</button></div>`;
}
function rowHtml(employee){
  return `<tr><td><div class="employee-cell"><span class="employee-avatar">${avatar(employee)}</span><div><strong>${escapeHtml(employee.name)}</strong><small>${escapeHtml(employee.email||'—')}</small></div></div></td><td><strong>${escapeHtml(employee.hotel||'—')}</strong><small class="row-secondary">${escapeHtml(employee.city||'—')}</small></td><td><strong>${escapeHtml(employee.specialty||'—')}</strong><small class="row-secondary">${escapeHtml(roleText(employee))}</small></td><td dir="auto">${escapeHtml(employee.phone||'—')}</td><td>${escapeHtml(dateLabel(employee.createdAt))}</td><td><span class="status-chip ${employee.status==='active'?'active':'inactive'}">${escapeHtml(statusLabel(employee.status))}</span></td><td>${actions(employee)}</td></tr>`;
}
function cardHtml(employee){
  return `<article class="employee-card"><div class="employee-card-heading"><span class="employee-avatar">${avatar(employee)}</span><div class="employee-card-copy"><strong>${escapeHtml(employee.name)}</strong><small>${escapeHtml(employee.email||'—')}</small></div><span class="status-chip ${employee.status==='active'?'active':'inactive'}">${escapeHtml(statusLabel(employee.status))}</span></div><div class="employee-card-details"><div><small>${tr('Établissement','الفندق')}</small><strong>${escapeHtml(employee.hotel||'—')}</strong></div><div><small>${tr('Spécialité / rôle','التخصص / الدور')}</small><strong>${escapeHtml(employee.specialty||'—')} · ${escapeHtml(roleText(employee))}</strong></div><div><small>${tr('Téléphone','الهاتف')}</small><strong dir="auto">${escapeHtml(employee.phone||'—')}</strong></div><div><small>${tr('Date','التاريخ')}</small><strong>${escapeHtml(dateLabel(employee.createdAt))}</strong></div></div>${actions(employee)}</article>`;
}
function summary(){
  const unique=new Map();for(const employee of state.employees){const current=unique.get(String(employee.id));if(!current||current.status!=='active')unique.set(String(employee.id),employee);}
  const employees=[...unique.values()],active=employees.filter(employee=>employee.status==='active');
  $('#totalCount').textContent=String(active.length);
  $('#technicianCount').textContent=String(new Set(state.employees.filter(e=>e.status==='active'&&e.roleCode==='technician').map(e=>String(e.id))).size);
  $('#contractorCount').textContent=String(new Set(state.employees.filter(e=>e.status==='active'&&e.roleCode==='contractor').map(e=>String(e.id))).size);
  $('#inactiveCount').textContent=String(employees.filter(employee=>employee.status!=='active').length);
}
function render(){
  if(!state.ready)return;
  const employees=filteredEmployees();$('#employeeRows').innerHTML=employees.map(rowHtml).join('');$('#employeeCards').innerHTML=employees.map(cardHtml).join('');$('#emptyState').hidden=employees.length!==0;
  $('#directoryStatus').textContent=employees.length?tr(`${employees.length} affectation(s) affichée(s).`,`${employees.length} تعيينات معروضة.`):'';
  summary();
}
function setPendingCount(requests){$('#pendingCount').textContent=String(requests.filter(request=>request.status==='pending').length);}
function populateFilter(id,values){const select=$(id),selected=select.value;while(select.options.length>1)select.remove(1);[...new Set(values.filter(value=>value&&value!=='—'))].sort((a,b)=>a.localeCompare(b)).forEach(value=>select.add(new Option(value,value)));if([...select.options].some(option=>option.value===selected))select.value=selected;}
async function loadEmployees(){
  state.ready=false;$('#directoryStatus').textContent=tr('Chargement des employés…','جارٍ تحميل الموظفين…');
  try{
    const sessionResponse=await fetch('api/mia_auth.php?action=session',{cache:'no-store'});
    if(sessionResponse.status===401){location.href='login.html';return;}
    const session=await sessionResponse.json();if(!sessionResponse.ok||session.user.role!=='super_admin')throw new Error(tr('Accès réservé au Super Admin.','الدخول مخصص للمشرف العام.'));
    state.csrf=session.csrf;state.establishment=Number(session.user.establishment_id);
    const profileName=$('#profileButton strong');if(profileName)profileName.textContent=session.user.name;const profileAvatar=$('#profileButton .avatar');if(profileAvatar)profileAvatar.textContent=initials(session.user.name);
    const [usersResponse,requestsResponse,hotelsResponse]=await Promise.all([fetch('api/mia_users.php?scope=all',{cache:'no-store'}),fetch('api/mia_employee_requests.php?summary=1',{cache:'no-store'}).catch(()=>null),fetch('api/mia_registration_hotels.php',{cache:'no-store'}).catch(()=>null)]);
    const result=await usersResponse.json();if(!usersResponse.ok||!Array.isArray(result.data))throw new Error(result.error||tr('Chargement impossible.','تعذر تحميل البيانات.'));
    state.photoVersion=Date.now();state.employees=result.data.map(user=>({id:user.id,name:user.name,email:user.email,phone:user.phone,whatsapp:user.whatsapp,city:user.city||'',specialty:user.specialty||'',role:user.role_name||'',roleCode:user.role_code||'',status:user.status||'inactive',language:user.language||'fr',hasPhoto:Number(user.has_photo)===1,hotel:user.establishment_name||'',establishmentId:Number(user.establishment_id),createdAt:user.created_at,canReset:Number(user.can_reset_password)===1,source:user.registration_source}));
    try{if(requestsResponse&&requestsResponse.ok){const requests=await requestsResponse.json();if(Number.isInteger(Number(requests.pending_count))&&requests.pending_count!=null)$('#pendingCount').textContent=String(Number(requests.pending_count));else if(Array.isArray(requests.data))setPendingCount(requests.data);else $('#pendingCount').textContent='—';}else $('#pendingCount').textContent='—';}catch{$('#pendingCount').textContent='—';}
    try{if(hotelsResponse&&hotelsResponse.ok){const hotels=await hotelsResponse.json();state.hotels=Array.isArray(hotels.data)?hotels.data:[];}}catch{state.hotels=[];}
    populateFilter('#roleFilter',state.employees.map(employee=>employee.role));populateFilter('#specialtyFilter',state.employees.map(employee=>employee.specialty));
    state.ready=true;render();
  }catch(error){state.employees=[];$('#employeeRows').replaceChildren();$('#employeeCards').replaceChildren();$('#emptyState').hidden=true;$('#directoryStatus').textContent=error.message||tr('Chargement impossible.','تعذر تحميل البيانات.');}
}
let previewUrl=null;
function setPhotoPreview(src){if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl=null;}const preview=$('#employeePhotoPreview');preview.replaceChildren();if(src){const image=document.createElement('img');image.src=src;image.alt='';preview.append(image);}else preview.textContent='＋';}
function openEmployeeDialog(employee=null){
  if(!state.ready)return;
  const form=$('#employeeForm');form.reset();form.dataset.mode=employee?'edit':'create';form.dataset.id=employee?.id||'';form.dataset.establishmentId=String(employee?.establishmentId||state.establishment);
  form.elements.password.required=!employee;$('.password-field',form).hidden=!!employee;
  const assignedHotel=employee?.hotel||state.hotels.find(hotel=>Number(hotel.id)===state.establishment)?.name||`#${employee?.establishmentId||state.establishment}`;
  $('#employeeAssignment').textContent=`${tr('Établissement','الفندق')} : ${assignedHotel}`;
  $('[data-i18n="newAccount"]',form).textContent=employee?tr('Compte existant','حساب موجود'):tr('Nouvel accès','حساب جديد');
  $('[data-i18n="createEmployee"]',form).textContent=employee?tr('Modifier un employé','تعديل موظف'):tr('Créer un employé','إنشاء موظف');
  $('[data-i18n="createAccount"]',form).textContent=employee?tr('Enregistrer','حفظ'):tr('Créer le compte','إنشاء الحساب');
  setPhotoPreview(employee?.hasPhoto?`api/mia_employee_photo.php?user_id=${encodeURIComponent(employee.id)}&v=${state.photoVersion}`:'');
  if(employee){for(const key of ['name','email','phone','whatsapp','city','specialty','language','status'])form.elements[key].value=employee[key]||'';form.elements.role.value=roleValues[employee.roleCode]||'';}else{form.elements.status.value='active';form.elements.language.value=state.language;}
  $('#employeeDialog').showModal();
}
function showDetails(employee){
  if(!employee)return;$('#employeeDetailTitle').textContent=employee.name;
  const fields=[[tr('E-mail','البريد الإلكتروني'),employee.email],[tr('Téléphone','الهاتف'),employee.phone],[tr('WhatsApp','واتساب'),employee.whatsapp],[tr('Ville','المدينة'),employee.city],[tr('Établissement','الفندق'),employee.hotel],[tr('Spécialité','التخصص'),employee.specialty],[tr('Rôle','الدور'),roleText(employee)],[tr('Statut','الحالة'),statusLabel(employee.status)],[tr('Date de création','تاريخ الإنشاء'),dateLabel(employee.createdAt)],[tr('Origine','المصدر'),employee.source==='self_registered'?tr('Inscription approuvée','تسجيل تمت الموافقة عليه'):tr('Création par l’administration','أنشأته الإدارة')]];
  $('#employeeDetailContent').innerHTML=`<div class="detail-person"><span class="employee-avatar detail-avatar">${avatar(employee)}</span><div><strong>${escapeHtml(employee.name)}</strong><small>${escapeHtml(employee.email||'—')}</small></div><span class="status-chip ${employee.status==='active'?'active':'inactive'}">${escapeHtml(statusLabel(employee.status))}</span></div><div class="employee-detail-grid">${fields.map(([label,value])=>`<div><small>${escapeHtml(label)}</small><strong dir="auto">${escapeHtml(value||'—')}</strong></div>`).join('')}</div>`;
  const change=$('#changePassword');
  change.hidden=!employee.canReset || employee.establishmentId!==state.establishment;
  change.textContent=tr('Changer le mot de passe','تغيير كلمة المرور');
  change.onclick=()=>openPasswordDialog(employee);
  $('#employeeDetailDialog').showModal();
}
function openPasswordDialog(employee){
  if(!employee.canReset)return;
  const form=$('#passwordForm');
  form.reset();
  form.dataset.id=employee.id;
  $('#passwordTitle').textContent=$('#changePassword').textContent;
  $('#passwordEmployee').textContent=[employee.name, employee.email, statusLabel(employee.status)].join(' · ');
  $('#passwordLabel').textContent=tr('Nouveau mot de passe','كلمة المرور الجديدة');
  $('#confirmLabel').textContent=tr('Confirmer le mot de passe','تأكيد كلمة المرور');
  $('#passwordHint').textContent=tr('8 caractères minimum, 72 octets maximum. Le statut du compte reste inchangé.','8 أحرف على الأقل و72 بايت على الأكثر. لن تتغير حالة الحساب.');
  $('#cancelPassword').textContent=tr('Annuler','إلغاء');
  $('#savePassword').textContent=tr('Enregistrer','حفظ');
  $('#passwordError').textContent='';
  $('#passwordDialog').showModal();
}
$('#passwordDialog').addEventListener('close',()=>$('#passwordForm').reset());
$('#passwordDialog').addEventListener('cancel',event=>{if($('#savePassword').disabled)event.preventDefault();});
$('#passwordForm').addEventListener('submit',async event=>{
  event.preventDefault();
  const form=event.currentTarget,save=$('#savePassword'),error=$('#passwordError');
  if(save.disabled)return;
  const password=form.elements.newPassword.value;
  if(password!==form.elements.confirmation.value){
    error.textContent=tr('Les mots de passe ne correspondent pas.','كلمتا المرور غير متطابقتين.');
    form.elements.confirmation.focus();
    return;
  }
  if(!password.trim() || [...password].length<8 || new TextEncoder().encode(password).length>72){
    error.textContent=tr('Choisissez un mot de passe valide.','اختر كلمة مرور صالحة.');
    return;
  }
  save.disabled=$('#cancelPassword').disabled=true;
  error.textContent='';
  try{
    const response=await fetch('api/mia_users.php',{method:'POST',
      headers:{'Content-Type':'application/json','X-CSRF-Token':state.csrf},
      body:JSON.stringify({action:'reset_password',id:Number(form.dataset.id),password})});
    if(response.status===403){
      error.textContent=tr('Accès refusé ou session expirée. Actualisez la page.','رُفض الوصول أو انتهت الجلسة. حدّث الصفحة.');
      return;
    }
    if(!response.ok || !(await response.json()).success)throw new Error();
    form.reset();
    $('#passwordDialog').close();
    alert(tr('Mot de passe modifié. Le statut du compte reste inchangé.','تم تغيير كلمة المرور دون تغيير حالة الحساب.'));
  }catch{
    error.textContent=tr('Impossible de confirmer la modification. Vérifiez la connexion.','تعذر تأكيد التغيير. تحقق من الاتصال.');
  }finally{save.disabled=$('#cancelPassword').disabled=false;}
});
async function saveEmployee(event){
  event.preventDefault();const form=event.currentTarget,data=new FormData(form),button=form.querySelector('button[type=submit]');data.set('establishment_id',form.dataset.establishmentId);if(form.dataset.mode==='edit')data.set('id',form.dataset.id);button.disabled=true;
  try{const response=await fetch('api/mia_users.php',{method:'POST',headers:{'X-CSRF-Token':state.csrf},body:data});const result=await response.json();if(!response.ok)throw new Error(result.error||tr('Enregistrement impossible.','تعذر الحفظ.'));$('#employeeDialog').close();await loadEmployees();}
  catch(error){alert(error.message||tr('Enregistrement impossible.','تعذر الحفظ.'));}finally{button.disabled=false;}
}
async function toggleStatus(employee){
  if(!employee)return;const status=employee.status==='active'?'inactive':'active';
  if(!confirm(status==='active'?tr(`Activer le compte de ${employee.name} ?`,`تفعيل حساب ${employee.name}؟`):tr(`Suspendre le compte de ${employee.name} ?`,`تعطيل حساب ${employee.name}؟`)))return;
  try{const response=await fetch('api/mia_users.php',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':state.csrf},body:JSON.stringify({id:employee.id,status,establishment_id:employee.establishmentId,action:'status'})});const result=await response.json();if(!response.ok)throw new Error(result.error||tr('Modification impossible.','تعذر التعديل.'));await loadEmployees();}catch(error){alert(error.message||tr('Modification impossible.','تعذر التعديل.'));}
}
function exportCsv(){
  const rows=[['Nom','Email','Établissement','Ville','Spécialité','Rôle','Téléphone','Statut','Date'],...filteredEmployees().map(e=>[e.name,e.email,e.hotel,e.city,e.specialty,e.role,e.phone,e.status,dateLabel(e.createdAt)])];
  const safe=value=>{const text=String(value??'');return /^[\s]*[=+\-@\t\r]/.test(text)?`'${text}`:text;};
  const csv='\ufeff'+rows.map(row=>row.map(value=>`"${safe(value).replace(/"/g,'""')}"`).join(',')).join('\r\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const anchor=document.createElement('a');anchor.href=url;anchor.download='mia-hotels-employes.csv';anchor.click();URL.revokeObjectURL(url);
}
function setSidebar(open){$('#sidebar').classList.toggle('open',open);$('#sidebarBackdrop').hidden=!open;}
$('#menuButton').addEventListener('click',()=>setSidebar(true));$('#mobileMenuButton').addEventListener('click',()=>setSidebar(true));$('#sidebarClose').addEventListener('click',()=>setSidebar(false));$('#sidebarBackdrop').addEventListener('click',()=>setSidebar(false));
$('#addEmployeeButton').addEventListener('click',()=>openEmployeeDialog());$('#mobileAddEmployee').addEventListener('click',()=>openEmployeeDialog());
$$('[data-close]').forEach(button=>button.addEventListener('click',()=>$('#'+button.dataset.close).close()));$('#employeeForm').addEventListener('submit',saveEmployee);
$('#employeeForm').elements.photo.addEventListener('change',event=>{const file=event.target.files[0];setPhotoPreview('');if(!file)return;if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024){event.target.value='';alert(tr('Photo JPG, PNG ou WebP de 5 Mo maximum.','اختر صورة JPG أو PNG أو WebP بحجم لا يتجاوز 5 ميغابايت.'));return;}previewUrl=URL.createObjectURL(file);const image=document.createElement('img');image.src=previewUrl;image.alt='';$('#employeePhotoPreview').replaceChildren(image);});
$('#employeeDialog').addEventListener('close',()=>setPhotoPreview(''));
for(const id of ['employeeSearch','statusFilter','roleFilter','specialtyFilter'])$('#'+id).addEventListener(id==='employeeSearch'?'input':'change',render);
document.addEventListener('click', async event => {
  const view = event.target.closest('.view-action');
  const edit = event.target.closest('.edit-action');
  const status = event.target.closest('.status-action');
  if (view) showDetails(selectEmployee(view));
  if (edit) openEmployeeDialog(selectEmployee(edit));
  if (status) await toggleStatus(selectEmployee(status));
});
$('#searchForm').addEventListener('submit',event=>event.preventDefault());$('#exportButton').addEventListener('click',exportCsv);
function applyLanguage(){
  const arabic=ar();document.documentElement.lang=state.language;document.documentElement.dir=arabic?'rtl':'ltr';localStorage.setItem('miaLanguage',state.language);$('#langButton').textContent=arabic?'AR':'FR';
  const translations={department:['Service Technique','قسم الصيانة'],overview:['Vue générale','نظرة عامة'],orders:['Ordres de travail','أوامر العمل'],lots:['Lots techniques','الأقسام الفنية'],equipment:['Équipements','المعدات'],employees:['Employés','الموظفون'],planning:['Planning','التخطيط'],audit:['Audit & activité','النشاط والتدقيق'],settings:['Paramètres','الإعدادات'],establishment:['Établissement','المؤسسة'],title:['Gestion des employés','إدارة الموظفين'],subtitle:['Centralisez les comptes, les rôles et les compétences des équipes techniques.','حسابات وأدوار ومهارات فريق الصيانة في مكان واحد.'],accounts:['comptes actifs','حسابات نشطة'],addEmployee:['Nouvel employé','موظف جديد'],employeesTotal:['Employés actifs','الموظفون النشطون'],technicians:['Techniciens','تقنيون'],contractors:['Prestataires','مقاولو الصيانة'],inactive:['Inactifs','غير نشطين'],pendingTitle:['Demandes d’inscription','طلبات التسجيل'],pendingDescription:['Les nouvelles demandes attendent votre validation avant activation.','الطلبات الجديدة تنتظر موافقتك قبل تفعيل الحساب.'],directory:['Répertoire','الدليل'],employeeDirectory:['Annuaire des employés','دليل الموظفين'],export:['Exporter','تصدير'],status:['Statut','الحالة'],allStatuses:['Tous les statuts','جميع الحالات'],role:['Rôle','الدور'],allRoles:['Tous les rôles','جميع الأدوار'],specialty:['Spécialité','التخصص'],allSpecialties:['Toutes les spécialités','جميع التخصصات'],employee:['Employé','الموظف'],city:['Ville','المدينة'],phone:['Téléphone','الهاتف'],whatsapp:['WhatsApp','واتساب'],language:['Langue','اللغة'],fullName:['Nom complet','الاسم الكامل'],temporaryPassword:['Mot de passe temporaire','كلمة مرور مؤقتة'],accountStatus:['Statut du compte','حالة الحساب'],cancel:['Annuler','إلغاء'],newAccount:['Nouvel accès','حساب جديد'],createEmployee:['Créer un employé','إنشاء موظف'],createAccount:['Créer le compte','إنشاء الحساب'],noEmployees:['Aucun employé trouvé','لم يتم العثور على موظفين'],changeFilters:['Modifiez les filtres de recherche.','غيّر عوامل التصفية.']};
  translations.specialtyRole=['Spécialité / rôle','التخصص / الدور'];translations.date=['Date','التاريخ'];translations.actions=['Actions','الإجراءات'];translations.allEstablishments=['Tous les établissements','جميع الفنادق'];
  $$('[data-i18n]').forEach(element=>{const pair=translations[element.dataset.i18n];if(pair)element.textContent=pair[arabic?1:0];});
  const today=new Intl.DateTimeFormat(arabic?'ar-MA':'fr-FR',{weekday:'long',day:'numeric',month:'long'}).format(new Date());$('#todayLabel').textContent=today.charAt(0).toUpperCase()+today.slice(1);render();
}
$('#langButton').addEventListener('click',()=>{state.language=ar()?'fr':'ar';applyLanguage();});
document.addEventListener('keydown',event=>{if(event.key==='Escape')setSidebar(false);});
applyLanguage();
loadEmployees().then(()=>{
    const url=new URL(location.href);
    if(url.searchParams.get('quick')!=='add')return;
    url.searchParams.delete('quick');
    history.replaceState(history.state,'',url);
    if(state.ready)openEmployeeDialog();
  }).catch(error => {
    $('#directoryStatus').textContent = error.message || tr('Chargement impossible.', 'تعذر التحميل.');
  });
})();
