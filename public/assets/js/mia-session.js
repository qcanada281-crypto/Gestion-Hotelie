(()=>{'use strict';
const originalFetch=window.fetch.bind(window);
const sessionPromise=originalFetch('api/mia_auth.php?action=session',{cache:'no-store'}).then(async response=>{
  if(response.status===401){location.replace('login.html');throw new Error('Authentification requise');}
  const result=await response.json();if(!response.ok)throw new Error(result.error||'Session indisponible');
  const adminProfile=result.user.admin_profile==='principal'||result.user.admin_profile==='secondary'?result.user.admin_profile:'';
  if(adminProfile){document.body.dataset.adminProfile=adminProfile;document.documentElement.dataset.adminProfile=adminProfile;}
  const isArabic=()=>document.documentElement.lang==='ar'||document.documentElement.dir==='rtl';
  const profileLabel=()=>{if(adminProfile==='principal')return isArabic()?'المسؤول الرئيسي':'Admin principal';if(adminProfile==='secondary')return isArabic()?'المسؤول الثاني':'Admin secondaire';return '';};
  const profile=document.querySelector('#profileButton strong');if(profile)profile.textContent=result.user.name;
  const profileTitle=document.querySelector('#profileButton small');if(profileTitle&&adminProfile){profileTitle.textContent=profileLabel();}
  const avatar=document.querySelector('#profileButton .avatar');if(avatar&&result.user.name){avatar.textContent=result.user.name.split(/\s+/).filter(Boolean).slice(0,2).map(part=>part[0]).join('').toUpperCase();}
  const welcome=document.querySelector('#welcomeTitle');const refreshWelcome=()=>{if(welcome)welcome.textContent=`${isArabic()?'مرحباً':'Bonjour'} ${result.user.name}`;};refreshWelcome();
  const reporter=document.querySelector('input[name="reporter_name"]');if(reporter){reporter.defaultValue=result.user.name;reporter.value=result.user.name;}
  const topbarActions=document.querySelector('.topbar-actions');let profileChip=document.querySelector('#adminProfileChip');if(topbarActions&&adminProfile){if(!profileChip){profileChip=document.createElement('span');profileChip.id='adminProfileChip';profileChip.className='admin-profile-chip';topbarActions.prepend(profileChip);}profileChip.dataset.profile=adminProfile;profileChip.textContent=profileLabel();}
  if(topbarActions&&result.user.role==='super_admin'&&!document.querySelector('#adminActivityLink')){const activityLink=document.createElement('a');activityLink.id='adminActivityLink';activityLink.className='admin-activity-link';activityLink.href='admin-activity.html';activityLink.setAttribute('aria-label',isArabic()?'فتح مركز النشاط':'Ouvrir le centre d’activité');activityLink.textContent=isArabic()?'سجل النشاط':'Activité';topbarActions.prepend(activityLink);}
  const refreshProfileLabel=()=>{if(!adminProfile)return;const label=profileLabel();if(profileTitle)profileTitle.textContent=label;if(profileChip)profileChip.textContent=label;};
  document.addEventListener('click',event=>{if(event.target.closest('#langButton'))requestAnimationFrame(()=>{refreshProfileLabel();refreshWelcome();});});
  const menu=document.querySelector('#profileMenu');if(menu){const profileButton=menu.querySelector('[data-i18n="profile"]');if(profileButton)profileButton.addEventListener('click',()=>{location.href='employee-profile.html';});}
  document.querySelectorAll('#sidebarLogout, #profileMenu [data-i18n="logout"]').forEach(button=>button.addEventListener('click',async()=>{if(button.disabled)return;button.disabled=true;const errorBox=document.querySelector('#sidebarLogoutError');if(errorBox)errorBox.hidden=true;try{const response=await originalFetch('api/mia_auth.php?action=logout',{method:'POST',headers:{'X-CSRF-Token':result.csrf}});if(!response.ok)throw new Error('Logout failed');location.replace('login.html');}catch{button.disabled=false;const error=isArabic()?'تعذر تسجيل الخروج. حاول مرة أخرى.':'Déconnexion impossible. Réessayez.';if(errorBox){errorBox.textContent=error;errorBox.hidden=false;}else alert(error);}}));
  return result;
}).catch(error=>{if(location.pathname.endsWith('login.html'))return;document.body.textContent=error.message;throw error;});
window.fetch=async(input,options={})=>{const url=new URL(input instanceof Request?input.url:input,location.href);if(url.origin!==location.origin)return originalFetch(input,options);const session=await sessionPromise;const method=(options.method||(input instanceof Request?input.method:'GET')).toUpperCase();if(!['GET','HEAD','OPTIONS'].includes(method)){const headers=new Headers(options.headers||(input instanceof Request?input.headers:undefined));headers.set('X-CSRF-Token',session.csrf);return originalFetch(input,{...options,headers});}return originalFetch(input,options);};
})();
