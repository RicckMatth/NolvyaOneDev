/* Keyboard palette and touch entry. Reuse existing commands, never execute project code. */
(()=>{
'use strict';
const $=s=>document.querySelector(s), d=$('#osCommand'), q=$('#osCommandQuery'),results=$('#osCommandResults');
let previous=null,index=0,items=[],repo=false;
const status=$('#osSaveMobile'),saved=$('#saveLabel');
const syncStatus=()=>{const t=saved.textContent,warning=/pendente|conflito|não salvo|sincronizando/i.test(t);status.textContent=warning?t:/salvo|sincronizado/i.test(t)?'Salvo':t;$('#osStorageShortcut').dataset.state=warning?'warning':'normal';$('#osStorageShortcut').setAttribute('aria-label',t+' · Ver armazenamento e recuperação')};new MutationObserver(syncStatus).observe(saved,{subtree:true,childList:true,characterData:true});syncStatus();
const greeting=$('#osGreeting'),time=$('#osTime');
function refreshClock(){const now=new Date(),h=now.getHours();greeting.textContent=h<12?'Bom dia.':h<18?'Boa tarde.':'Boa noite.';time.textContent=new Intl.DateTimeFormat('pt-BR',{weekday:'long',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'}).format(now);time.dateTime=now.toISOString()}
refreshClock();setInterval(refreshClock,60000);
const normalize=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const click=id=>()=>document.getElementById(id)?.click();
const nav=view=>()=>view==='guide'?$('#helpBtn').click():$('.nav-item[data-view="'+view+'"]')?.click();
const command=(label,run)=>({label,group:'Comando',run});
function context(){
 const bridge=window.NolvyaBridge;
 if(!bridge)return [];
 if(repo){
  return [
   ...window.NolvyaRepo.paletteFiles().map(path=>({label:path,group:'Arquivo GitHub',run:()=>window.NolvyaRepo.paletteOpen(path)})),
   command('Salvar workspace GitHub',()=>$('.nv-repo-editor [data-save]')?.click()),
   command('Voltar aos projetos (fecha a cópia GitHub)',()=>$('.nv-repo-editor [data-exit]')?.click())
  ];
 }
 const editing=$('#editorView').classList.contains('active');
 return [
  ...bridge.searchProjects().map(p=>({label:p.name,group:'Projeto',run:()=>{if(editing&&bridge.get()?.id===p.id)return;bridge.flush();document.dispatchEvent(new CustomEvent('nv-open-project',{detail:p.id}))}})),
  ...bridge.searchProjectFiles().map(path=>({label:path,group:'Arquivo',run:()=>{bridge.flush();bridge.selectFile(path);if(matchMedia('(max-width:900px)').matches)$('.editor-tab[data-editor-tab="code"]').click()}})),
  command('Início · projetos',nav('home')),command('Novo projeto',click('newProject')),command('Importar ZIP',click('fsImportHome')),command('Clonar do GitHub',click('cloneProject')),command('Biblioteca de presets',nav('presets')),command('Integrações',nav('integrations')),command('Guia do workspace',nav('guide')),command('Ajustes',nav('settings')),...(editing?[]:[command('Editor',click('osDockEditor'))]),command('Conferir sincronização',click('workspaceButton')),
  ...(editing?[command('Salvar projeto',click('saveProject')),command('Buscar conteúdo em todos os arquivos',click('fsSearch')),command('Histórico de versões',click('fsHistory')),command('Exportar ZIP',click('fsExportZip'))]:[])
 ];
}
function paint(){
 const term=normalize(q.value.trim());items=context().filter(r=>normalize(r.label+' '+r.group).includes(term));index=0;results.replaceChildren();
 if(!items.length){const p=document.createElement('p');p.textContent='Nenhum resultado.';results.append(p);return}
 for(const [i,item] of items.entries()){const b=document.createElement('button'),label=document.createElement('span'),kind=document.createElement('small');b.type='button';label.textContent=item.label;kind.textContent=item.group;b.append(label,kind);b.addEventListener('click',()=>execute(i));results.append(b)}
 highlight();
}
function highlight(){[...results.querySelectorAll('button')].forEach((b,i)=>b.dataset.selected=String(i===index));results.querySelector('[data-selected=true]')?.scrollIntoView({block:'nearest'})}
function execute(i){const r=items[i];if(!r)return;previous=null;d.close();r.run()}
function open(){
 if(document.body.inert||document.body.classList.contains('os-booting')||d.open||$('#confirmOverlay').classList.contains('open')||$('#createOverlay').classList.contains('open'))return false;
 repo=!!$('.nv-repo-editor[open]');
 if([...document.querySelectorAll('dialog[open]')].some(x=>!repo||!x.matches('.nv-repo-editor'))||repo&&(!window.NolvyaRepo?.paletteFiles||$('.nv-repo-editor').inert))return false;
 previous=document.activeElement;q.value='';$('#osCommandTitle').textContent=repo?'Busca na cópia GitHub':'Busca rápida';paint();d.showModal();q.focus();return true;
}
q.addEventListener('input',paint);
d.addEventListener('keydown',e=>{
 if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();d.close();return}
 if(!items.length)return;
 if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();index=(index+(e.key==='ArrowDown'?1:items.length-1))%items.length;highlight();q.focus()}
 else if(e.key==='Enter'&&e.target===q){e.preventDefault();execute(index)}
});
d.addEventListener('close',()=>{if(previous?.isConnected&&previous.getClientRects().length)previous.focus();previous=null});
$('#osCommandClose').onclick=()=>d.close();$('#osCommandOpen').onclick=open;
$('#osEditorCommand').onclick=()=>{$('.desk-more').open=false;open()};
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&e.key.toLowerCase()==='k'){if(d.open||open()){e.preventDefault();e.stopImmediatePropagation()}}},true);
})();
