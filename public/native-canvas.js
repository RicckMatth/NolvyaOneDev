(()=>{
 'use strict';
 const ids=new Set(['traco','grao','terra','rota','ritmo','mesa','fluxo','codigo','forma','encontro']);
 const containers=new Set(['BODY','DIV','SECTION','MAIN','ARTICLE','HEADER','FOOTER','ASIDE','NAV','FORM','FIELDSET','UL','OL','LI','LABEL','DETAILS','FIGURE','FIGCAPTION','TD','TH','TR','TBODY','THEAD','BLOCKQUOTE']);
 const ignored=new Set(['SCRIPT','STYLE','LINK','META','TITLE','NOSCRIPT']);
 const styles=['display','position','width','height','maxWidth','minHeight','margin','padding','gap','flexDirection','justifyContent','alignItems','gridTemplateColumns','fontSize','fontWeight','textAlign','color','backgroundColor','border','borderRadius','boxShadow','opacity','transform','transition'];
 const labels=['Exibição','Posição','Largura','Altura','Largura máxima','Altura mínima','Margem','Espaçamento interno','Gap','Direção flex','Distribuição','Alinhamento','Colunas grid','Tamanho da fonte','Peso da fonte','Alinhamento do texto','Cor do texto','Cor de fundo','Borda','Arredondamento','Sombra','Opacidade','Transformação','Transição'];
 const choices={display:['','block','inline','inline-block','flex','grid','none'],position:['','static','relative','absolute','fixed','sticky'],flexDirection:['','row','column','row-reverse','column-reverse'],justifyContent:['','start','center','end','space-between','space-around'],alignItems:['','start','center','end','stretch'],textAlign:['','left','center','right','justify']};
 let project=null,save=null,frame=null,selected=null,root=null,timer=null,dirty=false,undo=[],redo=[],dragId=null,tab='blocks';
 let liveTimer=null,livePending=false,liveField=null,liveRecorded=false;
 const advanced=new WeakSet(),backups=new WeakMap();
 const $=s=>root.querySelector(s);
 const parse=s=>new DOMParser().parseFromString(s||'','text/html');
 const state=()=>({code:project.code,css:project.css||'',js:project.js||'',gjs:project.gjs});
 const catalog=()=>window.NolvyaElements||[];
 function flush(){commitLive();if(timer){clearTimeout(timer);timer=null}if(dirty&&save){dirty=false;save()}}
 function remember(){commitLive();undo.push(state());if(undo.length>60)undo.shift();redo=[]}
 function changed(updateControls=true){dirty=true;clearTimeout(timer);timer=setTimeout(flush,350);if(updateControls)refresh();else if(root){$('#nvUndo').disabled=!undo.length;$('#nvRedo').disabled=!redo.length}}
 function elements(doc){return [...doc.body.querySelectorAll('*')].filter(n=>!ignored.has(n.tagName))}
 function serialize(updateControls=true){
  const doc=parse(project.code),body=frame.contentDocument?.body;if(!body)return;
  const copy=body.cloneNode(true);copy.querySelectorAll('[data-nv-selected],[data-nv-drop]').forEach(n=>{n.removeAttribute('data-nv-selected');n.removeAttribute('data-nv-drop')});
  doc.body.innerHTML=copy.innerHTML;
  project.code='<!doctype html>\n'+doc.documentElement.outerHTML;delete project.gjs;changed(updateControls);
 }
 function select(el){
  commitLive();liveField=null;liveRecorded=false;
  const doc=frame?.contentDocument;if(!doc)return;
  if(selected)selected.removeAttribute('data-nv-selected');
  selected=el&&el!==doc.body&&el!==doc.documentElement&&!ignored.has(el.tagName)?el:null;
  if(selected)selected.setAttribute('data-nv-selected','');
  refresh();if(tab==='layers')layers();
 }
 function refresh(){
  if(!root)return;
  $('#nvUndo').disabled=!undo.length;$('#nvRedo').disabled=!redo.length;
  $('#nvSelection').textContent=selected?'<'+selected.tagName.toLowerCase()+'> selecionado':'Nenhum elemento selecionado';
  root.querySelectorAll('[data-edit]').forEach(b=>b.disabled=!selected);
  $('#nvApply').disabled=!selected;
  $('#nvPosition').disabled=!selected;
  $('#nvPosition option[value="inside"]').disabled=!selected||!containers.has(selected.tagName);
  if(!selected)$('#nvPosition').value='root';
  else $('#nvPosition').value=containers.has(selected.tagName)?'inside':'after';
  const text=$('#nvText');text.disabled=!selected||selected.children.length>0||['IMG','INPUT','BR','HR','VIDEO','AUDIO','SOURCE','AREA','EMBED'].includes(selected.tagName);
  text.value=text.disabled?'':selected.textContent||'';
  $('#nvTextHint').textContent=selected?.children.length?'Selecione um elemento de texto para editar seu conteúdo.':'Texto do elemento selecionado.';
  root.querySelectorAll('[data-style]').forEach(el=>{
   el.disabled=!selected;const value=selected?.style[el.dataset.style]||'';
   if(el.tagName==='SELECT'&&value&&![...el.options].some(o=>o.value===value))el.add(new Option(value,value));
   el.value=value;
  });
  root.querySelectorAll('[data-attr]').forEach(el=>{el.disabled=!selected;el.value=selected?.getAttribute(el.dataset.attr)||''});
 }
 function render(){
  selected=null;refresh();
  const doc=parse(project.code);
  doc.querySelectorAll('link[rel=stylesheet]').forEach(n=>{if(/(^|\/)styles\.css(?:\?|$)/.test(n.getAttribute('href')||''))n.remove()});
  const style=doc.createElement('style');style.textContent=project.css||'';doc.head.append(style);
  const marker=doc.createElement('style');marker.textContent='[data-nv-selected]{outline:2px solid #315cf5!important;outline-offset:1px!important}[data-nv-drop]{outline:3px dashed #19a77d!important}';doc.head.append(marker);
  frame.onload=()=>{
   if(!frame||!project)return;const d=frame.contentDocument;if(!d)return;
   d.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();const el=e.target?.closest?.('body *');if(el)select(el)},true);
   d.addEventListener('submit',e=>e.preventDefault(),true);
   d.addEventListener('dragover',e=>{if(!dragId)return;e.preventDefault();e.dataTransfer.dropEffect='copy';d.querySelectorAll('[data-nv-drop]').forEach(n=>n.removeAttribute('data-nv-drop'));const n=e.target?.closest?.('body *');if(n)n.setAttribute('data-nv-drop','')},true);
   d.addEventListener('dragleave',()=>d.querySelectorAll('[data-nv-drop]').forEach(n=>n.removeAttribute('data-nv-drop')),true);
   d.addEventListener('drop',e=>{if(!dragId)return;e.preventDefault();const id=dragId;dragId=null;d.querySelectorAll('[data-nv-drop]').forEach(n=>n.removeAttribute('data-nv-drop'));const target=e.target?.closest?.('body *');insertAt(id,target, target&&containers.has(target.tagName)?'inside':target?'after':'root')},true);
   if(tab==='layers')layers();
  };
  frame.srcdoc='<!doctype html>'+doc.documentElement.outerHTML;
 }
 function insertAt(id,target=selected,position=$('#nvPosition').value){
  const item=catalog().find(x=>x.id===id),d=frame?.contentDocument;if(!item||!d)return;
  const tpl=d.createElement('template');tpl.innerHTML=item.html.trim();const node=tpl.content.firstElementChild;if(!node)return;
  remember();
  if(position==='root'||!target||!d.body.contains(target))d.body.append(node);
  else if(position==='inside'&&containers.has(target.tagName))target.append(node);
  else if(position==='before')target.before(node);
  else target.after(node);
  select(node);serialize();node.scrollIntoView({block:'nearest'});
 }
 function restore(s){Object.assign(project,s);if(!s.gjs)delete project.gjs;changed();render()}
 function action(kind){
  if(!selected)return;
  const el=selected,parent=el.parentElement;if(!parent)return;
  if(kind==='parent'){select(parent);return}
  if(kind==='up'&&!el.previousElementSibling||kind==='down'&&!el.nextElementSibling)return;
  if(kind==='remove'&&!confirm('Excluir o elemento selecionado?'))return;
  remember();
  if(kind==='up')parent.insertBefore(el,el.previousElementSibling);
  if(kind==='down')parent.insertBefore(el.nextElementSibling,el);
  if(kind==='duplicate'){const copy=el.cloneNode(true);copy.removeAttribute('data-nv-selected');copy.removeAttribute('id');copy.querySelectorAll('[id]').forEach(n=>n.removeAttribute('id'));el.after(copy);select(copy)}
  if(kind==='remove'){select(null);el.remove()}
  serialize();if(tab==='layers')layers();
 }
 function blocks(){
  const q=$('#nvSearch').value.trim().toLocaleLowerCase('pt-BR'),box=$('#nvBlocks');box.replaceChildren();
  const list=catalog().filter(x=>(x.label+' '+x.id+' '+x.group).toLocaleLowerCase('pt-BR').includes(q));
  for(const group of [...new Set(list.map(x=>x.group))]){
   const heading=document.createElement('h4');heading.textContent=group;box.append(heading);
   const grid=document.createElement('div');grid.className='nv-block-grid';box.append(grid);
   list.filter(x=>x.group===group).forEach(item=>{
    const b=document.createElement('button');b.type='button';b.textContent=item.label;b.draggable=true;b.title='Inserir '+item.label;
    b.onclick=()=>insertAt(item.id);
    b.ondragstart=e=>{dragId=item.id;e.dataTransfer.setData('text/plain',item.label);e.dataTransfer.effectAllowed='copy'};
    b.ondragend=()=>{dragId=null;frame?.contentDocument?.querySelectorAll('[data-nv-drop]').forEach(n=>n.removeAttribute('data-nv-drop'))};
    grid.append(b);
   });
  }
  if(!list.length)box.textContent='Nenhum elemento encontrado.';
 }
 function layers(){
  const box=$('#nvLayers'),d=frame?.contentDocument;if(!d)return;box.replaceChildren();
  elements(d).forEach(n=>{
   const b=document.createElement('button');b.type='button';let depth=0;for(let p=n.parentElement;p&&p!==d.body;p=p.parentElement)depth++;
   b.style.paddingLeft=(8+Math.min(depth,8)*12)+'px';b.textContent=n.tagName.toLowerCase()+(n.id?' #'+n.id:'');b.classList.toggle('selected',n===selected);
   b.onclick=()=>{select(n);n.scrollIntoView({block:'nearest'})};box.append(b);
  });
 }
 function switchTab(name){tab=name;root.querySelectorAll('[data-nv-tab]').forEach(b=>b.classList.toggle('selected',b.dataset.nvTab===name));root.querySelectorAll('[data-nv-pane]').forEach(p=>p.hidden=p.dataset.nvPane!==name);if(name==='layers')layers()}
 function commitLive(){
  if(liveTimer){clearTimeout(liveTimer);liveTimer=null}
  if(!livePending)return;
  livePending=false;if(project&&frame?.contentDocument)serialize(false);
 }
 function liveStyle(el){
  if(!selected)return;
  const key=el.dataset.style,cssKey=key.replace(/[A-Z]/g,c=>'-'+c.toLowerCase()),value=el.value.trim();
  const valid=!value||CSS.supports(cssKey,value);
  el.setAttribute('aria-invalid',String(!valid));
  if(!valid)return;
  const probe=document.createElement('span').style;probe.setProperty(cssKey,value);
  const normalized=probe.getPropertyValue(cssKey);
  if(selected.style.getPropertyValue(cssKey)===normalized)return;
  if(liveField!==el){commitLive();liveField=el;liveRecorded=false}
  if(!liveRecorded){remember();liveRecorded=true}
  if(value)selected.style.setProperty(cssKey,value);else selected.style.removeProperty(cssKey);
  livePending=true;clearTimeout(liveTimer);liveTimer=setTimeout(commitLive,250);
 }
 function apply(){
  if(!selected)return;commitLive();remember();
  if(!$('#nvText').disabled)selected.textContent=$('#nvText').value;
  root.querySelectorAll('[data-attr]').forEach(el=>{
   const key=el.dataset.attr,val=el.value.trim();
   if((key==='href'||key==='src')&&/^(?:javascript|vbscript):/i.test(val))return;
   if(val)selected.setAttribute(key,val);else selected.removeAttribute(key);
  });
  serialize();if(tab==='layers')layers();
 }
 function createRoot(){
  root=document.createElement('section');root.id='nvNativeCanvas';root.className='nv-native';
  root.innerHTML='<div class="nv-native-bar"><strong>Editor visual</strong><label>Dispositivo <select id="nvDevice"><option value="fit">Desktop</option><option value="tablet">Tablet</option><option value="mobile">Celular</option></select></label><button id="nvUndo">↶ Desfazer</button><button id="nvRedo">↷ Refazer</button><button id="nvRestore">Restaurar modelo</button><button id="nvAdvanced">Editor avançado</button></div><div class="nv-native-grid"><div class="nv-native-stage"><iframe title="Página em edição" sandbox="allow-same-origin"></iframe></div><aside class="nv-native-panel"><div class="nv-native-tabs"><button data-nv-tab="blocks">Elementos</button><button data-nv-tab="styles">Estilos</button><button data-nv-tab="layers">Camadas</button></div><div data-nv-pane="blocks"><label>Buscar elemento<input id="nvSearch" type="search" placeholder="Ex. div, botão, formulário"></label><label>Inserir em<select id="nvPosition"><option value="root">Final da página</option><option value="inside">Dentro do selecionado</option><option value="before">Antes do selecionado</option><option value="after">Depois do selecionado</option></select></label><small>Clique para inserir ou arraste para a página.</small><div id="nvBlocks"></div></div><div data-nv-pane="styles" hidden><strong id="nvSelection" role="status"></strong><div class="nv-native-actions"><button data-edit="parent">Pai</button><button data-edit="up">Antes</button><button data-edit="down">Depois</button><button data-edit="duplicate">Duplicar</button><button data-edit="remove">Excluir</button></div><label>Texto<textarea id="nvText" rows="3"></textarea></label><small id="nvTextHint"></small><details><summary>Atributos HTML</summary><div id="nvAttrs"></div></details><details open><summary>CSS do elemento · ao vivo</summary><small>As mudanças válidas aparecem enquanto você digita.</small><div id="nvStyles"></div></details><button id="nvApply" class="nv-apply">Aplicar texto e atributos</button><label>Imagem do computador<input id="nvUpload" type="file" accept="image/png,image/jpeg,image/webp,image/gif"></label><small>Imagens de até 2 MB ficam no projeto.</small></div><div data-nv-pane="layers" hidden><p>Selecione um elemento na estrutura da página.</p><div id="nvLayers"></div></div></aside></div>';
  document.querySelector('#engineStudio').before(root);frame=$('iframe');
  const styleBox=$('#nvStyles');styles.forEach((key,i)=>{
   const l=document.createElement('label');l.textContent=labels[i]+' · '+key;
   const el=document.createElement(choices[key]?'select':'input');el.dataset.style=key;
   if(choices[key])choices[key].forEach(v=>el.add(new Option(v||'Padrão',v)));else el.placeholder='Valor CSS';
   el.addEventListener('focus',()=>{commitLive();liveField=el;liveRecorded=false});
   el.addEventListener('input',()=>liveStyle(el));el.addEventListener('change',()=>liveStyle(el));
   el.addEventListener('blur',()=>{commitLive();liveField=null;liveRecorded=false;el.removeAttribute('aria-invalid')});
   l.append(el);styleBox.append(l);
  });
  ['id','class','title','href','src','alt','name','placeholder'].forEach(key=>{const l=document.createElement('label');l.textContent=key;const el=document.createElement('input');el.dataset.attr=key;l.append(el);$('#nvAttrs').append(l)});
  root.querySelectorAll('[data-nv-tab]').forEach(b=>b.onclick=()=>switchTab(b.dataset.nvTab));
  root.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>action(b.dataset.edit));
  $('#nvSearch').oninput=blocks;$('#nvDevice').onchange=e=>{frame.dataset.device=e.target.value};
  $('#nvApply').onclick=apply;
  $('#nvAdvanced').onclick=()=>{
   if(!window.NolvyaEngine){alert('O editor avançado não carregou.');return}
   if(!confirm('O editor avançado pode reorganizar o HTML ao salvar. Uma cópia da versão atual ficará disponível nesta sessão. Continuar?'))return;
   const p=project,onSave=save;flush();
   backups.set(p,JSON.parse(JSON.stringify(state())));advanced.add(p);
   unmount();window.NolvyaTouch?.invalidate();mount(p,onSave);window.NolvyaEngine.tab('visual');
  };
  $('#nvUndo').onclick=()=>{if(undo.length){redo.push(state());restore(undo.pop())}};
  $('#nvRedo').onclick=()=>{if(redo.length){undo.push(state());restore(redo.pop())}};
  $('#nvRestore').onclick=async()=>{
   if(!confirm('Restaurar o modelo original? Você pode desfazer nesta sessão.'))return;
   const current=project;
   try{const r=await fetch('/preset-data/'+encodeURIComponent(current.presetId)+'.json');if(!r.ok)throw Error();const p=await r.json();if(project!==current)return;remember();restore({code:p.code,css:p.css,js:p.js||''})}catch{alert('Não foi possível carregar o modelo original.')}
  };
  $('#nvUpload').onchange=e=>{
   const file=e.target.files[0],current=project,target=selected;e.target.value='';if(!file)return;
   if(file.size>2*1024*1024){alert('Escolha uma imagem de até 2 MB.');return}
   const reader=new FileReader();reader.onload=()=>{
    if(project!==current||!frame?.contentDocument)return;
    remember();if(target?.tagName==='IMG'&&frame.contentDocument.body.contains(target)){target.src=reader.result;select(target)}
    else{const img=frame.contentDocument.createElement('img');img.src=reader.result;img.alt=file.name;img.style.maxWidth='100%';frame.contentDocument.body.append(img);select(img)}
    serialize();
   };reader.onerror=()=>alert('Não foi possível ler a imagem.');reader.readAsDataURL(file);
  };
  blocks();switchTab('blocks');
 }
 function removeAdvancedBar(){document.querySelector('#nvAdvancedBar')?.remove()}
 function advancedBar(p,onSave){
  removeAdvancedBar();const bar=document.createElement('div');bar.id='nvAdvancedBar';bar.className='nv-native-bar';
  const label=document.createElement('strong');label.textContent='Editor avançado';
  const back=document.createElement('button');back.textContent='Voltar ao editor visual';
  back.onclick=()=>{window.NolvyaEngine?.flush();window.NolvyaTouch?.invalidate();advanced.delete(p);mount(p,onSave)};
  const restore=document.createElement('button');restore.textContent='Recuperar versão anterior';
  restore.onclick=()=>{
   const backup=backups.get(p);if(!backup||!confirm('Recuperar a versão anterior ao editor avançado? As alterações feitas nele serão substituídas.'))return;
   window.NolvyaEngine?.flush();Object.assign(p,backup);if(!backup.gjs)delete p.gjs;
   onSave();window.NolvyaTouch?.invalidate();advanced.delete(p);mount(p,onSave);
  };
  bar.append(label,back,restore);document.querySelector('#engineStudio').before(bar);
 }
 function unmount(){flush();removeAdvancedBar();if(root){root.remove();root=null}const engine=document.querySelector('#engineStudio');if(engine)engine.style.display='';project=null;save=null;frame=null;selected=null;undo=[];redo=[];dragId=null}
 function mount(p,onSave){
  if(!p||!ids.has(p.presetId)){if(root)unmount();removeAdvancedBar();return false}
  unmount();
  if(advanced.has(p)){advancedBar(p,onSave);return false}
  project=p;save=onSave;createRoot();document.querySelector('#engineStudio').style.display='none';render();return true
 }
 window.NolvyaNative={mount,unmount,flush};
})();
