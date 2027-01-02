(()=>{'use strict';
  const content=document.querySelector('#detailContent');
  if(!content)return;
  const ar=()=>document.documentElement.dir==='rtl';
  const label=(fr,arabic)=>ar()?arabic:fr;
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let current=0;
  async function attach(){
    const detail=content.querySelector('.guest-request-detail');
    const match=document.querySelector('#detailNumber')?.textContent.match(/^URG-(\d+)$/);
    if(!detail||!match||detail.querySelector('.guest-assignment'))return;
    const requestId=Number(match[1]), sequence=++current;
    const section=document.createElement('section'); section.className='guest-assignment';
    section.innerHTML=`<h3>${label('Affecter un technicien','تعيين تقني')}</h3><p>${label('Chargement…','جارٍ التحميل…')}</p>`;
    detail.append(section);
    try {
      const response=await fetch(`api/mia_guest_assignment.php?request_id=${requestId}`,{cache:'no-store'}),result=await response.json();
      if(sequence!==current||!section.isConnected)return;
      if(response.status===403){section.innerHTML=`<h3>${label('Affectation réservée à l’administration','التعيين خاص بالإدارة')}</h3><p>${label('Connectez-vous avec un compte administrateur pour affecter un technicien. Les techniciens retrouvent leurs missions dans Messages.','خاص حساب الإدارة لتعيين تقني. التقني كيلقى المهام ديالو في الرسائل.')}</p><a href="messages.html">${label('Ouvrir les messages','فتح الرسائل')}</a>`;return;}
      if(!response.ok)throw Error(result.error||'Erreur');
      const {assignment,staff}=result.data;
      if(assignment){section.dataset.assignmentRequest=String(requestId);section.innerHTML=`<h3>${label('Technicien affecté','التقني المعين')}</h3><p>${esc(assignment.name)} · ${esc(assignment.specialty||'—')}</p><p data-confirmation-status aria-live="polite">${assignment.acknowledged_at?label('Mission confirmée par le technicien','أكد التقني استلام المهمة'):label('En attente de confirmation du technicien','في انتظار تأكيد التقني')}</p><a href="messages.html?conversation=${Number(assignment.id)}">${label('Ouvrir la conversation','فتح المحادثة')}</a>`;return;}
      const specialties=[...new Set(staff.map(p=>(p.specialty||'').trim()).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b, ar() ? 'ar' : 'fr'));
      if(!specialties.length){section.innerHTML=`<h3>${label('Affecter un technicien','تعيين تقني')}</h3><p>${label('Aucun technicien de garde avec spécialité renseignée.','لا يوجد تقني في الوردية الحالية بتخصص مسجل.')}</p>`;return;}
      section.innerHTML=`<h3>${label('Affecter un technicien de garde','تعيين تقني في الوردية')}</h3><label>${label('Spécialité','التخصص')}<select data-specialty><option value="">${label('Choisir','اختر')}</option>${specialties.map(s=>`<option value="${esc(s)}">${esc(s)}</option>`).join('')}</select></label><label>${label('Technicien','التقني')}<select data-person disabled><option value="">${label('Choisir une spécialité','اختر التخصص')}</option></select></label><button type="button" class="primary-button" data-assign disabled>${label('Enregistrer l’affectation','حفظ التعيين')}</button><p data-result aria-live="polite"></p><small>${label('La mission sera visible dans la messagerie du technicien. WhatsApp n’est pas configuré.','ستظهر المهمة في رسائل التقني. واتساب غير مفعّل.')}</small>`;
      const specialty=section.querySelector('[data-specialty]'),person=section.querySelector('[data-person]'),button=section.querySelector('[data-assign]'),message=section.querySelector('[data-result]');
      specialty.addEventListener('change',()=>{const matches=staff.filter(p=>(p.specialty||'').trim()===specialty.value);person.innerHTML=`<option value="">${label('Choisir','اختر')}</option>`+matches.map(p=>`<option value="${Number(p.id)}">${esc(p.name)}</option>`).join('');person.disabled=!specialty.value;button.disabled=true;});
      person.addEventListener('change',()=>button.disabled=!person.value);
      button.addEventListener('click',async()=>{button.disabled=true;message.textContent='';try{const res=await fetch('api/mia_guest_assignment.php',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({request_id:requestId,staff_id:Number(person.value)})}),data=await res.json();if(!res.ok)throw Error(data.error||'Erreur');section.remove();await attach();}catch(e){message.textContent=e.message;button.disabled=false;}});
    }catch(e){if(section.isConnected)section.querySelector('p').textContent=label('Impossible de charger les affectations.','تعذر تحميل التعيينات.');}
  }
  new MutationObserver(() => {
    if (content.querySelector('.guest-request-detail:not(:has(.guest-assignment))')) {
      attach().catch(() => console.warn(label('Affectation indisponible.', 'التعيين غير متاح.')));
    }
  }).observe(content,{childList:true,subtree:true});
  let refreshing=false;
  setInterval(async()=>{
    const section=content.querySelector('.guest-assignment[data-assignment-request]');
    if(refreshing||!section||!section.closest('dialog')?.open)return;
    refreshing=true;
    try{
      const response=await fetch(`api/mia_guest_assignment.php?request_id=${encodeURIComponent(section.dataset.assignmentRequest)}`,{cache:'no-store'});
      if(!response.ok)return;
      const result=await response.json(),status=section.querySelector('[data-confirmation-status]');
      if(section.isConnected&&status&&result.data?.assignment)status.textContent=result.data.assignment.acknowledged_at?label('Mission confirmée par le technicien','أكد التقني استلام المهمة'):label('En attente de confirmation du technicien','في انتظار تأكيد التقني');
    }catch(_){}finally{refreshing=false;}
  },15000);
})();
