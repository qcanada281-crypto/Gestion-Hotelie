(()=>{'use strict';
 const box=document.querySelector('#staffShiftSummary'); if(!box)return;
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let data=null,error=false,offset=0;
 function render(){
  const ar=document.documentElement.lang==='ar';
  if(error){box.textContent=ar?'تعذر تحميل الورديات. حاول تحديث الصفحة.':'Impossible de charger les horaires. Actualisez la page.';return;}
  if(!data){box.textContent=ar?'جارٍ التحميل…':'Chargement…';return;}
  const now=new Date(Date.now()+offset),parts=new Intl.DateTimeFormat('en-GB',{timeZone:data.timezone,weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now),get=t=>parts.find(p=>p.type===t)?.value;
  const day={Mon:1,Tue:2,Wed:3,Thu:4,Fri:5,Sat:6,Sun:7}[get('weekday')],minute=Number(get('hour'))*60+Number(get('minute'));
  const toMin=t=>Number(t.slice(0,2))*60+Number(t.slice(3,5));
  const visible=data.shifts.map(s=>{const start=toMin(s.start_time),end=toMin(s.end_time),overnight=end<start,today=Number(s.weekday)===day,yesterday=Number(s.weekday)===(day===1?7:day-1);let status=null;if(today){status=minute<start?'later':(overnight||minute<end?'current':'ended');}else if(yesterday&&overnight&&minute<end)status='current';return {...s,status};}).filter(s=>s.status).sort((a,b)=>({current:0,later:1,ended:2}[a.status]-{current:0,later:1,ended:2}[b.status]));
  if(!visible.length){box.textContent=ar?'لا توجد ورديات مبرمجة اليوم.':'Aucun horaire programmé aujourd’hui.';return;}
  const labels=ar?{current:'جارية',later:'تبدأ لاحقاً',ended:'انتهت',empty:'لا يوجد موظفون معيّنون',next:'اليوم التالي'}:{current:'En cours',later:'À venir',ended:'Terminée',empty:'Aucun employé affecté',next:'lendemain'};
  box.innerHTML=visible.map(s=>{const names=s.members.map(m=>m.name).join(' · ')||labels.empty,night=toMin(s.end_time)<toMin(s.start_time);return `<div class="shift-row"><span class="shift-time" dir="ltr">${esc(s.start_time.slice(0,5))}<br><small>${esc(s.end_time.slice(0,5))}${night?' *':''}</small></span><div class="shift-info"><strong>${esc(s.title)}</strong><small>${esc(names)}${night?' · '+esc(labels.next):''}</small></div><div class="avatars" aria-hidden="true">${s.members.slice(0,3).map(m=>`<span>${esc(m.name.split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase())}</span>`).join('')}${s.members.length>3?`<span>+${s.members.length-3}</span>`:''}</div><span class="status-tag ${s.status==='current'?'progress':''}">${labels[s.status]}</span></div>`}).join('');
 }
 async function load(){try{const r=await fetch('api/mia_staff_shifts.php',{cache:'no-store'}),j=await r.json();if(!r.ok)throw Error();data=j.data;offset=new Date(data.now).getTime()-Date.now();error=false;render();}catch{error=true;render();}}
 document.querySelector('#langButton')?.addEventListener('click',()=>requestAnimationFrame(render));
 void load();
 setInterval(load,60000);
})();
