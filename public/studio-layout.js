/* Studio-only layout preferences. Project content and save operations stay in app.js. */
(()=>{
 'use strict';
 const $=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)];
 const editor=$('#editorView'),layout=$('.editor-layout'),peek=$('#deskPeek'),frame=peek.querySelector('iframe'),more=$('.desk-more'),mobile=matchMedia('(max-width:900px)');
 const parts=['files','code','peek'],tabs=all('.editor-tabs .editor-tab'),toTab=t=>tabs.find(b=>b.dataset.editorTab===t)?.click(),activeTab=()=>tabs.find(b=>b.classList.contains('active'))?.dataset.editorTab;
 const key='nolvya.studio.layout.v1';
 let prefs={files:true,code:true,peek:true,fileWidth:194,previewWidth:38},one='code',timer,prev=null,lastProject=null;
 try{const x=JSON.parse(localStorage.getItem(key)||'{}');for(const k of parts)if(typeof x[k]==='boolean')prefs[k]=x[k];if(!parts.some(k=>prefs[k]))prefs.code=true;for(const k of ['fileWidth','previewWidth'])if(Number.isFinite(x[k]))prefs[k]=x[k]}catch{}
 const persist=()=>{try{localStorage.setItem(key,JSON.stringify(prefs))}catch{}};
 const grips=[$('#deskFileGrip'),$('#deskPreviewGrip')],buttons=all('[data-desk-panel]');
 function sizes(){const width=layout.clientWidth||innerWidth;const vals=[Math.round(Math.max(150,Math.min(width*.32,prefs.fileWidth))),Math.round(Math.max(22,Math.min(62,prefs.previewWidth)))];
  layout.style.setProperty('--files-width',vals[0]+'px');layout.style.setProperty('--peek-width',vals[1]+'%');
  grips.forEach((g,i)=>{g.setAttribute('aria-valuemin',i?'22':'150');g.setAttribute('aria-valuemax',i?'62':String(Math.floor(width*.32)));g.setAttribute('aria-valuenow',vals[i]);g.setAttribute('aria-valuetext',vals[i]+(i?'%':' px'))});
 }
 function updatePeek(){
  clearTimeout(timer);
  if(layout.dataset.peek!=='on'||layout.dataset.tab!=='code'||!editor.classList.contains('active')){if(prev!==null){frame.removeAttribute('srcdoc');prev=null}return}
  const p=window.NolvyaBridge?.get();if(!p)return;
  const snap=JSON.stringify([p.id,p.code,p.css,p.fileTree]);if(snap===prev)return;
  prev=snap;frame.srcdoc=window.NolvyaWorkspaceUI.readingPreview(p);
 }
 function sync(){
  const tab=activeTab(),inEditor=editor.classList.contains('active');
  document.body.classList.toggle('desk-editing',inEditor);layout.dataset.tab=tab||'visual';
  const id=window.NolvyaBridge?.get()?.id;
  if(id!==lastProject){one='code';lastProject=id}
  const on=Object.fromEntries(parts.map(k=>[k,tab==='code'&&(mobile.matches?one===k:prefs[k])]));
  for(const k of parts)layout.dataset[k]=on[k]?'on':'off';
  buttons.forEach(b=>{const k=b.dataset.deskPanel;b.setAttribute('aria-pressed',String(on[k]));b.disabled=!mobile.matches&&on[k]&&Object.values(on).filter(Boolean).length===1});
  more.querySelector('summary').setAttribute('aria-label',tab==='backend'?'Mais opções do editor · Back-end':tab==='integrations'?'Mais opções do editor · Integrações':'Mais opções do editor');
  tabs.forEach(t=>t.setAttribute('aria-pressed',String(activeTab()===t.dataset.editorTab&&!(mobile.matches&&tab==='code'&&one==='files'))));
  $('#deskMobileFiles').setAttribute('aria-pressed',String(mobile.matches&&tab==='code'&&one==='files'));
  sizes();updatePeek();
 }
 $('#deskMobileFiles').onclick=()=>{if(activeTab()!=='code')toTab('code');one='files';sync();$('#deskMobileFiles').focus()};
 buttons.forEach(b=>b.onclick=()=>{
  const k=b.dataset.deskPanel;if(activeTab()!=='code')toTab('code');
  if(mobile.matches)one=k;else{if(!prefs[k]||parts.some(a=>a!==k&&prefs[a]))prefs[k]=!prefs[k];persist()}
  sync();
 });
 layout.querySelector('.file-panel').addEventListener('click',e=>{if(!e.target.closest('[data-file]:not([data-file=server])'))return;one='code';prefs.code=true;persist();sync();if(mobile.matches)tabs.find(t=>t.dataset.editorTab==='code')?.focus()});
 tabs.forEach(b=>b.addEventListener('click',()=>{if(b.dataset.editorTab==='code'){one='code';prefs.code=true;persist()}sync()}));
 grips.forEach((g,i)=>{
  function move(px){const w=layout.clientWidth;if(!w)return;if(i)prefs.previewWidth=Math.max(22,Math.min(62,px/w*100));else prefs.fileWidth=Math.max(150,Math.min(w*.32,px));sizes()}
  g.addEventListener('pointerdown',e=>{if(e.button!==0)return;g.setPointerCapture(e.pointerId);layout.classList.add('desk-dragging');e.preventDefault();g.focus()});
  g.addEventListener('pointermove',e=>{if(!g.hasPointerCapture(e.pointerId))return;const b=layout.getBoundingClientRect();move(i?b.right-e.clientX:e.clientX-b.left)});
  g.addEventListener('lostpointercapture',()=>{layout.classList.remove('desk-dragging');persist()});
  g.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const cur=i?layout.clientWidth*prefs.previewWidth/100:prefs.fileWidth;move(e.key==='Home'?0:e.key==='End'?layout.clientWidth:cur+(e.key==='ArrowRight'?1:-1)*(i?-1:1)*(e.shiftKey?48:12));persist()});
 });
 $('.editor-tabs').addEventListener('keydown',e=>{const v=[...$('.editor-tabs').querySelectorAll('button')].filter(b=>b.offsetWidth);const idx=v.indexOf(e.target);if(idx<0||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();let target=v[e.key==='Home'?0:e.key==='End'?v.length-1:(idx+(e.key==='ArrowLeft'?-1:1)+v.length)%v.length];target.focus();target.click()});
 for(const item of all('#sidebar .nav-item[data-view]')){const b=document.createElement('button');b.type='button';b.textContent=item.getAttribute('aria-label')||item.textContent.trim();b.onclick=()=>{more.open=false;item.click();$('#menuToggle').offsetWidth?$('#menuToggle').focus():$('.nv-main-rail-toggle')?.focus()};$('#deskNav').append(b)}
 $('#deskTheme').onchange=e=>{const p=$('#workspaceTheme');p.value=e.target.value;p.dispatchEvent(new Event('change'))};
 all('[data-secondary-tab]').forEach(b=>b.onclick=()=>{toTab(b.dataset.secondaryTab);more.open=false;more.querySelector('summary').focus()});
 const commands=[['formatCode','Formatar arquivo'],['formatProject','Formatar projeto'],['updatePreview','Abrir prévia interativa'],['resetCode','Restaurar exemplo'],['nvIndent','Inserir dois espaços'],['explainBtn','Explicar trecho']];
 for(const [id,label] of commands){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=()=>{more.open=false;$('#'+id)?.click();more.querySelector('summary').focus()};$('#deskCommands').append(b)}
 document.addEventListener('click',e=>{if(!more.contains(e.target))more.open=false});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&more.open){more.open=false;more.querySelector('summary').focus()}});
 function labelCode(){const c=$('#cmEditor .cm-content');if(c&&!c.hasAttribute('aria-label'))c.setAttribute('aria-label','Editor de código do projeto')}
 new MutationObserver(labelCode).observe($('#codePane'),{childList:true,subtree:true});labelCode();
 $('#codeEditor').addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(updatePeek,275)});
 new MutationObserver(sync).observe(editor,{attributes:true,attributeFilter:['class']});new MutationObserver(sync).observe($('.editor-tabs'),{subtree:true,attributes:true,attributeFilter:['class']});
 mobile.addEventListener('change',sync);new ResizeObserver(sizes).observe(layout);sync();
})();

