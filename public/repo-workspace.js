(()=>{
 'use strict';
 let cloneDialog,editorDialog,active=null,save=null,onClose=null,view=null,selected='',cache=new Map(),timer=null,dirty=false,saveChain=Promise.resolve(true),requestId=0,reviewData=null,live=null;
 let codeReady=null,runnerReady=null,fileLimit=300;
 function loadCode(){
  if(window.NolvyaRepoCode)return Promise.resolve();
  if(!codeReady)codeReady=new Promise((resolve,reject)=>{
   const s=document.createElement('script');s.src='/repo-code.js?v=light1';
   s.onload=()=>window.NolvyaRepoCode?resolve():reject(Error('Editor indisponível.'));
   s.onerror=()=>reject(Error('Não foi possível carregar o editor.'));document.head.append(s)
  }).catch(e=>{codeReady=null;throw e});
  return codeReady
 }
 function loadRunner(){
  if(window.NolvyaRepoRunner)return Promise.resolve();
  if(!runnerReady)runnerReady=new Promise((resolve,reject)=>{
   const s=document.createElement('script');s.src='/repo-runner.js?v=3';
   s.onload=()=>window.NolvyaRepoRunner?resolve():reject(Error('Executor indisponível.'));
   s.onerror=()=>reject(Error('Não foi possível carregar o executor.'));document.head.append(s)
  }).catch(e=>{runnerReady=null;throw e});
  return runnerReady
 }
 const api=(action,body)=>window.NolvyaGitHub.request(action,body);
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
 const query=(d,s)=>d.querySelector(s);
 function option(value,label){const n=el('option',label);n.value=value;return n}
 function tell(d,s,error=false){const n=query(d,'[data-notice]');n.textContent=s;n.classList.toggle('error',error)}
 function error(d,e){tell(d,e.message||'Falha na operação.',true)}
 const safePath=p=>typeof p==='string'&&p.length>0&&new TextEncoder().encode(p).length<=512&&!/[\x00-\x1f\x7f\\]/.test(p)&&!p.startsWith('/')&&p.split('/').every(s=>s&&s!=='.'&&s!=='..'&&s.toLowerCase()!=='.git');
 const protectedPath=p=>p.split('/').some(s=>/^(?:\.env(?:\..*)?|\.npmrc|\.pypirc|\.netrc|id_(?:rsa|ed25519|ecdsa|dsa)(?:\.pub)?)$/i.test(s)&&!/^\.env\.(?:example|sample|template)$/i.test(s))||/\.(?:pem|key|p12|pfx|keystore)$/i.test(p);
 function mount(){
  if(cloneDialog)return;
  cloneDialog=el('dialog',undefined,'nv-repo-dialog nv-clone');
  cloneDialog.setAttribute('aria-labelledby','nvCloneTitle');
  cloneDialog.innerHTML='<div class="stack"><div class="clone-header"><span class="clone-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="5" r="2.5"/><circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M6 7.5v9M18 8.5c0 5-12 3-12 8"/></svg></span><div class="clone-heading"><p class="eyebrow">GitHub · Novo projeto</p><h2 id="nvCloneTitle" tabindex="-1" autofocus>Clonar do GitHub</h2><p class="intro">Traga um repositório autorizado para o seu workspace.</p></div><button data-close aria-label="Fechar">×</button></div><p data-notice role="status" aria-live="polite"></p><button data-connect class="primary" hidden>Conectar GitHub</button><div data-fields class="stack" hidden><label>Buscar repositório ou colar URL<input data-search placeholder="owner/repositorio ou https://github.com/…"></label><label>Repositório autorizado<select data-repos></select></label><label>Branch<select data-branches></select></label><div class="clone-note"><small>Os arquivos de texto são carregados ao abrir. Binários e links permanecem preservados no GitHub. A cópia não inclui o histórico Git completo.</small><small>A cópia será salva no armazenamento do seu workspace. Confira as regras de privacidade antes de importar repositórios privados.</small></div><button data-clone class="primary">Clonar para o workspace</button></div></div>';
  document.body.append(cloneDialog);
  query(cloneDialog,'[data-close]').onclick=()=>cloneDialog.close();
  query(cloneDialog,'[data-connect]').onclick=()=>{cloneDialog.close();window.NolvyaGitHub.open()};
  query(cloneDialog,'[data-search]').oninput=()=>filterRepos();
  query(cloneDialog,'[data-repos]').onchange=()=>loadBranches().catch(e=>error(cloneDialog,e));
  query(cloneDialog,'[data-clone]').onclick=()=>cloneRepo().catch(e=>error(cloneDialog,e));
  editorDialog=el('dialog',undefined,'nv-repo-dialog nv-repo-editor');
  editorDialog.setAttribute('aria-labelledby','nvRepoTitle');
  editorDialog.innerHTML='<header class="stack"><div class="head"><div><small>Cópia de trabalho · GitHub</small><h2 id="nvRepoTitle" data-title></h2></div><button data-exit>Fechar</button></div><div class="row"><button data-run class="primary">▶ Executar projeto</button><button data-sync>Atualizar branch</button><button data-commit class="primary">Revisar commit</button><button data-save>Salvar workspace</button><a data-github target="_blank" rel="noopener noreferrer" >Abrir no GitHub ↗</a></div></header><div class="body"><aside><label>Buscar arquivo<input data-file-search type="search" placeholder="Nome ou caminho"></label><button data-new>Novo arquivo</button><div class="file-list" data-files></div></aside><div class="editor-pane"><div class="file-head row"><strong data-path>Nenhum arquivo</strong><button data-delete disabled>Excluir</button><button data-revert disabled>Reverter arquivo</button></div><div class="code-host" data-code><p class="placeholder">Selecione um arquivo para editar.</p></div></div></div><footer><p data-notice role="status"></p></footer><section class="review stack" data-review hidden><div class="head"><h3>Revisar alterações</h3><button data-cancel-review>Fechar revisão</button></div><div data-diffs class="stack"></div><label>Mensagem do commit<input data-message maxlength="200" value="Atualiza arquivos pelo Nolvya One"></label><button data-publish class="primary">Publicar commit</button></section>';
  document.body.append(editorDialog);
  const liveButton=el('button','Sincronização ao vivo');liveButton.type='button';liveButton.dataset.live='';
  query(editorDialog,'[data-run]').after(liveButton);
  liveButton.onclick=()=>live?.open().catch(e=>error(editorDialog,e));
  const tools=el('button','Ferramentas');liveButton.after(tools);
  tools.onclick=()=>window.NolvyaTools?.open(repoTools());
  query(editorDialog,'[data-exit]').onclick=()=>closeEditor();
  editorDialog.addEventListener('cancel',e=>{e.preventDefault();closeEditor()});
  query(editorDialog,'[data-file-search]').oninput=()=>{fileLimit=300;renderFiles()};
  query(editorDialog,'[data-new]').onclick=()=>newFile();
  query(editorDialog,'[data-delete]').onclick=()=>deleteFile();
  query(editorDialog,'[data-revert]').onclick=()=>revertFile();
  query(editorDialog,'[data-save]').onclick=()=>persist().catch(e=>error(editorDialog,e));
  query(editorDialog,'[data-run]').onclick=()=>openRunner().catch(e=>error(editorDialog,e));
  query(editorDialog,'[data-sync]').onclick=()=>syncBranch().catch(e=>error(editorDialog,e));
  query(editorDialog,'[data-commit]').onclick=()=>review().catch(e=>error(editorDialog,e));
  query(editorDialog,'[data-cancel-review]').onclick=()=>{reviewData=null;query(editorDialog,'[data-review]').hidden=true};
  query(editorDialog,'[data-publish]').onclick=()=>publish().catch(e=>error(editorDialog,e));
  editorDialog.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();persist().catch(x=>error(editorDialog,x))}});
 }
 let repos=[],branchRequest=0,cloneRequest=0;
 async function allPages(action,extra=''){
  const out=[];let more=true;
  for(let p=1;more&&p<=100;p++){const r=await api(action+'?page='+p+extra);out.push(...r.items);more=r.more}
  return out
 }
 async function openClone(){
  mount();if(!cloneDialog.open)cloneDialog.showModal();
  const id=++cloneRequest;repos=[];query(cloneDialog,'[data-fields]').hidden=true;query(cloneDialog,'[data-connect]').hidden=true;
  query(cloneDialog,'[data-search]').value='';tell(cloneDialog,'Consultando conexão GitHub…');
  try{
   const s=await api('status');if(id!==cloneRequest)return;
   if(!s.connected){tell(cloneDialog,s.configured?'Conecte sua conta GitHub para continuar.':'A integração GitHub precisa ser configurada.',!s.configured);query(cloneDialog,'[data-connect]').hidden=!s.configured;return}
   const installs=await allPages('installations');
   for(const i of installs){const list=await allPages('installed-repos','&installation='+encodeURIComponent(i.id));repos.push(...list)}
   if(id!==cloneRequest)return;
   repos=[...new Map(repos.map(r=>[r.name.toLowerCase(),r])).values()].sort((a,b)=>a.name.localeCompare(b.name));
   if(!repos.length){tell(cloneDialog,'Nenhum repositório autorizado. Instale ou configure a GitHub App nos repositórios desejados.',true);query(cloneDialog,'[data-connect]').hidden=false;query(cloneDialog,'[data-connect]').textContent='Gerenciar conexão GitHub';return}
   query(cloneDialog,'[data-fields]').hidden=false;tell(cloneDialog,repos.length+' repositório(s) autorizado(s).');filterRepos()
  }catch(e){error(cloneDialog,e)}
 }
 function filterRepos(){
  const sel=query(cloneDialog,'[data-repos]'),old=sel.value;
  let term=query(cloneDialog,'[data-search]').value.trim().toLowerCase().replace(/^https:\/\/github\.com\//,'').replace(/\.git\/?$/,'').replace(/\/$/,'');
  sel.replaceChildren();repos.filter(r=>r.name.toLowerCase().includes(term)).forEach(r=>sel.append(option(r.name,r.name+(r.private?' · privado':'')+(r.canPush?'':' · leitura'))));
  if([...sel.options].some(o=>o.value===old))sel.value=old;
  loadBranches().catch(e=>error(cloneDialog,e))
 }
 async function loadBranches(){
  const repo=query(cloneDialog,'[data-repos]').value,sel=query(cloneDialog,'[data-branches]'),id=++branchRequest;
  sel.replaceChildren();query(cloneDialog,'[data-clone]').disabled=true;if(!repo)return;
  tell(cloneDialog,'Carregando branches…');
  const names=await allPages('branches','&repo='+encodeURIComponent(repo));
  if(id!==branchRequest)return;
  names.forEach(n=>sel.append(option(n,n)));const preferred=repos.find(r=>r.name===repo)?.branch;if(names.includes(preferred))sel.value=preferred;
  query(cloneDialog,'[data-clone]').disabled=!names.length;tell(cloneDialog,names.length?'Selecione a branch para clonar.':'Repositório sem branches disponíveis.',!names.length)
 }
 async function cloneRepo(){
  const repo=query(cloneDialog,'[data-repos]').value,branch=query(cloneDialog,'[data-branches]').value,b=query(cloneDialog,'[data-clone]');
  if(!repo||!branch)return;b.disabled=true;tell(cloneDialog,'Preparando a cópia de trabalho…');
  try{
   const data=await api('clone?repo='+encodeURIComponent(repo)+'&branch='+encodeURIComponent(branch));
   data.edits=[];
   const ok=await window.NolvyaBridge.importRepository(data);
   if(!ok)throw Error('Não foi possível salvar a cópia no workspace.');
   cloneDialog.close()
  }finally{b.disabled=false}
 }
 const treeMap=()=>new Map(active.tree.map(x=>[x.path,x]));
 const editMap=()=>new Map(active.edits.map(x=>[x.path,x.content]));
 function setEdit(path,content){
  const m=editMap();m.set(path,content);active.edits=[...m].map(([path,content])=>({path,content}));reviewData=null;query(editorDialog,'[data-review]').hidden=true;
  dirty=true;live?.changed();clearTimeout(timer);timer=setTimeout(()=>persist().catch(e=>error(editorDialog,e)),500);
 }
 function persist(){
  clearTimeout(timer);timer=null;if(!active||!dirty)return saveChain;
  const fn=save,owner=active;dirty=false;tell(editorDialog,'Salvando workspace…');
  saveChain=saveChain.catch(()=>false).then(()=>fn()).then(ok=>{
   if(active===owner){if(ok===false){dirty=true;tell(editorDialog,'Falha ao salvar. Mantenha esta janela aberta e tente novamente.',true)}else if(!dirty)tell(editorDialog,'Workspace salvo.')}
   return ok
  }).catch(e=>{if(active===owner){dirty=true;error(editorDialog,e)}return false});
  return saveChain
 }
 function renderFiles(){
  if(!active)return;
  const box=query(editorDialog,'[data-files]'),q=query(editorDialog,'[data-file-search]').value.toLowerCase(),tree=treeMap(),edits=editMap();
  box.replaceChildren();
  const paths=[...new Set([...tree.keys(),...edits.keys()])].filter(p=>p.toLowerCase().includes(q)).sort((a,b)=>a.localeCompare(b));
  const visible=paths.slice(0,fileLimit);if(selected&&paths.includes(selected)&&!visible.includes(selected))visible.push(selected);
  for(const p of visible){
   const changed=edits.has(p),deleted=changed&&edits.get(p)===null;
   const b=el('button',(deleted?'− ':changed?'+ ':'')+p);b.type='button';b.setAttribute('aria-current',String(p===selected));
   b.onclick=()=>selectFile(p).catch(e=>error(editorDialog,e));box.append(b)
  }
  if(paths.length>fileLimit){const more=el('button','Mostrar mais · '+(paths.length-fileLimit));more.onclick=()=>{fileLimit+=300;renderFiles()};box.append(more)}
  if(!box.children.length)box.append(el('small','Nenhum arquivo encontrado.'));
 }
 function clearView(){if(view){view.destroy();view=null}query(editorDialog,'[data-code]').replaceChildren()}
 function placeholder(text){clearView();query(editorDialog,'[data-code]').append(el('p',text,'placeholder'))}
 function actions(){
  const exists=!!selected,tree=treeMap(),edits=editMap(),entry=tree.get(selected),editable=exists&&!protectedPath(selected)&&(!entry||entry.type==='blob'&&['100644','100755'].includes(entry.mode)&&entry.size<=1048576);
  query(editorDialog,'[data-delete]').disabled=!editable||edits.get(selected)===null||!!entry&&!cache.has(selected)&&!edits.has(selected);
  query(editorDialog,'[data-revert]').disabled=!edits.has(selected);
  query(editorDialog,'[data-path]').textContent=selected||'Nenhum arquivo';
  query(editorDialog,'[data-commit]').disabled=!active.canPush||!active.edits.length;
 }
 async function selectFile(p){
  const owner=active,base=active.baseSha,id=++requestId;selected=p;renderFiles();actions();placeholder('Carregando arquivo…');
  const entry=treeMap().get(p),edits=editMap();
  if(protectedPath(p)||entry&&(entry.type!=='blob'||!['100644','100755'].includes(entry.mode)||entry.size>1048576)){
   placeholder('Arquivo protegido, binário, link ou grande demais para edição. Ele será preservado no GitHub.');return
  }
  let content;
  if(edits.has(p)){content=edits.get(p);if(content===null){placeholder('Arquivo marcado para exclusão. Use Reverter arquivo para restaurar.');return}}
  else if(cache.has(p))content=cache.get(p);
  else if(entry){
   const r=await api('repo-file?repo='+encodeURIComponent(active.repo)+'&commit='+encodeURIComponent(active.baseSha)+'&path='+encodeURIComponent(p));
   content=r.content;if(active===owner&&owner.baseSha===base)cache.set(p,content)
  }else content='';
  await loadCode();
  if(active!==owner||id!==requestId)return;
  actions();
  clearView();view=window.NolvyaRepoCode.create(query(editorDialog,'[data-code]'),p,content,value=>{
   if(active!==owner||selected!==p)return;
   const wasChanged=editMap().has(p);
   if(cache.has(p)&&value===cache.get(p)){active.edits=active.edits.filter(x=>x.path!==p);reviewData=null;query(editorDialog,'[data-review]').hidden=true;dirty=true;live?.changed();clearTimeout(timer);timer=setTimeout(()=>persist(),500)}
   else setEdit(p,value);
   if(wasChanged!==editMap().has(p))renderFiles();actions()
  },()=>persist());
 }
 function repoTools(){
  const owner=active,project=window.NolvyaBridge.get(),base=owner.baseSha;
  return {
   getProject:()=>active===owner?project:null,
   stageBackend:async files=>{
    if(active!==owner||owner.baseSha!==base)throw Error('A cópia mudou.');
    const prefix='nolvya-backend/',tree=treeMap(),edits=editMap();
    const list=Object.entries(files).map(([name,content])=>({path:prefix+name,content}));
    if(list.some(f=>!safePath(f.path)||protectedPath(f.path)||tree.has(f.path)||edits.has(f.path)))throw Error('Já existem arquivos nessa pasta. Preserve-os e escolha outro local no editor.');
    list.forEach(f=>setEdit(f.path,f.content));renderFiles();actions();
    if(await persist()===false)throw Error('Não foi possível salvar o workspace.')
   },
   files:async()=>{
    const result=Object.fromEntries([...cache,...editMap()].filter(([,v])=>typeof v==='string'));
    return result
   },
   restore:async data=>{
    if(active!==owner||owner.baseSha!==base||!data.repo||data.repo.baseSha!==base||data.repo.repo!==owner.repo||data.repo.branch!==owner.branch)throw Error('A versão pertence a outra revisão.');
    if(!Array.isArray(data.repo.edits)||data.repo.edits.some(e=>!safePath(e.path)||protectedPath(e.path)||!(typeof e.content==='string'||e.content===null)))throw Error('Versão inválida.');
    owner.edits=data.repo.edits.map(e=>({...e}));dirty=true;live?.changed();renderFiles();actions();
    if(selected)await selectFile(selected);
   },
   save:()=>persist()
  }
 }
 async function openRunner(){
  const owner=active,base=owner.baseSha;await loadRunner();
  if(active!==owner||owner.baseSha!==base||!editorDialog.open)return;
  const paths=[...new Set([...treeMap().keys(),...editMap().keys()])].filter(p=>editMap().get(p)!==null);
  async function load(p){
   if(active!==owner||owner.baseSha!==base||!safePath(p)||protectedPath(p))throw Error('Arquivo indisponível.');
   const edits=editMap();if(edits.has(p)){const v=edits.get(p);if(v===null)throw Error('Arquivo excluído.');return v}
   if(cache.has(p))return cache.get(p);
   const r=await api('repo-file?repo='+encodeURIComponent(owner.repo)+'&commit='+encodeURIComponent(base)+'&path='+encodeURIComponent(p));
   if(active!==owner||owner.baseSha!==base)throw Error('A cópia foi atualizada. Abra a prévia novamente.');
   cache.set(p,r.content);return r.content
  }
  window.NolvyaRepoRunner.open({repo:owner.repo,branch:owner.branch,baseSha:base,paths,canPush:owner.canPush,hasEdits:!!owner.edits.length,codespaces:body=>api('codespaces',{repo:owner.repo,branch:owner.branch,...body}),load,stage(files){
   if(active!==owner||owner.baseSha!==base)throw Error('A cópia foi atualizada.');
   const tree=treeMap(),edits=editMap();
   if(files.some(f=>!safePath(f.path)||protectedPath(f.path)||tree.has(f.path)||edits.has(f.path)))throw Error('A configuração existente foi preservada.');
   files.forEach(f=>setEdit(f.path,f.content));renderFiles();actions();persist().catch(e=>error(editorDialog,e))
  }})
 }
 function newFile(){
  const p=prompt('Caminho do novo arquivo, por exemplo src/index.js');if(p===null)return;
  if(!safePath(p)||protectedPath(p)){tell(editorDialog,'Caminho inválido ou protegido.',true);return}
  if(treeMap().has(p)||editMap().has(p)){tell(editorDialog,'Esse arquivo já existe.',true);return}
  setEdit(p,'');selectFile(p).catch(e=>error(editorDialog,e))
 }
 function deleteFile(){
  if(!selected||!confirm('Marcar '+selected+' para exclusão no próximo commit?'))return;
  const p=selected;if(!treeMap().has(p)){active.edits=active.edits.filter(x=>x.path!==p);dirty=true;persist()}else setEdit(p,null);
  selectFile(p).catch(e=>error(editorDialog,e))
 }
 function revertFile(){
  const p=selected;if(!editMap().has(p)||!confirm('Descartar as alterações de '+p+'?'))return;
  active.edits=active.edits.filter(x=>x.path!==p);dirty=true;live?.changed();persist();
  if(treeMap().has(p))selectFile(p).catch(e=>error(editorDialog,e));
  else{selected='';++requestId;clearView();placeholder('Selecione um arquivo.');renderFiles();actions()}
 }
 async function resolveBranchConflicts(owner,next,conflicts){
  const initial=JSON.stringify(owner.edits),fresh=new Map(next.tree.map(x=>[x.path,x]));
  const d=el('dialog',undefined,'nv-repo-dialog nv-tools-dialog'),box=el('div',undefined,'stack');
  d.setAttribute('aria-label','Revisar conflitos da branch');d.append(box);document.body.append(d);
  box.append(el('h2','Revisar conflitos da branch'),el('p','Escolha a versão de cada arquivo antes de atualizar a cópia.'));
  const decisions=new Map();
  try{
   for(const edit of conflicts){
    const entry=fresh.get(edit.path);let remote=null;
    if(entry){
     const r=await api('repo-file?repo='+encodeURIComponent(owner.repo)+'&commit='+encodeURIComponent(next.baseSha)+'&path='+encodeURIComponent(edit.path));remote=r.content
    }
    const card=el('details'),summary=el('summary',edit.path);card.append(summary);
    const diff=el('div',undefined,'diff');
    for(const [label,value] of [['Nolvya',edit.content],['GitHub',remote]]){
     const col=el('div');col.append(el('small',label),el('pre',value===null?'(excluído)':value));diff.append(col)
    }
    const choice=el('select');choice.setAttribute('aria-label','Versão de '+edit.path);
    choice.append(option('','Escolha uma versão'),option('local','Manter Nolvya'),option('remote','Usar GitHub'));
    choice.onchange=()=>decisions.set(edit.path,choice.value);
    card.append(diff,choice);box.append(card)
   }
   const actions=el('div',undefined,'row'),cancel=el('button','Cancelar'),apply=el('button','Atualizar com escolhas','primary'),msg=el('p');
   actions.append(cancel,apply);box.append(msg,actions);
   return await new Promise(resolve=>{
    let finished=false;const finish=v=>{if(finished)return;finished=true;d.close();d.remove();resolve(v)};
    cancel.onclick=()=>finish(false);d.addEventListener('cancel',e=>{e.preventDefault();finish(false)});
    apply.onclick=()=>{
     if(conflicts.some(c=>!['local','remote'].includes(decisions.get(c.path)))){msg.textContent='Escolha uma versão para cada arquivo.';return}
     if(active!==owner||JSON.stringify(owner.edits)!==initial){msg.textContent='A cópia mudou. Cancele e revise novamente.';return}
     owner.edits=owner.edits.filter(e=>decisions.get(e.path)!=='remote'&&!(decisions.get(e.path)==='local'&&e.content===null&&!fresh.has(e.path)));
     finish(true)
    };d.showModal()
   })
  }catch(e){d.remove();throw e}
 }
 async function syncBranch(){
  const owner=active;await live?.resetBase();await persist();
  const next=await api('clone?repo='+encodeURIComponent(owner.repo)+'&branch='+encodeURIComponent(owner.branch));
  if(active!==owner)return;
  const old=treeMap(),fresh=new Map(next.tree.map(x=>[x.path,x]));
  const conflicts=owner.edits.filter(e=>(old.get(e.path)?.sha||null)!==(fresh.get(e.path)?.sha||null));
  if(conflicts.length&&!await resolveBranchConflicts(owner,next,conflicts))return;
  if(active!==owner)return;
  Object.assign(owner,{baseSha:next.baseSha,tree:next.tree,canPush:next.canPush});cache.clear();dirty=true;
  await bindLive(owner);
  await persist();renderFiles();actions();if(selected)await selectFile(selected);
  tell(editorDialog,'Branch atualizada. Alterações locais preservadas.')
 }
 function payload(){return {repo:active.repo,branch:active.branch,baseSha:active.baseSha,edits:active.edits.map(x=>({...x}))}}
 async function review(){
  const data=payload();if(!data.edits.length)return;
  const r=await api('repo-review',data);
  if(JSON.stringify(data)!==JSON.stringify(payload()))throw Error('O projeto mudou. Revise novamente.');
  if(!r.changes.length){tell(editorDialog,'Nenhuma diferença para publicar.');return}
  reviewData=JSON.stringify(data);
  const box=query(editorDialog,'[data-diffs]');box.replaceChildren();
  for(const c of r.changes){
   const d=el('details'),sum=el('summary',({added:'Novo',modified:'Alterado',deleted:'Excluído'}[c.kind]||'Alterado')+' · '+c.path),diff=el('div',undefined,'diff');
   for(const [label,value] of [['Antes',c.before],['Depois',c.content]]){
    const col=el('div');col.append(el('small',label),el('pre',value===null?'(excluído)':value||'(vazio)'));diff.append(col)
   }
   d.append(sum,diff);box.append(d)
  }
  query(editorDialog,'[data-review]').hidden=false
 }
 async function publish(){
  const data=payload(),message=query(editorDialog,'[data-message]').value.trim();
  if(!reviewData||reviewData!==JSON.stringify(data))throw Error('As alterações mudaram. Revise novamente.');
  if(!message)throw Error('Informe uma mensagem de commit.');
  if(!confirm('Publicar commit em '+active.repo+' / '+active.branch+'?'))return;
  await live?.resetBase();
  const b=query(editorDialog,'[data-publish]');b.disabled=true;editorDialog.inert=true;
  try{
   const r=await api('repo-publish',{...data,message});
   active.baseSha=r.sha;active.tree=r.tree;active.edits=[];cache.clear();reviewData=null;
   await bindLive(active);
   query(editorDialog,'[data-review]').hidden=true;dirty=true;const saved=await persist();renderFiles();actions();
   if(selected)await selectFile(selected);
   const notice=query(editorDialog,'[data-notice]');notice.replaceChildren(el('span',saved===false?'Commit publicado. Falha ao salvar o workspace local. ':'Commit publicado. '));
   const a=el('a','Abrir commit '+r.sha.slice(0,7));a.href=r.url;a.target='_blank';a.rel='noopener noreferrer';notice.append(a)
  }finally{b.disabled=false;editorDialog.inert=false}
 }
 async function closeEditor(){
  const ok=await persist();if(ok===false||dirty){if(!confirm('Há alterações não salvas. Fechar mesmo assim?'))return}
  await live?.dispose();live=null;
  clearTimeout(timer);++requestId;clearView();editorDialog.close();active=null;save=null;cache.clear();selected='';reviewData=null;onClose?.();onClose=null
 }
 async function bindLive(owner){
  await live?.dispose();live=null;
  if(active!==owner)return;
  const base=owner.baseSha;
  live=window.NolvyaLiveSync?.attach({repo:owner.repo,branch:owner.branch,baseSha:base,api,
   codespaces:body=>api('codespaces',{repo:owner.repo,branch:owner.branch,...body}),
   edits:()=>owner.edits.map(e=>({...e})),tree:()=>owner.tree,
   notice:message=>{if(active===owner)tell(editorDialog,message)},
   async current(path){
    const edits=editMap();return edits.has(path)?edits.get(path):this.original(path)
   },
   async applyIncoming(path,content){
    if(active!==owner||owner.baseSha!==base||!treeMap().has(path)||protectedPath(path))throw Error('Arquivo indisponível.');
    setEdit(path,content);renderFiles();actions();
    if(selected===path)await selectFile(path);
    if(await persist()===false)throw Error('Não foi possível salvar a versão recebida.')
   },
   async original(path){
    if(active!==owner||owner.baseSha!==base||!safePath(path)||protectedPath(path))throw Error('Arquivo indisponível.');
    if(cache.has(path))return cache.get(path);
    const r=await api('repo-file?repo='+encodeURIComponent(owner.repo)+'&commit='+encodeURIComponent(base)+'&path='+encodeURIComponent(path));
    if(active!==owner||owner.baseSha!==base)throw Error('A cópia foi atualizada.');
    cache.set(path,r.content);return r.content
   }});
  query(editorDialog,'[data-live]').disabled=!live;
 }
 function open(project,saveFn,closeFn){
  mount();active=project.repoWorkspace;save=saveFn;onClose=closeFn;selected='';fileLimit=300;cache=new Map();dirty=false;reviewData=null;saveChain=Promise.resolve(true);
  query(editorDialog,'[data-title]').textContent=active.repo+' / '+active.branch;
  query(editorDialog,'[data-github]').href='https://github.com/'+active.repo;
  query(editorDialog,'[data-file-search]').value='';query(editorDialog,'[data-review]').hidden=true;
  bindLive(active).catch(e=>error(editorDialog,e));
  placeholder('Selecione um arquivo para editar.');renderFiles();actions();tell(editorDialog,active.canPush?'Cópia de trabalho pronta.':'Acesso somente leitura no GitHub. Você pode editar a cópia local.');
  editorDialog.showModal();
  window.NolvyaTools?.recover(repoTools());
  const first=active.tree.find(e=>e.path==='README.md')||active.tree.find(e=>e.type==='blob'&&!protectedPath(e.path)&&['100644','100755'].includes(e.mode)&&e.size<=1048576);
  if(first)selectFile(first.path).catch(e=>error(editorDialog,e))
 }
 window.NolvyaRepo={openClone,open};
})();

