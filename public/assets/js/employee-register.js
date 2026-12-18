(()=>{'use strict';
const form=document.querySelector('#registration');
const message=document.querySelector('#message');
const select=form.elements.establishment_id;
async function loadHotels(){
  try{const response=await fetch('api/mia_registration_hotels.php',{cache:'no-store'});const result=await response.json();if(!response.ok)throw new Error();select.replaceChildren(new Option('Choisir un établissement',''));for(const hotel of result.data)select.add(new Option(hotel.name,hotel.id));}
  catch{select.replaceChildren(new Option('Établissements indisponibles',''));message.textContent='Impossible de charger les établissements. Réessayez plus tard.';}
}
form.addEventListener('submit',async event=>{
  event.preventDefault();message.className='';message.textContent='';
  if(form.elements.password.value!==form.elements.confirm_password.value){message.textContent='Les mots de passe ne correspondent pas.';return;}
  const button=form.querySelector('button[type=submit]');button.disabled=true;
  try{const data=new FormData(form);data.delete('confirm_password');const response=await fetch('api/mia_employee_registration.php',{method:'POST',body:data});const result=await response.json();if(!response.ok)throw new Error(result.error||'Envoi impossible.');form.reset();message.className='success';message.textContent=result.message;}
  catch(error){message.textContent=error.message||'Envoi impossible. Réessayez.';}finally{button.disabled=false;}
});
loadHotels();
})();
