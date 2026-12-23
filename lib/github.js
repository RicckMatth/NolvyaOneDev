'use strict';
const crypto=require('node:crypto');
const {createRepositoryService}=require('./github-repository');
const {createCodespacesService}=require('./github-codespaces');
const {createSyncStore,spaceOK}=require('./live-sync');
const STATE='__Host-nvgh-state',SESSION='__Host-nvgh-session';
const NOW=()=>Math.floor(Date.now()/1000);
class HttpError extends Error{constructor(status,message){super(message);this.status=status}}
const fail=(status,message)=>{throw new HttpError(status,message)};
function config(env){
 const {GITHUB_CLIENT_ID:id,GITHUB_CLIENT_SECRET:secret,GITHUB_CALLBACK_URL:callback,GITHUB_TOKEN_ENCRYPTION_KEY:key,SUPABASE_URL:supabase}=env;
 const anon=env.SUPABASE_ANON_KEY||env.SUPABASE_PUBLISHABLE_KEY;
 try{
  const url=new URL(callback),sb=new URL(supabase),bytes=Buffer.from(key||'','base64');
  if(!id||!secret||!anon||bytes.length!==32||url.protocol!=='https:'||url.pathname!=='/api/github/callback'||url.search||url.hash||sb.protocol!=='https:')return null;
  return {id,secret,callback,origin:url.origin,key:bytes,supabase:sb.origin,anon,slug:/^[a-z0-9-]+$/.test(env.GITHUB_APP_SLUG||'')?env.GITHUB_APP_SLUG:''}
 }catch{return null}
}
function seal(value,c,purpose){
 const iv=crypto.randomBytes(12),cipher=crypto.createCipheriv('aes-256-gcm',c.key,iv);
 cipher.setAAD(Buffer.from(purpose));const data=Buffer.concat([cipher.update(JSON.stringify(value),'utf8'),cipher.final()]);
 return Buffer.concat([iv,cipher.getAuthTag(),data]).toString('base64url')
}
function unseal(value,c,purpose){
 try{
  const b=Buffer.from(value||'','base64url');if(b.length<29)return null;
  const d=crypto.createDecipheriv('aes-256-gcm',c.key,b.subarray(0,12));d.setAAD(Buffer.from(purpose));d.setAuthTag(b.subarray(12,28));
  return JSON.parse(Buffer.concat([d.update(b.subarray(28)),d.final()]).toString('utf8'))
 }catch{return null}
}
function cookies(req){
 return Object.fromEntries((req.headers.cookie||'').split(';').map(s=>s.trim().split('=')).filter(a=>a.length===2))
}
function cookie(res,name,value,age){
 const item=name+'='+value+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age='+age;
 const old=res.getHeader('Set-Cookie')||[];res.setHeader('Set-Cookie',[...(Array.isArray(old)?old:[old]),item])
}
function equal(a,b){const x=Buffer.from(String(a||'')),y=Buffer.from(String(b||''));return x.length===y.length&&crypto.timingSafeEqual(x,y)}
function repoName(s){
 if(typeof s!=='string'||! /^[a-z\d](?:[a-z\d-]{0,38})\/[a-z\d_.-]{1,100}$/i.test(s)||['.','..'].includes(s.split('/')[1]))fail(400,'Repositório inválido.');
 return s
}
function branchName(s){
 if(typeof s!=='string'||!s||s.length>200||/[\x00-\x20\x7f~^:?*[\\]/.test(s)||s.includes('..')||s.includes('@{')||s==='@'||s.startsWith('/')||s.endsWith('/')||s.endsWith('.')||s.split('/').some(x=>!x||x.startsWith('.')||x.endsWith('.lock')))fail(400,'Branch inválida.');
 return s
}
function folderName(s){
 if(s===undefined||s==='')return '';
 if(typeof s!=='string'||s.length>160||s.split('/').some(x=>! /^[a-z\d_-][a-z\d_.-]*$/i.test(x)||x==='..'||x.endsWith('.')))fail(400,'Pasta inválida.');
 return s
}
function filesList(files,folder){
 if(!Array.isArray(files)||!files.length||files.length>60)fail(400,'Lista de arquivos inválida.');
 const seen=new Set();let total=0;
 return files.map(f=>{
  if(!f||typeof f.path!=='string'||! /^(index\.html|styles\.css|app\.js|(?:page-[a-z\d-]+|legacy-\d+)\.(?:html|css|js))$/.test(f.path)||seen.has(f.path)||typeof f.content!=='string')fail(400,'Arquivo inválido.');
  seen.add(f.path);const size=Buffer.byteLength(f.content);total+=size;if(size>1048576||total>2097152)fail(413,'Projeto excede o limite de 2 MB.');
  if(/-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----|\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[A-Z0-9]{16})\b/.test(f.content))fail(400,'Possível segredo em '+f.path+'. Remova antes de publicar.');
  return {path:folder?folder+'/'+f.path:f.path,content:f.content}
 })
}
function blobSha(content){const b=Buffer.from(content);return crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')}
function createHandler({env=process.env,fetcher=globalThis.fetch}={}){
 const c=config(env);
 async function json(url,options={}){
  let r;try{r=await fetcher(url,{...options,signal:AbortSignal.timeout(15000)})}catch{fail(502,'Serviço externo indisponível. Tente novamente.')}
  const data=await r.json().catch(()=>null);return {r,data}
 }
 async function user(req){
  const match=/^Bearer (\S+)$/.exec(req.headers.authorization||'');if(!match)fail(401,'Entre no Nolvya novamente.');
  const {r,data}=await json(c.supabase+'/auth/v1/user',{headers:{apikey:c.anon,Authorization:'Bearer '+match[1]}});
  if(!r.ok||!data?.id||data.is_anonymous)fail(401,'Sessão Nolvya inválida.');return data.id
 }
 async function oauth(body){
  const {r,data}=await json('https://github.com/login/oauth/access_token',{method:'POST',headers:{Accept:'application/json','Content-Type':'application/json'},body:JSON.stringify({client_id:c.id,client_secret:c.secret,...body})});
  if(!r.ok||!data?.access_token)fail(401,'Não foi possível autorizar o GitHub. Reconecte a conta.');
  return {access:data.access_token,refresh:data.refresh_token||'',expires:data.expires_in?NOW()+Number(data.expires_in):0}
 }
 async function gh(path,token,method='GET',body){
  const {r,data}=await json('https://api.github.com'+path,{method,headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+token,'X-GitHub-Api-Version':'2022-11-28','User-Agent':'Nolvya-One',...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
  if(!r.ok){
   if(r.status===401)fail(401,'Acesso GitHub expirado. Reconecte a conta.');
   if(r.status===403)fail(403,'GitHub recusou a operação. Confira permissões, limites e proteção da branch.');
   if(r.status===404)fail(404,'Repositório ou branch não encontrado ou sem acesso.');
   if(r.status===409||r.status===422)fail(409,'GitHub recusou a alteração. Confira a branch e revise novamente.');
   fail(502,'Falha na API do GitHub.')
  }
  return {data,link:r.headers?.get?.('link')||''}
 }
 async function token(req,res,uid){
  let s=unseal(cookies(req)[SESSION],c,SESSION);
  if(!s||s.uid!==uid||s.until<NOW())fail(401,'Conecte sua conta GitHub.');
  if(s.expires&&s.expires<NOW()+60){
   if(!s.refresh)fail(401,'Reconecte sua conta GitHub.');
   const t=await oauth({grant_type:'refresh_token',refresh_token:s.refresh});
   s={...s,...t};cookie(res,SESSION,seal(s,c,SESSION),Math.max(1,s.until-NOW()))
  }
  return s.access
 }
 const repoPath=repo=>'/repos/'+repo.split('/').map(encodeURIComponent).join('/');
 async function head(repo,branch,t){
  const path=repoPath(repo),ref=await gh(path+'/git/ref/heads/'+branch.split('/').map(encodeURIComponent).join('/'),t);
  if(ref.data?.object?.type!=='commit')fail(409,'Referência inválida.');
  return ref.data.object.sha
 }
 const repository=createRepositoryService({gh,head,repoPath});
 const codespaces=createCodespacesService({gh,repoPath});
 async function requireInstallation(repo,t){
  const owner=repo.split('/')[0].toLowerCase();
  for(let p=1;p<=100;p++){
   const {data,link}=await gh('/user/installations?per_page=100&page='+p,t);
   for(const install of data.installations.filter(i=>i.account.login.toLowerCase()===owner)){
    for(let n=1;n<=100;n++){
     const r=await gh('/user/installations/'+install.id+'/repositories?per_page=100&page='+n,t);
     if(r.data.repositories.some(x=>x.full_name.toLowerCase()===repo.toLowerCase()))return;
     if(!r.link.includes('rel="next"'))break
    }
   }
   if(!link.includes('rel="next"'))break
  }
  fail(403,'Instale a GitHub App neste repositório para autorizar o acesso.')
 }
 async function review(repo,branch,files,t){
  const path=repoPath(repo),sha=await head(repo,branch,t);
  const commit=(await gh(path+'/git/commits/'+sha,t)).data;
  const tree=(await gh(path+'/git/trees/'+commit.tree.sha+'?recursive=1',t)).data;
  if(tree.truncated)fail(409,'Árvore muito grande para revisão segura. Use um repositório menor.');
  const entries=new Map(tree.tree.map(e=>[e.path,e])),changes=[];
  for(const f of files){
   const parts=f.path.split('/');
   for(let i=1;i<parts.length;i++){
    const parent=entries.get(parts.slice(0,i).join('/'));
    if(parent&&(parent.type!=='tree'||parent.mode!=='040000'))fail(409,'A pasta de destino contém um arquivo ou link: '+parent.path);
   }
   const e=entries.get(f.path);
   if(e&&(e.type!=='blob'||e.mode!=='100644'))fail(409,'Destino não é um arquivo de texto comum: '+f.path);
   if(e?.sha===blobSha(f.content))continue;
   let before='';
   if(e){
    const blob=(await gh(path+'/git/blobs/'+e.sha,t)).data;
    if(blob.encoding!=='base64'||blob.size>1048576)fail(409,'Arquivo remoto grande ou binário: '+f.path);
    try{before=new TextDecoder('utf-8',{fatal:true}).decode(Buffer.from(blob.content,'base64'));if(before.includes('\0'))throw Error()}catch{fail(409,'Arquivo remoto binário: '+f.path)}
   }
   changes.push({...f,before,kind:e?'modified':'added'})
  }
  return {sha,tree:commit.tree.sha,changes}
 }
 return async function handler(req,res){
  res.setHeader('Cache-Control','no-store, max-age=0');res.setHeader('X-Content-Type-Options','nosniff');
  const action=new URL(req.url,'https://local.invalid').pathname.split('/').pop();
  const send=(status,body)=>res.status(status).json(body);
  const redirect=url=>{res.statusCode=302;res.setHeader('Location',url);return res.end()};
  try{
   if(action==='status'&&req.method==='GET'&&!c)return send(200,{configured:false,connected:false});
   if(!c)fail(503,'Integração GitHub ainda não configurada no servidor.');
   if(action==='callback'&&req.method==='GET'){
    const q=new URL(req.url,'https://local.invalid').searchParams,st=unseal(cookies(req)[STATE],c,STATE);
    cookie(res,STATE,'',0);
    if(!st||st.until<NOW()||!equal(st.state,q.get('state'))||!q.get('code'))return redirect('/github-connected.html?result=cancelled');
    try{
     const t=await oauth({code:q.get('code'),redirect_uri:c.callback,code_verifier:st.verifier});
     const profile=(await gh('/user',t.access)).data;
     const s={...t,uid:st.uid,login:profile.login,until:NOW()+2592000};
     cookie(res,SESSION,seal(s,c,SESSION),2592000);return redirect('/github-connected.html?result=connected')
    }catch{return redirect('/github-connected.html?result=error')}
   }
   if(!['status','start','disconnect','repos','branches','review','publish','installations','installed-repos','clone','repo-file','repo-review','repo-publish','codespaces','sync'].includes(action))fail(404,'Rota não encontrada.');
   const gets=['status','repos','branches','installations','installed-repos','clone','repo-file'];if(req.method!==(gets.includes(action)?'GET':'POST'))fail(405,'Método não permitido.');
   if(req.method==='POST'&&req.headers.origin!==c.origin)fail(403,'Origem inválida.');
   const uid=await user(req),q=new URL(req.url,'https://local.invalid').searchParams;
   if(action==='status'){
    const s=unseal(cookies(req)[SESSION],c,SESSION);
    return send(200,{configured:true,connected:!!(s&&s.uid===uid&&s.until>NOW()),login:s?.uid===uid&&s.until>NOW()?s.login:null,installUrl:c.slug?'https://github.com/apps/'+c.slug+'/installations/new':null})
   }
   if(action==='start'){
    const state=crypto.randomBytes(32).toString('base64url'),verifier=crypto.randomBytes(32).toString('base64url');
    cookie(res,STATE,seal({state,verifier,uid,until:NOW()+600},c,STATE),600);
    const u=new URL('https://github.com/login/oauth/authorize');
    for(const [k,v] of Object.entries({client_id:c.id,redirect_uri:c.callback,state,scope:'offline_access',code_challenge:crypto.createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256'}))u.searchParams.set(k,v);
    return send(200,{url:u.href})
   }
   if(action==='disconnect'){cookie(res,SESSION,'',0);cookie(res,STATE,'',0);return send(200,{ok:true})}
   const t=await token(req,res,uid);
   if(action==='installations'||action==='installed-repos'){
    const p=Number(q.get('page')||1);if(!Number.isInteger(p)||p<1||p>100)fail(400,'Página inválida.');
    const id=q.get('installation');
    if(action==='installed-repos'&&!/^\d{1,15}$/.test(id||''))fail(400,'Instalação inválida.');
    const path=action==='installations'?'/user/installations':'/user/installations/'+id+'/repositories';
    const {data,link}=await gh(path+'?per_page=100&page='+p,t);
    return send(200,{items:action==='installations'?data.installations.map(x=>({id:x.id,login:x.account.login})):data.repositories.map(x=>({name:x.full_name,branch:x.default_branch,private:x.private,canPush:!!x.permissions?.push})),more:link.includes('rel="next"')})
   }
   if(action==='clone'||action==='repo-file'){
    const repo=repoName(q.get('repo'));await requireInstallation(repo,t);
    return send(200,action==='clone'?await repository.snapshot(repo,branchName(q.get('branch')),t):await repository.readFile(repo,q.get('commit'),q.get('path'),t))
   }
   if(action==='repos'){
    const p=Number(q.get('page')||1);if(!Number.isInteger(p)||p<1||p>100)fail(400,'Página inválida.');
    const {data,link}=await gh('/user/repos?per_page=100&sort=updated&page='+p,t);
    return send(200,{items:data.map(x=>({name:x.full_name,branch:x.default_branch,private:x.private,canPush:!!x.permissions?.push})),more:link.includes('rel="next"')})
   }
   if(action==='branches'){
    const repo=repoName(q.get('repo')),p=Number(q.get('page')||1);if(!Number.isInteger(p)||p<1||p>100)fail(400,'Página inválida.');
    const {data,link}=await gh(repoPath(repo)+'/branches?per_page=100&page='+p,t);
    return send(200,{items:data.map(x=>x.name),more:link.includes('rel="next"')})
   }
   const body=req.body||{};if(typeof body!=='object'||Array.isArray(body))fail(400,'Corpo inválido.');
   if(action==='sync'){
    const store=createSyncStore({env,fetcher});
    if(body.operation==='create'){
     const repo=repoName(body.repo),branch=branchName(body.branch);await requireInstallation(repo,t);
     if(!spaceOK(body.codespace)||!/^[a-f0-9]{40}$/.test(body.baseSha||''))fail(400,'Ambiente ou revisão inválidos.');
     if(await head(repo,branch,t)!==body.baseSha)fail(409,'Atualize a branch antes de conectar o ambiente.');
     const spaces=await codespaces.list(repo,branch,t);
     if(!spaces.some(s=>s.name===body.codespace&&s.state==='Available'))fail(404,'Codespace ativo não encontrado nesta branch.');
     return send(201,await store.create(uid,repo,branch,body.baseSha,body.codespace))
    }
    if(body.operation==='status')return send(200,await store.status(body.id,uid));
    if(body.operation==='incoming')return send(200,await store.incoming(body.id,uid));
    if(body.operation==='resolve')return send(200,await store.resolve(body.id,uid,body.incomingId,body.decision));
    if(body.operation==='enqueue')return send(201,await store.enqueue(body.id,uid,body.files));
    if(body.operation==='close')return send(200,await store.close(body.id,uid));
    fail(400,'Operação de sincronização inválida.')
   }
   if(action==='codespaces'){
    const repo=repoName(body.repo),branch=branchName(body.branch);await requireInstallation(repo,t);
    if(body.operation==='list')return send(200,{spaces:await codespaces.list(repo,branch,t)});
    if(body.operation==='machines')return send(200,{machines:await codespaces.machines(repo,branch,t)});
    if(body.operation==='create'){
     if(body.acknowledgeBilling!==true)fail(400,'Confirme que o Codespaces pode gerar cobrança.');
     if(typeof body.baseSha!=='string'||! /^[a-f0-9]{40}$/.test(body.baseSha))fail(400,'Atualize a cópia antes de criar o ambiente.');
     const snapshot=await repository.snapshot(repo,branch,t);
     if(snapshot.baseSha!==body.baseSha)fail(409,'A branch mudou. Atualize a cópia e confira a configuração antes de criar o ambiente.');
     if(!snapshot.tree.some(e=>['.devcontainer/devcontainer.json','.devcontainer.json'].includes(e.path)&&e.type==='blob'&&e.mode==='100644'&&e.size<=1048576))fail(409,'Publique a configuração devcontainer na branch antes de criar o ambiente.');
     return send(201,{space:await codespaces.create(repo,branch,body.machine,body.acknowledgeBilling,t)})
    }
    if(body.operation==='start'||body.operation==='stop')
     return send(200,{space:await codespaces.change(repo,branch,body.name,body.operation,t)});
    fail(400,'Operação Codespaces inválida.')
   }
   if(action==='repo-review'||action==='repo-publish'){
    const repo=repoName(body.repo),branch=branchName(body.branch);await requireInstallation(repo,t);
    if(action==='repo-review'){
     const r=await repository.review(repo,branch,body.baseSha,body.edits,t);
     return send(200,{sha:r.sha,changes:r.changes})
    }
    return send(200,await repository.publish(repo,branch,body.baseSha,body.edits,body.message,t))
   }
   const repo=repoName(body.repo),branch=branchName(body.branch),folder=folderName(body.folder),files=filesList(body.files,folder);
   const result=await review(repo,branch,files,t);
   if(action==='review')return send(200,result);
   if(!/^[a-f0-9]{40}$/.test(body.baseSha||'')||result.sha!==body.baseSha)fail(409,'A branch mudou. Revise os arquivos novamente.');
   if(!result.changes.length)fail(409,'Nenhuma alteração para publicar.');
   const message=typeof body.message==='string'?body.message.trim():'';
   if(!message||message.length>200)fail(400,'Informe uma mensagem de commit de até 200 caracteres.');
   const path=repoPath(repo);
   const tree=(await gh(path+'/git/trees',t,'POST',{base_tree:result.tree,tree:result.changes.map(f=>({path:f.path,mode:'100644',type:'blob',content:f.content}))})).data;
   const commit=(await gh(path+'/git/commits',t,'POST',{message,tree:tree.sha,parents:[result.sha]})).data;
   await gh(path+'/git/refs/heads/'+branch.split('/').map(encodeURIComponent).join('/'),t,'PATCH',{sha:commit.sha,force:false});
   return send(200,{sha:commit.sha,url:'https://github.com/'+repo+'/commit/'+commit.sha,files:result.changes.length})
  }catch(e){return send(e.status||500,{error:e.status?e.message:'Erro interno na integração GitHub.'})}
 }
}
module.exports={createHandler,blobSha,repoName,branchName,folderName,filesList,seal,unseal,config};

