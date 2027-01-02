(()=>{'use strict';
 const $=s=>document.querySelector(s),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const messages={fr:{details:'Voir détails',edit:'Modifier',equipment:'équipements',orders:'ordres ouverts',none:'Aucun lot trouvé.',loading:'Chargement…',error:'Impossible de charger les données.',shared:'Ce référentiel est partagé entre les établissements. Toute modification sera visible pour tous.',confirm:'Ce lot est partagé entre les établissements. Confirmer la modification ?',saved:'Lot enregistré.',noEquipment:'Aucun équipement dans cet établissement.',noOrders:'Aucun ordre ouvert dans cet établissement.',equipmentTitle:'Équipements',ordersTitle:'Ordres ouverts',limit:'Affichage limité à 100 éléments par liste.',location:'Sans localisation',close:'Fermer',status:{in_service:'En service',out_of_service:'Hors service',maintenance:'Maintenance',retired:'Retiré',new:'Nouveau',assigned:'Affecté',accepted:'Accepté',in_progress:'En cours',waiting:'En attente'}},ar:{details:'عرض التفاصيل',edit:'تعديل',equipment:'معدات',orders:'أوامر مفتوحة',none:'لم يتم العثور على أي قسم.',loading:'جارٍ التحميل…',error:'تعذر تحميل البيانات.',shared:'هذه الأقسام مشتركة بين المؤسسات. أي تعديل سيظهر لدى الجميع.',confirm:'هذا القسم مشترك بين المؤسسات. هل تؤكد التعديل؟',saved:'تم حفظ القسم.',noEquipment:'لا توجد معدات في هذه المؤسسة.',noOrders:'لا توجد أوامر مفتوحة في هذه المؤسسة.',equipmentTitle:'المعدات',ordersTitle:'أوامر العمل المفتوحة',limit:'تظهر أول 100 نتيجة كحد أقصى في كل قائمة.',location:'بدون موقع',close:'إغلاق',status:{in_service:'في الخدمة',out_of_service:'خارج الخدمة',maintenance:'صيانة',retired:'مسحوبة',new:'جديد',assigned:'مُسند',accepted:'مقبول',in_progress:'قيد التنفيذ',waiting:'في الانتظار'}}};
 let csrf='',items=[],can=false,busy=false,detail=null,requestId=0;const lang=()=>window.opsI18n?.language==='ar'?'ar':'fr',t=k=>messages[lang()][k],name=x=>lang()==='ar'&&x.name_ar?x.name_ar:x.name_fr;
 async function request(url,options){const r=await fetch(url,options);let j;try{j=await r.json();}catch{throw Error(t('error'));}if(!r.ok)throw Error(j.error||t('error'));return j.data;}
 const tr=(fr,ar)=>lang()==='ar'?ar:fr;
 const api='api/mia_lots.php';
 const money=v=>v==null?'—':Number(v).toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2})+' MAD';
 let technicians=[],locations=[],task=null;
 const button=(key,label,value='',style='')=>`<button type="button" class="${style}" data-${key}="${esc(value)}">${label}</button>`;
 function metrics(x){
   const rate=Number(x.fleet)?(100*x.faults/x.fleet).toFixed(1)+' %':'—';
   return `<div class="lot-metrics">
    <div>${tr('Maintenance','تكلفة الصيانة')}<strong dir="ltr">${money(x.cost)}</strong></div>
    <div>${tr('Hors service','خارج الخدمة')}<strong dir="ltr">${rate}</strong></div></div>`;
 }
 function render(){
   const q=$('#search').value.trim().toLocaleLowerCase();
   const rows=items.filter(x=>[x.code,x.name_fr,x.name_ar].join(' ').toLocaleLowerCase().includes(q));
   $('#lotsList').innerHTML=rows.map(x=>`<article class="asset-card">
     <div class="asset-card-top"><b>${esc(x.code)}</b><span>${Number(x.equipment_count)} ${t('equipment')}</span></div>
     <h2>${esc(name(x))}</h2><p>${Number(x.open_orders)} ${t('orders')}</p>
     ${metrics(x)}
     <div class="asset-card-actions">${button('details',t('details'),x.id,'lot-details-button')}
       ${can?button('edit',t('edit'),x.id):''}</div>
     ${can?`<div class="lot-links">${button('add','+ '+tr('Équipement','معدة'),x.id)}
       ${button('create','+ '+tr('Intervention','تدخل'),x.id)}</div>`:''}
   </article>`).join('')||`<p>${t('none')}</p>`;
 }
 async function load(){
   const data=await request(api,{cache:'no-store'});
   ({items,csrf,technicians,locations,can_manage:can}=data);
   $('#newLot').hidden=!can;
   render();
 }
 function status(s){
   const extra={closed:tr('Clôturé','مغلق'),resolved:tr('Résolu','تم الحل'),cancelled:tr('Annulé','ملغى')};
   return esc(t('status')[s]||extra[s]||s);
 }
 function orderRow(o){
   const events=(o.events||[]).map(v=>`<li>${esc(v.created_at)} · ${esc(v.actor||'—')} · ${status(v.to_status)}<br>${esc(v.comment||'')}</li>`).join('');
   return `<section class="lot-order">
     <div class="lot-detail-row"><div><strong>${esc(o.number)} · ${esc(o.title)}</strong><br>
     <small>${esc([o.location_name,o.equipment_code,o.created_at].filter(Boolean).join(' · '))}</small></div>
     <b>${esc(o.priority)} · ${status(o.status)}</b></div>
     <p>${esc(o.technician||tr('Non affecté','غير مسند'))} · <bdi>${money(o.maintenance_cost)}</bdi></p>
     ${detail.history?`<details><summary>${tr('Suivi de l’intervention','تتبع التدخل')}</summary>
       <p>${[o.description,o.cause,o.action_done,o.cancellation_reason,o.resolved_at,o.closed_at].filter(Boolean).map(esc).join('<br>')}</p>
       <ol>${events}</ol></details>`:''}
     ${can?`<div class="lot-links">${o.status==='new'?button('assign',tr('Assigner un technicien','تعيين تقني'),o.id):''}
       ${button('cost',tr('Saisir le coût','تسجيل التكلفة'),o.id)}</div>`:''}
   </section>`;
 }
 function renderDetails(){
   if(!detail)return;
   const {item,equipment,orders,history,page,more}=detail;
   const x=items.find(l=>+l.id===+item.id);
   $('#detailTitle').textContent=item.code+' — '+name(item);
   $('#detailContent').innerHTML=`${x?metrics(x)+`<small>${tr(
     'Coûts saisis sur '+x.priced+' OT, tous statuts. Hors service : '+x.faults+' / '+x.fleet+' équipements hors retraits.',
     'التكلفة المسجلة في '+x.priced+' أمر عمل بجميع الحالات. خارج الخدمة '+x.faults+' من '+x.fleet+' دون المعدات المسحوبة.')}</small>`:''}
     <div class="lot-tabs">${button('view',t('ordersTitle'),'open',history?'':'selected')}
     ${button('view',tr('Historique complet','السجل الكامل'),'history',history?'selected':'')}</div>
     ${history?'':`<details class="lot-equipment" open><summary>${t('equipmentTitle')} (${equipment.length})</summary>
       ${equipment.map(e=>`<div class="lot-detail-row"><div>${esc(e.internal_code)} — ${esc(e.name)}<br>
       <small>${esc(e.location_name||t('location'))}</small></div><small>${status(e.status)}</small></div>`).join('')||t('noEquipment')}</details>`}
     ${orders.map(orderRow).join('')||`<p>${history?tr('Aucune intervention.','لا توجد تدخلات.'):t('noOrders')}</p>`}
     <div class="lot-links">${page>1?button('page',tr('Précédent','السابق'),page-1):''}
       ${more?button('page',tr('Suivant','التالي'),page+1):''}</div>
     ${can?button('delete',tr('Supprimer le lot','حذف القسم'),item.id,'lot-danger'):''}`;
 }
 async function showDetails(id,history=false,page=1,create=false){
   const seq=++requestId;
   detail=null;
   $('#detailTitle').textContent=t('details');
   $('#detailContent').replaceChildren();
   $('#detailMessage').textContent=t('loading');
   const modal=$('#lotDetails');
   if(!modal.open)modal.showModal();
   modal.scrollTop=0;
   try{
     const data=await request(api+'?id='+Number(id)+'&view='+(history?'history':'open')+'&page='+page);
     if(seq!==requestId)return;
     detail=data;
     $('#detailMessage').textContent='';
     renderDetails();
     if(create)openTask('create',data.item);
   }catch(e){if(seq===requestId)$('#detailMessage').textContent=e.message;}
 }
 function select(label,key,rows,display,required=false){
   return `<label>${label}<select name="${key}" ${required?'required':''}><option value="">${required?tr('Choisir','اختر'):'—'}</option>
     ${rows.map(r=>`<option value="${Number(r.id)}">${esc(display(r))}</option>`).join('')}</select></label>`;
 }
 function openTask(kind,item,order){
   if(!can||busy)return;
   task={kind,item,order};
   const titles={add:tr('Ajouter un équipement','إضافة معدة'),create:tr('Créer une intervention','إنشاء تدخل'),
     assign:tr('Assigner un technicien','تعيين تقني'),cost:tr('Coût de maintenance','تكلفة الصيانة'),delete:tr('Supprimer le lot','حذف القسم')};
   const place=select(tr('Localisation','الموقع'),'location_id',locations,r=>r.name,kind==='create');
   const tech=select(tr('Technicien','التقني'),'assigned_technician_id',technicians,r=>[r.name,r.specialty].filter(Boolean).join(' · '),kind==='assign');
   let fields='';
   if(kind==='add')fields=`<label>${tr('Code interne','الرمز الداخلي')}<input name="internal_code" pattern="[a-zA-Z0-9_\\-]{2,50}" required maxlength="50"></label>
     <label>${tr('Nom','اسم المعدة')}<input name="name" required minlength="2" maxlength="150"></label>${place}
     <label>${tr('État','الحالة')}<select name="status">${['in_service','maintenance','out_of_service','retired'].map(s=>`<option value="${s}">${status(s)}</option>`).join('')}</select></label>`;
   if(kind==='create')fields=`<label>${tr('Titre','العنوان')}<input name="title" required minlength="3" maxlength="150"></label>
     ${select(tr('Équipement','المعدة'),'equipment_id',detail.equipment,e=>e.internal_code+' · '+e.name)}
     ${place}<label>${tr('Priorité','الأولوية')}<select name="priority"><option>P1</option><option selected>P2</option><option>P3</option></select></label>
     ${tech}<label>${tr('Description','الوصف')}<textarea name="description"></textarea></label>`;
   if(kind==='assign')fields=tech+(!technicians.length?tr('Aucun technicien actif','لا يوجد تقني نشط'):'');
   if(kind==='cost')fields=`<label>${tr('Total de cet OT (MAD)','إجمالي تكلفة هذا التدخل بالدرهم')}<input name="amount" type="number" step="0.01" min="0" max="9999999999.99" required value="${esc(order.maintenance_cost??'')}"></label>`;
   if(kind==='delete')fields=`<p class="lot-notice">${tr('Suppression définitive pour tous les hôtels. Seuls les lots sans équipement ni intervention peuvent être supprimés.','حذف نهائي لجميع الفنادق. لا يمكن حذف قسم مرتبط بمعدات أو تدخلات.')}</p>`;
   const f=$('#taskForm');
   f.innerHTML=`<h2 id="taskTitle">${titles[kind]}</h2><strong>${esc(item.code+' · '+name(item)+(order?' · '+order.number:''))}</strong>
     ${fields}<p role="alert" id="taskError"></p><menu>${button('cancel',tr('Annuler','إلغاء'))}
     <button type="submit" class="${kind==='delete'?'lot-danger':''}">${kind==='delete'?titles.delete:tr('Enregistrer','حفظ')}</button></menu>`;
   f.querySelector('[data-cancel]').onclick=()=>$('#taskDialog').close();
   if(kind==='create')f.elements.equipment_id.onchange=()=>{
     const e=detail.equipment.find(x=>+x.id===+f.elements.equipment_id.value);
     if(e?.location_id)f.elements.location_id.value=e.location_id;
   };
   $('#taskDialog').showModal();
   if(kind==='delete')f.querySelector('[data-cancel]').focus();
 }

 $('#taskDialog').oncancel=e=>{if(busy)e.preventDefault();};
 $('#taskForm').onsubmit=async e=>{
   e.preventDefault();
   if(busy)return;
   const f=e.currentTarget,{kind,item,order}=task;
   const values=Object.fromEntries(new FormData(f));
   const payload={
     add:{...values,lot_id:item.id},
     create:{...values,lot_id:item.id},
     assign:{...values,id:order?.id,lot_id:item.id,action:'transition',to_status:'assigned'},
     cost:{...values,id:item.id,order_id:order?.id,action:'cost'},
     delete:{id:item.id,code:item.code,action:'delete'}
   }[kind];
   const url=kind==='add'?'api/mia_equipment.php':['create','assign'].includes(kind)?'api/mia_work_orders.php':api;
   const lock=v=>{busy=v;f.querySelectorAll('button').forEach(b=>b.disabled=v);};
   lock(true);
   try{
     await request(url,{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':csrf},body:JSON.stringify(payload)});
   }catch(error){
     $('#taskError').textContent=lang()==='ar'&&kind==='delete'? 'تعذر الحذف. تحقق من ارتباط القسم بمعدات أو تدخلات في أي فندق.':error.message;
     return;
   }finally{lock(false);}
   $('#taskDialog').close();
   if(kind==='delete')$('#lotDetails').close();
   $('#message').textContent=tr('Modification enregistrée.','تم الحفظ.');
   try{await load();}catch(error){$('#message').textContent=error.message;}
   if(kind!=='delete') await showDetails(item.id,kind==='cost'&&detail?.history,kind==='cost' ? detail?.page ?? 1 : 1);
 };
 $('#lotsList').onclick=async e=>{
   const data=e.target.closest('button')?.dataset;
   if(!data)return;
   const item=items.find(x=>+x.id===Number(data.edit||data.add||data.create||data.details));
   if(!item)return;
   if(data.edit)edit(item);
   else if(data.add)openTask('add',item);
   else await showDetails(item.id,false,1,!!data.create);
 };
 $('#detailContent').onclick=async e=>{
   const d=e.target.closest('button')?.dataset;
   if(!d||!detail)return;
   const {item,orders,history}=detail;
   if(d.view) await showDetails(item.id,d.view==='history');
   else if(d.page) await showDetails(item.id,history,Number(d.page));
   if(d.delete)openTask('delete',item);
   if(d.assign||d.cost)openTask(d.assign?'assign':'cost',item,orders.find(o=>+o.id===Number(d.assign||d.cost)));
 };

 function edit(item){const form=$('#lotForm');form.reset();form.elements.id.value=item?.id||'';form.elements.code.value=item?.code||'';form.elements.name_fr.value=item?.name_fr||'';form.elements.name_ar.value=item?.name_ar||'';$('#sharedNotice').textContent=t('shared');$('#lotFormError').textContent='';$('#lotDialog').showModal();}
 $('#search').addEventListener('input',render);$('#refresh').onclick=()=>load().then(()=>$('#message').textContent='').catch(e=>$('#message').textContent=e.message);$('#newLot').onclick=()=>edit(null);
 document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());$('#closeDetails').onclick=()=>$('#lotDetails').close();$('#lotDetails').addEventListener('close',()=>{requestId++;detail=null;});
 $('#lotForm').onsubmit=async e=>{e.preventDefault();if(busy)return;const payload=Object.fromEntries(new FormData(e.currentTarget));if(payload.id&&!confirm(t('confirm')))return;busy=true;$('#saveLot').disabled=true;$('#lotFormError').textContent='';try{await request('api/mia_lots.php',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':csrf},body:JSON.stringify(payload)});$('#lotDialog').close();$('#message').textContent=t('saved');try{await load();}catch(error){$('#message').textContent=error.message;}}catch(error){$('#lotFormError').textContent=error.message;}finally{busy=false;$('#saveLot').disabled=false;}};
 document.addEventListener('ops-language-change',()=>{render();$('#search').placeholder=lang()==='ar'?'الرمز أو الاسم':'Code ou nom';$('#sharedNotice').textContent=t('shared');$('#closeDetails').setAttribute('aria-label',t('close'));if(detail)renderDetails();});
 load().catch(e=>$('#message').textContent=e.message);
})();
