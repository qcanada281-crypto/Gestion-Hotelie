(()=>{
  'use strict';
  const $=selector=>document.querySelector(selector);
  const form=$('#profile');
  const photoForm=$('#photo-form');
  const status=$('#load-status');
  const message=$('#message');
  const photoMessage=$('#photo-message');
  let csrf='';
  let savedPhoto=false,previewUrl=null;

  function updateNavigation(){
    const hash=['#profile-section','#photo-section'].includes(location.hash)?location.hash:'#overview';
    document.querySelectorAll('.nav-link').forEach(link=>{
      const active=link.getAttribute('href')===hash;
      link.classList.toggle('active',active);
      if(active)link.setAttribute('aria-current','location');else link.removeAttribute('aria-current');
    });
  }
  window.addEventListener('hashchange',updateNavigation);
  updateNavigation();

  const setText=(selector,value)=>{$(selector).textContent=value||'—';};
  function updateIdentity(data){
    const name=(data.name||'').trim();
    setText('#identity-name',name);
    setText('#welcome-name',name||'dans votre espace');
    setText('#identity-specialty',data.specialty);
    setText('#identity-city',data.city);
    setText('#identity-hotel',data.hotel);
    setText('#overview-hotel',data.hotel);
    setText('#overview-role',data.role);
    setText('#overview-specialty',data.specialty);
    setText('#initials',name.split(/\s+/).filter(Boolean).slice(0,2).map(word=>Array.from(word)[0]).join('').toLocaleUpperCase()||'—');
  }

  function showPhoto(hasPhoto){
    const photo=$('#photo'),initials=$('#initials');
    if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl=null;}
    savedPhoto=hasPhoto;
    if(hasPhoto){photo.src=`api/mia_employee_photo.php?v=${Date.now()}`;photo.hidden=false;initials.hidden=true;}
    else{photo.hidden=true;initials.hidden=false;}
  }
  $('#photo').addEventListener('error',()=>{
    if(previewUrl){
      photoForm.elements.photo.value='';
      showPhoto(savedPhoto);
      photoMessage.className='form-message';
      photoMessage.textContent='Impossible de prévisualiser cette image. Choisissez une autre photo.';
    }else showPhoto(false);
  });

  async function load(){
    try{
      const response=await fetch('api/mia_employee_profile.php',{cache:'no-store'});
      if(response.status===401){location.replace('login.html');return;}
      const result=await response.json();
      if(!response.ok||!result.data||!result.csrf)throw new Error(result.error||'Profil indisponible.');
      csrf=result.csrf;
      for(const key of ['name','email','phone','whatsapp','city','specialty'])form.elements[key].value=result.data[key]||'';
      updateIdentity(result.data);
      showPhoto(Number(result.data.has_photo)===1);
      status.hidden=true;
      $('#dashboard-content').hidden=false;
      $('#change-avatar').disabled=false;
    }catch(error){
      status.classList.add('error');status.textContent=error.message||'Impossible de charger votre profil.';
      setText('#identity-name','Profil indisponible');
    }
  }

  form.addEventListener('submit',async event=>{
    event.preventDefault();
    const button=form.querySelector('button[type=submit]');button.disabled=true;message.textContent='';
    try{
      const data=Object.fromEntries(new FormData(form));
      const response=await fetch('api/mia_employee_profile.php',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':csrf},body:JSON.stringify(data)});
      const result=await response.json();if(!response.ok)throw new Error(result.error||'Enregistrement impossible.');
      const name=data.name.trim();setText('#identity-name',name);setText('#welcome-name',name);setText('#identity-city',data.city.trim());
      setText('#initials',name.split(/\s+/).filter(Boolean).slice(0,2).map(word=>Array.from(word)[0]).join('').toLocaleUpperCase()||'—');
      message.className='form-message success';message.textContent='Votre profil a bien été mis à jour.';
    }catch(error){message.className='form-message';message.textContent=error.message||'Enregistrement impossible.';}
    finally{button.disabled=false;}
  });

  $('#change-avatar').addEventListener('click',()=>$('#photo-input').click());
  $('#photo-input').addEventListener('change',event=>{
    const file=event.target.files[0];
    if(!file)return;
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024){
      event.target.value='';showPhoto(savedPhoto);photoMessage.className='form-message';photoMessage.textContent='Choisissez une photo JPG, PNG ou WebP de 5 Mo maximum.';
    }else{
      if(previewUrl)URL.revokeObjectURL(previewUrl);
      previewUrl=URL.createObjectURL(file);$('#photo').src=previewUrl;$('#photo').hidden=false;$('#initials').hidden=true;
      photoMessage.className='form-message success';photoMessage.textContent='Aperçu de la nouvelle photo. Cliquez sur « Mettre à jour la photo » pour enregistrer.';
    }
    $('#photo-section').scrollIntoView({behavior:'smooth',block:'start'});
    photoForm.querySelector('button[type=submit]').focus({preventScroll:true});
  });
  photoForm.addEventListener('submit',async event=>{
    event.preventDefault();const button=photoForm.querySelector('button[type=submit]');const file=photoForm.elements.photo.files[0];photoMessage.textContent='';
    if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024){photoMessage.className='form-message';photoMessage.textContent='Choisissez une photo JPG, PNG ou WebP de 5 Mo maximum.';return;}
    button.disabled=true;
    try{
      const response=await fetch('api/mia_employee_profile.php',{method:'POST',headers:{'X-CSRF-Token':csrf},body:new FormData(photoForm)});
      const result=await response.json();if(!response.ok)throw new Error(result.error||'Photo non enregistrée.');
      showPhoto(true);photoForm.reset();photoMessage.className='form-message success';photoMessage.textContent='Votre photo a bien été mise à jour.';
    }catch(error){photoMessage.className='form-message';photoMessage.textContent=error.message||'Photo non enregistrée.';}
    finally{button.disabled=false;}
  });

  $('#logout').addEventListener('click',async event=>{
    const button=event.currentTarget;if(!csrf){status.hidden=false;status.classList.add('error');status.textContent='La session est indisponible. Actualisez la page.';return;}
    button.disabled=true;
    try{const response=await fetch('api/mia_auth.php?action=logout',{method:'POST',headers:{'X-CSRF-Token':csrf}});if(!response.ok)throw new Error();location.replace('login.html');}
    catch{status.hidden=false;status.classList.add('error');status.textContent='Déconnexion impossible. Réessayez.';button.disabled=false;}
  });
  void load();
})();
