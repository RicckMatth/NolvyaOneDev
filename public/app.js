
(()=>{
'use strict';
let presets=[],storageKey='',activeUser=null,storageMode='local';
const filesApi=window.NolvyaFiles;
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];let projects=[], filter='all', wizard={step:1,kind:'site',origin:'blank',preset:null,tech:'HTML, CSS e JavaScript'}, currentProject=null,currentTab='visual',currentFile='index.html',toastTimer,editorUndoGroup='';
let dataStore=null,lastSubmitted=[],saveQueue=Promise.resolve(),cloudReady=false,bootBlocked=true,pendingConflicts=new Set(),dialogPending=false;
const clone=v=>JSON.parse(JSON.stringify(v)),safe=window.NolvyaDataSafety;
function retryDialog(message,action,{required=false}={}){
 showConfirm('Tentar novamente',message,'Tentar novamente',action);
 $('#confirmCancel').hidden=required;dialogPending=true
}
function cloudMessage(e){
 if(['42703','PGRST204','PGRST202'].includes(e?.code))return 'A migração de versões da nuvem ainda não está disponível. Seus projetos locais foram mantidos. Consulte a migração SQL antes de tentar novamente.';
 return 'Não foi possível conectar à nuvem ou carregar os modelos. Sua sessão e seus projetos locais foram mantidos.'
}
function downloadText(name,raw){
 const url=URL.createObjectURL(new Blob([raw],{type:'application/json;charset=utf-8'})),a=document.createElement('a');
 a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),5000)
}
function recoveryNotice(){
 if(!dataStore?.recoveries.length)return;
 if($('#osStorage'))$('#osStorage').open=true;$('#osRecoveryFlag').hidden=false;
 const entries=[...dataStore.recoveries];
 entries.forEach((r,i)=>{
  const button=document.createElement('button');button.type='button';button.className='btn btn-quiet btn-sm';button.textContent='Baixar recuperação '+(i+1);
  button.onclick=()=>downloadText('nolvya-recuperacao-'+(i+1)+'.json',r.raw);
  $('#userDataNote').append(document.createElement('br'),button)
 });
 toast('Dados locais inválidos foram preservados. Baixe a recuperação em Ajustes, nos detalhes de armazenamento.')
}
function cloudRecoveryNotice(state){
 const section=$('#cloudRecoverySection'),list=$('#cloudRecoveryList');if(!section||!list)return;
 const archives=state.cloudRecoveries||[];section.hidden=!archives.length;$('#osRecoveryFlag').hidden=!(archives.length||dataStore?.recoveries.length);list.textContent='';
 for(const archive of archives){
  const row=document.createElement('article');row.className='cloud-recovery-row';
  const label=document.createElement('div'),name=document.createElement('strong'),date=document.createElement('small');name.textContent=archive.data.name||'Projeto';date.textContent='Excluído na nuvem · '+new Date(archive.deletedAt).toLocaleString('pt-BR');label.append(name,date);
  const actions=document.createElement('div'),download=document.createElement('button'),restore=document.createElement('button');
  download.type=restore.type='button';download.className=restore.className='btn btn-quiet btn-sm';download.textContent='Baixar cópia';restore.textContent='Restaurar como novo projeto';
  download.onclick=()=>downloadText('nolvya-recuperacao-'+archive.data.id+'.json',JSON.stringify([archive.data],null,2));
  restore.onclick=()=>showConfirm('Restaurar cópia recuperável?','O projeto arquivado será preservado. Uma nova cópia com outro identificador será criada; se a nuvem estiver habilitada, essa nova cópia poderá ser sincronizada.','Restaurar',async()=>{
   try{
    await saveQueue;const view=clone(projects);
    const result=await dataStore.transact(s=>safe.restoreCloudRecovery(s,archive.id));
    acceptState(result.state,view);renderProjects();await saveProjects();toast('Cópia recuperável restaurada como novo projeto.')
   }catch(e){toast(e.message||'Não foi possível restaurar. Baixe a cópia recuperável.')}
  });
  actions.append(download,restore);row.append(label,actions);list.append(row)
 }
}
const cloudDb=(path,options={})=>NolvyaAuth.db(path,{...options,userId:activeUser.id});
const cloudApi={
 async rows(){
  const rows=[],ids=new Set();let offset=0;
  while(true){
   const page=await cloudDb('nolvya_projects?select=project_id,project_data,version&order=project_id.asc&limit=500&offset='+offset);
   if(!Array.isArray(page))throw Error('Resposta inválida da nuvem.');
   if(!page.length)return rows;
   for(const r of page){if(ids.has(r.project_id))throw Error('Paginação da nuvem inválida.');ids.add(r.project_id);rows.push(r)}
   offset+=page.length
  }
 },
 async read(id){
  const rows=await cloudDb('nolvya_projects?select=project_id,project_data,version&project_id=eq.'+encodeURIComponent(id));
  if(!Array.isArray(rows))throw Error('Resposta inválida da nuvem.');return rows[0]||null
 },
 write(id,project,version,del){return cloudDb('rpc/nolvya_write_project',{method:'POST',body:{p_project_id:id,p_project_data:project,p_expected_version:version,p_delete:del}})}
};
function acceptState(state,view){
 cloudRecoveryNotice(state);
 if(safe.equal(projects,view)){
  const existing=new Map(projects.map(p=>[p.id,p]));
  projects=state.projects.map(p=>{const old=existing.get(p.id);return old&&safe.equal(old,p)?old:clone(p)});
  lastSubmitted=clone(projects);
  if(currentProject){
   const replacement=projects.find(p=>p.id===currentProject.id);
   // A clean open editor may have become stale or been removed by reconciliation.
   // Never leave a stale buffer capable of writing over the adopted remote version.
   if(!replacement){currentProject=null;if($('#editorView').classList.contains('active'))setView('home')}
   else if(replacement!==currentProject&&!safe.equal(replacement,currentProject)&&$('#editorView').classList.contains('active')){currentProject=null;setView('home');toast('O projeto foi atualizado na nuvem. Abra-o novamente para continuar.')}
   else currentProject=replacement
  }
 }
}
async function connectCloud(){
 // Only replace the in-memory workspace when it still equals the last durable
 // snapshot from before the asynchronous request. A later unsaved edit is not
 // represented by the state read under the storage lock.
 const view=clone(lastSubmitted);
 const ent=await cloudDb('nolvya_entitlements?select=cloud_storage_enabled&user_id=eq.'+encodeURIComponent(activeUser.id));
 if(!ent?.some(x=>x.cloud_storage_enabled===true)){cloudReady=false;storageMode='local';return}
 const rows=await cloudApi.rows();
 const result=await dataStore.transact(s=>safe.reconcileCloud(s,rows));
 acceptState(result.state,view);
 storageMode='cloud';cloudReady=true;
 pendingConflicts.clear();for(const id of result.result.conflicts)pendingConflicts.add(id);
 if(result.result.recovered?.length)toast('Projetos excluídos na nuvem foram arquivados para recuperação.');
 if(result.result.copies.length)toast('Versões diferentes foram preservadas como cópias.')
}
async function syncCloud(){
 if(!cloudReady)return true;
 const view=clone(lastSubmitted);
 try{
  $('#saveLabel').textContent='Sincronizando…';
  const result=await dataStore.transact((s,write)=>safe.syncCloud(s,cloudApi,write));
  acceptState(result.state,view);
  result.result.forEach(id=>pendingConflicts.add(id));
  $('#saveLabel').textContent=pendingConflicts.size?'Conflito pendente':'Salvo na nuvem';
  showNextConflict();return pendingConflicts.size===0
 }catch(e){
  cloudReady=false;$('#saveLabel').textContent='Salvo localmente · nuvem pendente';
  toast('Nuvem indisponível. Use Workspace pessoal para tentar novamente.');return false
 }
}
function showNextConflict(){
 if(!cloudReady||!pendingConflicts.size||dialogPending||$('#confirmOverlay').classList.contains('open'))return;
 const id=pendingConflicts.values().next().value;
 const name=projects.find(p=>p.id===id)?.name;
 showConfirm('Conflito de projeto',name?'“'+name+'” mudou em outro dispositivo. A edição local será preservada como cópia e a versão atual da nuvem será mantida. Se foi excluído na nuvem, a cópia será restaurada.':'A exclusão conflita com uma alteração em outro dispositivo. A versão atual da nuvem será mantida.','Manter versões',async()=>{
  try{
   const view=clone(projects);
   const r=await dataStore.transact(async s=>{const row=await cloudApi.read(id);await safe.resolveKeepBoth(s,id,row)});
   if($('#editorView').classList.contains('active')){currentProject=null;setView('home')}acceptState(r.state,view);pendingConflicts.delete(id);dialogPending=false;renderProjects();await saveProjects();showNextConflict()
  }catch(e){dialogPending=false;toast(e.message||'Não foi possível resolver o conflito. Tente novamente.')}
 });
 dialogPending=true;$('#confirmCancel').textContent='Depois'
}
async function retryWorkspace(){
 try{
  if(!activeUser)return;
  if(!await saveProjects({skipCloud:true}))return;
  await connectCloud();updateStorageUi();renderProjects();
  if(cloudReady)await syncCloud();
  recoveryNotice();
  if(!presets.length){await loadCatalog();renderLibrary();renderPresetOptions();renderEmptyPresets()}
  showNextConflict()
 }catch(e){retryDialog(cloudMessage(e),retryWorkspace)}
}
async function loadCatalog(){
 const r=await fetch('/presets.json',{cache:'no-cache'});if(!r.ok)throw Error('Modelos indisponíveis.');
 const list=await r.json();if(!Array.isArray(list))throw Error('Catálogo inválido.');presets=list
}
async function start(){
 document.body.classList.add('os-booting');document.body.inert=true;
 let account;
 try{account=await NolvyaAuth.session()}catch(e){
  document.body.inert=false;document.body.classList.remove('os-booting');
  if(NolvyaAuth.isAuthError(e)){if(NolvyaAuth.invalidate(e)){location.replace('/login.html');return}return start()}
  retryDialog('Não foi possível verificar sua sessão. Ela foi mantida. Confira a conexão e tente novamente.',start,{required:true});return
 }
 activeUser=account.user;storageKey='nolvya.projects.'+activeUser.id;
 let state;
 try{dataStore=safe.createStore({storage:localStorage,key:storageKey,locks:navigator.locks});state=await dataStore.open()}catch(e){
  document.body.inert=false;document.body.classList.remove('os-booting');retryDialog('Não foi possível ler os projetos locais. Seus dados não foram apagados.',start,{required:true});return
 }
 projects=state.projects;lastSubmitted=clone(projects);cloudRecoveryNotice(state);
 let cloudError=null,catalogError=false;
 try{if(state.storageError)throw Error(state.storageError);await connectCloud()}catch(e){cloudError=e;cloudReady=false}
 try{await loadCatalog()}catch{catalogError=true;presets=[]}
 const name=activeUser.user_metadata?.full_name||activeUser.email?.split('@')[0]||'Minha conta';
 $('#accountName').textContent=name;$('#accountMeta').textContent=activeUser.email||'Conta Nolvya';
 $('#userInitial').textContent=(name.trim()[0]||'N').toUpperCase();
 updateStorageUi();init();bootBlocked=false;document.body.inert=false;document.body.classList.remove('os-booting');recoveryNotice();
 if(state.storageError)toast('Gravação local indisponível. Exporte seus dados antes de editar.');
 if(cloudError||catalogError){retryDialog(cloudError?cloudMessage(cloudError):'Não foi possível carregar os modelos. Sua sessão e seus projetos locais foram mantidos.',retryWorkspace)}
 else if(cloudReady)await syncCloud();
 if(dataStore.recoveries.length&&!$('#confirmOverlay').classList.contains('open')){
  const first=dataStore.recoveries[0];
  showConfirm('Recuperação de dados locais','Encontramos dados locais inválidos e preservamos uma cópia. Você também pode baixá-la no Guia do workspace.','Baixar cópia',()=>downloadText('nolvya-recuperacao.json',first.raw))
 }
}
let editorWrites=0,editorDirty=false;
function editorSaveState(){return {text:editorWrites?'Salvando…':editorDirty?'Alterações pendentes':$('#saveLabel').textContent}}
function paintEditorSave(){const state=editorSaveState().text;$('#osEditorSaveStatus').textContent=state;$('#osEditorMobileStatus').textContent=state;$('#editorView').dataset.saveState=/não salvo|pendente|conflito/i.test(state)?'warning':/salvando|sincronizando/i.test(state)?'busy':'normal'}
function saveProjects({skipCloud=false,report=false}={}){
 if(!dataStore)return Promise.resolve(false);
 const snapshot=clone(projects);editorWrites++;editorDirty=false;paintEditorSave();
 saveQueue=saveQueue.catch(()=>false).then(async()=>{
  try{
   const r=await dataStore.save(snapshot,lastSubmitted);
   lastSubmitted=clone(snapshot);acceptState(r.state,snapshot);
   if(r.copies.length){
    toast('Alterações de outra aba foram preservadas em cópia.');
    if(currentProject&&$('#editorView').classList.contains('active'))openProject(r.copies[0])
   }
   $('#saveLabel').textContent='Salvo neste dispositivo';
   let cloud='local';
   if(!skipCloud&&storageMode==='cloud'){
    const synced=cloudReady&&await syncCloud();
    cloud=synced?'synced':cloudReady&&pendingConflicts.size?'conflict':'pending';
    if(cloud==='pending')$('#saveLabel').textContent='Salvo localmente · nuvem pendente';
   }
   // Existing callers still receive a boolean; explicit Save gets the outcome
   // of its own queued write rather than guessing from another save's label.
   return report?{cloud}:true
  }catch(e){
   $('#saveLabel').textContent='Não salvo';clearTimeout(toastTimer);$('#toast').classList.remove('show');$('#toast').textContent='';
   showConfirm('Não foi possível salvar','Os dados continuam na memória. Baixe uma cópia antes de fechar esta aba.','Baixar cópia',()=>downloadText('nolvya-projetos-recuperacao.json',JSON.stringify(snapshot,null,2)));
   return false
  }
 }).finally(()=>{editorWrites=Math.max(0,editorWrites-1);paintEditorSave()});
 return saveQueue
}

function updateStorageUi(){const cloud=storageMode==='cloud';$('#storageLabel').textContent=cloud?'Armazenamento em nuvem':'Armazenamento neste dispositivo';$('#storageState').textContent=cloud?'Sincronizado':'Ativo';$('#storageInfo').textContent=cloud?'Seus projetos sincronizam com sua conta.':'Seus projetos gratuitos ficam neste navegador.';$('#saveLabel').textContent=cloud?'Sincronizado na nuvem':'Salvo neste dispositivo';$('#editorStorageStatus').textContent=cloud?'sincronizado na nuvem':'salvo neste dispositivo';$('#welcomeStorage').textContent=cloud?'Nuvem habilitada':'Neste dispositivo';$('#userDataNote').innerHTML=cloud?'<b>Como seus dados funcionam:</b> este workspace tem armazenamento em nuvem habilitado. Seus projetos são privados e isolados por conta.':'<b>Como seus dados funcionam:</b> sua conta protege o acesso ao workspace. Na modalidade gratuita, os projetos ficam neste navegador e neste dispositivo.'}
const keys=['index.html','styles.css','app.js']
function seed(p){
 const [color,bg,action,items]=({
 store:['#904826','#faf1e7','Ver coleção',['Café especial','Doce de leite','Queijo colonial']],
 course:['#543dc5','#f1eeff','Ver aulas',['Fundamentos','Primeiro site','Publicação']],
 software:['#087963','#e5f6ee','Ver recursos',['Editor','Projetos','Relatórios']]
 })[p.presetId]||['#315cf5','#ffffff','Saiba mais',[]]
 p.code='<main>\n  <small>'+esc(p.name)+'</small>\n  <h1>'+esc(p.title)+'</h1>\n  <p>' +esc(presets.find(x=>x.id===p.presetId)?.desc||'Escreva aqui a sua apresentação.')+'</p>\n  <button>'+action+'</button>\n  <section hidden>'+items.map(i=>'<article>'+i+'</article>').join('')+(items.length?'':'Adicione seu conteúdo aqui.')+'</section>\n</main>'
 p.css=`:root {
  --accent: ${color};
}

body {
  margin: 0;
  font: 16px system-ui;
  background: ${bg};
  color: #172235;
}

main {
  padding: 8vw;
}

small {
  color: var(--accent);
  font-weight: bold;
  text-transform: uppercase;
}

h1 {
  font-size: clamp(30px, 6vw, 72px);
  line-height: 1.04;
  letter-spacing: -0.05em;
  max-width: 18ch;
  margin: 20px 0;
}

button {
  background: var(--accent);
  color: white;
  border: none;
  padding: 14px 22px;
  border-radius: 10px;
  cursor: pointer;
}

article {
  padding: 16px;
  background: white;
  margin: 8px 0;
  border-left: 4px solid var(--accent);
}`
 p.js="const botao = document.querySelector('button');\nconst painel = document.querySelector('section');\nbotao?.addEventListener('click', () => {\n  painel.hidden = !painel.hidden;\n});"
}

function esc(s=''){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function defaultCode(title='Meu primeiro site'){const safe=esc(title);return `<!doctype html>\n<html lang="pt-BR">\n<head>\n  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">\n  <title>${safe}</title>\n  <link rel="stylesheet" href="styles.css">\n</head>\n<body>\n  <main class="hero">\n    <p class="eyebrow">UM PROJETO NOLVYA</p>\n    <h1>${safe}</h1>\n    <p>Uma ideia clara, um primeiro passo e código que você pode entender.</p>\n    <a class="button" href="#sobre">Começar agora</a>\n  </main>\n</body>\n</html>`}
function dateLabel(ts){let d=Date.now()-ts;if(d<60000)return'agora mesmo';if(d<3600000)return`há ${Math.floor(d/60000)} min`;if(d<86400000)return`há ${Math.floor(d/3600000)} h`;return`há ${Math.floor(d/86400000)} d`}
function renderProjects(){
 if(!projects.length){$('#projectSearch').value='';filter='all';$('#osFilters').open=false;$$('[data-filter]').forEach(b=>b.classList.toggle('active',b.dataset.filter==='all'))}
 $('#visibleCount').hidden=!projects.length;$('#osFilters').hidden=!projects.length;
 const q=$('#projectSearch').value.trim().toLowerCase(),sort=$('#sortSelect').value,grid=$('#projectGrid'),newCard=$('#osNewCard');
 let list=projects.filter(p=>(filter==='all'||(filter==='site'?p.type==='site':p.type==='app'))&&(!q||`${p.name} ${p.tech} ${p.preset}`.toLowerCase().includes(q)));
 list.sort(sort==='name'?(a,b)=>a.name.localeCompare(b.name,'pt-BR'):(a,b)=>b.updated-a.updated);
 const recent=[...projects].sort((a,b)=>(b.updated||0)-(a.updated||0))[0]?.id;
 $('#visibleCount').textContent=`${list.length} ${list.length===1?'projeto':'projetos'}`;$('#firstEmpty').hidden=projects.length!==0;
 $('#listHeading').textContent=q?'Resultados da busca':filter==='all'?'Retomar projetos':filter==='site'?'Seus sites':'Suas aplicações';
 $('#osNoResults').hidden=!(projects.length&&!list.length);newCard.remove();
 grid.classList.toggle('os-empty-grid',projects.length===0);
 grid.innerHTML=list.map(p=>{
  const featured=p.id===recent,origin=p.repoWorkspace?'GitHub':storageMode==='cloud'?'Nuvem':'Local';
  return `<article class="project-card os-project-card${featured?' os-feature':''}" data-open="${esc(p.id)}" tabindex="0" aria-label="Abrir projeto ${esc(p.name)}"><div class="os-thumb" aria-hidden="true"><div class="os-no-thumb"><svg viewBox="0 0 24 24"><path d="M5 3h10l4 4v14H5zM15 3v5h4M9 12l-2 2 2 2m5-4 2 2-2 2"/></svg><span>Sem miniatura disponível</span></div></div><div class="os-card-copy">${featured?'<span class="os-recent-tag">Mais recente</span>':''}<h3>${esc(p.name)}</h3><p class="os-meta">${esc(dateLabel(p.updated))} · ${esc(origin)}${p.connected&&!p.repoWorkspace?' · GitHub conectado':''}</p><footer><button type="button" class="os-open">${featured?'Continuar':'Abrir'}${featured?'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15m-6-6 6 6-6 6"/></svg>':''}</button><button type="button" class="os-project-menu" data-project-menu="${esc(p.id)}" aria-label="Ações de ${esc(p.name)}" aria-haspopup="dialog"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg></button></footer></div></article>`
 }).join('');
 grid.insertBefore(newCard,grid.children[3]||null);
 grid.querySelectorAll('[data-open]').forEach(el=>{el.addEventListener('click',e=>{if(e.target.closest('[data-project-menu]'))return;openProject(el.dataset.open)});el.addEventListener('keydown',e=>{if(e.target===el&&(e.key==='Enter'||e.key===' ')){e.preventDefault();openProject(el.dataset.open)}})});
 grid.querySelectorAll('[data-project-menu]').forEach(b=>b.addEventListener('click',e=>{e.stopPropagation();openWorkspaceProjectMenu(b.dataset.projectMenu)}));
 window.NolvyaWorkspaceUI?.update(projects,storageMode);renderEmptyPresets()
}
function renderEmptyPresets(){
 const el=$('#osEmptyPresets');if(projects.length){el.replaceChildren();return}
 el.innerHTML=presets.slice(0,3).map(p=>`<article class="os-empty-preset"><button type="button" data-empty-preview="${esc(p.id)}" aria-label="Prévia de ${esc(p.name)}">${presetCover(p)}</button><div><strong>${esc(p.name)}</strong><button type="button" data-empty-use="${esc(p.id)}">Usar modelo</button></div></article>`).join('');
 el.querySelectorAll('[data-empty-preview]').forEach(b=>b.onclick=()=>openPresetPreview(b.dataset.emptyPreview));
 el.querySelectorAll('[data-empty-use]').forEach(b=>b.onclick=()=>choosePreset(b.dataset.emptyUse))
}
function openWorkspaceProjectMenu(id){
 const p=projects.find(x=>x.id===id),dialog=$('#workspaceProjectMenu');if(!p||!dialog)return;
 $('#workspaceProjectRename').value=p.name;$('#workspaceProjectMenuTitle').textContent='Ações do projeto';
 $('#workspaceOpenProject').onclick=()=>{dialog.close();openProject(id)};
 $('#workspaceDeleteProject').onclick=()=>{dialog.close();askDelete(id)};
 $('#workspaceRenameForm').onsubmit=async e=>{
  e.preventDefault();const name=$('#workspaceProjectRename').value.trim();if(!name)return;
  p.name=name;p.updated=Math.max(Date.now(),(Number(p.updated)||0)+1);
  const saved=await saveProjects();dialog.close();renderProjects();if(saved)toast('Nome do projeto atualizado.');
 };
 $('#workspaceCloseMenu').onclick=()=>dialog.close();dialog.showModal();
}

function shortTech(t=''){return t.includes('Next')?'Next.js':t.includes('Python')?'FastAPI':t.includes('Node')?'Node.js':t.includes('PHP')?'PHP / MySQL':'HTML/CSS'}
function setView(id){if(id!=='editor'){window.NolvyaPro?.leave(false);window.NolvyaNative?.unmount();window.NolvyaPreview?.stop($('#liveFrame'));++previewRequest;}$$('.dash-view').forEach(v=>v.classList.add('hidden'));$('#editorView').classList.remove('active');if(id==='editor'){$('#editorView').classList.add('active')}else{$(`#${id}View`)?.classList.remove('hidden')}$$('.nav-item').forEach(b=>{const active=b.dataset.view===id;b.classList.toggle('active',active);if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});$('.os-account').open=false;$('.page').scrollTop=0;window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})}
function toast(msg,duration=2600){const t=$('#toast');t.textContent=msg;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),duration)}
function openCreate(){wizard={step:1,kind:'site',origin:'blank',preset:null,tech:'HTML, CSS e JavaScript'};$$('[data-kind]').forEach(x=>x.classList.toggle('selected',x.dataset.kind==='site'));$$('[data-origin]').forEach(x=>x.classList.toggle('selected',x.dataset.origin==='blank'));$$('[data-tech]').forEach(x=>x.classList.toggle('selected',x.dataset.tech===wizard.tech));$('#projectNameInput').value='Meu primeiro site';$('#wizardPresetGrid').classList.add('hidden');$('#presetHelp').textContent='Nenhum preset selecionado. Você começará com uma página em branco.';showStep(1);$('#createOverlay').classList.add('open');document.body.style.overflow='hidden';setTimeout(()=>$('#projectNameInput').focus(),80)}
function closeCreate(){$('#createOverlay').classList.remove('open');document.body.style.overflow=''}
function updateWizardSource(){
 const clone=wizard.step===1&&wizard.kind==='github';
 $('#projectNameField').classList.toggle('hidden',clone);$('#cloneWizardHelp').classList.toggle('hidden',!clone);
 $$('[data-kind]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.kind===wizard.kind)));
 if(clone){$('#stepHint').textContent='GitHub · Seleção de branch';$('#wizardNext').textContent='Escolher repositório →'}
}
function showStep(n){wizard.step=n;$$('[data-panel]').forEach(p=>p.classList.toggle('active',Number(p.dataset.panel)===n));$$('[data-stepper]').forEach(p=>{let i=Number(p.dataset.stepper);p.classList.toggle('active',i===n);p.classList.toggle('done',i<n);p.querySelector('.step-number').textContent=i<n?'✓':String(i)});$('#stepHint').textContent=`Etapa ${n} de 3`;$('#wizardBack').style.visibility=n===1?'hidden':'visible';$('#wizardNext').innerHTML=n===3?'Criar projeto <span>✓</span>':'Continuar <span>→</span>';updateWizardSource()}
function presetCover(p){return p.thumbnail?`<img class="preset-thumb" src="${esc(p.thumbnail)}" alt="" loading="lazy">`:`<div class="preset-fallback"><span>${esc(p.label)}</span><strong>${esc(p.title)}</strong></div>`}
function renderPresetOptions(){const g=$('#wizardPresetGrid');g.innerHTML=presets.map(p=>`<button class="preset-option ${wizard.preset===p.id?'selected':''}" data-preset="${esc(p.id)}"><div class="preset-art">${presetCover(p)}</div><strong>${esc(p.name)}</strong><small>${esc(p.type)}</small></button>`).join('');g.querySelectorAll('[data-preset]').forEach(b=>b.onclick=()=>{wizard.preset=b.dataset.preset;g.querySelectorAll('.preset-option').forEach(x=>x.classList.toggle('selected',x===b));$('#presetHelp').textContent=`Preset “${presets.find(p=>p.id===wizard.preset).name}” será copiado para seu projeto.`})}
const presetCache=new Map()
async function loadPreset(id){const preset=presets.find(p=>p.id===id);if(!preset)throw Error('Preset inválido.');if(!presetCache.has(id))presetCache.set(id,fetch('/preset-data/'+encodeURIComponent(id)+'.json').then(r=>{if(!r.ok)throw Error('Não foi possível carregar o preset.');return r.json()}).catch(e=>{presetCache.delete(id);throw e}));return presetCache.get(id)}
function nextStep(){if(wizard.step===1){if(wizard.kind==='github'){if(!window.NolvyaRepo){toast('O seletor do GitHub não carregou. Atualize a página.');return}closeCreate();window.NolvyaRepo.openClone();return}if(!$('#projectNameInput').value.trim()){toast('Dê um nome ao projeto para continuar.');$('#projectNameInput').focus();return}showStep(2);return}if(wizard.step===2){if(wizard.origin==='preset'&&!wizard.preset){toast('Escolha um preset para continuar.');return}if(wizard.origin==='preset'){const p=presets.find(x=>x.id===wizard.preset);if(p)wizard.tech='HTML, CSS e JavaScript';$$('[data-tech]').forEach(x=>x.classList.toggle('selected',x.dataset.tech===wizard.tech))}$$('[data-tech]').forEach(x=>x.classList.toggle('selected',x.dataset.tech===wizard.tech));showStep(3);return}createProject()}
async function createProject(){const p=wizard.origin==='preset'?presets.find(x=>x.id===wizard.preset):null;const button=$('#wizardNext');button.disabled=true;try{
 const source=p?await loadPreset(p.id):null
 const title=p?.title||$('#projectNameInput').value.trim()
 let project={id:'p-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,6),name:$('#projectNameInput').value.trim(),type:wizard.kind,preset:p?.name||'Projeto em branco',presetId:p?.id||null,tech:'HTML, CSS e JavaScript',theme:p?.theme||'cool',title,updated:Date.now(),code:defaultCode(title),connected:false}
 seed(project);if(source){project.code=source.code;project.css=source.css;project.js=source.js||''}
 projects.unshift(project);const saved=await saveProjects();renderProjects();closeCreate();openProject(project.id);if(saved)toast('Projeto criado.')
 }catch(e){toast(e.message||'Falha ao criar projeto.')}finally{button.disabled=false}}
function openProject(id){
 window.NolvyaEngine?.flush()
 selectedIndex=-1;undoStack=[];redoStack=[]
 const previousId=currentProject?.id;currentProject=projects.find(p=>p.id===id)
 const p=currentProject
 if(!p)return;
 if(previousId!==p.id){$('#previewConsoleLog').replaceChildren();$('#previewConsoleCount').textContent='0'}
 if(p.repoWorkspace){
  setView('home');
  window.NolvyaRepo.open(p,()=>{p.updated=Math.max(Date.now(),(p.updated||0)+1);return saveProjects()},()=>{currentProject=null;renderProjects();setView('home')});
  return
 }
 $('#editorProjectName').textContent=p.name
 $('#editorStack').textContent=$('#backendStackLabel').textContent=p.tech
 $('#editorPresetLabel').textContent=p.preset
 currentFile=filesApi.entries(p).find(f=>f.slot==='code')?.path||filesApi.entries(p)[0]?.path||'';setView('editor');setEditorTab(p.fileTree?.imported||!filesApi.entries(p).some(f=>f.slot==='code')?'code':'visual')
}
function html(p=currentProject,visual=false){
 const doc=new DOMParser().parseFromString(p.code,'text/html')
 doc.querySelectorAll('link[rel=stylesheet]').forEach(n=>{if(/(^|\/)styles\.css$/.test(n.getAttribute('href')||''))n.remove()})
 doc.querySelectorAll('script[src]').forEach(n=>{if(/(^|\/)app\.js$/.test(n.getAttribute('src')||''))n.remove()})
 const meta=doc.createElement('meta');meta.name='viewport';meta.content='width=device-width,initial-scale=1';doc.head.append(meta)
 const style=doc.createElement('style');style.textContent=p.css||'';doc.head.append(style)
 const script=doc.createElement('script');script.textContent=p.js||'';doc.body.append(script)
 if(visual)window.NolvyaVisualDocument?.freeze(doc)
 return '<!doctype html>'+doc.documentElement.outerHTML
}
function updateLivePreview(){
 const p=currentProject
 $('#visualFrame').srcdoc=html(p,true)
 const h=p.code.match(/<h1>([^<]*)<\/h1>/gi),d=p.code.match(/<p>([^<]*)<\/p>/gi)
 const doc=new DOMParser().parseFromString(p.code,'text/html')
 for(const [sel,key,list] of [['h1','#heroTitleInput',h],['p','#description',d]]){
 const el=$(key);el.disabled=list?.length!==1||doc.querySelectorAll(sel).length!==1||doc.querySelector(sel)?.outerHTML!==list?.[0]
 el.value=doc.querySelector(sel)?.textContent||''
 }
 const c=p.css.match(/--accent:\s*(#[\da-f]{6});/i)
 $('#accent').disabled=!c;$('#accent').value=c?.[1]||'#315cf5'
 $('#mapping').textContent=$('.visual-properties input:disabled')?'Campos complexos ou ausentes podem ser editados em Código.':'Teste os botões na aba Prévia.'
}
function currentEntry(){return filesApi.find(currentProject,currentFile)}
function formatLang(path){return /\.html?$/i.test(path)?'html':/\.css$/i.test(path)?'css':/\.[cm]?js$/i.test(path)?'js':null}
function prop(){return currentEntry()?.slot}
let previewRequest=0;
function showProjectPreview(project){
 const request=++previewRequest;
 const status=(message,kind)=>{const el=$('#previewStatus');el.textContent=message;el.dataset.kind=kind}
 const frame=$('#liveFrame'),original=$('#previewOriginal'),reload=$('#previewReload'),device=$('#previewDevice');
 original.hidden=!presets.some(p=>p.id===project.presetId);
 reload.onclick=()=>showProjectPreview(project);
 device.onchange=()=>{frame.dataset.device=device.value;$('#deskReadFrame').dataset.device=device.value};
 original.onclick=()=>{++previewRequest;window.NolvyaPreview?.showStatic(frame,project.presetId,(m,k)=>status('Modelo original · '+m,k))};
 if(!window.NolvyaPreview){status('O módulo de prévia não carregou. Atualize a página.','error');return}
 window.NolvyaPreview.show(frame,project,status);
 if(!project.fileTree&&project.presetId&&presets.some(p=>p.id===project.presetId)){
  loadPreset(project.presetId).then(data=>{
   if(request!==previewRequest||currentProject!==project||!(currentTab==='preview'||currentTab==='code'&&$('.editor-layout').dataset.live==='on'))return;
   if(['code','css','js'].every(k=>(project[k]||'')===(data[k]||'')))window.NolvyaPreview.showStatic(frame,project.presetId,status);
  }).catch(()=>{});
 }
}
async function formatCurrent(automatic=false){
 const p=currentProject,file=currentFile,field=$('#codeEditor'),entry=currentEntry(),lang=formatLang(file);
 if(!p||currentTab!=='code'||!window.NolvyaFormat||!lang||entry?.kind!=='text')return;
 const source=entry.content;
 const compact=/[^\n]{240}/.test(source)||(lang==='css'&&/\{[^\n{}]*:[^\n{}]*\}/.test(source))||(lang==='html'&&/<\/[a-z][^>]*><[a-z]/i.test(source))||(lang==='js'&&/;[^\n]*;/.test(source));
 if(automatic&&(!entry.slot||p.fileTree?.imported||!compact))return;
 try{const result=await window.NolvyaFormat.format(source,lang);
 if(currentProject!==p||currentTab!=='code'||currentFile!==file||filesApi.find(p,file)?.content!==source||field.value!==source)return;
 if(result!==source){if(automatic)filesApi.edit(p,file,result);else filesApi.editWithUndo(p,file,result,'');field.value=result;window.NolvyaEngine?.tab('code');await syncProject()}
 if(!automatic)toast('Código formatado.')}catch(e){if(!automatic)toast(e.message||'Não foi possível formatar. Confira a sintaxe do arquivo.')}
}
async function formatProject(){
 const p=currentProject,button=$('#formatProject');if(!p||!window.NolvyaFormat)return;button.disabled=true;
 const before=filesApi.entries(p).filter(f=>f.kind==='text'&&formatLang(f.path));
 try{const values=await Promise.all(before.map(async f=>[f.path,await window.NolvyaFormat.format(f.content,formatLang(f.path))]));
 if(currentProject!==p||before.some(f=>filesApi.find(p,f.path)?.content!==f.content)){toast('O projeto mudou durante a formatação. Tente novamente.');return}
 const next=clone(p);values.forEach(([file,value])=>filesApi.editWithUndo(next,file,value,''));Object.assign(p,next);if(!Object.hasOwn(next,'gjs'))delete p.gjs;
 if(currentTab==='code'){setEditorTab('code',true)}await syncProject();toast('Arquivos HTML, CSS e JavaScript formatados.')
 }catch(e){toast(e.message||'Não foi possível formatar o projeto.')}finally{button.disabled=false}
}
function setEditorTab(tab,skipFormat=false){
 editorUndoGroup=String(Date.now())+Math.random();
 if(!currentProject)return;
 if(tab==='visual'&&!filesApi.entries(currentProject).some(f=>f.slot==='code')){toast('Nenhuma página HTML principal. Use Código para criar index.html.');tab='code'}
 window.NolvyaStudioFiles?.render(currentProject,currentFile);
 if(tab!=='preview')++previewRequest;
 if(tab!=='visual'){window.NolvyaPro?.leave(false);window.NolvyaNative?.unmount();window.NolvyaEngine?.flush()}
 currentTab=tab
 $$('.editor-tab').forEach(b=>b.classList.toggle('active',b.dataset.editorTab===tab))
 for(const t of ['visual','code','backend','integrations','preview'])$('#'+t+'Pane').style.display=t===tab?(t==='code'?'flex':'block'):'none'
 $('.file-panel').style.display=['code','visual'].includes(tab)?'block':'none'
 $('#resetCode').style.display=tab==='code'?'inline-flex':'none'
 $('#currentFileLabel').textContent=tab==='code'?currentFile:$('.editor-tab.active').textContent
 const layout=$('.editor-layout');
 layout.dataset.live=tab==='preview'?'on':'off';
 if(tab==='preview'){ $('#osPreviewMode').textContent='Prévia local · isolada no navegador';showProjectPreview(currentProject) }else {window.NolvyaPreview?.stop($('#liveFrame'));$('#previewReload').onclick=null;$('#previewOriginal').hidden=true;$('#previewStatus').textContent='';$('#osPreviewMode').textContent='Leitura HTML/CSS · use Executar para testar JavaScript.'}
 if(tab==='code')$('#previewPane').style.display='block';
 paintEditorSave();
 
 if(tab==='code'){
 const all=filesApi.entries(currentProject);if(!all.some(f=>f.path===currentFile))currentFile=all[0]?.path||'';
 window.NolvyaStudioFiles?.render(currentProject,currentFile);
 const entry=currentEntry(),field=$('#codeEditor');
 $('#files').value=currentFile;field.value=entry?.kind==='text'?entry.content:entry?'Arquivo binário — preservado no ZIP.':'Nenhum arquivo. Crie um arquivo no explorador.';
 field.readOnly=!entry||entry.kind!=='text';
 $('#codePane').dataset.plain=String(!entry?.slot||!keys.includes(currentFile)||entry?.kind!=='text');
 $$('.file-item').forEach(b=>b.classList.toggle('active',b.dataset.file===currentFile));
 }
 if(tab==='visual'&&window.NolvyaNative?.mount(currentProject,()=>syncProject()))return;
 window.NolvyaEngine?.tab(tab)
 if(tab==='code'&&!skipFormat)formatCurrent(true)
}
function setFile(f){if(!filesApi.find(currentProject,f))return;currentFile=f;setEditorTab('code')}
function syncProject(options){
 if(!currentProject)return Promise.resolve(false);
 window.NolvyaStudioFiles?.refreshTree(currentProject,currentFile);
 currentProject.updated=Date.now()
 currentProject.title=new DOMParser().parseFromString(currentProject.code,'text/html').querySelector('h1')?.textContent||currentProject.name
 renderProjects();return saveProjects(options)
}

function renderIntegrationCards(){const cards=[['GH','GitHub','Repositórios, branches e revisão de alterações','Gerenciar GitHub'],['DB','Banco de dados','Dados e autenticação do seu projeto','Conectar serviço'],['DEP','Hospedagem','Publicação e prévia do seu site','Ver opções'],['KEY','Chaves e APIs','Segredos guardados no servidor do projeto','Configurar']];const html=cards.map((x,i)=>`<article class="integration-card"><span class="integration-logo">${x[0]}</span><div><h3>${x[1]}</h3><p>${x[2]}</p></div><button class="btn ${'btn-quiet'} btn-sm" data-integration="${i}">${x[3]}</button></article>`).join('');$('#projectIntegrations').innerHTML=html;$('#globalIntegrations').innerHTML=html;$$('[data-integration]').forEach(b=>b.onclick=()=>handleIntegration(Number(b.dataset.integration),!!b.closest('#globalIntegrations')))}
function handleIntegration(i,global=false){
 if(i===0){
  if(!window.NolvyaGitHub){toast('A integração GitHub não carregou. Atualize a página.');return}
  window.NolvyaGitHub.open(global?null:currentProject,()=>syncProject());return
 }
 showIntegrationGuide(i,global)
}
function showIntegrationGuide(i,global){
 const guides={
  1:{title:'Banco de dados',intro:'O login do Nolvya usa o Supabase configurado pelo administrador. Cada projeto pode usar seu próprio banco.',steps:['Para um projeto PHP com MySQL, abra a cópia do GitHub e escolha Executar projeto para preparar um banco de teste.','Para usar um banco externo, configure as variáveis de conexão no ambiente em que seu projeto será executado.'],link:'https://supabase.com/dashboard',label:'Abrir painel do Supabase'},
  2:{title:'Hospedagem',intro:'A publicação depende do serviço escolhido para executar seu projeto.',steps:['Para testar uma cópia do GitHub, abra Executar projeto e configure o Codespaces.','Para publicar no Vercel, conecte o repositório no painel do Vercel e configure as variáveis de ambiente do projeto.'],link:'https://vercel.com/dashboard',label:'Abrir painel do Vercel'},
  3:{title:'Chaves e APIs',intro:'Guarde os valores secretos no serviço que executa seu projeto.',steps:['No Codespaces, cadastre os segredos em Settings → Codespaces da conta ou do repositório.','No Vercel, use Settings → Environment Variables. Nunca inclua valores secretos no código ou no commit.'],link:'https://vercel.com/dashboard',label:'Abrir painel do Vercel'}
 };
 const g=guides[i];if(!g)return;
 const d=document.createElement('dialog');d.className='nv-integration-guide';d.setAttribute('aria-label',g.title);
 const title=document.createElement('h2');title.textContent=g.title;
 const intro=document.createElement('p');intro.textContent=g.intro;
 const list=document.createElement('ol');g.steps.forEach(t=>{const li=document.createElement('li');li.textContent=t;list.append(li)});
 const actions=document.createElement('div');actions.className='nv-integration-actions';
 const link=document.createElement('a');link.href=g.link;link.target='_blank';link.rel='noopener noreferrer';link.textContent=g.label+' ↗';link.className='btn btn-primary';
 const close=document.createElement('button');close.type='button';close.className='btn btn-quiet';close.textContent='Fechar';close.onclick=()=>d.close();
 if(!global&&currentProject?.repoWorkspace){
  const open=document.createElement('button');open.type='button';open.className='btn btn-quiet';open.textContent='Abrir projeto GitHub';open.onclick=()=>{d.close();openProject(currentProject.id)};actions.append(open)
 }
 actions.append(link,close);d.append(title,intro,list,actions);document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal()
}
let confirmAction=null;function showConfirm(title,text,button,action){$('#confirmCancel').hidden=false;$('#confirmCancel').textContent='Cancelar';dialogPending=false;$('#confirmTitle').textContent=title;$('#confirmText').textContent=text;$('#confirmOkay').textContent=button;confirmAction=action;$('#confirmOverlay').classList.add('open')}
function askDelete(id){const p=projects.find(x=>x.id===id);showConfirm('Excluir este projeto?',`“${p?.name||'Projeto'}” será removido ${storageMode==='cloud'?'da nuvem':'deste dispositivo'}. Esta ação não pode ser desfeita.`,'Excluir',async()=>{projects=projects.filter(x=>x.id!==id);const saved=await saveProjects();if(!saved&&p)projects.push(p);renderProjects();if(saved)toast('Projeto removido.')})}
const favoriteKey=()=>storageKey+'.presetFavorites'
function favorites(){try{return new Set(JSON.parse(localStorage.getItem(favoriteKey())||'[]'))}catch{return new Set()}}
function choosePreset(id){const p=presets.find(x=>x.id===id);if(!p)return;openCreate();wizard.kind=p.kind||'site';$$('[data-kind]').forEach(x=>x.classList.toggle('selected',x.dataset.kind===wizard.kind));wizard.origin='preset';wizard.preset=p.id;wizard.tech=p.tech;$$('[data-origin]').forEach(x=>x.classList.toggle('selected',x.dataset.origin==='preset'));$('#wizardPresetGrid').classList.remove('hidden');renderPresetOptions();$('#presetHelp').textContent=`Preset “${p.name}” selecionado. Você terá uma cópia editável.`;$('#projectNameInput').value=p.name;showStep(1)}
function renderLibrary(){
 const q=$('#presetSearch').value.trim().toLocaleLowerCase('pt-BR'),cat=$('#presetCategory').value, fav=favorites()
 const categoryOf=p=>p.category||({'Cafeteria':'cafe','SaaS':'saas','Jogos':'game'}[p.type]||'')
 const list=presets.filter(p=>(!q||[p.name,p.type,p.desc,p.title].filter(Boolean).join(' ').toLocaleLowerCase('pt-BR').includes(q))&&(cat==='all'||cat==='favorites'&&fav.has(p.id)||p.label===cat||categoryOf(p)===cat))
 $$('[data-collection]').forEach(b=>{b.setAttribute('aria-pressed',String(b.dataset.collection===cat));b.querySelector('i').textContent=presets.filter(p=>categoryOf(p)===b.dataset.collection).length+' modelos'})
 $('#presetCount').textContent=list.length+' modelos'
 $('#presetGrid').innerHTML=list.map(p=>`<article class="project-card preset-card"><button class="preset-cover-button" data-preview-preset="${esc(p.id)}" aria-label="Prévia de ${esc(p.name)}">${presetCover(p)}</button><div class="project-info"><div class="project-name-row"><h4>${esc(p.name)}</h4><button class="preset-star" data-favorite="${esc(p.id)}" aria-label="Alternar favorito" aria-pressed="${fav.has(p.id)}">${fav.has(p.id)?'★':'☆'}</button></div><p>${esc(p.type)} · ${esc(p.label)}</p><div class="project-foot"><button class="btn btn-quiet btn-sm" data-preview-preset="${esc(p.id)}">Prévia</button><button class="btn btn-primary btn-sm" data-use-preset="${esc(p.id)}">Usar modelo</button></div></div></article>`).join('')||'<p>Nenhum modelo encontrado.</p>'
}
function openPresetPreview(id){const p=presets.find(x=>x.id===id);if(!p)return
 const dialog=document.createElement('dialog');dialog.className='preset-dialog'
 dialog.innerHTML=`<div class="preset-dialog-head"><strong>${esc(p.name)}</strong><div><select aria-label="Tamanho da prévia"><option value="desktop">Desktop</option><option value="mobile">Celular</option></select> <button class="btn btn-quiet btn-sm" data-close>Fechar</button> <button class="btn btn-primary btn-sm" data-use>Usar modelo</button></div></div><div class="preset-dialog-body"><iframe sandbox="allow-scripts" title="Prévia do modelo"></iframe></div><p class="preset-dialog-note">Modelo original Nolvya. Personalize o conteúdo antes de publicar.${p.warnings?.length?' Alguns componentes exigem adaptação.':''}</p>`
 document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove());dialog.querySelector('[data-close]').onclick=()=>dialog.close();dialog.querySelector('[data-use]').onclick=()=>{dialog.close();choosePreset(id)}
 const frame=dialog.querySelector('iframe');dialog.querySelector('select').onchange=e=>frame.classList.toggle('mobile',e.target.value==='mobile');dialog.showModal()
 const note=dialog.querySelector('.preset-dialog-note');if(window.NolvyaPreview)window.NolvyaPreview.showStatic(frame,id,(m,k)=>{if(k==='error')note.textContent=m});else note.textContent='Módulo de prévia indisponível. Atualize a página.'
}
function init(){document.addEventListener('nv-open-project',e=>openProject(e.detail));renderProjects();renderPresetOptions()
 $('#presetSearch').oninput=renderLibrary;$('#presetCategory').onchange=renderLibrary
 $$('[data-collection]').forEach(b=>b.onclick=()=>{$('#presetCategory').value=$('#presetCategory').value===b.dataset.collection?'all':b.dataset.collection;renderLibrary()})
 $('#presetGrid').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.previewPreset)openPresetPreview(b.dataset.previewPreset);else if(b.dataset.usePreset)choosePreset(b.dataset.usePreset);else if(b.dataset.favorite){const f=favorites();f.has(b.dataset.favorite)?f.delete(b.dataset.favorite):f.add(b.dataset.favorite);try{localStorage.setItem(favoriteKey(),JSON.stringify([...f]))}catch{toast('Não foi possível salvar favoritos.')}renderLibrary()}}
 renderLibrary();renderIntegrationCards()}
$('#newProject').onclick=()=>openCreate();$('#emptyPreset').onclick=()=>{setView('presets')};$('#browsePresets').onclick=()=>setView('presets');$('#presetCreateBlank').onclick=()=>openCreate();$('#closeCreate').onclick=closeCreate;$('#createOverlay').addEventListener('click',e=>{if(e.target===$('#createOverlay'))closeCreate()});$('#wizardBack').onclick=()=>{if(wizard.step>1)showStep(wizard.step-1)};$('#wizardNext').onclick=nextStep;$$('[data-kind]').forEach(b=>b.onclick=()=>{wizard.kind=b.dataset.kind;$$('[data-kind]').forEach(x=>x.classList.toggle('selected',x===b));if(wizard.kind==='app'&&wizard.tech==='HTML, CSS e JavaScript')wizard.tech='Next.js + TypeScript';showStep(1)});$$('[data-origin]').forEach(b=>b.onclick=()=>{wizard.origin=b.dataset.origin;$$('[data-origin]').forEach(x=>x.classList.toggle('selected',x===b));let grid=$('#wizardPresetGrid');grid.classList.toggle('hidden',wizard.origin!=='preset');if(wizard.origin==='preset'){renderPresetOptions();$('#presetHelp').textContent=wizard.preset?`Preset “${presets.find(p=>p.id===wizard.preset)?.name}” selecionado.`:'Escolha um dos presets abaixo.'}else{wizard.preset=null;$('#presetHelp').textContent='Nenhum preset selecionado. Você começará com uma página em branco.'}});$$('[data-tech]').forEach(b=>b.onclick=()=>{wizard.tech=b.disabled?'HTML, CSS e JavaScript':b.dataset.tech;$$('[data-tech]').forEach(x=>x.classList.toggle('selected',x===b))});
$('#cloneProject').onclick=()=>window.NolvyaRepo?.openClone();
$$('.nav-item').forEach(b=>b.onclick=()=>setView(b.dataset.view==='home'?'home':b.dataset.view));$('#osDockEditor').onclick=()=>{const p=projects.find(x=>x.id===currentProject?.id)||[...projects].sort((a,b)=>(b.updated||0)-(a.updated||0))[0];if(p)openProject(p.id);else openCreate()};$('#backProjects').onclick=()=>{setView('home');renderProjects()};$('#projectSearch').addEventListener('input',renderProjects);$('#sortSelect').onchange=renderProjects;$$('[data-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.filter;$$('[data-filter]').forEach(x=>x.classList.toggle('active',x===b));renderProjects()});$$('.editor-tab').forEach(b=>b.onclick=()=>setEditorTab(b.dataset.editorTab));$$('[data-file]').forEach(b=>b.onclick=()=>setFile(b.dataset.file));$('#files').onchange=e=>setFile(e.target.value)
$('.brand').onclick=e=>{e.preventDefault();setView('home');renderProjects()};$('#logoutButton').onclick=async()=>{
 if(currentProject&&$('#editorView').classList.contains('active')){
  window.NolvyaPro?.flush();window.NolvyaNative?.flush();window.NolvyaEngine?.flush();
  clearTimeout(window.nolvyaSaveTimer);if(!await syncProject())return
 }else if(!await saveProjects({skipCloud:true}))return;
 const s=window.NolvyaAuth.read();
 try{if(s?.access_token)await window.NolvyaAuth.call('/auth/v1/logout?scope=local',{method:'POST',token:s.access_token})}catch{}
 if(window.NolvyaAuth.read()?.access_token===s?.access_token){window.NolvyaAuth.clear();location.replace('/login.html')}
 else toast('A sessão mudou em outra aba. Tente sair novamente.')
}
$$('.file-item[data-editor-tab]').forEach(b=>b.onclick=()=>setEditorTab(b.dataset.editorTab))
$('#applyTitle').onclick=async()=>{
 checkpoint()
 const p=currentProject
 if(!$('#heroTitleInput').disabled)p.code=p.code.replace(/<h1>[^<]*<\/h1>/i,()=>'<h1>'+esc($('#heroTitleInput').value)+'</h1>')
 if(!$('#description').disabled)p.code=p.code.replace(/<p>[^<]*<\/p>/i,()=>'<p>'+esc($('#description').value)+'</p>')
 if(!$('#accent').disabled)p.css=p.css.replace(/--accent:\s*#[\da-f]{6};/i,'--accent: '+$('#accent').value+';')
 updateLivePreview();if(await syncProject())toast('Alterações salvas.')
}
$('#saveProject').onclick=async()=>{
 if(!currentProject)return;
 clearTimeout(toastTimer);$('#toast').classList.remove('show');$('#toast').textContent='';
 if(currentTab==='visual'){window.NolvyaPro?.flush();window.NolvyaNative?.flush();window.NolvyaEngine?.flush()}
 clearTimeout(window.nolvyaSaveTimer);
 editorUndoGroup=String(Date.now())+Math.random();
 let version;
 try{
  version=!filesApi.snapshotFits(currentProject)?'limit':filesApi.remember(currentProject)?'created':'unchanged';
 }catch{version='error'}
 const result=await syncProject({report:true});
 if(!result)return; // Keep the recovery dialog and unsaved status on write failure.
 const storage={local:'Projeto salvo neste dispositivo.',synced:'Projeto salvo na nuvem.',pending:'Salvo neste dispositivo; sincronização pendente.',conflict:'Salvo neste dispositivo; conflito na nuvem pendente.'};
 const history={created:'Versão completa criada.',unchanged:'Nenhuma nova versão: conteúdo inalterado.',limit:'Nenhuma versão completa: limite de 1 MiB. Desfazer/refazer segue disponível. Exporte os arquivos ZIP para backup.',error:'Não foi possível criar uma versão completa. Exporte os arquivos ZIP para backup.'};
 toast(storage[result.cloud]+' '+history[version],version==='limit'||version==='error'||result.cloud==='pending'||result.cloud==='conflict'?8000:4500);
}
$('#formatCode').onclick=()=>formatCurrent();
$('#formatProject').onclick=formatProject;
$('#codeEditor').oninput=e=>{const p=currentProject;try{filesApi.editWithUndo(p,currentFile,e.target.value,editorUndoGroup)}catch(err){toast(err.message);e.target.value=currentEntry()?.content||'';return}selectedIndex=-1;undoStack=[];redoStack=[];editorDirty=true;paintEditorSave();if($('.editor-layout').dataset.live==='on')$('#osPreviewMode').textContent='Última execução · use Executar para atualizar.';clearTimeout(window.nolvyaSaveTimer);window.nolvyaSaveTimer=setTimeout(()=>{if(currentProject===p)syncProject();else saveProjects()},350)}
$('#updatePreview').onclick=()=>setEditorTab('preview');
$('#osExecute').onclick=()=>{
 if(!currentProject||!$('#editorView').classList.contains('active'))return;
 window.NolvyaBridge.flush();
 if(currentTab==='code'&&!matchMedia('(max-width:900px)').matches){
  window.NolvyaStudioLayout?.showPeek();$('.editor-layout').dataset.live='on';$('#osPreviewMode').textContent='Prévia local · isolada no navegador';showProjectPreview(currentProject)
 }else{setEditorTab('preview');window.NolvyaStudioLayout?.showMobilePreview()}
}
$('#download').onclick=async()=>{
 window.NolvyaPro?.flush();window.NolvyaNative?.flush();window.NolvyaEngine?.flush()
 try{
  if(currentProject.visualPages?.length){
   const p=currentProject,files={};files['index.html']=await window.NolvyaFormat.inlineAssets(html(p));
   for(const page of p.visualPages)files[page.id+'.html']=await window.NolvyaFormat.inlineAssets(html(page));
   const blob=window.NolvyaZip.pack(files),a=document.createElement('a');a.download='projeto-nolvya.zip';a.href=URL.createObjectURL(blob);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);return
  }
  const source=await window.NolvyaFormat.inlineAssets(html());
  const a=document.createElement('a');a.download='index.html';a.href=URL.createObjectURL(new Blob([source],{type:'text/html'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
 }catch(e){toast(e.message||'Não foi possível exportar o projeto.')}
}
$('#resetCode').onclick=()=>{const f=currentEntry();if(!f?.slot){toast('Disponível nos arquivos-base de projeto.');return}showConfirm('Restaurar '+currentFile+'?','O conteúdo atual será preservado no histórico.','Restaurar',()=>{try{if(filesApi.snapshotFits(currentProject))filesApi.remember(currentProject,'Antes de restaurar exemplo');const copy={...currentProject,title:presets.find(p=>p.id===currentProject.presetId)?.title||currentProject.name};seed(copy);filesApi.editWithUndo(currentProject,currentFile,copy[f.slot],'');setFile(currentFile);syncProject()}catch(e){toast(e.message)}})};
$('#explainBtn').onclick=()=>showConfirm(currentFile,['O h1 define o título principal. O parágrafo p contém a apresentação.','A variável --accent guarda uma cor.','addEventListener registra uma função para o clique.'][['code','css','js'].indexOf(prop())]||'Este arquivo integra a estrutura do projeto. Use a busca para localizar referências.','Entendi',()=>{});
$('#openBackendWorkspace').onclick=()=>{if(window.NolvyaRepo?.openClone)window.NolvyaRepo.openClone();else toast('Não foi possível abrir a conexão com o GitHub. Atualize a página e tente novamente.')};$('#backendExplain').onclick=()=>showConfirm('O que acontece ao executar o projeto?','O Nolvya identifica a estrutura do repositório e sugere uma configuração inicial. Você revisa e publica essa configuração na branch escolhida. Depois, o GitHub cria um ambiente Codespaces para iniciar o servidor e disponibilizar a prévia. Isso usa recursos da sua conta GitHub e pode gerar cobrança. O Nolvya não recebe nem executa o código do servidor.','Entendi',()=>{});$('#helpBtn').onclick=()=>setView('guide');$('#osStorageShortcut').onclick=()=>{setView('settings');$('#osStorage').open=true;$('#osStorage').querySelector('summary').focus()};$('#osExportBackup').onclick=()=>{downloadText('nolvya-projetos-backup.json',JSON.stringify(projects,null,2));toast('Backup dos projetos preparado.')};$('#workspaceButton').onclick=()=>{if(cloudReady&&pendingConflicts.size){showNextConflict();return}retryWorkspace()};$('#confirmCancel').onclick=()=>{dialogPending=false;$('#confirmOverlay').classList.remove('open')};$('#confirmOkay').onclick=()=>{const fn=confirmAction;$('#confirmOverlay').classList.remove('open');confirmAction=null;dialogPending=false;fn?.()};$('#confirmOverlay').addEventListener('click',e=>{if(!bootBlocked&&e.target===$('#confirmOverlay')){dialogPending=false;$('#confirmOverlay').classList.remove('open')}});$('#liveFrame').addEventListener('load',()=>{});document.addEventListener('keydown',e=>{if(e.key==='Escape'){dialogPending=false;closeCreate();$('#confirmOverlay').classList.remove('open');}if((e.ctrlKey||e.metaKey)&&e.key==='Enter'&&currentProject){if(currentTab==='code')$('#updatePreview').click();else $('#saveProject').click()}});
let selectedIndex=-1, undoStack=[],redoStack=[]
const blocks=[
 ['Título','<h2>Novo título</h2>'],
 ['Texto','<p>Escreva sua descrição aqui.</p>'],
 ['Botão','<button type="button">Saiba mais</button>'],
 ['Seção','<section><h2>Nova seção</h2><p>Conteúdo da seção.</p></section>'],
 ['Imagem','<img src="https://placehold.co/800x450" alt="Imagem de exemplo" style="max-width:100%;height:auto">'],
 ['Cartão','<article><h3>Meu cartão</h3><p>Descrição do cartão.</p></article>'],
 ['Lista','<ul><li>Primeiro item</li><li>Segundo item</li></ul>'],
 ['Formulário','<form><label>Nome <input name="nome" required></label><button type="submit">Enviar</button></form>']
]
function sourceDoc(){return new DOMParser().parseFromString(currentProject.code,'text/html')}
function nodes(doc){return [...doc.body.querySelectorAll('*')].filter(n=>!['SCRIPT','STYLE','LINK'].includes(n.tagName))}
function writeDoc(doc){
 const full=/<(?:html|body|!doctype)\b/i.test(currentProject.code)
 currentProject.code=full?'<!doctype html>\n'+doc.documentElement.outerHTML:doc.body.innerHTML
}
function snapshot(){return {code:currentProject.code,css:currentProject.css,js:currentProject.js}}
function checkpoint(){undoStack.push(snapshot());if(undoStack.length>80)undoStack.shift();redoStack=[]}
function restoreFrom(from,to){
 if(!from.length)return
 to.push(snapshot());Object.assign(currentProject,from.pop());selectedIndex=-1;updateLivePreview();syncProject()
}
function redrawSelection(){
 const frame=$('#visualFrame'),doc=frame.contentDocument
 if(!doc)return
 const list=nodes(doc)
 list.forEach((n,i)=>{n.style.outline=i===selectedIndex?'2px solid #315cf5':'';n.style.outlineOffset=i===selectedIndex?'2px':''})
 const n=nodes(sourceDoc())[selectedIndex]
 $('#selectedLabel').textContent=n?'<'+n.tagName.toLowerCase()+'> selecionado':'Nenhum elemento selecionado'
 $('#elementText').value=n?.children.length?'':n?.textContent||''
 $('#elementText').disabled=!n||!!n.children.length
 for(const id of ['applyElement','duplicateElement','removeElement'])$('#'+id).disabled=!n
 if(n){
 $('#elementPadding').value=parseInt(n.style.padding)||0
 $('#elementMotion').value=['nv-fade','nv-rise','nv-zoom'].find(c=>n.classList.contains(c))||''
 const color=n.style.color,bg=n.style.backgroundColor
 function hex(v,fallback){const m=v.match(/\d+/g);return m&&m.length>=3?'#'+m.slice(0,3).map(x=>Number(x).toString(16).padStart(2,'0')).join(''):fallback}
 $('#elementColor').value=hex(color,'#172235');$('#elementBg').value=hex(bg,'#ffffff')
 }
}
$('#visualFrame').addEventListener('load',()=>{
 const doc=$('#visualFrame').contentDocument
 if(!doc)return
 nodes(doc).forEach((n,i)=>n.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();selectedIndex=i;redrawSelection()}))
 doc.addEventListener('submit',e=>e.preventDefault())
 redrawSelection()
})
$('#blockList').innerHTML=blocks.map(([label],i)=>'<button class="block-button" data-block="'+i+'">＋ '+label+'</button>').join('')
$$('[data-block]').forEach(b=>b.onclick=()=>{
 checkpoint();const doc=sourceDoc(),target=nodes(doc)[selectedIndex]
 const temp=doc.createElement('template');temp.innerHTML=blocks[Number(b.dataset.block)][1]
 const n=temp.content.firstElementChild
 if(target&&['SECTION','MAIN','DIV','ARTICLE','FORM'].includes(target.tagName))target.append(n)
 else if(target)target.after(n)
 else doc.body.append(n)
 selectedIndex=nodes(doc).indexOf(n);writeDoc(doc);updateLivePreview();syncProject()
})
$('#applyElement').onclick=()=>{
 const doc=sourceDoc(),n=nodes(doc)[selectedIndex];if(!n)return
 checkpoint()
 if(!$('#elementText').disabled)n.textContent=$('#elementText').value
 n.style.color=$('#elementColor').value;n.style.backgroundColor=$('#elementBg').value
 n.classList.remove('nv-fade','nv-rise','nv-zoom')
 const motion=$('#elementMotion').value
 if(motion){
 n.classList.add(motion)
 if(!currentProject.css.includes('@keyframes nvFade'))currentProject.css+=`
@keyframes nvFade {from{opacity:0}to{opacity:1}}
@keyframes nvRise {from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:translateY(0)}}
@keyframes nvZoom {from{opacity:0;transform:scale(.94)}to{opacity:1;transform:scale(1)}}
.nv-fade{animation:nvFade .7s ease both}
.nv-rise{animation:nvRise .7s ease both}
.nv-zoom{animation:nvZoom .7s ease both}
@media(prefers-reduced-motion:reduce){.nv-fade,.nv-rise,.nv-zoom{animation:none}}
`
 }
 n.style.padding=Math.min(200,Math.max(0,Number($('#elementPadding').value)||0))+'px'
 writeDoc(doc);updateLivePreview();syncProject()
}
$('#duplicateElement').onclick=()=>{
 const doc=sourceDoc(),n=nodes(doc)[selectedIndex];if(!n)return
 checkpoint();const copy=n.cloneNode(true);copy.removeAttribute('id');copy.querySelectorAll('[id]').forEach(x=>x.removeAttribute('id'));n.after(copy)
 selectedIndex=nodes(doc).indexOf(copy);writeDoc(doc);updateLivePreview();syncProject()
}
$('#removeElement').onclick=()=>{
 const doc=sourceDoc(),n=nodes(doc)[selectedIndex];if(!n)return
 checkpoint();n.remove();selectedIndex=-1;writeDoc(doc);updateLivePreview();syncProject()
}
$('#undoVisual').onclick=()=>restoreFrom(undoStack,redoStack)
$('#redoVisual').onclick=()=>restoreFrom(redoStack,undoStack)
$('#device').onchange=e=>{$('#visualFrame').style.width=e.target.value;$('#visualFrame').style.margin='0 auto'}

// Keep unsubmitted edits recoverable when a tab is closed.
window.addEventListener('pagehide',()=>{
 if(dataStore&&!safe.equal(lastSubmitted,projects)){
  try{dataStore.emergency(lastSubmitted,projects)}catch{}
 }
});
window.addEventListener('beforeunload',e=>{
 if(dataStore&&!safe.equal(lastSubmitted,projects)){e.preventDefault();e.returnValue=''}
});
window.addEventListener('storage',async e=>{
 if(!dataStore||e.key!==dataStore.stateKey)return;
 try{
  if(currentProject&&$('#editorView').classList.contains('active')){toast('Outra aba alterou os projetos. Suas alterações serão comparadas ao salvar.');return}
  await saveQueue;const s=await dataStore.open();
  if(safe.equal(lastSubmitted,projects)){acceptState(s,clone(projects));renderProjects()}
 }catch{}
});
window.addEventListener('nolvya-auth-change',()=>{
 const s=NolvyaAuth.read();
 if(!s?.access_token){location.replace('/login.html');return}
 let id=s.user?.id;
 try{id=id||JSON.parse(atob(s.access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).sub}catch{}
 if(activeUser&&id!==activeUser.id)location.reload()
});
window.addEventListener('online',()=>{if(activeUser&&!cloudReady)retryWorkspace()});
document.addEventListener('click',e=>{if(bootBlocked&&!e.target.closest('#confirmOverlay')){e.preventDefault();e.stopImmediatePropagation()}},true);
document.addEventListener('keydown',e=>{if(bootBlocked&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation()}},true);

window.NolvyaBridge={
 get:()=>currentProject,
 paintEditorSave,
 searchProjects:()=>projects.map(({id,name,tech})=>({id,name,tech})),
 searchProjectFiles:()=>!bootBlocked&&currentProject&&!currentProject.repoWorkspace&&$('#editorView').classList.contains('active')?filesApi.entries(currentProject).map(f=>f.path):[],
 currentFile:()=>currentFile,
 selectFile:setFile,
 toast,
 saveFiles:async()=>{const ok=await syncProject();if(ok)toast('Projeto salvo.');return ok},
 refreshFiles:()=>{if(currentProject){$('#editorProjectName').textContent=currentProject.name;setEditorTab('code',true)}},
 flush:()=>{window.NolvyaPro?.flush();window.NolvyaNative?.flush();window.NolvyaEngine?.flush()},
 importFiles:async(name,data)=>{const p=filesApi.importProject(name,data.files,data.dirs);Object.assign(p,{id:'p-'+crypto.randomUUID(),title:name,type:'site',preset:'Importado de ZIP',tech:'HTML, CSS e JavaScript',updated:Date.now(),connected:false,theme:'cool'});projects.unshift(p);const ok=await saveProjects();renderProjects();openProject(p.id);return ok},

 importRepository:async data=>{
  if(!data||!Array.isArray(data.tree)||!data.repo||!data.branch)return false;
  const p={id:'p-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8),name:data.repo.split('/').pop()+' · '+data.branch,title:data.repo,type:'app',preset:'GitHub · '+data.repo,tech:'GitHub',theme:'cool',updated:Date.now(),code:'',css:'',js:'',repoWorkspace:data,connected:true};
  projects.unshift(p);const ok=await saveProjects();if(!ok){projects=projects.filter(x=>x!==p);return false}
  renderProjects();openProject(p.id);return true
 },
 commit:(code,css,js,state)=>{if(!currentProject)return;Object.assign(currentProject,{code,css,js,gjs:state});return syncProject()},
 save:()=>saveProjects()
};
start();
})();


