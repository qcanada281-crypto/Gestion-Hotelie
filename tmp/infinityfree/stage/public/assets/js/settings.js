(()=>{'use strict';
 const form=document.querySelector('#settingsForm'),message=document.querySelector('#message'),save=document.querySelector('#save'),estateName=document.querySelector('#settingsEstateName');
 let csrf='',canEdit=false,saving=false;
 const text=(fr,ar)=>window.opsI18n?.language==='ar'?ar:fr;
 function show(value,isError=false){message.textContent=value;message.setAttribute('role',isError?'alert':'status');message.style.color=isError?'#a32939':'';}
 async function request(options){
  let response;try{response=await fetch('api/mia_settings.php',{cache:'no-store',...options});}catch{throw Error(text('Connexion impossible. Vérifiez votre réseau.','تعذر الاتصال. تحقق من الشبكة.'));}
  let result;try{result=await response.json();}catch{throw Error(text('Réponse du serveur invalide.','استجابة الخادم غير صالحة.'));}
  if(!response.ok)throw Error(result.error||text('Opération impossible.','تعذرت العملية.'));
  return result;
 }
 async function load(){
  const result=await request();csrf=result.csrf;canEdit=Boolean(result.can_edit);
  Object.entries(result.data||{}).forEach(([key,value])=>{if(form.elements[key])form.elements[key].value=value??'';});
  if(estateName)estateName.textContent=result.data?.name||estateName.textContent;
  [...form.elements].forEach(element=>{element.disabled=!canEdit;});
  if(!canEdit)show(text('Lecture seule : réservé à l’administration.','للقراءة فقط: مخصص للإدارة.'));
  return result.data;
 }
 form.addEventListener('submit',async event=>{
  event.preventDefault();if(saving||!canEdit)return;
  saving=true;save.disabled=true;show(text('Enregistrement…','جارٍ الحفظ…'));
  try{
   await request({method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':csrf},body:JSON.stringify(Object.fromEntries(new FormData(form)))});
   try{await load();show(text('Paramètres enregistrés et vérifiés.','تم حفظ الإعدادات وإعادة تحميلها.'));}
   catch{show(text('Enregistré, mais vérification impossible. Actualisez la page.','تم الحفظ، لكن تعذرت إعادة التحميل. حدّث الصفحة للتحقق.'),true);}
  }catch(error){show(error.message,true);}
  finally{saving=false;save.disabled=!canEdit;}
 });
 load().catch(error=>{[...form.elements].forEach(element=>{element.disabled=true;});show(error.message,true);});
})();
