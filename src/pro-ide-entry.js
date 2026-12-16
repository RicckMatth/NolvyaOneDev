import {EditorState,Compartment} from '@codemirror/state';
import {EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, drawSelection} from '@codemirror/view';
import {basicSetup} from 'codemirror';
import {html} from '@codemirror/lang-html';
import {css} from '@codemirror/lang-css';
import {javascript} from '@codemirror/lang-javascript';
import {syntaxHighlighting, HighlightStyle, bracketMatching, indentOnInput} from '@codemirror/language';
import {tags} from '@lezer/highlight';
import {createCodeBlocks,blockDropHandlers,insertCode} from './code-blocks.js';
import {mapHTML,elementAt,manipulateHTML} from './visual-source.js';
import {mapCSS,ruleAt} from './css-source.js';
import {setupThemes} from './ide-themes.js';

(()=>{
 'use strict';
 const icons={
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  external:'<path d="M13 5h6v6M19 5l-9 9"/><path d="M10 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-4"/>',
  tools:'<path d="M4 7h16M4 12h16M4 17h16"/>',
  back:'<path d="m12 5-7 7 7 7M5 12h15"/>'
 };
 const icon=name=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+icons[name]+'</svg>';
 const files=[
  {key:'code',name:'index.html',lang:html,icon:'HTML'},
  {key:'css',name:'styles.css',lang:css,icon:'CSS'},
  {key:'js',name:'app.js',lang:javascript,icon:'JS'}
 ];
 const colorMode=new Compartment();
 const modeTheme=light=>EditorView.theme({}, {dark:!light});
 const theme=EditorView.theme({
  '&':{height:'100%',backgroundColor:'var(--ed-bg)',color:'var(--ed-fg)',fontSize:'14px'},
  '.cm-scroller':{fontFamily:'"Cascadia Code", "SFMono-Regular", Consolas, monospace',lineHeight:'1.65',overflow:'auto'},
  '.cm-content':{caretColor:'var(--ed-caret)',padding:'16px 0',minHeight:'100%'},
  '.cm-cursor, .cm-dropCursor':{borderLeftColor:'var(--ed-caret)'},
  '.cm-gutters':{backgroundColor:'var(--ed-bg)',color:'var(--ed-gutter)',border:'none',paddingRight:'9px'},
  '.cm-activeLine, .cm-activeLineGutter':{backgroundColor:'var(--ed-line)'},
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection':{backgroundColor:'var(--ed-selection)'},
  '.cm-panels':{backgroundColor:'var(--p-panel)',color:'var(--p-text)'},
  '.cm-search':{padding:'8px'},
  '.cm-tooltip':{backgroundColor:'var(--p-panel)',color:'var(--p-text)',border:'1px solid var(--p-border)'}
 });
 const syntax=HighlightStyle.define([
  {tag:tags.keyword,color:'var(--syn-keyword)'},{tag:[tags.string,tags.special(tags.string)],color:'var(--syn-string)'},
  {tag:[tags.number,tags.bool,tags.null],color:'var(--syn-number)'},{tag:[tags.comment,tags.meta],color:'var(--syn-comment)',fontStyle:'italic'},
  {tag:[tags.tagName,tags.typeName],color:'var(--syn-tag)'},{tag:[tags.attributeName,tags.propertyName],color:'var(--syn-attr)'},
  {tag:[tags.function(tags.variableName),tags.definition(tags.variableName)],color:'var(--syn-fn)'},
  {tag:[tags.operator,tags.punctuation],color:'var(--syn-punct)'},{tag:tags.link,color:'var(--syn-tag)',textDecoration:'underline'}
 ]);
 const highlightKey='nolvya.ide.highlight';
 let highlightEnabled=true,sourceMap=null,cssMap=null,highlightSignature='',highlightKeys=null;
 try{highlightEnabled=localStorage.getItem(highlightKey)!=='off'}catch{}
 function mapped(source){if(!sourceMap||sourceMap.source!==source)sourceMap=mapHTML(source);return sourceMap}
 function mappedCSS(source){if(!cssMap||cssMap.source!==source)cssMap=mapCSS(source);return cssMap}
 let themeLight=false;
 let blocks=null;
 let root=null,workspace=null,onSave=null,pageId='main',fileKey='code',view=null,mountedKey='',popup=null,session='',saveTimer=null,sendTimer=null,lastSent=null,revision=0,status='idle',saving=0,changed=false,formatting=false;
 const histories=new Map(),visualHistories=new Map();
 const $=s=>root.querySelector(s);
 const page=()=>pageId==='main'?workspace:workspace.visualPages?.find(p=>p.id===pageId)||workspace;
 const snapshot=()=>({code:page()?.code||'',css:page()?.css||'',js:page()?.js||''});
 function setStatus(text,kind='idle'){
  status=kind;if(!root)return;
  $('#proStatus').textContent=text;$('#proStatus').dataset.state=kind;
  $('#proStatusCompact').textContent=text;$('#proStatusCompact').dataset.state=kind;
 }
 function updateSave(text,kind){if(root){$('#proSaveState').textContent=text;$('#proSaveState').dataset.state=kind||'saved'}}
 function persist(){
  clearTimeout(saveTimer);saveTimer=null;if(!workspace||!onSave||!changed)return;
  changed=false;const current=workspace,version=++saving;updateSave('Salvando…','saving');
  Promise.resolve(onSave()).then(ok=>{if(root&&workspace===current&&version===saving&&!changed)updateSave(ok===false?'Falha ao salvar':'Salvo',ok===false?'error':'saved')}).catch(()=>{if(root&&workspace===current)updateSave('Falha ao salvar','error')});
 }
 function flush(){clearTimeout(sendTimer);sendTimer=null;sendPreview();persist()}
 function edit(value){
  if(!workspace)return;page()[fileKey]=value;delete workspace.gjs;changed=true;updateSave('Alterações pendentes','saving');
  clearTimeout(saveTimer);saveTimer=setTimeout(persist,650);
  clearTimeout(sendTimer);sendTimer=setTimeout(sendPreview,fileKey==='css'?70:220);
 }
 function applyVisualCode(next){
  if(fileKey==='code'&&view){
   view.dispatch({changes:{from:0,to:view.state.doc.length,insert:next},userEvent:'input.visual'});
  }else{
   histories.delete(pageId+':code');page().code=next;delete workspace.gjs;changed=true;updateSave('Alterações pendentes','saving');
   clearTimeout(saveTimer);saveTimer=setTimeout(persist,650);clearTimeout(sendTimer);sendTimer=setTimeout(sendPreview,120);
  }
 }
 function visualHistory(){
  if(!visualHistories.has(pageId))visualHistories.set(pageId,{undo:[],redo:[]});
  return visualHistories.get(pageId);
 }
 function runVisualHistory(operation){
  const h=visualHistory(),from=operation==='undo'?h.undo:h.redo,to=operation==='undo'?h.redo:h.undo;
  const item=from.at(-1);if(!item){setStatus('Nenhuma ação visual para '+(operation==='undo'?'desfazer':'refazer')+'.','idle');return}
  if(snapshot().code!==(operation==='undo'?item.after:item.before)){
   h.undo=[];h.redo=[];setStatus('O código mudou desde a última ação visual. Use o histórico do editor.','idle');return
  }
  from.pop();to.push(item);applyVisualCode(operation==='undo'?item.before:item.after);
  setStatus(operation==='undo'?'Ação visual desfeita':'Ação visual refeita','sync');
 }
 function sendPreview(anchor=''){
  if(typeof anchor!=='string')anchor='';
  clearTimeout(sendTimer);sendTimer=null;if(!popup||popup.closed||!workspace)return;
  const data=snapshot(),patch=!anchor&&lastSent&&lastSent.pageId===pageId&&lastSent.code===data.code&&lastSent.js===data.js;
  const msg=patch?{type:'nolvya-pro-css',session,css:data.css,revision:++revision}:{type:'nolvya-pro-render',session,project:{...data,code:mapped(data.code).marked},anchor,revision:++revision};
  const sourceRevision=patch?lastSent.sourceRevision:msg.revision;
  popup.postMessage(msg,location.origin);lastSent={...data,pageId,sourceRevision};setStatus('Sincronizando','sync');syncHighlight();
 }
 function syncHighlight(){
  if(!popup||popup.closed||!lastSent||!view||!workspace)return;
  const source=page().code||'';
  // The preview may still show the previous HTML while edits are debounced.
  if(lastSent.pageId!==pageId||lastSent.code!==source||(fileKey==='css'&&lastSent.css!==(page().css||'')))return;
  const item=highlightEnabled&&fileKey==='code'?elementAt(mapped(source),view.state.selection.main.head):null;
  const rule=highlightEnabled&&fileKey==='css'?ruleAt(mappedCSS(page().css||''),view.state.selection.main.head):null;
  const from=item?.from??null,selector=rule?.selector||null,signature=JSON.stringify([lastSent.sourceRevision,highlightEnabled,from,selector]);
  if(signature===highlightSignature)return;
  highlightSignature=signature;
  popup.postMessage({type:'nolvya-pro-highlight',session,sourceRevision:lastSent.sourceRevision,enabled:highlightEnabled,from,selector},location.origin)
 }
 function setHighlight(on){
  highlightEnabled=on;highlightSignature='';
  try{localStorage.setItem(highlightKey,on?'on':'off')}catch{}
  if(root){const b=$('#proSyncHighlight');b.setAttribute('aria-pressed',String(on));b.textContent=on?'Destaque na prévia · ligado':'Destaque na prévia · desligado'}
  syncHighlight()
 }
 function openPopup(){
  if(popup&&!popup.closed){popup.focus();return}
  session=globalThis.crypto?.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16)).join('');
  highlightSignature='';
  popup=window.open('/pro-preview.html#'+encodeURIComponent(session),'nolvya-preview-'+session,'popup,width=1100,height=760,resizable=yes,scrollbars=yes');
  lastSent=null;
  if(!popup){setStatus('Janela bloqueada. Permita pop-ups e tente novamente.','error');return}
  setStatus('Conectando à prévia…','sync');
 }
  function locate(item,focus=true){
   if(fileKey!=='code'){fileKey='code';mountEditor()}
   if(!view||item.openTo>view.state.doc.length)return;
   view.dispatch({selection:{anchor:item.from,head:item.openTo},effects:EditorView.scrollIntoView(item.from,{y:'center'})});if(focus)view.focus()
  }
 function receive(e){
  if(e.origin!==location.origin||e.source!==popup||e.data?.session!==session)return;
  if(e.data.type==='nolvya-pro-ready'){lastSent=null;highlightSignature='';sendPreview()}
  if(e.data.type==='nolvya-pro-highlight-toggle'){setHighlight(!highlightEnabled);return}
  if(e.data.type==='nolvya-pro-manip-history'&&['undo','redo'].includes(e.data.operation)){
   runVisualHistory(e.data.operation);return
  }
  if(e.data.type==='nolvya-pro-manip'){
   if(!lastSent||e.data.sourceRevision!==lastSent.sourceRevision||snapshot().code!==lastSent.code)return;
   const {from,operation,values}=e.data;
   if(!['commit','delete'].includes(operation))return;
   if(operation==='commit'&&(!values||typeof values!=='object'||Array.isArray(values)))return;
   const before=snapshot().code,next=manipulateHTML(before,from,operation==='delete'?null:values);
   if(next===null||next===before)return;
   const h=visualHistory();h.undo.push({before,after:next});if(h.undo.length>60)h.undo.shift();h.redo=[];
   applyVisualCode(next);
   setStatus(operation==='delete'?'Elemento excluído':'Elemento atualizado','sync');return
  }
  if(e.data.type==='nolvya-pro-locate'){
   if(!lastSent||e.data.sourceRevision!==lastSent.sourceRevision||snapshot().code!==lastSent.code||!Number.isSafeInteger(e.data.from))return;
   const item=mapHTML(snapshot().code).entries.find(x=>x.from===e.data.from);
   if(item)locate(item,false)
   return
  }
  if(e.data.type==='nolvya-pro-navigate'){
   const target=window.NolvyaPreviewNav?.resolve(e.data.href,pageId);
   if(!target||(target.id!=='main'&&!workspace.visualPages?.some(p=>p.id===target.id))){
    setStatus('Este link não pertence às páginas do projeto.','idle');return
   }
   flush();pageId=target.id;$('#proPage').value=pageId;lastSent=null;mountEditor();
   sendPreview(target.hash||'');return
  }
  if(e.data.type==='nolvya-pro-status'){
   if(e.data.revision!==revision)return;
   setStatus(e.data.error?'Prévia carregada com erros no JavaScript.':'Prévia sincronizada',e.data.error?'error':'live');
  }
  if(e.data.type==='nolvya-pro-closing'){lastSent=null;setStatus('Janela fechada. Abra a prévia para reconectar.','idle')}
 }
 function position(){
  if(!view||!root)return;const pos=view.state.selection.main.head,line=view.state.doc.lineAt(pos);
  $('#proPosition').textContent='Ln '+line.number+', Col '+(pos-line.from+1);
 }
 function mountEditor(){
  if(view){histories.set(mountedKey,view.state);view.destroy();view=null}
  mountedKey=pageId+':'+fileKey;
  const f=files.find(x=>x.key===fileKey),holder=$('#proCode');holder.replaceChildren();
  const state=histories.get(mountedKey)||EditorState.create({doc:page()[fileKey]||'',extensions:[
   basicSetup,theme,colorMode.of(modeTheme(themeLight)),syntaxHighlighting(syntax),f.lang(),EditorView.lineWrapping,
   EditorView.domEventHandlers(blockDropHandlers({insert:(id,pos)=>insertElement(id,pos)})),
   keymap.of([
    {key:'Mod-s',run:()=>{flush();return true}},
    {key:'Mod-Shift-f',run:()=>{formatFile();return true}},
    {key:'Mod-p',run:()=>{openQuick();return true}}
   ]),
   EditorView.updateListener.of(u=>{if(u.docChanged)edit(u.state.doc.toString());if(u.selectionSet||u.docChanged){position();syncHighlight()}})
  ]});
  view=new EditorView({parent:holder,state});view.dispatch({effects:colorMode.reconfigure(modeTheme(themeLight))});position();syncHighlight();
  $('#proFileName').textContent=f.name;$('#proLanguage').textContent=f.icon==='JS'?'JavaScript':f.icon;
  root.querySelectorAll('[data-file]').forEach(b=>{b.classList.toggle('active',b.dataset.file===fileKey);b.setAttribute('aria-selected',String(b.dataset.file===fileKey))});
 }
 function insertElement(id,pos=null){
  const snippet=blocks?.snippet(id);if(!snippet||!view)return;
  if(fileKey!=='code'){fileKey='code';mountEditor();pos=null}
  root.classList.remove('pro-tools-open','pro-block-dragging');$('#proToolsToggle').setAttribute('aria-expanded','false');$('#proToolsShade').hidden=true;
  insertCode(view,snippet,pos)
 }
 function chooseFile(key){if(!files.some(f=>f.key===key))return;fileKey=key;mountEditor();closeQuick();view.focus()}
 function pageOptions(){
  const select=$('#proPage');select.replaceChildren();
  for(const p of [{id:'main',name:'Página inicial'},...(workspace.visualPages||[])]){
   const o=document.createElement('option');o.value=p.id;o.textContent=p.name||p.id;select.append(o)
  }select.value=pageId;
 }
 async function formatFile(){
  if(formatting||!view)return;formatting=true;
  const current=page(),key=fileKey,before=view.state.doc.toString(),lang={code:'html',css:'css',js:'js'}[key];
  try{
   const result=await window.NolvyaFormat.format(before,lang);
   if(root&&page()===current&&fileKey===key&&view.state.doc.toString()===before&&result!==before){
    view.dispatch({changes:{from:0,to:before.length,insert:result}})
   }
  }catch{if(root)setStatus('Não foi possível formatar. Confira a sintaxe.','error')}
  finally{formatting=false}
 }
 function openQuick(){
  const box=$('#proQuick');box.hidden=false;$('#proQuickSearch').value='';filterQuick();$('#proQuickSearch').focus()
 }
 function closeQuick(){if(root)$('#proQuick').hidden=true}
 function filterQuick(){
  const q=$('#proQuickSearch').value.toLowerCase(),list=$('#proQuickList');list.replaceChildren();
  files.filter(f=>f.name.includes(q)).forEach(f=>{const b=document.createElement('button');b.textContent=f.name;b.onclick=()=>chooseFile(f.key);list.append(b)})
 }
 function leave(returnVisual=false){
  if(!root)return;
  flush();const p=workspace,cb=onSave,id=pageId;
  if(popup&&!popup.closed)popup.close();popup=null;lastSent=null;session='';
  window.removeEventListener('message',receive);clearInterval(root._watch);
  highlightKeys?.abort();highlightKeys=null;sourceMap=null;highlightSignature='';
  blocks?.destroy();blocks=null;
  if(view)view.destroy();view=null;histories.clear();visualHistories.clear();mountedKey='';root.remove();root=null;
  document.body.classList.remove('nv-pro-active');workspace=null;onSave=null;pageId='main';
  if(returnVisual)window.NolvyaNative?.mount(p,cb,id);
 }
 function open(p,save,id='main'){
  if(!p)return;
  if(root)leave(false);
  openPopup(); // Must stay inside the initiating click for popup permissions.
  window.NolvyaNative?.unmount();
  workspace=p;onSave=save;pageId=id==='main'||p.visualPages?.some(x=>x.id===id)?id:'main';fileKey='code';changed=false;
  root=document.createElement('section');root.className='nv-pro';root.setAttribute('aria-label','IDE profissional');
  root.innerHTML=`<header class="pro-top"><div class="pro-brand"><span class="pro-mark">N</span><span><b>Nolvya One</b><small>IDE profissional</small></span></div>
   <div class="pro-project"><small>Projeto</small><strong id="proProjectName"></strong></div>
   <div class="pro-top-actions"><button id="proQuickOpen" title="Abrir arquivo · Ctrl+P">${icon('search')} <span>Buscar arquivo</span></button><button id="proPreviewOpen" class="pro-accent">${icon('external')} <span>Abrir prévia</span></button><button id="proToolsToggle" aria-expanded="false" aria-controls="proInfoPanel" aria-label="Ferramentas">${icon('tools')} <span>Ferramentas</span></button><button id="proExit" aria-label="Voltar ao editor visual">${icon('back')} <span>Editor visual</span></button></div></header>
   <div class="pro-work"><aside class="pro-explorer"><div class="pro-side-title">Explorador</div><label class="pro-page-label">Página <select id="proPage"></select></label>
   <div class="pro-folder">⌄ &nbsp; src</div><div class="pro-files" role="tablist">${files.map(f=>`<button data-file="${f.key}" role="tab"><i class="pro-file-icon pro-${f.icon.toLowerCase()}">${f.icon}</i>${f.name}</button>`).join('')}</div>
   <div class="pro-help"><b>Atalhos</b><span>Ctrl / ⌘ + P · Buscar</span><span>Ctrl / ⌘ + S · Salvar</span><span>Ctrl / ⌘ + Shift + F · Formatar</span></div></aside>
   <main class="pro-editor"><div class="pro-tabbar"><strong id="proFileName"></strong><span>Editor de código</span><button id="proSyncHighlight" aria-pressed="true" title="Ctrl+Alt+L ou ⌘+Option+L">Destaque na prévia</button><button id="proFormat">Formatar</button></div><div id="proCode"></div></main>
   <button id="proToolsShade" class="pro-tools-shade" aria-label="Fechar ferramentas" hidden></button>
   <aside class="pro-inspector" id="proInfoPanel">
    <div class="pro-inspector-heading"><div class="pro-side-title">Ferramentas</div><button id="proToolsClose" aria-label="Fechar ferramentas">×</button></div>
    <section class="pro-tool-section"><div class="pro-side-title">Prévia ao vivo</div><div class="pro-card"><div class="pro-card-icon">${icon('external')}</div><strong>Janela independente</strong><p>Arraste a janela para outro monitor e use tela cheia.</p><button id="proReconnect" class="pro-accent">Abrir janela</button></div>
    <div class="pro-connection"><i></i><span id="proStatus" role="status" aria-live="polite" data-state="idle">Aguardando janela</span></div></section>
    <section class="pro-tool-section"><div class="pro-side-title">GitHub</div><button id="proGitHubOpen">Gerenciar e publicar</button></section>
    <section class="pro-tool-section"><label class="pro-side-title" for="proTheme">Tema da IDE</label><select id="proTheme" aria-label="Tema da IDE"></select></section>
    <section class="pro-tool-section pro-elements-section"><button id="proBlocksOpen" class="pro-section-toggle" aria-expanded="true" aria-controls="proBlocksMenu"><span>＋ Elementos</span><span class="pro-chevron">⌄</span></button>
    <div id="proBlocksMenu" class="pro-code-block-menu" aria-label="Elementos HTML"><label>Buscar elemento<input type="search" placeholder="Div, botão, formulário…"></label><small>Arraste para o HTML ou clique para inserir no cursor.</small><div id="proBlocksList"></div></div></section>
   </aside></div>
   <footer class="pro-statusbar"><span class="pro-connection"><i></i> <span id="proSaveState">Salvo</span></span><span id="proPosition">Ln 1, Col 1</span><span id="proLanguage">HTML</span><span>UTF-8</span><span id="proStatusCompact" role="status" aria-live="polite">Aguardando prévia</span></footer>
   <div class="pro-quick" id="proQuick" hidden><div><input id="proQuickSearch" placeholder="Buscar arquivo…" aria-label="Buscar arquivo"><div id="proQuickList"></div><button id="proQuickClose">Fechar</button></div></div>`;
  document.body.append(root);document.body.classList.add('nv-pro-active');
  const initial=setupThemes(root,t=>{themeLight=t.light;if(view)view.dispatch({effects:colorMode.reconfigure(modeTheme(t.light))})});
  themeLight=initial.light;
  const tools=(on)=>{root.classList.toggle('pro-tools-open',on);$('#proToolsToggle').setAttribute('aria-expanded',String(on));$('#proToolsShade').hidden=!on};
  $('#proToolsToggle').onclick=()=>tools(!root.classList.contains('pro-tools-open'));
  $('#proToolsClose').onclick=()=>tools(false);$('#proToolsShade').onclick=()=>tools(false);
  $('#proGitHubOpen').onclick=()=>{flush();window.NolvyaGitHub?.open(workspace,()=>onSave?.())};
  $('#proSyncHighlight').onclick=()=>setHighlight(!highlightEnabled);
  setHighlight(highlightEnabled);
  highlightKeys=new AbortController();
  document.addEventListener('keydown',e=>{
   if((e.ctrlKey||e.metaKey)&&e.altKey&&!e.getModifierState('AltGraph')&&(e.code==='KeyL'||e.key.toLowerCase()==='l')){
    e.preventDefault();e.stopPropagation();if(!e.repeat)setHighlight(!highlightEnabled)
   }
  },{capture:true,signal:highlightKeys.signal});
  $('#proProjectName').textContent=p.name||'Projeto';pageOptions();mountEditor();
  blocks=createCodeBlocks(root,{insert:insertElement});
  root.querySelectorAll('[data-file]').forEach(b=>b.onclick=()=>chooseFile(b.dataset.file));
  $('#proPage').onchange=e=>{flush();pageId=e.target.value;lastSent=null;mountEditor();sendPreview()};
  $('#proExit').onclick=()=>leave(true);$('#proFormat').onclick=formatFile;
  const reconnect=()=>{openPopup();if(popup&&!popup.closed&&lastSent)sendPreview()};
  $('#proPreviewOpen').onclick=reconnect;$('#proReconnect').onclick=reconnect;
  $('#proQuickOpen').onclick=openQuick;$('#proQuickClose').onclick=closeQuick;$('#proQuickSearch').oninput=filterQuick;
  root.addEventListener('keydown',e=>{
   if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.isComposing&&!e.target.closest('.cm-editor,input,textarea,select,[contenteditable]')){
    const key=e.key.toLowerCase(),op=key==='z'?(e.shiftKey?'redo':'undo'):key==='y'&&!e.shiftKey?'redo':null;
    if(op){e.preventDefault();runVisualHistory(op);return}
   }
   if(e.key==='Escape'&&!$('#proQuick').hidden){closeQuick();view?.focus()}
   if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();flush()}
   if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='p'){e.preventDefault();openQuick()}
  });
  window.addEventListener('message',receive);
  root._watch=setInterval(()=>{if(popup?.closed){popup=null;lastSent=null;setStatus('Janela fechada. Abra a prévia para reconectar.','idle')}},1000);
  if(popup)sendPreview();else setStatus('Janela bloqueada. Use Abrir prévia para tentar novamente.','error');
 }
 window.NolvyaPro={open,leave,flush,isOpen:()=>!!root};
})();
