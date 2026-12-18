(()=>{'use strict';
  const email=document.querySelector('#loginEmail');
  const password=document.querySelector('#loginPassword');
  const choices=[...document.querySelectorAll('[data-admin-email]')];
  if(!email||!password||!choices.length)return;
  const clearSelection=()=>{
    choices.forEach(item=>item.setAttribute('aria-pressed','false'));
    delete document.body.dataset.selectedAdminProfile;
  };
  const syncSelection=()=>{
    const value=email.value.trim().toLocaleLowerCase();
    const match=choices.find(item=>(item.dataset.adminEmail||'').toLocaleLowerCase()===value);
    if(!match){clearSelection();return;}
    choices.forEach(item=>item.setAttribute('aria-pressed',String(item===match)));
    document.body.dataset.selectedAdminProfile=match.dataset.adminProfile||'';
  };
  choices.forEach(choice=>choice.addEventListener('click',()=>{
    const nextEmail=(choice.dataset.adminEmail||'').toLocaleLowerCase();
    const emailChanged=email.value.trim().toLocaleLowerCase()!==nextEmail;
    email.value=choice.dataset.adminEmail||'';
    if(emailChanged||password.value)password.value='';
    syncSelection();
    password.focus();
  }));
  email.addEventListener('input',syncSelection);
})();
