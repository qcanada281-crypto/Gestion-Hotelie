'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const nodes = new Map(), handlers = {};
function node(id) {
  if (!nodes.has(id)) nodes.set(id, {
    textContent:'',innerHTML:'',value:'',disabled:false,hidden:false,dataset:{},attributes:{},scrollTop:0,scrollHeight:0,open:false,
    setAttribute(name,value){this.attributes[name]=value;},removeAttribute(name){delete this.attributes[name];},
    addEventListener(name,fn){handlers[`${id}:${name}`]=fn;},querySelectorAll(){return [];},
    click(){this.clicked=true;},showModal(){this.open=true;},close(){this.open=false;}
  });
  return nodes.get(id);
}
const document={documentElement:{},hidden:false,querySelector:selector=>node(selector.slice(1)),addEventListener(name,fn){handlers[`document:${name}`]=fn;}};
const window={location:{search:''},addEventListener(name,fn){handlers[`window:${name}`]=fn;}};
const localStorage={getItem(){return null;},setItem(){}};
const conversations=[
  {id:11,guest_request_id:5,incident_type:'Clim',room_number:'101',technician_name:'Technician',assigned_user_id:2,assigned_by_name:'Admin'},
  {id:12,guest_request_id:6,incident_type:'Plomberie',room_number:'102',technician_name:'Technician',assigned_user_id:2,assigned_by_name:'Admin'}
];
const messages=[
  {id:1,sender_user_id:2,sender_name:'Tech',sender_kind:'technician',body:'',created_at:'now',attachment_id:40,attachment_name:'<photo>.png',attachment_size:1200,attachment_kind:'image'},
  {id:2,sender_user_id:1,sender_name:'Admin',sender_kind:'management',body:'Contrat',created_at:'now',attachment_id:41,attachment_name:'rapport.pdf',attachment_size:2048,attachment_kind:'document'}
];
const response=json=>({ok:true,status:200,json:async()=>json});
let pendingUpload;
async function fetch(url,options={}) {
  if(url.includes('mia_auth.php'))return response({user:{id:1,name:'Admin Principal',email:'manager@example.test',role:'super_admin',admin_profile:'principal'},csrf:'token'});
  if(options.method==='POST') {
    if(options.body instanceof FormData)return new Promise(resolve=>{pendingUpload={body:options.body,headers:options.headers,resolve};});
    return response({success:true});
  }
  if(url.includes('?id=')) {
    const id=Number(new URL(url,'http://local').searchParams.get('id'));
    return response({data:{user_id:1,conversation:{...conversations.find(item=>item.id===id),description:'Incident'},messages:id===11?messages:[],read_cursor:2,has_more:false}});
  }
  return response({data:{user_id:1,conversations,total_unread:0}});
}
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const select=id=>handlers['list:click']({target:{closest:()=>({dataset:{id:String(id)}})}});

(async()=>{
  vm.runInNewContext(fs.readFileSync('public/assets/js/messages.js','utf8'),{
    document,window,localStorage,fetch,Headers,URL,URLSearchParams,FormData,AbortController,setTimeout,clearTimeout,setInterval(){},encodeURIComponent
  });
  await flush();
  assert.match(node('currentAccount').textContent,/Admin Principal/);
  assert.equal(node('currentEmail').textContent,'manager@example.test');
  select(11);await flush();
  assert.match(node('messages').innerHTML,/mia_incident_attachment\.php\?id=40&amp;inline=1/);
  assert.match(node('messages').innerHTML,/&lt;photo&gt;\.png/);
  assert.match(node('messages').innerHTML,/mia_incident_attachment\.php\?id=41/);
  handlers['attachButton:click']();
  assert.equal(node('attachmentInput').clicked,true);
  handlers['attachmentInput:change']({target:{files:[{name:'fake.exe',size:10}],value:'x'}});
  assert.match(node('error').textContent,/non pris en charge/);
  handlers['attachmentInput:change']({target:{files:[{name:'large.pdf',size:5*1024*1024+1}],value:'x'}});
  assert.match(node('error').textContent,/5 Mo/);
  const file=new File(['image bytes'],'photo.png',{type:'image/png'});
  handlers['attachmentInput:change']({target:{files:[file],value:'x'}});
  assert.equal(node('attachmentDraft').hidden,false);
  assert.match(node('attachmentName').textContent,/photo\.png/);
  select(12);await flush();
  assert.equal(node('attachmentDraft').hidden,true,'A file must not carry over to another conversation');
  select(11);await flush();
  assert.equal(node('attachmentDraft').hidden,false,'Returning to the conversation should restore its draft');
  const sending=handlers['form:submit']({preventDefault(){}});await flush();
  assert.equal(pendingUpload.body.get('id'),'11');
  assert.equal(pendingUpload.body.get('action'),'attachment');
  assert.equal(pendingUpload.body.get('file').name,'photo.png');
  assert.equal(pendingUpload.headers.get('Content-Type'),null,'Browser must set multipart boundary');
  assert.equal(pendingUpload.headers.get('X-CSRF-Token'),'token');
  assert.equal(node('attachButton').disabled,true);
  pendingUpload.resolve(response({success:true}));await sending;
  assert.equal(node('attachmentDraft').hidden,true);
  assert.equal(node('attachButton').disabled,false);
  handlers['attachmentInput:change']({target:{files:[file],value:'x'}});
  handlers['window:storage']({key:'mia-session-revision'});
  assert.equal(node('attachmentDraft').hidden,true);
  assert.equal(node('currentEmail').textContent,'');
  console.log('Passed: clear signed-in account, file-only send, safe previews and per-conversation attachment drafts.');
})().catch(error=>{console.error(error);process.exitCode=1;});
