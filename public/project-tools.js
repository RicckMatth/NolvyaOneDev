(()=>{
 'use strict';
 let user='',cloud=false,dbPromise=null,queue=Promise.resolve(),last=new Map(),pending=new Map();
 const MAX=12,LIMIT=2*1024*1024;
 const fields=['code','css','js','gjs','visualPages','activeVisualPage','backendFiles'];
 function snapshot(p){
  if(!p?.id)throw Error('Projeto indisponível.');
  if(p.repoWorkspace)return {repo:{repo:p.repoWorkspace.repo,branch:p.repoWorkspace.branch,baseSha:p.repoWorkspace.baseSha,edits:p.repoWorkspace.edits||[]}};
  return Object.fromEntries(fields.filter(k=>p[k]!==undefined).map(k=>[k,p[k]]))
 }
 const scope=p=>user&&p?.id?user+':'+p.id:'';
 const key=()=> 'nolvya.recovery.enabled.'+user;
 function enabled(){try{const v=localStorage.getItem(key());return v===null?!cloud:v==='1'}catch{return false}}
 function configure(options){user=String(options.userId||'');cloud=!!options.cloud}
 function database(){
  if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
   if(!window.indexedDB)return reject(Error('Armazenamento de recuperação indisponível.'));
   const r=indexedDB.open('nolvya-project-tools',1);
   r.onupgradeneeded=()=>{const s=r.result.createObjectStore('versions',{keyPath:'id'});s.createIndex('scope','scope')};
   r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('Feche outras abas e tente novamente.'));
  }).catch(e=>{dbPromise=null;throw e});
  return dbPromise
 }
 async function list(p){
  const id=scope(p);if(!id||!enabled())return [];
  const db=await database();
  return new Promise((resolve,reject)=>{
   const tx=db.transaction('versions','readonly'),r=tx.objectStore('versions').index('scope').getAll(id);
   r.onsuccess=()=>resolve(r.result.sort((a,b)=>b.time-a.time));r.onerror=()=>reject(r.error)
  })
 }
 function record(p,manual=false){
  const id=scope(p);if(!id||!enabled())return Promise.resolve(false);
  let content;try{content=JSON.stringify(snapshot(p));if(new TextEncoder().encode(content).length>LIMIT)return Promise.resolve(false)}catch{return Promise.resolve(false)}
  const time=Date.now();
  queue=queue.catch(()=>{}).then(async()=>{
   const prev=last.get(id);if(!manual&&prev?.content===content)return false;
   const db=await database();
   await new Promise((resolve,reject)=>{
    const tx=db.transaction('versions','readwrite'),s=tx.objectStore('versions'),r=s.index('scope').getAll(id);
    r.onsuccess=()=>{
     const rows=r.result.sort((a,b)=>b.time-a.time);
     const draft=rows.find(x=>x.kind==='recovery');
     if(draft)s.delete(draft.id);
     s.put({id:id+':recovery',scope:id,time,kind:'recovery',content});
     const version=manual||!rows.some(x=>x.kind==='version'&&time-x.time<60000);
     if(version)s.put({id:id+':'+time+':'+Math.random().toString(36).slice(2),scope:id,time,kind:'version',content});
     const versions=rows.filter(x=>x.kind==='version');
     for(const old of versions.slice(MAX-1))s.delete(old.id)
    };
    tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)
   });
   last.set(id,{content,time});return true
  });
  return queue
 }
 function later(p){const id=scope(p);if(!id||!enabled())return;clearTimeout(pending.get(id));pending.set(id,setTimeout(()=>{pending.delete(id);record(p).catch(()=>{})},400))}
 function el(tag,text){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n}
 function open({getProject,restore,save,files,stageBackend}){
  const p=getProject();if(!p)return;
  const dialog=el('dialog');dialog.className='nv-repo-dialog nv-tools-dialog';dialog.setAttribute('aria-label','Ferramentas do projeto');
  const box=el('div');box.className='stack';dialog.append(box);document.body.append(dialog);
  const head=el('div');head.className='head';const close=el('button','Fechar');close.onclick=()=>dialog.close();head.append(el('h2','Ferramentas do projeto'),close);box.append(head);
  const tabs=el('div');tabs.className='row';box.append(tabs);
  const body=el('section');body.className='stack';box.append(body);
  function tab(label,fn){const b=el('button',label);b.onclick=()=>fn();tabs.append(b)}
  const msg=el('p');msg.setAttribute('role','status');
  async function history(){
   body.replaceChildren(el('h3','Histórico e recuperação'),el('p','As cópias ficam neste navegador, vinculadas à sua conta. Elas podem ser apagadas pelo navegador.'));
   const toggle=el('button',enabled()?'Desativar cópias neste navegador':'Ativar cópias neste navegador');
   toggle.onclick=async()=>{try{localStorage.setItem(key(),enabled()?'0':'1');await history()}catch{msg.textContent='Não foi possível alterar a preferência.'}};
   body.append(toggle);
   if(!enabled()){body.append(el('p','A recuperação local está desativada.'));return}
   const manual=el('button','Criar versão agora');manual.onclick=async()=>{try{if(!await record(getProject(),true))throw Error('Projeto grande demais para cópia local.');await history()}catch(e){msg.textContent=e.message}};
   body.append(manual);
   try{
    const rows=await list(getProject());
    if(!rows.length)body.append(el('p','Nenhuma versão local disponível.'));
    for(const row of rows){
     const line=el('div');line.className='row';line.append(el('span',(row.kind==='recovery'?'Recuperação recente':'Versão')+' · '+new Date(row.time).toLocaleString('pt-BR')));
     const b=el('button','Restaurar');b.onclick=async()=>{
      if(!confirm('Restaurar esta versão? A versão atual será guardada primeiro.'))return;
      try{await record(getProject(),true);await restore(JSON.parse(row.content));if(await save()===false)throw Error('Falha ao salvar.');dialog.close()}catch(e){msg.textContent=e.message}
     };line.append(b);body.append(line)
    }
   }catch(e){msg.textContent=e.message}
   body.append(msg)
  }
  async function diagnostics(){
   body.replaceChildren(el('h3','Diagnóstico e testes'),el('p','Verificações locais dos arquivos disponíveis. Não executam o servidor nem substituem testes de integração.'));
   const run=el('button','Executar verificações');const results=el('div');results.className='stack';
   run.onclick=async()=>{
    results.replaceChildren(el('p','Verificando…'));
    try{
     const input=await files();const checks=inspect(input);
     results.replaceChildren();
     for(const c of checks){const row=el('p',(c.ok?'✓ ':'⚠ ')+c.message);results.append(row)}
    }catch(e){results.replaceChildren(el('p',e.message))}
   };body.append(run,results);run.click()
  }
  function deploy(){
   body.replaceChildren(el('h3','Preparar publicação'),el('p','Confira cada etapa antes de publicar. Nenhuma ação externa será executada aqui.'));
   const steps=['Execute o diagnóstico e revise os avisos.','Confira a branch e revise os arquivos no GitHub.','Configure variáveis de ambiente no provedor, sem incluí-las no código.','Configure banco, migrações e backups no ambiente de destino.','Publique em um ambiente de teste e valide login e rotas.','Confirme domínio, HTTPS e monitoramento antes de produção.'];
   for(const text of steps){const l=el('label');const c=el('input');c.type='checkbox';l.append(c,document.createTextNode(' '+text));body.append(l)}
  }
  if(window.NolvyaBackend)tab('Criar back-end',()=>{dialog.close();window.NolvyaBackend.open({stage:stageBackend,existing:p.backendFiles})});
  tab('Histórico',history);tab('Diagnóstico',diagnostics);tab('Publicação',deploy);
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();diagnostics()
 }
 async function recover({getProject,restore,save}){
  const p=getProject();if(!p||!enabled())return;
  try{
   const rows=await list(p),draft=rows.find(x=>x.kind==='recovery');
   if(!draft||draft.time<=Number(p.updated||0)||draft.content===JSON.stringify(snapshot(p)))return;
   const d=el('dialog');d.className='nv-repo-dialog nv-tools-dialog';
   const box=el('div');box.className='stack';d.append(box);document.body.append(d);
   box.append(el('h2','Recuperar edição local'),el('p','Uma cópia local mais recente está disponível. Você pode recuperar ou continuar com a versão atual.'));
   const use=el('button','Recuperar cópia'),skip=el('button','Manter versão atual'),message=el('p');
   use.onclick=async()=>{try{if(getProject()!==p)throw Error('O projeto mudou.');await restore(JSON.parse(draft.content));if(await save()===false)throw Error('Falha ao salvar.');d.close()}catch(e){message.textContent=e.message}};
   skip.onclick=()=>d.close();box.append(use,skip,message);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal()
  }catch{}
 }
 async function forget(p){
  const id=scope(p);if(!id)return;
  clearTimeout(pending.get(id));pending.delete(id);last.delete(id);
  try{const db=await database();await new Promise((resolve,reject)=>{
   const tx=db.transaction('versions','readwrite'),s=tx.objectStore('versions'),r=s.index('scope').openKeyCursor(IDBKeyRange.only(id));
   r.onsuccess=()=>{const c=r.result;if(c){s.delete(c.primaryKey);c.continue()}};
   tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)
  })}catch{}
 }
 function inspect(files){
  const out=[],entries=Object.entries(files||{}).filter(([,v])=>typeof v==='string');
  const add=(ok,message)=>out.push({ok,message});
  add(!!entries.length,entries.length+' arquivo(s) de texto disponível(is) para análise.');
  for(const [path,source] of entries){
   if(/\.html?$/i.test(path)&&typeof DOMParser!=='undefined'){
    const d=new DOMParser().parseFromString(source,'text/html');
    const ids=new Set();let duplicate=0;for(const n of d.querySelectorAll('[id]')){if(ids.has(n.id))duplicate++;ids.add(n.id)}
    add(!duplicate,path+' · '+(duplicate?duplicate+' ID(s) repetido(s).':'IDs sem repetição.'));
    const missing=[...d.querySelectorAll('img')].filter(n=>!n.hasAttribute('alt')).length;
    add(!missing,path+' · '+(missing?missing+' imagem(ns) sem texto alternativo.':'Imagens com texto alternativo.'));
    add(!!d.querySelector('title')?.textContent.trim(),path+' · '+(d.querySelector('title')?.textContent.trim()?'Título presente.':'Falta título da página.'));
   }
   if(/\.(?:m?js|cjs)$/i.test(path)){
    try{new Function(source);add(true,path+' · Sintaxe de script válida.')}
    catch(e){add(false,path+' · Sintaxe não validada. Módulos ou política do navegador podem limitar a análise.')}
   }
  }
  return out
 }
 window.NolvyaTools={configure,record,later,list,open,recover,forget,inspect,snapshot,enabled}
})();
