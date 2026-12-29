/* Local recovery, three-way merges and conditional cloud writes. No credentials are stored here. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.NolvyaDataSafety=factory()})(globalThis,function(){
 'use strict';
 const clone=v=>JSON.parse(JSON.stringify(v));
 const stable=v=>v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(stable).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}';
 const equal=(a,b)=>a===undefined||b===undefined?a===b:stable(a)===stable(b);
 const validId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,96}$/.test(id)&&!Object.hasOwn(Object.prototype,id)&&id!=='prototype';
 const valid=p=>p&&typeof p==='object'&&!Array.isArray(p)&&validId(p.id);
 const validList=a=>Array.isArray(a)&&a.every(valid)&&new Set(a.map(p=>p.id)).size===a.length;
 const map=a=>new Map(a.map(p=>[p.id,p]));
 const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)+'-'+Math.random().toString(36).slice(2);
 async function hash(value){
  const s=typeof value==='string'?value:stable(value);
  if(!globalThis.crypto?.subtle)return 'text:'+s;
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));
  return 'sha256:'+Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
 }
 function copy(p,id=uid()){return {...clone(p),id:'p-'+id,name:(p.name||'Projeto')+' · cópia',updated:Date.now()}}
 // A change made in another tab is never silently replaced by this tab's stale snapshot.
 function merge(before,ours,theirs,newId=uid){
  const b=map(before),o=map(ours),t=map(theirs),out=[],copies=[];
  for(const id of new Set([...t.keys(),...o.keys(),...b.keys()])){
   const old=b.get(id),local=o.get(id),other=t.get(id);
   if(equal(local,old)){if(other)out.push(clone(other))}
   else if(equal(other,old)||equal(local,other)){if(local)out.push(clone(local))}
   else{if(other)out.push(clone(other));if(local){const c=copy(local,newId());out.push(c);copies.push(c.id)}}
  }
  return {projects:out,copies};
 }
 function createStore({storage,key,locks,makeId=uid}){
  const stateKey=key+'.safe-v2',journalPrefix=key+'.journal.',backupPrefix=key+'.recovery.';
  const recoveries=[];let blocked=false;
  function backup(source,raw){
   const existing=recoveries.find(r=>r.raw===raw);if(existing?.saved)return true;
   let saved=false,k=backupPrefix+Date.now()+'-'+makeId();
   try{storage.setItem(k,raw);saved=storage.getItem(k)===raw}catch{}
   if(existing)Object.assign(existing,{source,raw,saved,key:saved?k:source});
   else recoveries.push({source,raw,saved,key:saved?k:source});
   return saved;
  }
  function parse(raw,source,check){
   if(raw===null)return null;
   try{const x=JSON.parse(raw);if(!check(x))throw Error();return x}catch{const saved=backup(source,raw);if(source===stateKey&&!saved)blocked=true;return null}
  }
  const empty=()=>({format:2,projects:[],base:{},deletions:{},cloudRecoveries:[],legacyHash:null,seen:[]});
  const record=x=>x&&typeof x==='object'&&!Array.isArray(x);
  const version=v=>typeof v==='string'&&v.length>0;
  const validState=s=>s&&s.format===2&&validList(s.projects)&&record(s.base)&&record(s.deletions)
   &&Object.entries(s.base).every(([id,b])=>validId(id)&&record(b)&&version(b.version)&&typeof b.hash==='string')
   &&Object.entries(s.deletions).every(([id,d])=>validId(id)&&record(d)&&version(d.version)&&valid(d.data)&&d.data.id===id)
   &&(s.cloudRecoveries===undefined||Array.isArray(s.cloudRecoveries)&&s.cloudRecoveries.every(r=>record(r)&&validId(r.id)&&version(r.version)&&Number.isFinite(r.deletedAt)&&valid(r.data))&&new Set(s.cloudRecoveries.map(r=>r.id)).size===s.cloudRecoveries.length)
   &&(s.legacyHash===null||typeof s.legacyHash==='string')
   &&Array.isArray(s.seen)&&s.seen.every(k=>typeof k==='string'&&k.startsWith(journalPrefix));
  function keys(prefix){const a=[];for(let i=0;i<storage.length;i++){const k=storage.key(i);if(k?.startsWith(prefix))a.push(k)}return a.sort()}
  async function read(){
   const state=parse(storage.getItem(stateKey),stateKey,validState)||empty();
   state.cloudRecoveries??=[];
   const raw=storage.getItem(key),stamp=raw===null?null:await hash(raw);
   if(stamp!==state.legacyHash&&raw!==null){
    const legacy=parse(raw,key,validList);
    if(legacy){const existing=map(state.projects);for(const p of legacy){const old=existing.get(p.id);if(!old){state.projects.push(clone(p));existing.set(p.id,p)}else if(!equal(old,p))state.projects.push(copy(p,makeId()))}}
    if(legacy||recoveries.some(r=>r.raw===raw&&r.saved))state.legacyHash=stamp;
   }
   for(const k of keys(journalPrefix)){
    if(state.seen.includes(k))continue;
    const j=parse(storage.getItem(k),k,x=>x&&validList(x.before)&&validList(x.after));
    if(!j)continue;
    state.projects=merge(j.before,j.after,state.projects,makeId).projects;
    trackDeletes(state,j.before,state.projects);state.seen.push(k);
   }
   return state;
  }
  function write(s){
   if(blocked)throw Error('A cópia local danificada foi preservada. Libere espaço e baixe a recuperação antes de continuar.');
   const raw=JSON.stringify(s);storage.setItem(stateKey,raw);
   if(storage.getItem(stateKey)!==raw)throw Error('Não foi possível confirmar a gravação local.');
   if(locks?.request)for(const k of s.seen)if(k.startsWith(journalPrefix))try{storage.removeItem(k)}catch{}
  }
  function trackDeletes(s,before,after){
   const ids=new Set(after.map(p=>p.id));
   for(const p of before)if(!ids.has(p.id)&&s.base[p.id])s.deletions[p.id]={version:s.base[p.id].version,data:clone(p)};
   for(const p of after)delete s.deletions[p.id];
  }
  const exclusive=fn=>locks?.request?locks.request(stateKey,fn):fn();
  function journal(before,after){
   const k=journalPrefix+String(Date.now()).padStart(15,'0')+'-'+makeId();
   storage.setItem(k,JSON.stringify({before,after}));return k;
  }
  async function open(){return exclusive(async()=>{const s=await read();try{write(s)}catch(e){s.storageError=e.message}return clone(s)})}
  async function save(after,before){
   if(!validList(after)||!validList(before))throw Error('Projetos locais inválidos. Exporte uma cópia antes de continuar.');
   const j=!locks?.request?journal(before,after):null;
   return exclusive(async()=>{const s=await read(),r=merge(before,after,s.projects,makeId);trackDeletes(s,s.projects,r.projects);s.projects=r.projects;if(j&&!s.seen.includes(j))s.seen.push(j);write(s);return {state:clone(s),copies:r.copies}});
  }
  // The lock also serializes cloud operations from tabs on this device.
  async function transact(fn){
   if(!locks?.request)throw Error('A sincronização exige um navegador com bloqueio seguro entre abas.');
   return exclusive(async()=>{const s=await read();write(s);const result=await fn(s,write);write(s);return {state:clone(s),result}});
  }
  function emergency(before,after){if(validList(before)&&validList(after))return journal(before,after)}
  for(const k of keys(backupPrefix)){const raw=storage.getItem(k);if(raw!==null&&!recoveries.some(r=>r.raw===raw))recoveries.push({source:k,raw,saved:true,key:k})}
  return {open,save,transact,emergency,recoveries,stateKey,backupPrefix};
 }
 async function reconcileCloud(s,rows,newId=uid){
  if(!Array.isArray(rows)||rows.some(r=>!valid(r?.project_data)||r.project_id!==r.project_data.id||typeof r.version!=='string'))throw Error('A resposta da nuvem não contém versões válidas. Confira a migração SQL.');
  const remote=new Map(rows.map(r=>[r.project_id,r])),local=map(s.projects),next=[],conflicts=[],copies=[],recovered=[];
  s.cloudRecoveries??=[];
  for(const id of new Set([...local.keys(),...remote.keys()])){
   const p=local.get(id),r=remote.get(id),base=s.base[id],del=s.deletions[id];
   if(del){if(!r){delete s.deletions[id];delete s.base[id]}else if(r.version!==del.version)conflicts.push(id);continue}
   if(!p&&r){next.push(clone(r.project_data));s.base[id]={version:r.version,hash:await hash(r.project_data)};continue}
   if(!p)continue;
   if(!r){
    if(!base){next.push(p);continue}
    if(await hash(p)!==base.hash){next.push(p);conflicts.push(id);continue}
    // The complete remote listing confirms deletion. Archive the clean local data
    // inside the same atomic local state that removes the active project.
    let archive=s.cloudRecoveries.find(a=>a.data.id===id&&a.version===base.version&&equal(a.data,p));
    if(!archive){archive={id:'r-'+newId(),version:base.version,deletedAt:Date.now(),data:clone(p)};
     if(!validId(archive.id)||s.cloudRecoveries.some(a=>a.id===archive.id))throw Error('Identificador de recuperação inválido.');
     s.cloudRecoveries.push(archive)}
    recovered.push(archive.id);delete s.base[id];delete s.deletions[id];continue
   }
   if(equal(p,r.project_data)){next.push(p);s.base[id]={version:r.version,hash:await hash(p)};continue}
   if(base&&base.version===r.version){next.push(p);continue}
   if(base){
    if(await hash(p)!==base.hash){next.push(p);conflicts.push(id);continue}
    // No local changes since the last acknowledged version. A new remote version
    // is safe to adopt directly; it must not manufacture an extra project.
    next.push(clone(r.project_data));s.base[id]={version:r.version,hash:await hash(r.project_data)};continue
   }
   // First cloud activation without a known common base: preserve both.
   const c=copy(p,newId());next.push(clone(r.project_data),c);copies.push(c.id);
   s.base[id]={version:r.version,hash:await hash(r.project_data)};
  }
  s.projects=next;return {conflicts,copies,recovered};
 }
 async function syncCloud(s,api,write){
  const conflicts=[];
  for(const p of s.projects){
   const base=s.base[p.id],h=await hash(p);if(base?.hash===h)continue;
   const r=await api.write(p.id,p,base?.version||null,false);
   if(!r.ok){
    const current=api.read?await api.read(p.id):null;
    if(current&&equal(current.project_data,p)){s.base[p.id]={version:current.version,hash:h};write(s);continue}
    conflicts.push(p.id);continue
   }
   s.base[p.id]={version:r.version,hash:h};write(s);
  }
  for(const [id,d] of Object.entries(s.deletions)){
   const r=await api.write(id,null,d.version,true);
   if(!r.ok&&(!api.read||await api.read(id))){conflicts.push(id);continue}
   delete s.deletions[id];delete s.base[id];write(s);
  }
  return conflicts;
 }
 async function resolveKeepBoth(s,id,row,newId=uid){
  const p=s.projects.find(p=>p.id===id);
  s.projects=s.projects.filter(p=>p.id!==id);
  if(p&&(!row||!equal(p,row.project_data)))s.projects.push(copy(p,newId()));
  if(row){if(!valid(row.project_data)||row.project_data.id!==id||!row.version)throw Error('Versão remota inválida.');s.projects.push(clone(row.project_data));s.base[id]={version:row.version,hash:await hash(row.project_data)}}
  else delete s.base[id];
  delete s.deletions[id];
 }
 function restoreCloudRecovery(s,recoveryId,newId=uid){
  const archive=s.cloudRecoveries?.find(r=>r.id===recoveryId);
  if(!archive||!valid(archive.data))throw Error('Cópia de recuperação não encontrada.');
  const project=copy(archive.data,newId());
  if(!validId(project.id)||s.projects.some(p=>p.id===project.id))throw Error('Não foi possível criar um identificador novo. Tente novamente.');
  s.projects.push(project);return project
 }
 return {createStore,merge,equal,hash,validList,reconcileCloud,syncCloud,resolveKeepBoth,restoreCloudRecovery,copy};
});
