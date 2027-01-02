(() => {
  'use strict';
  let context, latestGuestId = null, checking = false, pendingRefresh = false;
  const refresh = () => document.dispatchEvent(new Event('mia:reload'));
  async function get(url,options={}) {
    const response=await fetch(url,{cache:'no-store',...options});
    if(response.status===401) location.replace('login.html');
    if(!response.ok) throw new Error('HTTP '+response.status);
    const type=response.headers?.get?.('content-type');
    if(type && !type.toLowerCase().includes('application/json')) throw new Error('Non-JSON response');
    return response.json();
  }
  function checkIncoming(guests) {
    const incoming=latestGuestId===null ? [] :
      guests.filter(g=>g.status==='new' && Number(g.id)>latestGuestId);
    latestGuestId=guests.reduce((last,g)=>Math.max(last,Number(g.id)),latestGuestId??0);
    if(incoming.length)window.showGuestNotificationToast?.(incoming,document.documentElement.lang);
    return incoming.length;
  }
  async function load(){
    const {data,csrf}=await get('api/mia_home.php');
    if(context && Number(context.data.user.id)!==Number(data.user.id)){
      location.reload();
      throw new Error('Session changed');
    }
    if(!data.unavailable.includes('guests'))checkIncoming(data.guests);
    context={data,csrf};
    return data;
  }
  async function action(kind,order){
    if(kind==='profile'){location.assign('employee-profile.html');return;}
    if(!context)return;
    if(kind==='logout'){
      await get('api/mia_auth.php?action=logout',{method:'POST',headers:{'X-CSRF-Token':context.csrf}});
      location.replace('login.html');
      return;
    }
    return window.MiaActions(kind,order,context);
  }
  async function poll(){
    const notifyBg=typeof Notification!=='undefined'&&Notification.permission==='granted';
    if(!context||checking||(document.hidden&&!notifyBg))return;
    checking=true;
    try{
      const result=await get('api/mia_home.php?guests=1&since='+(latestGuestId??0));
      if(Number(result.user)!==Number(context.data.user.id)){location.reload();return;}
      if (checkIncoming(result.guests)) pendingRefresh = true;
      if (pendingRefresh && !document.querySelector('dialog[open]')) {
        pendingRefresh = false;
        refresh();
      }
    }catch{/* The main refresh reports persistent connectivity problems. */}
    finally{checking=false;}
  }
  setInterval(poll,4000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)void poll();});
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
  window.MiaHome={load,action};
})();
