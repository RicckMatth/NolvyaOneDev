/* Studio-only layout preferences. Project content and save operations stay in app.js. */
(()=>{
 'use strict';
 const $=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)];
 const editor=$('#editorView'),layout=$('.editor-layout'),peek=$('#deskPeek'),frame=$('#deskReadFrame'),more=$('.desk-more'),mobile=matchMedia('(max-width:900px)');
 const parts=['files','code','peek'],tabs=all('.editor-tabs .editor-tab'),toTab=t=>tabs.find(b=>b.dataset.editorTab===t)?.click(),activeTab=()=>tabs.find(b=>b.classList.contains('active'))?.dataset.editorTab;
 const key='nolvya.studio.layout.v1';
 let prefs={files:true,code:true,peek:true,fileWidth:218,previewWidth:42},one='code',timer,prev=null,lastProject=null,openPaths=[];
 try{const x=JSON.parse(localStorage.getItem(key)||'{}');for(const k of parts)if(typeof x[k]==='boolean')prefs[k]=x[k];if(!parts.some(k=>prefs[k]))prefs.code=true;for(const k of ['fileWidth','previewWidth'])if(Number.isFinite(x[k]))prefs[k]=x[k]}catch{}
 const persist=()=>{try{localStorage.setItem(key,JSON.stringify(prefs))}catch{}};
 const grips=[$('#deskFileGrip'),$('#deskPreviewGrip')],buttons=all('[data-desk-panel]'),consoleBox=$('#previewConsole'),consoleLog=$('#previewConsoleLog'),consoleTab=$('#deskConsoleTab');
 function sizes(){const width=layout.clientWidth||innerWidth;const vals=[Math.round(Math.max(150,Math.min(width*.32,prefs.fileWidth))),Math.round(Math.max(22,Math.min(62,prefs.previewWidth)))];
  layout.style.setProperty('--files-width',vals[0]+'px');layout.style.setProperty('--peek-width',vals[1]+'%');
  grips.forEach((g,i)=>{g.setAttribute('aria-valuemin',i?'22':'150');g.setAttribute('aria-valuemax',i?'62':String(Math.floor(width*.32)));g.setAttribute('aria-valuenow',vals[i]);g.setAttribute('aria-valuetext',vals[i]+(i?'%':' px'))});
 }
 function updatePeek(force=false){
  clearTimeout(timer);
  if(layout.dataset.peek!=='on'||layout.dataset.tab!=='code'||layout.dataset.live==='on'||!editor.classList.contains('active')){if(prev!==null){frame.removeAttribute('srcdoc');prev=null}return}
  const p=window.NolvyaBridge?.get();if(!p)return;
  const snap=JSON.stringify([p.id,p.code,p.css,p.fileTree]);if(!force&&snap===prev)return;
  prev=snap;frame.srcdoc=window.NolvyaWorkspaceUI.readingPreview(p);
 }
 function renderTabs(){
  const p=window.NolvyaBridge?.get(),current=window.NolvyaBridge?.currentFile(),host=$('#osCodeTabs');if(!p||p.repoWorkspace||!host)return;
  const rank={code:0,css:1,js:2};const valid=window.NolvyaFiles.entries(p).sort((a,b)=>(rank[a.slot]??3)-(rank[b.slot]??3)||a.path.localeCompare(b.path)).map(f=>f.path);
  openPaths=openPaths.filter(x=>valid.includes(x));
  if(!openPaths.length)openPaths=valid.slice(0,3);
  if(current&&valid.includes(current)&&!openPaths.includes(current)){openPaths.push(current);if(openPaths.length>6)openPaths.shift()}
  const signature=JSON.stringify([openPaths,current]);updateCodeStatus();if(host.dataset.signature===signature)return;host.dataset.signature=signature;host.replaceChildren();
  for(const path of openPaths){const b=document.createElement('button');b.type='button';b.className='os-code-tab';b.textContent=path.split('/').at(-1);b.title=path;b.setAttribute('aria-current',String(path===current));b.onclick=()=>{window.NolvyaBridge.selectFile(path);renderTabs()};host.append(b)}
 }
 function updateCodeStatus(){
  const p=window.NolvyaBridge?.get(),current=window.NolvyaBridge?.currentFile(),entry=p&&current?window.NolvyaFiles.find(p,current):null;
  const name=current?.split('.').at(-1)?.toUpperCase()||'Arquivo';
  $('#osCodeStatus').textContent=entry?.kind==='text'?name+' · UTF-8 · '+$('#codeEditor').value.split('\n').length+' linha(s)':entry?'Arquivo binário · preservado no ZIP':'Nenhum arquivo selecionado'
 }
 function updateGutter(){
  const field=$('#codeEditor'),host=$('#osPlainGutter>div');if(!field.clientHeight)return;
  const lh=parseFloat(getComputedStyle(field).lineHeight)||20,start=Math.floor(field.scrollTop/lh),total=field.value.split('\n').length,visible=Math.ceil(field.clientHeight/lh)+2;
  host.textContent=Array.from({length:Math.max(0,Math.min(visible,total-start))},(_,i)=>String(start+i+1)).join('\n');
  host.style.lineHeight=lh+'px';host.style.transform='translateY('+(-field.scrollTop%lh)+'px)';
 }
 function fitPreviewDevice(){
  const stage=$('.nv-preview-stage'),select=$('#previewDevice'),device=({desktop:[1366,768],tablet:[768,1024],mobile:[390,844]})[select.value];
  stage.dataset.device=select.value;
  if(!device||!stage.clientWidth||!stage.clientHeight)return;
  const css=getComputedStyle(stage),px=parseFloat(css.paddingLeft)+parseFloat(css.paddingRight),py=parseFloat(css.paddingTop)+parseFloat(css.paddingBottom);
  const w=stage.clientWidth-px,h=stage.clientHeight-py,scale=Math.max(.01,Math.min(1,w/device[0],h/device[1]));
  stage.style.setProperty('--device-width',device[0]+'px');stage.style.setProperty('--device-height',device[1]+'px');stage.style.setProperty('--device-scale',String(scale));
  stage.style.setProperty('--device-left',Math.max(0,(stage.clientWidth-device[0]*scale)/2)+'px');stage.style.setProperty('--device-top',Math.max(0,(stage.clientHeight-device[1]*scale)/2)+'px');
 }
 function sync(){
  const tab=activeTab(),inEditor=editor.classList.contains('active');
  document.body.classList.toggle('desk-editing',inEditor);layout.dataset.tab=tab||'visual';
  if(!inEditor){document.body.classList.remove('os-editor-window');windowState(false)}
  const id=window.NolvyaBridge?.get()?.id;
  if(id!==lastProject){one='code';lastProject=id;openPaths=[]}
  const on=Object.fromEntries(parts.map(k=>[k,tab==='code'&&(mobile.matches?one===k:prefs[k])]));
  for(const k of parts)layout.dataset[k]=on[k]?'on':'off';
  layout.dataset.mobilePanel=mobile.matches?(one==='console'?'console':tab==='preview'?'peek':tab==='code'?one:tab):'desktop';
  buttons.forEach(b=>{const k=b.dataset.deskPanel;b.setAttribute('aria-pressed',String(on[k]));b.disabled=!mobile.matches&&on[k]&&Object.values(on).filter(Boolean).length===1});
  more.querySelector('summary').setAttribute('aria-label',tab==='backend'?'Mais opções do editor · Back-end':tab==='integrations'?'Mais opções do editor · Integrações':'Mais opções do editor');
  tabs.forEach(t=>t.setAttribute('aria-pressed',String(activeTab()===t.dataset.editorTab&&!(mobile.matches&&(one==='files'||one==='console')))));
  $('#deskMobileFiles').setAttribute('aria-pressed',String(mobile.matches?tab==='code'&&one==='files':on.files));
  consoleTab.setAttribute('aria-pressed',String(mobile.matches?one==='console':consoleBox.open&&(tab==='code'||tab==='preview')));
  sizes();updatePeek();renderTabs();updateGutter();fitPreviewDevice();window.NolvyaBridge?.paintEditorSave()
 }
 $('#deskMobileFiles').onclick=()=>{if(activeTab()!=='code')toTab('code');if(mobile.matches)one='files';else{prefs.files=true;persist()};sync();$('#deskMobileFiles').focus()};
 buttons.forEach(b=>b.onclick=()=>{
  const k=b.dataset.deskPanel;if(activeTab()!=='code')toTab('code');
  if(mobile.matches)one=k;else{if(!prefs[k]||parts.some(a=>a!==k&&prefs[a]))prefs[k]=!prefs[k];persist()}
  more.open=false;sync();
 });
 consoleTab.onclick=()=>{const wasOther=!['code','preview'].includes(activeTab());if(wasOther)toTab('code');if(mobile.matches){one='console';consoleBox.open=true}else consoleBox.open=wasOther||!consoleBox.open;sync();consoleTab.focus()};
 consoleBox.addEventListener('toggle',sync);
 function consoleStatus(){const errors=consoleLog.querySelectorAll('[data-level=error]').length,b=$('#osConsoleBadge');b.textContent=String(errors);b.hidden=errors===0;$('#osConsoleEmpty').hidden=consoleLog.children.length>0}
 new MutationObserver(consoleStatus).observe(consoleLog,{childList:true});consoleStatus();
 $('#osClearConsole').onclick=()=>{consoleLog.replaceChildren();$('#previewConsoleCount').textContent='0';consoleStatus()};
 function windowState(on){const btn=$('#osWindowToggle');btn.setAttribute('aria-pressed',String(on));btn.title=on?'Tela cheia':'Modo janela';btn.setAttribute('aria-label',btn.title);$('#osWindowMenu').textContent=btn.title}
 function toggleWindow(){const inMenu=more.contains(document.activeElement),on=document.body.classList.toggle('os-editor-window');windowState(on);more.open=false;sizes();if(inMenu)more.querySelector('summary').focus()}
 $('#osWindowToggle').onclick=toggleWindow;$('#osWindowMenu').onclick=toggleWindow;
 layout.querySelector('.file-panel').addEventListener('click',e=>{if(!e.target.closest('[data-file]:not([data-file=server])'))return;one='code';prefs.code=true;persist();sync();if(mobile.matches)tabs.find(t=>t.dataset.editorTab==='code')?.focus()});
 tabs.forEach(b=>b.addEventListener('click',()=>{if(b.dataset.editorTab==='code'){one='code';prefs.code=true;persist()}else if(b.dataset.editorTab==='preview')one='peek';else one=b.dataset.editorTab;sync()}));
 grips.forEach((g,i)=>{
  function move(px){const w=i?$('.os-editor-row').clientWidth:layout.clientWidth;if(!w)return;if(i)prefs.previewWidth=Math.max(22,Math.min(62,px/w*100));else prefs.fileWidth=Math.max(150,Math.min(w*.32,px));sizes()}
  g.addEventListener('pointerdown',e=>{if(e.button!==0)return;g.setPointerCapture(e.pointerId);layout.classList.add('desk-dragging');e.preventDefault();g.focus()});
  g.addEventListener('pointermove',e=>{if(!g.hasPointerCapture(e.pointerId))return;const b=(i?$('.os-editor-row'):layout).getBoundingClientRect();move(i?b.right-e.clientX:e.clientX-b.left)});
  g.addEventListener('lostpointercapture',()=>{layout.classList.remove('desk-dragging');persist()});
  g.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const w=i?$('.os-editor-row').clientWidth:layout.clientWidth,cur=i?w*prefs.previewWidth/100:prefs.fileWidth;move(e.key==='Home'?0:e.key==='End'?w:cur+(e.key==='ArrowRight'?1:-1)*(i?-1:1)*(e.shiftKey?48:12));persist()});
 });
 $('.editor-tabs').addEventListener('keydown',e=>{const v=[...$('.editor-tabs').querySelectorAll('button')].filter(b=>b.offsetWidth);const idx=v.indexOf(e.target);if(idx<0||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();let target=v[e.key==='Home'?0:e.key==='End'?v.length-1:(idx+(e.key==='ArrowRight'?1:-1)+v.length)%v.length];target.focus();target.click()});
 for(const item of all('#sidebar button')){const b=item.cloneNode(true);b.removeAttribute('id');b.removeAttribute('data-view');b.className=item.id==='osDockEditor'?'active':'';b.removeAttribute('aria-current');b.setAttribute('aria-label',item.textContent.trim());b.onclick=()=>{window.NolvyaBridge?.flush();if(item.id==='osDockEditor'){toTab('code');return}item.click();item.focus()};$('#osEditorDock').append(b);if(item.dataset.view){const n=document.createElement('button');n.type='button';n.textContent=item.textContent.trim();n.onclick=()=>{more.open=false;item.click();item.focus()};$('#deskNav').append(n)}}
 $('#deskTheme').onchange=e=>{const p=$('#workspaceTheme');p.value=e.target.value;p.dispatchEvent(new Event('change'))};
 all('[data-secondary-tab]').forEach(b=>b.onclick=()=>{toTab(b.dataset.secondaryTab);more.open=false;more.querySelector('summary').focus()});
 const commands=[['formatCode','Formatar arquivo'],['formatProject','Formatar projeto'],['updatePreview','Abrir prévia interativa'],['resetCode','Restaurar exemplo'],['nvIndent','Inserir dois espaços'],['explainBtn','Explicar trecho']];
 for(const [id,label] of commands){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=()=>{more.open=false;$('#'+id)?.click();more.querySelector('summary').focus()};$('#deskCommands').append(b)}
 document.addEventListener('click',e=>{if(!more.contains(e.target))more.open=false});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&more.open){more.open=false;more.querySelector('summary').focus()}});
 function labelCode(){const c=$('#cmEditor .cm-content');if(c&&!c.hasAttribute('aria-label'))c.setAttribute('aria-label','Editor de código do projeto')}
 new MutationObserver(labelCode).observe($('#codePane'),{childList:true,subtree:true});labelCode();
 new MutationObserver(()=>{renderTabs();updateGutter()}).observe($('#files'),{childList:true});
 new MutationObserver(()=>window.NolvyaBridge?.paintEditorSave()).observe($('#saveLabel'),{childList:true,subtree:true,characterData:true});
 $('#codeEditor').addEventListener('input',()=>{updateGutter();updateCodeStatus();clearTimeout(timer);timer=setTimeout(updatePeek,275)});$('#codeEditor').addEventListener('scroll',updateGutter);new ResizeObserver(updateGutter).observe($('#codeEditor'));new ResizeObserver(fitPreviewDevice).observe($('.nv-preview-stage'));
 $('#previewDevice').addEventListener('change',e=>{frame.dataset.device=e.target.value;$('#liveFrame').dataset.device=e.target.value;fitPreviewDevice()});
 $('#previewReload').addEventListener('click',()=>{if(layout.dataset.live!=='on')updatePeek(true)});
 new MutationObserver(sync).observe(editor,{attributes:true,attributeFilter:['class']});new MutationObserver(sync).observe($('.editor-tabs'),{subtree:true,attributes:true,attributeFilter:['class']});
 mobile.addEventListener('change',()=>{one=activeTab()==='preview'?'peek':'code';sync()});new ResizeObserver(sizes).observe(layout);sync();
 window.NolvyaStudioLayout=Object.freeze({
  showPeek(){prefs.peek=true;persist();one='peek';sync()},
  showMobilePreview(){if(mobile.matches){one='peek';sync()}}
 });
})();
