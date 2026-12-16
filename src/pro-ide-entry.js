import {EditorState} from '@codemirror/state';
import {EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, drawSelection} from '@codemirror/view';
import {basicSetup} from 'codemirror';
import {html} from '@codemirror/lang-html';
import {css} from '@codemirror/lang-css';
import {javascript} from '@codemirror/lang-javascript';
import {syntaxHighlighting, HighlightStyle, bracketMatching, indentOnInput} from '@codemirror/language';
import {tags} from '@lezer/highlight';
import {createVisual} from './ide-visual.js';
import {mapHTML} from './visual-source.js';

(()=>{
 'use strict';
 const files=[
  {key:'code',name:'index.html',lang:html,icon:'HTML'},
  {key:'css',name:'styles.css',lang:css,icon:'CSS'},
  {key:'js',name:'app.js',lang:javascript,icon:'JS'}
 ];
 const theme=EditorView.theme({
  '&':{height:'100%',backgroundColor:'#111823',color:'#d9e2f2',fontSize:'14px'},
  '.cm-scroller':{fontFamily:'"Cascadia Code", "SFMono-Regular", Consolas, monospace',lineHeight:'1.65',overflow:'auto'},
  '.cm-content':{caretColor:'#c5f45b',padding:'16px 0',minHeight:'100%'},
  '.cm-cursor, .cm-dropCursor':{borderLeftColor:'#c5f45b'},
  '.cm-gutters':{backgroundColor:'#111823',color:'#65758b',border:'none',paddingRight:'9px'},
  '.cm-activeLine, .cm-activeLineGutter':{backgroundColor:'#1c2635'},
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection':{backgroundColor:'#34486a'},
  '.cm-panels':{backgroundColor:'#1c2635',color:'#d9e2f2'},
  '.cm-search':{padding:'8px'},
  '.cm-tooltip':{backgroundColor:'#202c3d',color:'#e5edfa',border:'1px solid #43536c'}
 },{dark:true});
 const syntax=HighlightStyle.define([
  {tag:tags.keyword,color:'#c5a4ff'},{tag:[tags.string,tags.special(tags.string)],color:'#a9dc91'},
  {tag:[tags.number,tags.bool,tags.null],color:'#f5bb83'},{tag:[tags.comment,tags.meta],color:'#8797ae',fontStyle:'italic'},
  {tag:[tags.tagName,tags.typeName],color:'#83bdff'},{tag:[tags.attributeName,tags.propertyName],color:'#e4b7ff'},
  {tag:[tags.function(tags.variableName),tags.definition(tags.variableName)],color:'#f5d58c'},
  {tag:[tags.operator,tags.punctuation],color:'#aab9cf'},{tag:tags.link,color:'#83bdff',textDecoration:'underline'}
 ]);
 let visual=null,visualOpen=false;
 let root=null,workspace=null,onSave=null,pageId='main',fileKey='code',view=null,mountedKey='',popup=null,session='',saveTimer=null,sendTimer=null,lastSent=null,revision=0,status='idle',saving=0,changed=false,formatting=false;
 const histories=new Map();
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
  if(!workspace)return;page()[fileKey]=value;delete workspace.gjs;changed=true;visual?.update(fileKey);updateSave('Alterações pendentes','saving');
  clearTimeout(saveTimer);saveTimer=setTimeout(persist,650);
  clearTimeout(sendTimer);sendTimer=setTimeout(sendPreview,fileKey==='css'?70:220);
 }
 function sendPreview(anchor=''){
  if(typeof anchor!=='string')anchor='';
  clearTimeout(sendTimer);sendTimer=null;if(!popup||popup.closed||!workspace)return;
  const data=snapshot(),patch=!anchor&&lastSent&&lastSent.pageId===pageId&&lastSent.code===data.code&&lastSent.js===data.js;
  const msg=patch?{type:'nolvya-pro-css',session,css:data.css,revision:++revision}:{type:'nolvya-pro-render',session,project:{...data,code:mapHTML(data.code).marked},anchor,revision:++revision};
  const sourceRevision=patch?lastSent.sourceRevision:msg.revision;
  popup.postMessage(msg,location.origin);lastSent={...data,pageId,sourceRevision};setStatus('Sincronizando','sync');
 }
 function openPopup(){
  if(popup&&!popup.closed){popup.focus();return}
  session=globalThis.crypto?.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16)).join('');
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
  if(e.data.type==='nolvya-pro-ready'){lastSent=null;sendPreview()}
  if(e.data.type==='nolvya-pro-locate'){
   if(!lastSent||e.data.sourceRevision!==lastSent.sourceRevision||snapshot().code!==lastSent.code||!Number.isSafeInteger(e.data.from))return;
   const item=mapHTML(snapshot().code).entries.find(x=>x.from===e.data.from);
   if(item){locate(item,false);visual?.selectFrom(item.from)}
   return
  }
  if(e.data.type==='nolvya-pro-navigate'){
   const target=window.NolvyaPreviewNav?.resolve(e.data.href,pageId);
   if(!target||(target.id!=='main'&&!workspace.visualPages?.some(p=>p.id===target.id))){
    setStatus('Este link não pertence às páginas do projeto.','idle');return
   }
   flush();pageId=target.id;$('#proPage').value=pageId;lastSent=null;mountEditor();
   visual?.update('code');visual?.update('css');sendPreview(target.hash||'');return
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
   basicSetup,theme,syntaxHighlighting(syntax),f.lang(),EditorView.lineWrapping,
   keymap.of([
    {key:'Mod-s',run:()=>{flush();return true}},
    {key:'Mod-Shift-f',run:()=>{formatFile();return true}},
    {key:'Mod-p',run:()=>{openQuick();return true}}
   ]),
   EditorView.updateListener.of(u=>{if(u.docChanged)edit(u.state.doc.toString());if(u.selectionSet||u.docChanged)position();if(u.selectionSet&&!u.docChanged&&fileKey==='code')visual?.selectAt(u.state.selection.main.from)})
  ]});
  view=new EditorView({parent:holder,state});position();
  $('#proFileName').textContent=f.name;$('#proLanguage').textContent=f.icon==='JS'?'JavaScript':f.icon;
  root.querySelectorAll('[data-file]').forEach(b=>{b.classList.toggle('active',b.dataset.file===fileKey);b.setAttribute('aria-selected',String(b.dataset.file===fileKey))});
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
  visual?.destroy();visual=null;visualOpen=false;
  if(view)view.destroy();view=null;histories.clear();mountedKey='';root.remove();root=null;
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
   <div class="pro-top-actions"><button id="proQuickOpen" title="Abrir arquivo · Ctrl+P">⌕ <span>Buscar arquivo</span></button><button id="proPreviewOpen" class="pro-accent">↗ <span>Abrir prévia</span></button><button id="proExit">← <span>Editor visual</span></button></div></header>
   <div class="pro-work"><aside class="pro-explorer"><div class="pro-side-title">Explorador</div><label class="pro-page-label">Página <select id="proPage"></select></label>
   <div class="pro-folder">⌄ &nbsp; src</div><div class="pro-files" role="tablist">${files.map(f=>`<button data-file="${f.key}" role="tab"><i class="pro-file-icon pro-${f.icon.toLowerCase()}">${f.icon}</i>${f.name}</button>`).join('')}</div>
   <div class="pro-help"><b>Atalhos</b><span>Ctrl / ⌘ + P · Buscar</span><span>Ctrl / ⌘ + S · Salvar</span><span>Ctrl / ⌘ + Shift + F · Formatar</span></div></aside>
   <main class="pro-editor"><div class="pro-tabbar"><strong id="proFileName"></strong><button id="proVisualToggle" aria-pressed="false">◫ Visual</button><span>Editor de código</span><button id="proFormat">Formatar</button></div><div id="proCode"></div></main>
   <aside class="pro-inspector" id="proInfoPanel"><div class="pro-side-title">Prévia ao vivo</div><div class="pro-card"><div class="pro-card-icon">↗</div><strong>Janela independente</strong><p>Arraste a janela para outro monitor e use o botão de tela cheia nela.</p><button id="proReconnect" class="pro-accent">Abrir janela</button></div>
   <div class="pro-connection"><i></i><span id="proStatus" role="status" aria-live="polite" data-state="idle">Aguardando janela</span></div>
   <p class="pro-tip">CSS atualiza sem recarregar a página. Alterações em HTML e JavaScript recarregam a prévia.</p></aside><aside id="proVisualPanel" class="pro-visual-panel" hidden></aside></div>
   <footer class="pro-statusbar"><span class="pro-connection"><i></i> <span id="proSaveState">Salvo</span></span><span id="proPosition">Ln 1, Col 1</span><span id="proLanguage">HTML</span><span>UTF-8</span><span id="proStatusCompact" role="status" aria-live="polite">Aguardando prévia</span></footer>
   <div class="pro-quick" id="proQuick" hidden><div><input id="proQuickSearch" placeholder="Buscar arquivo…" aria-label="Buscar arquivo"><div id="proQuickList"></div><button id="proQuickClose">Fechar</button></div></div>`;
  document.body.append(root);document.body.classList.add('nv-pro-active');
  $('#proProjectName').textContent=p.name||'Projeto';pageOptions();mountEditor();
  function toggleVisual(on){
   visualOpen=on;root.classList.toggle('pro-visual-open',on);$('#proVisualPanel').hidden=!on;
   $('#proInfoPanel').hidden=on;$('#proVisualToggle').setAttribute('aria-pressed',String(on));visual?.show(on);
  }
  visual=createVisual($('#proVisualPanel'),{
   getSource:()=>page().code||'',getCss:()=>page().css||'',onSelect:locate,close:()=>toggleVisual(false),
   replace:(from,to,insert)=>{
    if(fileKey!=='code'){fileKey='code';mountEditor()}
    view.dispatch({changes:{from,to,insert},selection:{anchor:from}})
   }
  });
  $('#proVisualToggle').onclick=()=>toggleVisual(!visualOpen);
  root.querySelectorAll('[data-file]').forEach(b=>b.onclick=()=>chooseFile(b.dataset.file));
  $('#proPage').onchange=e=>{flush();pageId=e.target.value;lastSent=null;mountEditor();visual?.update('code');visual?.update('css');sendPreview()};
  $('#proExit').onclick=()=>leave(true);$('#proFormat').onclick=formatFile;
  const reconnect=()=>{openPopup();if(popup&&!popup.closed&&lastSent)sendPreview()};
  $('#proPreviewOpen').onclick=reconnect;$('#proReconnect').onclick=reconnect;
  $('#proQuickOpen').onclick=openQuick;$('#proQuickClose').onclick=closeQuick;$('#proQuickSearch').oninput=filterQuick;
  root.addEventListener('keydown',e=>{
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
