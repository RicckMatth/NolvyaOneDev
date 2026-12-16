'use strict';
const crypto=require('node:crypto');
const fail=(status,message)=>{const e=new Error(message);e.status=status;throw e};
const shaOK=s=>typeof s==='string'&&/^[a-f0-9]{40}$/.test(s);
function pathOK(p){
 return typeof p==='string'&&p.length>0&&Buffer.byteLength(p)<=512&&!/[\x00-\x1f\x7f\\]/.test(p)&&!p.startsWith('/')&&p.split('/').every(s=>s&&s!=='.'&&s!=='..'&&s.toLowerCase()!=='.git')
}
function protectedPath(p){
 return p.split('/').some(s=>/^(?:\.env(?:\..*)?|\.npmrc|\.pypirc|\.netrc|id_(?:rsa|ed25519|ecdsa|dsa)(?:\.pub)?)$/i.test(s)&&!/^\.env\.(?:example|sample|template)$/i.test(s))||/\.(?:pem|key|p12|pfx|keystore)$/i.test(p)
}
function secret(s){
 return /-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----|\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[A-Z0-9]{16})\b/.test(s)
}
function blobSha(s){const b=Buffer.from(s);return crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')}
function decodeBlob(b){
 if(b.encoding!=='base64'||b.size>1048576)fail(413,'Arquivo maior que 1 MB ou indisponível para edição.');
 let s;try{s=new TextDecoder('utf-8',{fatal:true}).decode(Buffer.from(b.content,'base64'));if(s.includes('\0'))throw Error()}catch{fail(415,'Arquivo binário permanece intacto no repositório.')}
 if(s.startsWith('version https://git-lfs.github.com/spec/v1'))fail(415,'Arquivo Git LFS permanece intacto.');
 if(secret(s))fail(403,'Possível segredo detectado. Edite este arquivo diretamente no GitHub.');
 return s
}
function createRepositoryService({gh,head,repoPath}){
 async function readTree(repo,commit,t){
  if(!shaOK(commit))fail(400,'Commit inválido.');
  const path=repoPath(repo),c=(await gh(path+'/git/commits/'+commit,t)).data;
  const tree=(await gh(path+'/git/trees/'+c.tree.sha+'?recursive=1',t)).data;
  if(tree.truncated||tree.tree.length>12000)fail(409,'Árvore grande demais para importar com segurança.');
  return {treeSha:c.tree.sha,entries:tree.tree}
 }
 function manifest(entries){
  return entries.filter(e=>e.type!=='tree').map(e=>({path:e.path,sha:e.sha,mode:e.mode,type:e.type,size:e.size||0}))
 }
 async function snapshot(repo,branch,t){
  const info=(await gh(repoPath(repo),t)).data,baseSha=await head(repo,branch,t);
  const tree=manifest((await readTree(repo,baseSha,t)).entries);
  return {repo,branch,baseSha,canPush:!!info.permissions?.push,tree}
 }
 async function readFile(repo,commit,path,t){
  if(!pathOK(path)||protectedPath(path))fail(403,'Caminho protegido.');
  const {entries}=await readTree(repo,commit,t),e=entries.find(x=>x.path===path);
  if(!e||e.type!=='blob'||!['100644','100755'].includes(e.mode))fail(415,'Arquivo indisponível para edição.');
  if(e.size>1048576)fail(413,'Arquivo maior que 1 MB.');
  const b=(await gh(repoPath(repo)+'/git/blobs/'+e.sha,t)).data;
  return {content:decodeBlob(b),sha:e.sha,mode:e.mode}
 }
 async function review(repo,branch,baseSha,edits,t){
  if(!shaOK(baseSha))fail(400,'Commit base inválido.');
  if(await head(repo,branch,t)!==baseSha)fail(409,'A branch mudou no GitHub. Atualize a cópia antes de publicar.');
  if(!Array.isArray(edits)||!edits.length||edits.length>100)fail(400,'Selecione de 1 a 100 alterações.');
  const {treeSha,entries}=await readTree(repo,baseSha,t),map=new Map(entries.map(e=>[e.path,e])),seen=new Set(),changes=[];
  let total=0;
  for(const edit of edits){
   const p=edit?.path;
   if(!pathOK(p)||protectedPath(p)||seen.has(p))fail(400,'Caminho inválido ou protegido.');
   seen.add(p);
   const parts=p.split('/');
   for(let i=1;i<parts.length;i++){const parent=map.get(parts.slice(0,i).join('/'));if(parent&&parent.type!=='tree')fail(409,'O caminho atravessa um arquivo ou link.')}
   const old=map.get(p);
   if(old&&(old.type!=='blob'||!['100644','100755'].includes(old.mode)))fail(409,'Links, submódulos e diretórios são preservados.');
   if(edit.content!==null&&typeof edit.content!=='string')fail(400,'Conteúdo inválido.');
   if(edit.content===null&&!old)continue;
   if(typeof edit.content==='string'){
    const size=Buffer.byteLength(edit.content);total+=size;
    if(size>1048576||total>2097152)fail(413,'Alterações excedem 1 MB por arquivo ou 2 MB no total.');
    if(edit.content.includes('\0')||secret(edit.content)||edit.content.startsWith('version https://git-lfs.github.com/spec/v1'))fail(400,'Conteúdo binário, Git LFS ou possível segredo em '+p+'.');
    if(old?.sha===blobSha(edit.content))continue;
   }
   let before='';
   if(old){
    if(old.size>1048576)fail(413,'Arquivo remoto maior que 1 MB.');
    before=decodeBlob((await gh(repoPath(repo)+'/git/blobs/'+old.sha,t)).data);
   }
   changes.push({path:p,content:edit.content,before,mode:old?.mode||'100644',kind:edit.content===null?'deleted':old?'modified':'added'})
  }
  return {sha:baseSha,treeSha,entries:manifest(entries),changes}
 }
 async function publish(repo,branch,baseSha,edits,message,t){
  if(typeof message!=='string'||!message.trim()||message.length>200)fail(400,'Informe uma mensagem de até 200 caracteres.');
  const result=await review(repo,branch,baseSha,edits,t);
  if(!result.changes.length)fail(409,'Nenhuma alteração para publicar.');
  const path=repoPath(repo);
  const tree=(await gh(path+'/git/trees',t,'POST',{base_tree:result.treeSha,tree:result.changes.map(c=>c.content===null?{path:c.path,mode:c.mode,type:'blob',sha:null}:{path:c.path,mode:c.mode,type:'blob',content:c.content})})).data;
  const commit=(await gh(path+'/git/commits',t,'POST',{message:message.trim(),tree:tree.sha,parents:[baseSha]})).data;
  await gh(path+'/git/refs/heads/'+branch.split('/').map(encodeURIComponent).join('/'),t,'PATCH',{sha:commit.sha,force:false});
  const entries=new Map(result.entries.map(e=>[e.path,e]));
  for(const c of result.changes){
   if(c.content===null)entries.delete(c.path);
   else entries.set(c.path,{path:c.path,sha:blobSha(c.content),mode:c.mode,type:'blob',size:Buffer.byteLength(c.content)})
  }
  return {sha:commit.sha,url:'https://github.com/'+repo+'/commit/'+commit.sha,files:result.changes.length,tree:[...entries.values()]}
 }
 return {snapshot,readFile,review,publish}
}
module.exports={createRepositoryService,pathOK,protectedPath,secret,decodeBlob};
