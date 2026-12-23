'use strict';
const crypto=require('node:crypto');
const {pathOK,protectedPath,secret}=require('./github-repository');
const fail=(status,message)=>{const e=new Error(message);e.status=status;throw e};
const uuid=()=>crypto.randomUUID();
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
const idOK=s=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s);
const hashOK=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const spaceOK=s=>typeof s==='string'&&/^[a-z0-9][a-z0-9-]{0,127}$/.test(s);
const syncPath=p=>pathOK(p)&&!protectedPath(p)&&!p.includes(':')&&!p.split('/').some(x=>['.github','.devcontainer','.nolvya'].includes(x.toLowerCase())||/^\.env(?:\.|$)/i.test(x));
function validateFiles(files){
 if(!Array.isArray(files)||!files.length||files.length>10)fail(400,'Envie de 1 a 10 arquivos existentes por lote.');
 const seen=new Set();let total=0;
 return files.map(f=>{
  if(!f||!syncPath(f.path)||seen.has(f.path)||!hashOK(f.expectedHash)||typeof f.content!=='string'||f.content.includes('\0')||secret(f.content))fail(400,'Arquivo inválido ou possivelmente contém segredo.');
  seen.add(f.path);const size=Buffer.byteLength(f.content);total+=size;
  if(size>131072||total>524288)fail(413,'Limite de 128 KB por arquivo e 512 KB por lote.');
  return {path:f.path,content:f.content,expectedHash:f.expectedHash}
 })
}
function createSyncStore({env=process.env,fetcher=globalThis.fetch,now=()=>Date.now()}={}){
 const url=env.SUPABASE_URL,key=env.SUPABASE_SERVICE_ROLE_KEY;
 let valid=false;try{valid=new URL(url).protocol==='https:'&&!!key}catch{}
 async function db(path,method='GET',body){
  if(!valid)fail(503,'Sincronização indisponível. Configure o banco e a chave do servidor.');
  let r;try{r=await fetcher(url.replace(/\/$/,'')+'/rest/v1/'+path,{method,headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json',Prefer:'return=representation'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(12000)})}catch{fail(502,'Banco de sincronização indisponível.')}
  if(!r.ok){if(r.status===409)fail(409,'Há um lote em andamento. Aguarde antes de reenviar.');fail(503,'Banco de sincronização indisponível. Confira a configuração e o SQL.')}
  if(r.status===204)return null;return r.json().catch(()=>null)
 }
 const enc=encodeURIComponent, iso=()=>new Date(now()).toISOString();
 async function session(id,owner){
  if(!idOK(id))fail(400,'Sessão inválida.');
  const rows=await db('nolvya_sync_sessions?id=eq.'+enc(id)+'&owner_id=eq.'+enc(owner)+'&select=*');
  return active(rows?.[0])
 }
 function active(s){if(!s||s.revoked_at||Date.parse(s.expires_at)<=now())fail(404,'Sessão encerrada ou expirada.');return s}
 async function agent(token){
  if(!hashOK(token))fail(401,'Credencial de sincronização inválida.');
  const rows=await db('nolvya_sync_sessions?token_hash=eq.'+sha(token)+'&select=*');
  if(!rows?.length)fail(401,'Credencial de sincronização inválida.');
  return active(rows[0])
 }
 async function create(owner,repo,branch,baseSha,space){
  if(!spaceOK(space)||!/^[a-f0-9]{40}$/.test(baseSha||''))fail(400,'Ambiente ou revisão inválidos.');
  const token=crypto.randomBytes(32).toString('hex'),id=uuid(),expires=new Date(now()+2*3600000).toISOString();
  await db('nolvya_sync_sessions','POST',{id,owner_id:owner,repo,branch,base_sha:baseSha,codespace_name:space,token_hash:sha(token),expires_at:expires});
  return {id,token,expiresAt:expires}
 }
 async function status(id,owner){
  const s=await session(id,owner);
  const rows=await db('nolvya_sync_batches?session_id=eq.'+enc(id)+'&select=id,status,results,created_at&order=created_at.desc&limit=1');
  return {lastSeen:s.last_seen_at,expiresAt:s.expires_at,batch:rows?.[0]||null}
 }
 async function enqueue(id,owner,files){
  await session(id,owner);const payload=validateFiles(files),batch=uuid();
  await db('nolvya_sync_batches','POST',{id:batch,session_id:id,status:'pending',payload});
  return {id:batch}
 }
 async function incoming(id,owner){
  await session(id,owner);
  const rows=await db('nolvya_sync_incoming?session_id=eq.'+enc(id)+'&status=eq.pending&select=id,path,base_hash,content_hash,content,created_at&order=created_at.asc&limit=10');
  return {items:rows||[]}
 }
 async function offer(token,identity,file){
  const s=await agent(token);verifyIdentity(s,identity);
  const f=validateFiles([{path:file?.path,content:file?.content,expectedHash:file?.baseHash}])[0];
  const contentHash=sha(f.content);
  if(contentHash===f.expectedHash)return {unchanged:true};
  const rows=await db('nolvya_sync_incoming?session_id=eq.'+enc(s.id)+'&path=eq.'+enc(f.path)+'&status=eq.pending&select=id,content_hash');
  if(rows?.length){
   if(rows[0].content_hash===contentHash)return {id:rows[0].id};
   fail(409,'Há uma alteração deste arquivo aguardando revisão.')
  }
  const id=uuid();
  await db('nolvya_sync_incoming','POST',{id,session_id:s.id,path:f.path,base_hash:f.expectedHash,content_hash:contentHash,content:f.content,status:'pending'});
  return {id}
 }
 async function resolve(id,owner,incomingId,decision){
  await session(id,owner);
  if(!idOK(incomingId)||!['accepted','dismissed'].includes(decision))fail(400,'Decisão inválida.');
  const rows=await db('nolvya_sync_incoming?id=eq.'+enc(incomingId)+'&session_id=eq.'+enc(id)+'&status=eq.pending','PATCH',{status:decision,content:null,updated_at:iso()});
  if(!rows?.length)fail(409,'A alteração já foi revisada.');
  return {ok:true}
 }
 async function close(id,owner){
  await session(id,owner);
  await db('nolvya_sync_sessions?id=eq.'+enc(id)+'&owner_id=eq.'+enc(owner),'PATCH',{revoked_at:iso()});
  await db('nolvya_sync_batches?session_id=eq.'+enc(id)+'&status=in.(pending,processing)','PATCH',{status:'revoked',payload:null,updated_at:iso()});
  return {ok:true}
 }
 function verifyIdentity(s,identity){
  if(!identity||typeof identity.repo!=='string'||identity.repo.toLowerCase()!==s.repo.toLowerCase()||identity.branch!==s.branch||identity.baseSha!==s.base_sha||identity.codespace!==s.codespace_name)fail(403,'O ambiente não corresponde à sessão.');
 }
 async function poll(token,identity){
  const s=await agent(token);verifyIdentity(s,identity);
  await db('nolvya_sync_sessions?id=eq.'+enc(s.id)+'&revoked_at=is.null','PATCH',{last_seen_at:iso()});
  const rows=await db('nolvya_sync_batches?session_id=eq.'+enc(s.id)+'&status=in.(pending,processing)&select=id,status,updated_at&order=created_at.asc&limit=1');
  let batch=null;
  if(rows?.length&&(rows[0].status==='pending'||Date.parse(rows[0].updated_at)<now()-90000)){
   const row=rows[0];
   const claimed=await db('nolvya_sync_batches?id=eq.'+enc(row.id)+'&session_id=eq.'+enc(s.id)+'&status=eq.'+row.status+'&updated_at=eq.'+enc(row.updated_at),'PATCH',{status:'processing',updated_at:iso()});
   if(claimed?.length)batch={id:claimed[0].id,files:claimed[0].payload}
  }
  return {repo:s.repo,branch:s.branch,baseSha:s.base_sha,codespace:s.codespace_name,batch}
 }
 async function ack(token,id,results){
  const s=await agent(token);if(!idOK(id)||!Array.isArray(results))fail(400,'Resposta inválida.');
  const rows=await db('nolvya_sync_batches?id=eq.'+enc(id)+'&session_id=eq.'+enc(s.id)+'&select=id,status,payload,results');
  if(!rows?.length)fail(409,'Lote não está em processamento.');
  if(['applied','conflict'].includes(rows[0].status))return {ok:true};
  if(rows[0].status!=='processing')fail(409,'Lote não está em processamento.');
  const files=rows[0].payload;
  if(results.length!==files.length||new Set(results.map(r=>r?.path)).size!==files.length)fail(400,'Resultado incompleto.');
  const safe=files.map(f=>{
   const r=results.find(x=>x?.path===f.path);
   if(!r||!['applied','conflict','error'].includes(r.status))fail(400,'Resultado inválido.');
   return {path:f.path,status:r.status,...(r.status==='applied'?{hash:sha(f.content)}:{})}
  });
  const state=safe.every(r=>r.status==='applied')?'applied':'conflict';
  const updated=await db('nolvya_sync_batches?id=eq.'+enc(id)+'&session_id=eq.'+enc(s.id)+'&status=eq.processing','PATCH',{status:state,results:safe,payload:null,updated_at:iso()});
  if(!updated?.length)fail(409,'Lote encerrado durante a sincronização.');
  return {ok:true}
 }
 return {create,status,enqueue,close,poll,ack,incoming,offer,resolve}
}
module.exports={createSyncStore,validateFiles,sha,idOK,spaceOK,hashOK,syncPath};
