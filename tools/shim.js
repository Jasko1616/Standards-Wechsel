/* ===== Web-Version: Ersatz für Claude-Speicher (GitHub + Verschlüsselung) ===== */
(function(){
const REPO='Jasko1616/Standards-Wechsel',FILE='d.enc',API='https://api.github.com/repos/'+REPO+'/contents/'+FILE;
const POLL=30000;
const b64e=u=>{let s='';const a=new Uint8Array(u);for(let i=0;i<a.length;i+=0x8000)s+=String.fromCharCode.apply(null,a.subarray(i,i+0x8000));return btoa(s);};
const b64d=s=>Uint8Array.from(atob(s.replace(/\s/g,'')),c=>c.charCodeAt(0));
let KEY=null;
async function key(){if(KEY)return KEY;const raw=sessionStorage.getItem('swk')||localStorage.getItem('swk');if(!raw)throw new Error('nokey');KEY=await crypto.subtle.importKey('raw',b64d(raw),'AES-GCM',false,['encrypt','decrypt']);return KEY;}
async function dec(bytes){const k=await key();const iv=bytes.slice(0,12),ct=bytes.slice(12);const pt=await crypto.subtle.decrypt({name:'AES-GCM',iv},k,ct);return JSON.parse(new TextDecoder().decode(pt));}
async function enc(obj){const k=await key();const iv=crypto.getRandomValues(new Uint8Array(12));const ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},k,new TextEncoder().encode(JSON.stringify(obj))));const out=new Uint8Array(12+ct.length);out.set(iv);out.set(ct,12);return out;}
const token=()=>{try{return localStorage.getItem('sw_token')||'';}catch(_){return '';}};
const isEditor=()=>!!token();
window.SW_WEB={isEditor,token};
if(!isEditor()){try{localStorage.removeItem('bs-standards-wechsel-v1');}catch(_){}}

let DATA={app:{},games:{},stats:{},photos:{}},sha=null,etag=null,lastRaw='';
const docL=[],colL=[];
const clone=v=>v==null?v:JSON.parse(JSON.stringify(v));
const get=p=>{const [c,i]=p.split('/');return DATA[c]&&DATA[c][i];};
const put=(p,v)=>{const [c,i]=p.split('/');DATA[c]=DATA[c]||{};if(v==null)delete DATA[c][i];else DATA[c][i]=v;};
const mkSnap=p=>{const v=get(p);return {exists:v!=null,id:p.split('/')[1],data:()=>clone(v),metadata:{hasPendingWrites:false,fromCache:false}};};
function fireDoc(l){const v=get(l.p);const j=JSON.stringify(v===undefined?null:v);if(j===l.last)return;l.last=j;try{l.cb(mkSnap(l.p));}catch(e){console.error(e);}}
function fireCol(l){if(l.c==='photos'&&window.__PS){DATA.photos=DATA.photos||{};for(const [k,v] of Object.entries(window.__PS))if(!DATA.photos['own-'+k])DATA.photos['own-'+k]={d:v,by:'seed'};}
 const cur=DATA[l.c]||{};const ch=[];
 for(const [id,v] of Object.entries(cur)){const j=JSON.stringify(v);if(l.seen[id]!==j){ch.push({type:l.seen[id]===undefined?'added':'modified',doc:{id,data:()=>clone(v)}});l.seen[id]=j;}}
 for(const id of Object.keys(l.seen))if(!(id in cur)){const old=JSON.parse(l.seen[id]);ch.push({type:'removed',doc:{id,data:()=>old}});delete l.seen[id];}
 if(!ch.length&&l.init)return;l.init=true;
 try{l.cb({metadata:{hasPendingWrites:false,fromCache:false},docChanges:()=>ch,docs:Object.entries(cur).map(([id,v])=>({id,data:()=>clone(v)}))});}catch(e){console.error(e);}}
function fireAll(){docL.forEach(fireDoc);colL.forEach(fireCol);}
let ready=false;const waiters=[];
function whenReady(f){ready?f():waiters.push(f);}

async function loadInitial(){
 try{const r=await fetch('./'+FILE+'?t='+Date.now(),{cache:'no-store'});if(r.ok){const b=new Uint8Array(await r.arrayBuffer());DATA=Object.assign({app:{},games:{},stats:{},photos:{}},await dec(b));lastRaw=b64e(b);}}
 catch(e){console.warn('Daten',e);}
 if(isEditor()&&hasPend()){try{const d=await dec(b64d(localStorage.getItem(PEND)));DATA=Object.assign({},DATA,d);dirty=true;setTimeout(push,2000);}catch(e){console.warn('lokal',e);}}
 ready=true;waiters.splice(0).forEach(f=>f());poll();
}
async function poll(){
 try{const h={Accept:'application/vnd.github+json'};if(etag)h['If-None-Match']=etag;if(token())h.Authorization='Bearer '+token();
  const r=await fetch(API+'?ref=main',{headers:h,cache:'no-store'});
  if(r.status===200){etag=r.headers.get('ETag');const j=await r.json();sha=j.sha;const raw=(j.content||'').replace(/\s/g,'');
   if(raw&&raw!==lastRaw&&!pushing&&!dirty&&!hasPend()){lastRaw=raw;const d=await dec(b64d(raw));const keepPhotos=DATA.photos;DATA=Object.assign({app:{},games:{},stats:{}},d);DATA.photos=keepPhotos||{};fireAll();}}
  netState(r.status===200||r.status===304?(dirty||hasPend()?'pend':'ok'):'warn');if((r.status===200||r.status===304)&&(dirty||hasPend())&&!pushing)schedulePush();
 }catch(e){netState(dirty||hasPend()?'pend':'warn');}
 setTimeout(poll,document.hidden?POLL*3:POLL);
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll();});

let pushT=null,pushing=false,dirty=false;
const PEND='sw_pend';const hasPend=()=>{try{return !!localStorage.getItem(PEND);}catch(_){return false;}};
async function saveLocal(){try{const b=await enc({app:DATA.app,games:DATA.games,stats:DATA.stats});localStorage.setItem(PEND,b64e(b));}catch(e){console.warn('lokal',e);}}
function clearLocal(){try{localStorage.removeItem(PEND);}catch(_){}}
window.addEventListener('online',()=>{if(dirty||hasPend())schedulePush();poll();});
function schedulePush(){if(!isEditor())return;dirty=true;saveLocal();clearTimeout(pushT);pushT=setTimeout(push,1500);}
async function push(){if(pushing){schedulePush();return;}let failed=false;pushing=true;dirty=false;netState('saving');
 try{const out={app:DATA.app,games:DATA.games,stats:DATA.stats};const bytes=await enc(out);const content=b64e(bytes);
  for(let tryN=0;tryN<3;tryN++){
   if(!sha){const g=await fetch(API+'?ref=main',{headers:{Authorization:'Bearer '+token()},cache:'no-store'});if(g.ok)sha=(await g.json()).sha;}
   const r=await fetch(API,{method:'PUT',headers:{Authorization:'Bearer '+token(),Accept:'application/vnd.github+json'},body:JSON.stringify({message:'Daten aktualisiert',content,sha:sha||undefined,branch:'main'})});
   if(r.ok){const j=await r.json();sha=j.content&&j.content.sha;lastRaw=content;etag=null;if(!dirty)clearLocal();netState('ok');break;}
   if(r.status===401||r.status===403){netState('auth');break;}
   sha=null;}
 }catch(e){failed=true;dirty=true;netState('pend');}
 pushing=false;if(dirty){if(!failed)schedulePush();else setTimeout(()=>{if(dirty&&!pushing)schedulePush();},15000);}}

function ref(p){return {
 onSnapshot(cb,err){const l={p,cb,last:undefined};docL.push(l);whenReady(()=>fireDoc(l));return ()=>{const i=docL.indexOf(l);if(i>=0)docL.splice(i,1);};},
 async get(){await new Promise(r=>whenReady(r));return mkSnap(p);},
 async set(v){put(p,clone(v));if(!p.startsWith('photos/'))schedulePush();docL.filter(l=>l.p===p).forEach(l=>{l.last=JSON.stringify(v);});},
 async delete(){put(p,null);if(!p.startsWith('photos/'))schedulePush();}
};}
const db={doc:ref,collection(c){return {onSnapshot(cb){const l={c,cb,seen:{},init:false};colL.push(l);whenReady(()=>fireCol(l));return ()=>{};},doc:id=>ref(c+'/'+id)};}};
const downloads={async save({filename,data}){const blob=data instanceof Blob?data:new Blob([data]);const u=URL.createObjectURL(blob);const a=document.createElement('a');a.href=u;a.download=filename||'download';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),3000);return true;}};
window.claude={use:async n=>n==='db'?db:n==='downloads'?downloads:null};
loadInitial();

/* Status-Badge + Bearbeiten freischalten */
let badge;function netState(s){try{document.body.classList.toggle('sw-off',s==='warn'||s==='pend');}catch(_){}if(!badge)return;const ed=isEditor();
 badge.querySelector('.st').textContent=ed?(s==='pend'?'● Offline · wird gesendet, sobald Netz da ist':s==='saving'?'● Speichert …':s==='auth'?'⚠ Schlüssel ungültig':s==='warn'?'● Offline':'● Live · Bearbeiten'):(s==='warn'?'● Offline':'● Live · Nur Ansicht');
 badge.className='swbadge '+(s==='auth'||s==='warn'||s==='pend'?'bad':ed?'ed':'');}
function mkBadge(){badge=document.createElement('div');badge.className='swbadge';badge.innerHTML='<span class="st">● Lädt …</span><button class="sbtn" title="Einstellungen">⚙</button>';document.body.appendChild(badge);
 badge.querySelector('.sbtn').onclick=openSettings;netState('ok');}
function openSettings(){const ed=isEditor();const w=document.createElement('div');w.className='swdlg';
 w.innerHTML='<div class="swbox"><h3>Web-Version</h3>'+(ed?'<p>Dieses Gerät darf <b>bearbeiten</b>. Änderungen sehen alle anderen nach ca. 30 Sekunden.</p><button class="btn" data-x="off">Bearbeiten auf diesem Gerät beenden</button>':'<p>Nur Ansicht. Änderungen hier werden nicht gespeichert.</p><p class="hint">Nur Jasmin: GitHub-Schlüssel eintragen, um auf diesem Gerät zu bearbeiten.</p><input type="password" placeholder="GitHub-Schlüssel (github_pat_…)" class="swtok"><button class="btn primary" data-x="on">Bearbeiten freischalten</button>')+(ed?'<hr><button class="btn" data-x="backups">🕘 Sicherungen – älteren Stand wiederherstellen</button>':'')+'<hr><button class="btn" data-x="lock">Abmelden (Passwort neu eingeben)</button> <button class="btn ghost" data-x="close">Schließen</button></div>';
 document.body.appendChild(w);
 w.onclick=e=>{const x=e.target.dataset&&e.target.dataset.x;if(!x){if(e.target===w)w.remove();return;}
  if(x==='close')w.remove();
  if(x==='backups'){w.remove();openBackups();}
  if(x==='on'){const t=w.querySelector('.swtok').value.trim();if(!t)return;localStorage.setItem('sw_token',t);location.reload();}
  if(x==='off'){localStorage.removeItem('sw_token');location.reload();}
  if(x==='lock'){localStorage.removeItem('swk');sessionStorage.removeItem('swk');location.reload();}};}
/* Sicherungen: jede Speicherung ist eine Version von d.enc im Repo */
const RAW='https://raw.githubusercontent.com/'+REPO+'/';
const WD=['So','Mo','Di','Mi','Do','Fr','Sa'];
function fmtTs(d){return WD[d.getDay()]+' '+String(d.getDate()).padStart(2,'0')+'.'+String(d.getMonth()+1).padStart(2,'0')+'. · '+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');}
async function loadVersion(sha){const r=await fetch(RAW+sha+'/'+FILE,{cache:'force-cache'});if(!r.ok)throw new Error('v '+r.status);return await dec(new Uint8Array(await r.arrayBuffer()));}
function summarize(d){try{const m=JSON.parse(d.app&&d.app.main&&d.app.main.j||'null')||{};const sl=(m.slides||[]).length;const g=m.game||{};
 let opp=m.opponentId||'';try{const T=(window.__SW_TEAM||(()=>null))(opp);if(T)opp=T;}catch(_){}
 return (g.name?g.name+' · ':'')+(opp?'Gegner: '+opp+' · ':'')+sl+' Folien';}catch(e){return '';}}
async function openBackups(){const w=document.createElement('div');w.className='swdlg';
 w.innerHTML='<div class="swbox" style="max-width:520px"><h3>Sicherungen</h3><p>Jede Änderung wird automatisch gespeichert. Hier kannst du einen älteren Stand ansehen und wiederherstellen. Nichts geht verloren – auch das Wiederherstellen selbst lässt sich wieder rückgängig machen.</p><div class="swbl" style="max-height:52vh;overflow:auto;margin:8px 0">Lade …</div><button class="btn ghost" data-x="close">Schließen</button></div>';
 document.body.appendChild(w);const L=w.querySelector('.swbl');let list=[];
 try{for(let p=1;p<=3;p++){const r=await fetch(API.replace('/contents/'+FILE,'/commits')+'?path='+FILE+'&per_page=100&page='+p,{headers:{Authorization:'Bearer '+token(),Accept:'application/vnd.github+json'},cache:'no-store'});if(!r.ok)throw new Error(r.status);const j=await r.json();list=list.concat(j);if(j.length<100)break;}}
 catch(e){L.textContent='Sicherungen konnten nicht geladen werden (keine Verbindung?).';return;}
 const now=new Date(),today=now.toDateString(),yest=new Date(now-864e5).toDateString();const seen={},rows=[];
 for(const c of list){const d=new Date(c.commit.committer.date);const day=d.toDateString();const recent=day===today||day===yest;
  if(recent){if((seen[day]=(seen[day]||0)+1)>12)continue;}else{if(seen[day])continue;seen[day]=1;}
  rows.push({sha:c.sha,d,recent});}
 L.innerHTML=rows.map((r,i)=>'<div class="swbr" data-sha="'+r.sha+'" style="display:flex;gap:10px;align-items:center;padding:9px 4px;border-bottom:1px solid #26313c"><div style="flex:1"><b style="font-size:14px">'+(i===0?'Aktueller Stand':fmtTs(r.d))+'</b>'+(!r.recent&&i?'<small style="color:#8d9aa7"> (letzter Stand des Tages)</small>':'')+'<div class="swbs" style="color:#8d9aa7;font-size:12px"></div></div>'+(i===0?'':'<button class="btn" data-x="prev" style="padding:6px 10px">Ansehen</button>')+'</div>').join('')||'Keine Sicherungen gefunden.';
 w.onclick=async e=>{const x=e.target.dataset&&e.target.dataset.x;if(e.target===w||x==='close'){w.remove();return;}
  const row=e.target.closest('.swbr');if(!row)return;const sha=row.dataset.sha;const info=row.querySelector('.swbs');
  if(x==='prev'){info.textContent='Lade …';try{const d=await loadVersion(sha);row._d=d;info.textContent=summarize(d)||'Stand geladen';e.target.textContent='Wiederherstellen';e.target.dataset.x='restore';e.target.classList.add('primary');}catch(_){info.textContent='Konnte nicht geladen werden.';}return;}
  if(x==='restore'){const d=row._d;if(!d)return;if(!confirmInline(row))return;
   const now=Date.now();const app=JSON.parse(JSON.stringify(d.app||{}));if(app.main){try{const m=JSON.parse(app.main.j);m.savedAt=now;app.main.j=JSON.stringify(m);}catch(_){}app.main.savedAt=now;app.main.by='restore';}
   DATA.app=app;DATA.games=d.games||{};lastRaw='';fireAll();schedulePush();w.remove();
   setTimeout(()=>{try{location.reload();}catch(_){}},2500);}};
}
function confirmInline(row){if(row.dataset.ok)return true;row.dataset.ok='1';const b=row.querySelector('[data-x="restore"]');if(b){b.textContent='Sicher? Nochmal tippen';b.style.background='#c62828';b.style.color='#fff';}return false;}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mkBadge);else setTimeout(mkBadge,0);

/* YouTube direkt in der Seite abspielen */
document.addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('a.vytbig');if(!a)return;
 const u=new URL(a.href);const v=u.searchParams.get('v');if(!v)return;e.preventDefault();e.stopPropagation();
 const t=parseInt(u.searchParams.get('t')||'0',10)||0;
 const f=document.createElement('div');f.className='vytframe';
 f.innerHTML='<iframe src="https://www.youtube-nocookie.com/embed/'+encodeURIComponent(v)+'?start='+t+'&end='+(t+25)+'&autoplay=1&rel=0&modestbranding=1&playsinline=1" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>';
 a.replaceWith(f);},true);

/* Kopfball-Clips: verschlüsselt als clips/<sha256>.bin, im Browser entschlüsselt */
const CLIPC=new Map();
async function clipUrl(path){if(CLIPC.has(path))return CLIPC.get(path);
 const h=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(path)))].map(b=>b.toString(16).padStart(2,'0')).join('').slice(0,24);
 const r=await fetch('clips/'+h+'.bin',{cache:'force-cache'});if(!r.ok)throw new Error('clip '+r.status);
 const b=new Uint8Array(await r.arrayBuffer());const k=await key();
 const pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12)},k,b.slice(12));
 const u=URL.createObjectURL(new Blob([pt],{type:'video/mp4'}));CLIPC.set(path,u);return u;}
function fixClips(root){(root.querySelectorAll?root:document).querySelectorAll('video[src^="clips/"]').forEach(v=>{
 const p=v.getAttribute('src');v.removeAttribute('src');v.load();v.setAttribute('data-clip',p);
 clipUrl(p).then(u=>{if(v.getAttribute('data-clip')===p){v.src=u;v.play&&v.play().catch(()=>{});}}).catch(e=>console.warn(e));});}
new MutationObserver(ms=>{for(const m of ms)for(const n of m.addedNodes)if(n.nodeType===1){if(n.matches&&n.matches('video[src^="clips/"]'))fixClips(n.parentNode);else fixClips(n);}}).observe(document.documentElement,{childList:true,subtree:true});
})();
