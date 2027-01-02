(()=>{'use strict';
const button=document.getElementById('localAdminButton');
const message=document.getElementById('loginError');
const allowed=location.protocol==='https:'&&location.port==='8080'&&['localhost','127.0.0.1','[::1]'].includes(location.hostname);
if(!allowed){button.hidden=true;return;}
button.addEventListener('click',async()=>{
  button.disabled=true;message.textContent='';
  try{
    const response=await fetch('api/mia_auth.php?action=local_admin',{method:'POST',headers:{'X-MIA-Local-Access':'1'}});
    const result=await response.json();
    if(!response.ok)throw new Error(result.error||'Connexion indisponible.');
    location.assign('home.html');
  }catch(error){message.textContent=error.message||'Connexion indisponible.';message.classList.add('show');button.disabled=false;}
});
})();
