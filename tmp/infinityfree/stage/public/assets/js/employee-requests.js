(()=>{'use strict';
const list=document.querySelector('#requests'),message=document.querySelector('#message');let csrf='',hotels=[];
const roles=[['technician','Technicien'],['technical_responsible','Responsable technique'],['contractor','Prestataire externe'],['requester','Service demandeur'],['accounting','Achats et comptabilité']];
function text(parent,tag,value){const element=document.createElement(tag);element.textContent=value;parent.append(element);return element;}
async function load(){
  try{const [response,hotelResponse]=await Promise.all([fetch('api/mia_employee_requests.php?status=pending',{cache:'no-store'}),fetch('api/mia_registration_hotels.php',{cache:'no-store'})]);if(response.status===401){location.href='login.html';return;}const payload=await response.json(),hotelData=await hotelResponse.json();if(!response.ok||!hotelResponse.ok)throw new Error(payload.error||'Accès impossible.');csrf=payload.csrf;hotels=hotelData.data;list.replaceChildren();const pending=payload.data.filter(item=>item.status==='pending');if(!pending.length){text(list,'p','Aucune demande en attente.');return;}for(const item of pending)render(item);}
  catch(error){message.textContent=error.message||'Chargement impossible.';}
}
function render(item){
  const card=document.createElement('article');card.className='request-card';if(item.has_photo){const photo=document.createElement('img');photo.src=`api/mia_employee_photo.php?request_id=${encodeURIComponent(item.id)}`;photo.alt='Photo du demandeur';card.append(photo);}
  text(card,'h2',item.name);text(card,'p',`${item.specialty} · ${item.city}`);text(card,'p',`${item.email} · ${item.phone}${item.whatsapp?' · WhatsApp : '+item.whatsapp:''}`);
  const role=document.createElement('select');role.setAttribute('aria-label','Rôle attribué');roles.forEach(([value,label])=>role.add(new Option(label,value)));card.append(role);
  const hotel=document.createElement('select');hotel.setAttribute('aria-label','Établissement attribué');hotels.forEach(entry=>hotel.add(new Option(entry.name,entry.id)));hotel.value=String(item.establishment_id);card.append(hotel);
  const approve=text(card,'button','Approuver');approve.type='button';approve.addEventListener('click',()=>decide(item.id,'approve',{role:role.value,establishment_id:Number(hotel.value)},card));
  const reject=text(card,'button','Refuser');reject.type='button';reject.addEventListener('click',()=>{const reason=prompt('Motif du refus :');if(reason!==null&&reason.trim().length>=3)decide(item.id,'reject',{reason:reason.trim()},card);else if(reason!==null)message.textContent='Le motif doit contenir au moins 3 caractères.';});list.append(card);
}
async function decide(id,action,extra,card){
  card.querySelectorAll('button').forEach(button=>button.disabled=true);message.textContent='';
  try{const response=await fetch('api/mia_employee_requests.php',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':csrf},body:JSON.stringify({id,action,...extra})});const result=await response.json();if(!response.ok)throw new Error(result.error||'Action impossible.');message.className='success';message.textContent=action==='approve'?'Compte approuvé.':'Demande refusée.';await load();}
  catch(error){message.className='';message.textContent=error.message;card.querySelectorAll('button').forEach(button=>button.disabled=false);}
}
load();
})();
