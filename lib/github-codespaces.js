'use strict';

// All requests use the signed-in user's GitHub token on the server.
const fail=(status,message)=>{const e=new Error(message);e.status=status;throw e};
const validName=s=>typeof s==='string'&&/^[a-z0-9][a-z0-9-]{0,127}$/.test(s);
function previewUrl(name,port){
 if(!validName(name)||!Number.isInteger(port)||port<1024||port>65535)return '';
 return 'https://'+name+'-'+port+'.app.github.dev';
}
function summarize(c){
 if(!validName(c.name))return null;
 let web='';
 try{const u=new URL(c.web_url);if(u.protocol==='https:'&&u.hostname===c.name+'.github.dev')web=u.href}catch{}
 return {name:c.name,state:c.state||'Unknown',branch:c.git_status?.ref||'',webUrl:web,
  machine:c.machine?.display_name||c.machine?.name||'',idleMinutes:c.idle_timeout_minutes};
}
function createCodespacesService({gh,repoPath}){
 async function request(path,t,method='GET',body){
  try{return await gh(path,t,method,body)}
  catch(e){if(e.status===403)fail(403,'GitHub recusou esta ação. Confira Codespaces (leitura e gravação), Codespaces metadata (somente leitura) e, para iniciar ou parar ambientes, Codespaces lifecycle admin (leitura e gravação) na GitHub App. Depois, aprove a atualização e reconecte a conta.');throw e}
 }
 async function list(repo,branch,t){
  const spaces=[];
  for(let page=1;page<=5;page++){
   const {data,link}=await request(repoPath(repo)+'/codespaces?per_page=100&page='+page,t);
   for(const c of data.codespaces||[]){const s=summarize(c);if(s&&s.branch===branch)spaces.push(s)}
   if(!link.includes('rel="next"'))break
  }
  return spaces
 }
 async function machines(repo,branch,t){
  const {data}=await request(repoPath(repo)+'/codespaces/machines?ref='+encodeURIComponent(branch),t);
  return (data.machines||[]).filter(m=>typeof m.name==='string').map(m=>({name:m.name,label:m.display_name||m.name,cpus:m.cpus,memoryBytes:m.memory_in_bytes}))
 }
 async function create(repo,branch,machine,ack,t){
  if(ack!==true)fail(400,'Confirme que o Codespaces pode gerar cobrança.');
  const available=await machines(repo,branch,t);
  if(!available.some(m=>m.name===machine))fail(400,'Selecione uma máquina disponível no GitHub.');
  const {data}=await request(repoPath(repo)+'/codespaces',t,'POST',{ref:branch,machine,idle_timeout_minutes:30});
  const s=summarize(data);if(!s)fail(502,'GitHub não retornou um Codespace válido. Confira seus Codespaces antes de tentar novamente.');
  return s
 }
 async function change(repo,branch,name,action,t){
  if(!validName(name)||!['start','stop'].includes(action))fail(400,'Codespace inválido.');
  // Only operate on the current user's codespaces for this repository and branch.
  const owned=await list(repo,branch,t);
  if(!owned.some(c=>c.name===name))fail(404,'Codespace não encontrado nesta branch.');
  const {data}=await request('/user/codespaces/'+encodeURIComponent(name)+'/'+action,t,'POST');
  return summarize(data)||{name,state:action==='stop'?'Stopping':'Starting',branch,webUrl:''}
 }
 return {list,machines,create,change}
}
module.exports={createCodespacesService,previewUrl,summarize};

