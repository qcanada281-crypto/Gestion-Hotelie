(()=>{'use strict';
const list=document.querySelector('#requests'),message=document.querySelector('#message');let csrf='',hotels=[];
let arabic=localStorage.getItem('miaLanguage')==='ar';
const t=(fr,ar)=>arabic?ar:fr;
const langButton=document.getElementById('requestLang');
function translate(){
  document.documentElement.lang=t('fr','ar');
  document.documentElement.dir=t('ltr','rtl');
  langButton.textContent=t('العربية','FR');
  document.querySelectorAll('[data-rtl]').forEach(el=>{
    el.dataset.ltr ??= el.textContent;
    el.textContent=t(el.dataset.ltr,el.dataset.rtl);
  });
}
langButton.onclick=()=>{
  arabic=!arabic;
  localStorage.setItem('miaLanguage',t('fr','ar'));
  translate();
};
translate();
const roles=[['technician','Technicien','تقني'],['technical_responsible','Responsable technique','المسؤول التقني'],['contractor','Prestataire externe','مقدم خدمات خارجي'],['requester','Service demandeur','المصلحة الطالبة'],['accounting','Achats et comptabilité','المشتريات والمحاسبة']];
function text(parent,tag,value){const element=document.createElement(tag);element.textContent=value;parent.append(element);return element;}
async function load(){
  try{const [response,hotelResponse]=await Promise.all([fetch('api/mia_employee_requests.php?status=pending',{cache:'no-store'}),fetch('api/mia_registration_hotels.php',{cache:'no-store'})]);if(response.status===401){location.href='login.html';return;}const payload=await response.json(),hotelData=await hotelResponse.json();if(!response.ok||!hotelResponse.ok)throw new Error(payload.error||t('Accès impossible.','تعذر الوصول.'));csrf=payload.csrf;hotels=hotelData.data;list.replaceChildren();const pending=payload.data.filter(item=>item.status==='pending');if(!pending.length){text(list,'p','Aucune demande en attente.').dataset.rtl='لا توجد طلبات قيد الانتظار.';translate();return;}for(const item of pending)render(item);translate();}
  catch(error){message.textContent=error.message||t('Chargement impossible.','تعذر التحميل.');}
}
function render(item){
  const card=document.createElement('article');card.className='request-card';if(item.has_photo){const photo=document.createElement('img');photo.src=`api/mia_employee_photo.php?request_id=${encodeURIComponent(item.id)}`;photo.alt=t('Photo du demandeur','صورة صاحب الطلب');card.append(photo);}
  text(card,'h2',item.name);text(card,'p',`${item.specialty} · ${item.city}`);text(card,'p',`${item.email} · ${item.phone}${item.whatsapp?' · WhatsApp : '+item.whatsapp:''}`);
  const role=document.createElement('select');role.setAttribute('aria-label',t('Rôle attribué','الدور المحدد'));roles.forEach(([value,label,ar])=>{const opt=new Option(label,value);opt.dataset.rtl=ar;role.add(opt)});card.append(role);
  const hotel=document.createElement('select');hotel.setAttribute('aria-label',t('Établissement attribué','المؤسسة المحددة'));hotels.forEach(entry=>hotel.add(new Option(entry.name,entry.id)));hotel.value=String(item.establishment_id);card.append(hotel);
  const approve=text(card,'button','Approuver');approve.dataset.rtl='قبول';approve.type='button';approve.addEventListener('click',()=>decide(item.id,'approve',{role:role.value,establishment_id:Number(hotel.value)},card));
  const reject=text(card,'button','Refuser');reject.dataset.rtl='رفض';reject.type='button';reject.addEventListener('click',async()=>{
    const reason = prompt(t('Motif du refus :','سبب الرفض'))?.trim();
    if (reason === undefined) return;
    if (reason.length < 3) {
      message.textContent=t('Le motif doit contenir au moins 3 caractères.','يجب أن يتضمن السبب ثلاثة أحرف على الأقل.');
      return;
    }
    await decide(item.id,'reject',{reason},card);
  });
  list.append(card);
}
async function decide(id,action,extra,card){
  card.querySelectorAll('button').forEach(button=>button.disabled=true);message.textContent='';
  try{const response=await fetch('api/mia_employee_requests.php',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':csrf},body:JSON.stringify({id,action,...extra})});const result=await response.json();if(!response.ok)throw new Error(result.error||t('Action impossible.','تعذر تنفيذ الإجراء.'));message.className='success';message.textContent=action==='approve'?t('Compte approuvé.','تم قبول الحساب.'):t('Demande refusée.','تم رفض الطلب.');await load();}
  catch(error){message.className='';message.textContent=error.message;card.querySelectorAll('button').forEach(button=>button.disabled=false);}
}
void load();
})();
