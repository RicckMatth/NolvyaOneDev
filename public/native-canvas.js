(()=>{
 'use strict';

 const containers=new Set(['BODY','DIV','SECTION','MAIN','ARTICLE','HEADER','FOOTER','ASIDE','NAV','FORM','FIELDSET','UL','OL','LI','LABEL','DETAILS','FIGURE','FIGCAPTION','TD','TH','TR','TBODY','THEAD','BLOCKQUOTE']);
 const ignored=new Set(['SCRIPT','STYLE','LINK','META','TITLE','NOSCRIPT']);
 const groups=[
  ['Layout',[['display','Exibição'],['position','Posição'],['top','Topo'],['right','Direita'],['bottom','Base'],['left','Esquerda'],['zIndex','Camada'],['width','Largura'],['height','Altura'],['minWidth','Largura mínima'],['maxWidth','Largura máxima'],['minHeight','Altura mínima'],['maxHeight','Altura máxima'],['overflow','Excesso']]],
  ['Espaçamento',[['margin','Margem'],['marginTop','Margem superior'],['marginRight','Margem direita'],['marginBottom','Margem inferior'],['marginLeft','Margem esquerda'],['padding','Espaçamento interno'],['paddingTop','Interno superior'],['paddingRight','Interno direito'],['paddingBottom','Interno inferior'],['paddingLeft','Interno esquerdo'],['gap','Gap']]],
  ['Flex e Grid',[['flexDirection','Direção flex'],['flexWrap','Quebra flex'],['flex','Flex'],['justifyContent','Distribuição'],['alignItems','Alinhamento'],['alignSelf','Alinhamento próprio'],['gridTemplateColumns','Colunas grid'],['gridTemplateRows','Linhas grid'],['gridColumn','Coluna']]],
  ['Tipografia',[['fontFamily','Fonte'],['fontSize','Tamanho'],['fontWeight','Peso'],['lineHeight','Altura da linha'],['letterSpacing','Espaçamento entre letras'],['textAlign','Alinhamento'],['textDecoration','Decoração'],['color','Cor do texto']]],
  ['Fundo',[['backgroundColor','Cor de fundo'],['backgroundImage','Imagem de fundo'],['backgroundSize','Tamanho da imagem'],['backgroundPosition','Posição da imagem'],['backgroundRepeat','Repetição']]],
  ['Movimento',[['animation','Animação'],['animationDuration','Duração'],['animationTimingFunction','Curva de tempo'],['animationDelay','Atraso'],['animationIterationCount','Repetições']]],
  ['Borda e efeitos',[['border','Borda'],['borderColor','Cor da borda'],['borderRadius','Arredondamento'],['boxShadow','Sombra'],['opacity','Opacidade'],['transform','Transformação'],['transition','Transição'],['filter','Filtro']]]
 ];
 const choices={display:['','block','inline','inline-block','flex','grid','none'],position:['','static','relative','absolute','fixed','sticky'],flexDirection:['','row','column','row-reverse','column-reverse'],justifyContent:['','start','center','end','space-between','space-around'],alignItems:['','start','center','end','stretch'],textAlign:['','left','center','right','justify']};
 let project=null,workspace=null,pageId='main',save=null,frame=null,selected=null,root=null,timer=null,dirty=false,undo=[],redo=[],dragId=null,tab='blocks';
 let liveTimer=null,livePending=false,liveField=null,liveRecorded=false,pickMode=null,pickMark=null,manip=null,manipEnabled=!matchMedia('(pointer: coarse)').matches;

 const $=s=>root.querySelector(s);
 const parse=s=>new DOMParser().parseFromString(s||'','text/html');
 const clone=x=>JSON.parse(JSON.stringify(x));
 const state=()=>({code:workspace.code,css:workspace.css||'',js:workspace.js||'',visualPages:clone(workspace.visualPages||[]),visualAssets:clone(workspace.visualAssets||[]),gjs:workspace.gjs,pageId});
 function activePage(){return pageId==='main'?workspace:workspace.visualPages?.find(p=>p.id===pageId)||workspace}
 function ensureWorkspace(p){
  if(!Array.isArray(p.visualPages))p.visualPages=[];
  if(!Array.isArray(p.visualAssets))p.visualAssets=[];
  if(p.gjs&&!p.visualLegacyGjs){
   p.visualLegacyGjs=clone(p.gjs);
   const pages=p.gjs.pages||[];
   const componentHtml=c=>{
    if(typeof c==='string')return c;
    if(!c||typeof c!=='object')return '';
    const tag=c.tagName||({text:'span',image:'img',link:'a',default:'div',wrapper:'div'}[c.type])||'div';
    if(!/^[a-z][a-z0-9-]*$/i.test(tag))return '';
    const el=document.createElement(tag),attrs={...(c.attributes||{})};
    if(c.classes?.length)attrs.class=c.classes.map(x=>typeof x==='string'?x:x.name||x.id||'').filter(Boolean).join(' ');
    if(c.style&&typeof c.style==='object')Object.assign(el.style,c.style);
    if(c.src)attrs.src=c.src;
    Object.entries(attrs).forEach(([k,v])=>{try{el.setAttribute(k,String(v))}catch{}});
    if(c.components){const children=Array.isArray(c.components)?c.components:[c.components];el.innerHTML=children.map(componentHtml).join('')}
    else if(c.content)el.innerHTML=String(c.content);
    return el.outerHTML
   };
   pages.slice(1).forEach((pg,i)=>{
    const c=pg.frames?.[0]?.component||pg.component;
    if(!c)return;
    const html=componentHtml(c),doc=new DOMParser().parseFromString(html,'text/html');
    const wrapper=doc.body.firstElementChild;if(wrapper)doc.body.innerHTML=wrapper.innerHTML;
    p.visualPages.push({id:'legacy-'+i,name:pg.name||'Página '+(i+2),code:'<!doctype html>\n'+doc.documentElement.outerHTML,css:p.css||'',js:p.js||''})
   });
   (p.gjs.assets||[]).forEach(a=>{if(a.src)p.visualAssets.push({src:a.src,name:a.name||'Imagem'})});
  }
 }
 function selectPage(id){pageId=id==='main'||workspace.visualPages.some(p=>p.id===id)?id:'main';project=activePage()}

 const catalog=()=>window.NolvyaElements||[];
 const cssName=k=>k.startsWith('--')?k:k.replace(/[A-Z]/g,c=>'-'+c.toLowerCase());
 function computed(){
  if(!selected||!frame?.contentWindow)return null;
  const marked=selected.hasAttribute('data-nv-selected');if(marked)selected.removeAttribute('data-nv-selected');
  try{
   const cs=frame.contentWindow.getComputedStyle(selected),values=new Map();
   for(let i=0;i<cs.length;i++)values.set(cs[i],cs.getPropertyValue(cs[i]));
   groups.forEach(([,rows])=>rows.forEach(([key])=>values.set(cssName(key),cs.getPropertyValue(cssName(key)))));
   return {getPropertyValue:k=>values.get(k)||'',*[Symbol.iterator](){yield* values.keys()}};
  }finally{if(marked)selected.setAttribute('data-nv-selected','')}
 }
 function flush(){commitLive();if(timer){clearTimeout(timer);timer=null}if(dirty&&save){dirty=false;save()}}
 function remember(){commitLive();undo.push(state());if(undo.length>60)undo.shift();redo=[]}
 function changed(updateControls=true){dirty=true;clearTimeout(timer);timer=setTimeout(flush,350);if(updateControls)refresh();else if(root){$('#nvUndo').disabled=!undo.length;$('#nvRedo').disabled=!redo.length}}
 function elements(doc){return [doc.body,...doc.body.querySelectorAll('*')].filter(n=>!ignored.has(n.tagName))}
 function serialize(updateControls=true){
  const doc=parse(project.code),body=frame.contentDocument?.body;if(!body)return;
  const copy=body.cloneNode(true);window.NolvyaVisualDocument?.thaw(copy);copy.removeAttribute('data-nv-selected');copy.querySelectorAll('[data-nv-selected],[data-nv-drop],[data-nv-pick],[data-nv-manip-selected]').forEach(n=>{n.removeAttribute('data-nv-selected');n.removeAttribute('data-nv-drop');n.removeAttribute('data-nv-pick');n.removeAttribute('data-nv-manip-selected')});
  doc.body.innerHTML=copy.innerHTML;
  [...doc.body.attributes].forEach(a=>doc.body.removeAttribute(a.name));
  [...copy.attributes].forEach(a=>doc.body.setAttribute(a.name,a.value));
  project.code='<!doctype html>\n'+doc.documentElement.outerHTML;delete workspace.gjs;changed(updateControls);
 }
 function select(el){
  commitLive();if(pickMode)cancelPick();liveField=null;liveRecorded=false;
  const doc=frame?.contentDocument;if(!doc)return;
  if(selected)selected.removeAttribute('data-nv-selected');
  selected=el&&el!==doc.documentElement&&!ignored.has(el.tagName)?el:null;
  if(selected)selected.setAttribute('data-nv-selected','');
  if(manipEnabled)manip?.select(selected);
  refresh();if(tab==='layers')layers();
  document.dispatchEvent(new Event('nv-guide-context'));
 }
 function refresh(){
  if(!root)return;
  $('#nvUndo').disabled=!undo.length;$('#nvRedo').disabled=!redo.length;
  $('#nvSelection').textContent=selected?'<'+selected.tagName.toLowerCase()+'> selecionado':'Nenhum elemento selecionado';
  const status=$('#nvStageStatus');if(status)status.textContent=selected?'<'+selected.tagName.toLowerCase()+'> selecionado':'Selecione um elemento';
  root.querySelectorAll('[data-edit]').forEach(b=>{
   b.disabled=!selected||selected.tagName==='BODY'&&['parent','up','down','duplicate','remove','html'].includes(b.dataset.edit)
  });
  $('#nvApply').disabled=!selected;
  $('#nvPosition').disabled=!selected;
  $('#nvPosition option[value="inside"]').disabled=!selected||!containers.has(selected.tagName);
  if(!selected)$('#nvPosition').value='root';
  else $('#nvPosition').value=containers.has(selected.tagName)?'inside':'after';
  const text=$('#nvText');text.disabled=!selected||selected.children.length>0||['IMG','INPUT','BR','HR','VIDEO','AUDIO','SOURCE','AREA','EMBED'].includes(selected.tagName);
  text.value=text.disabled?'':selected.textContent||'';
  $('#nvTextHint').textContent=selected?.children.length?'Selecione um elemento de texto para editar seu conteúdo.':'Texto do elemento selecionado.';
  refreshStyles();
  root.querySelectorAll('[data-attr]').forEach(el=>{el.disabled=!selected;el.value=selected?.getAttribute(el.dataset.attr)||''});
  $('#nvElementHtml').value=selected?.outerHTML.replace(/ data-nv-selected=""/g,'')||'';
  $('#nvElementHtml').disabled=!selected;
 }
 function refreshStyles(rebuild=true){
  if(!root)return;
  const cs=computed();
  root.querySelectorAll('[data-style]').forEach(el=>{
   el.disabled=!selected;if(el===document.activeElement)return;
   const value=cs?.getPropertyValue(cssName(el.dataset.style))||'';
   if(el.tagName==='SELECT'&&value&&![...el.options].some(o=>o.value===value))el.add(new Option(value,value));
   el.value=value;el.removeAttribute('aria-invalid');
  });
  root.querySelectorAll('[data-color-for]').forEach(b=>{
   b.disabled=!selected;const value=cs?.getPropertyValue(cssName(b.dataset.colorFor))||'';
   const match=value.match(/^rgba?\(\s*(\d+)[, ]+\s*(\d+)[, ]+\s*(\d+)/);
   if(match&&document.activeElement!==b)b._setColor?.('#'+match.slice(1,4).map(n=>Math.min(255,Number(n)).toString(16).padStart(2,'0')).join(''));
   else if(/^#[\da-f]{6}$/i.test(value))b._setColor?.(value);
  });
  root.querySelectorAll('[data-pick]').forEach(b=>b.disabled=!selected);
  if(rebuild&&$('#nvAllDetails').open)renderAll();
  if($('#nvRulesDetails').open)renderRules();
 }
 function renderAll(){
  const box=$('#nvAllStyles'),cs=computed(),query=$('#nvCssSearch').value.trim().toLowerCase();
  box.replaceChildren();if(!cs)return;
  const names=[...cs].filter(k=>!query||k.toLowerCase().includes(query)).sort();
  names.forEach(key=>{
   const label=document.createElement('label');label.textContent=key;
   const input=document.createElement('input');input.dataset.style=key;input.value=cs.getPropertyValue(key);input.spellcheck=false;
   bindStyle(input);label.append(input);box.append(label);
  });
  if(!names.length)box.textContent='Nenhuma propriedade encontrada.';
 }
 function renderRules(){
  const box=$('#nvRules');box.replaceChildren();if(!selected)return;
  const inline=document.createElement('pre');inline.textContent='Estilo inline\n'+(selected.style.cssText||'(vazio)');box.append(inline);
  const walk=rules=>{for(const rule of rules){
   if(rule.selectorText){try{if(selected.matches(rule.selectorText)){const pre=document.createElement('pre');pre.textContent=rule.cssText;box.append(pre)}}catch{}}
   else if(rule.cssRules){try{
    if(rule.media&&!frame.contentWindow.matchMedia(rule.conditionText).matches)continue;
    if(rule.constructor.name==='CSSSupportsRule'&&!frame.contentWindow.CSS.supports(rule.conditionText))continue;
    walk(rule.cssRules);
   }catch{}}
  }};
  for(const sheet of frame.contentDocument.styleSheets){if(sheet.ownerNode?.dataset.nvMarker!==undefined)continue;try{walk(sheet.cssRules)}catch{}}
 }
 function render(){
  manip?.destroy();manip=null;selected=null;refresh();
  const doc=parse(project.code);
  doc.querySelectorAll('meta[http-equiv]').forEach(n=>{if(n.httpEquiv.toLowerCase()==='refresh')n.remove()});
  doc.querySelectorAll('link[rel=stylesheet]').forEach(n=>{if(/(^|\/)styles\.css(?:\?|$)/.test(n.getAttribute('href')||''))n.remove()});
  const style=doc.createElement('style');style.textContent=project.css||'';doc.head.append(style);
  const marker=doc.createElement('style');marker.dataset.nvMarker='';marker.textContent='[data-nv-selected]{outline:2px solid #315cf5!important;outline-offset:1px!important}[data-nv-drop],[data-nv-pick]{outline:3px dashed #19a77d!important}html[data-nv-picking] *{cursor:crosshair!important}';doc.head.append(marker);
  frame.onload=()=>{
   if(!frame||!project)return;const d=frame.contentDocument;if(!d)return;
   manip=window.NolvyaManip.attach(d,{enabled:manipEnabled,
    onSelect:el=>{if(selected!==el)select(el)},
    onBefore:()=>remember(),onCommit:()=>serialize(),onUndo:undoAction,onRedo:redoAction,
    onDelete:el=>{if(el===selected&&el!==d.body){remember();select(null);el.remove();serialize()}}
   });
   d.addEventListener('click',e=>{root?.querySelector('.nv-more')?.removeAttribute('open');e.preventDefault();e.stopPropagation();const el=e.target?.closest?.('body *');if(pickMode){if(el)pickElement(el);return}if(el){select(el);switchTab('styles')}},true);
   d.addEventListener('mouseover',e=>{if(!pickMode)return;if(pickMark)pickMark.removeAttribute('data-nv-pick');pickMark=e.target?.closest?.('body *');if(pickMark)pickMark.setAttribute('data-nv-pick','')},true);
   d.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&pickMode)cancelPick();
    if(e.key==='Delete'&&!e.defaultPrevented&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.shiftKey&&!pickMode&&!e.target?.closest?.('input,textarea,select,[contenteditable]')&&selected&&selected!==d.body){
     e.preventDefault();remember();const el=selected;select(null);el.remove();serialize();
    }
   },true);
   d.addEventListener('submit',e=>e.preventDefault(),true);
   d.addEventListener('auxclick',e=>e.preventDefault(),true);
   d.addEventListener('dragover',e=>{if(!dragId)return;e.preventDefault();e.dataTransfer.dropEffect='copy';d.querySelectorAll('[data-nv-drop]').forEach(n=>n.removeAttribute('data-nv-drop'));const n=e.target?.closest?.('body *');if(n)n.setAttribute('data-nv-drop','')},true);
   d.addEventListener('dragleave',()=>d.querySelectorAll('[data-nv-drop]').forEach(n=>n.removeAttribute('data-nv-drop')),true);
   d.addEventListener('drop',e=>{if(!dragId)return;e.preventDefault();const id=dragId;dragId=null;d.querySelectorAll('[data-nv-drop]').forEach(n=>n.removeAttribute('data-nv-drop'));const target=e.target?.closest?.('body *');insertAt(id,target, target&&containers.has(target.tagName)?'inside':target?'after':'root')},true);
   if(tab==='layers')layers();
   document.dispatchEvent(new Event('nv-guide-context'));
  };
  $('#nvPageLabel').textContent=pageId==='main'?'Página inicial':project.name;
  window.NolvyaVisualDocument?.freeze(doc);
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
 function restore(s){
  const {pageId:id,gjs,...data}=s;Object.assign(workspace,data);if(gjs)workspace.gjs=gjs;else delete workspace.gjs;
  selectPage(id);changed();render();renderCollections()
 }
 function undoAction(){if(!undo.length)return false;redo.push(state());restore(undo.pop());return true}
 function redoAction(){if(!redo.length)return false;undo.push(state());restore(redo.pop());return true}
 function action(kind){
  if(!selected||selected.tagName==='BODY')return;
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
 function switchTab(name){tab=name;const section=$('#nvPanelSection');if(section)section.value=name;root.querySelectorAll('[data-nv-pane]').forEach(p=>p.hidden=p.dataset.nvPane!==name);if(name==='layers')layers();if(name==='assets'||name==='pages')renderCollections()}
 function bindStyle(el){
  el.addEventListener('focus',()=>{commitLive();liveField=el;liveRecorded=false});
  el.addEventListener('input',()=>liveStyle(el));el.addEventListener('change',()=>liveStyle(el));
  el.addEventListener('blur',()=>{
   commitLive();liveField=null;liveRecorded=false;el.removeAttribute('aria-invalid');
   requestAnimationFrame(()=>{if(root){refreshStyles(false);if($('#nvRulesDetails').open)renderRules()}});
  });
 }
 function setStyle(key,value){
  if(!selected)return;
  const name=cssName(key);if(value&&!CSS.supports(name,value))return;
  commitLive();if(selected.style.getPropertyValue(name)===value)return;
  remember();if(value)selected.style.setProperty(name,value);else selected.style.removeProperty(name);
  serialize();if($('#nvRulesDetails').open)renderRules();
 }
 function cancelPick(){
  if(pickMark)pickMark.removeAttribute('data-nv-pick');pickMark=null;pickMode=null;
  frame?.contentDocument?.documentElement.removeAttribute('data-nv-picking');
  if(root)$('#nvPickStatus').textContent='';
  manip?.setEnabled(manipEnabled);
 }
 function beginPick(key){
  if(!selected)return;commitLive();cancelPick();pickMode=key;
  frame.contentDocument.documentElement.setAttribute('data-nv-picking','');
  manip?.setEnabled(false);
  $('#nvPickStatus').textContent='Clique em outro elemento na página para copiar a cor. Esc cancela.';
 }
 function pickElement(el){
  const key=pickMode,d=frame.contentDocument;let value='';
  if(key==='backgroundColor'){
   for(let n=el;n;n=n.parentElement){
    const c=frame.contentWindow.getComputedStyle(n).backgroundColor;
    const transparent=c==='transparent'||/^rgba\([^)]*,\s*0(?:\.0+)?\s*\)$/.test(c)||/\/\s*0(?:\.0+)?\s*\)$/.test(c);
    if(c&&!transparent){value=c;break}
   }
  }else{
   const cs=frame.contentWindow.getComputedStyle(el);value=key==='borderColor'?cs.borderTopColor:cs.color;
  }
  cancelPick();
  if(value)setStyle(key,value);
  else $('#nvPickStatus').textContent='Nenhuma cor sólida encontrada. Use a pipeta da tela para imagens.';
 }
 async function screenPick(key){
  if(!selected||!window.EyeDropper)return;
  const target=selected;cancelPick();
  try{const result=await new window.EyeDropper().open();if(selected===target&&root)setStyle(key,result.sRGBHex)}
  catch{if(root)$('#nvPickStatus').textContent='Pipeta cancelada ou indisponível.'}
 }
 function commitLive(){
  if(liveTimer){clearTimeout(liveTimer);liveTimer=null}
  if(!livePending)return;
  livePending=false;if(project&&frame?.contentDocument)serialize(false);
 }
 function liveStyle(el){
  if(!selected||!el.dataset.style||!/^(-{2}[\w-]+|-?[a-zA-Z][\w-]*)$/.test(el.dataset.style))return;
  const key=el.dataset.style,cssKey=cssName(key),value=el.value.trim();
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
 function renderCollections(){
  if(!root||!workspace)return;
  const assets=$('#nvAssetList');assets.replaceChildren();
  (workspace.visualAssets||[]).forEach((asset,i)=>{
   const row=document.createElement('div');row.className='nv-collection-row';
   const img=document.createElement('img');img.src=asset.src;img.alt='';
   const name=document.createElement('span');name.textContent=asset.name||'Imagem';
   const insert=document.createElement('button');insert.textContent='Inserir';insert.onclick=()=>{
    const d=frame.contentDocument;if(!d)return;remember();const img=d.createElement('img');img.src=asset.src;img.alt=asset.name||'';img.style.maxWidth='100%';
    if(selected&&containers.has(selected.tagName))selected.append(img);else if(selected)selected.after(img);else d.body.append(img);
    select(img);serialize()
   };
   const del=document.createElement('button');del.textContent='×';del.title='Remover da biblioteca';del.onclick=()=>{remember();workspace.visualAssets.splice(i,1);changed();renderCollections()};
   row.append(img,name,insert,del);assets.append(row)
  });
  if(!workspace.visualAssets.length)assets.textContent='Nenhuma imagem adicionada.';
  const pages=$('#nvPageList');pages.replaceChildren();
  [{id:'main',name:'Página inicial'},...workspace.visualPages].forEach(p=>{
   const row=document.createElement('div');row.className='nv-collection-row';
   const open=document.createElement('button');open.textContent=(p.name||p.id)+' · '+(p.id==='main'?'index.html':p.id+'.html');open.classList.toggle('selected',p.id===pageId);
   open.onclick=()=>{if(p.id===pageId)return;commitLive();flush();selectPage(p.id);render();renderCollections()};
   row.append(open);
   if(p.id!=='main'){const del=document.createElement('button');del.textContent='Excluir';del.onclick=()=>{
    if(!confirm('Excluir a página '+p.name+'?'))return;remember();workspace.visualPages=workspace.visualPages.filter(x=>x.id!==p.id);if(pageId===p.id){selectPage('main');render()}changed();renderCollections()
   };row.append(del)}
   pages.append(row)
  })
 }
 function createRoot(){
  root=document.createElement('section');root.id='nvNativeCanvas';root.className='nv-native';
  root.innerHTML=`<div class="nv-native-bar"><div class="nv-heading"><span class="nv-heading-icon" aria-hidden="true">◇</span><strong>Editor visual</strong></div>
  <div class="nv-toolbar-actions"><label><span class="nv-device-label">Dispositivo</span> <select id="nvDevice" aria-label="Dispositivo de prévia"><option value="fit">Desktop</option><option value="tablet">Tablet</option><option value="mobile">Celular</option></select></label>
  <div class="nv-history"><button id="nvUndo" title="Desfazer" aria-label="Desfazer">↶</button><button id="nvRedo" title="Refazer" aria-label="Refazer">↷</button></div>
  <button id="nvPanelToggle" type="button" aria-controls="nvInspector" aria-expanded="false">Ferramentas</button>
  <details class="nv-more"><summary>Mais <span aria-hidden="true">⌄</span></summary><div class="nv-more-menu">
  <button id="nvProMode" title="Abrir IDE e prévia em outra janela">Nível profissional</button>
  <button id="nvExpand" aria-pressed="false">Expandir</button><button id="nvRestore" title="Restaurar modelo original">Restaurar modelo</button></div></details></div></div>
  <div class="nv-native-grid"><div class="nv-native-stage"><div class="nv-stage-chrome"><span class="nv-stage-dot" aria-hidden="true"></span><span id="nvPageLabel">Página inicial</span><button id="nvManip" type="button">Mover e redimensionar</button><em id="nvStageStatus" role="status">Selecione um elemento</em></div><iframe title="Página em edição" sandbox="allow-same-origin"></iframe></div>
  <aside class="nv-native-panel" id="nvInspector" aria-label="Ferramentas visuais" hidden>
  <div class="nv-inspector-head"><label for="nvPanelSection">Ferramentas</label><button id="nvPanelClose" type="button" aria-label="Fechar ferramentas">×</button></div>
  <select id="nvPanelSection" aria-label="Seção das ferramentas">
  <option value="blocks">Elementos</option><option value="styles">Estilos</option><option value="layers">Camadas</option>
  <option value="traits">Propriedades</option><option value="assets">Mídia</option><option value="pages">Páginas</option></select>
  <div data-nv-pane="blocks"><label>Buscar elemento<input id="nvSearch" type="search" placeholder="Ex. div, botão, formulário"></label><label>Inserir em<select id="nvPosition"><option value="root">Final da página</option><option value="inside">Dentro do selecionado</option><option value="before">Antes do selecionado</option><option value="after">Depois do selecionado</option></select></label><small>Clique para inserir ou arraste para a página.</small><div id="nvBlocks"></div></div>
  <div data-nv-pane="styles" hidden><strong id="nvSelection" role="status"></strong><div class="nv-native-actions"><button data-edit="parent">Pai</button><button data-edit="up">Subir</button><button data-edit="down">Descer</button><button data-edit="duplicate">Duplicar</button><button data-edit="remove">Excluir</button></div><label>Texto<textarea id="nvText" rows="3"></textarea></label><small id="nvTextHint"></small><button id="nvApply" class="nv-apply">Aplicar texto</button><details open><summary>CSS do elemento · ao vivo</summary><small>Valores válidos são aplicados enquanto você digita.</small><div id="nvStyles"></div></details></div>
  <div data-nv-pane="layers" hidden><strong>Estrutura da página</strong><small>Selecione uma camada para editar no canvas.</small><div id="nvLayers"></div></div>
  <div data-nv-pane="traits" hidden><strong>Atributos HTML</strong><small>Edite os atributos do elemento selecionado.</small><div id="nvAttrs"></div><label>Atributo adicional<input id="nvAttrName" placeholder="Ex. aria-label"></label><label>Valor<input id="nvAttrValue"></label><button id="nvAddAttr" data-edit="attr">Adicionar atributo</button><button id="nvApplyAttrs" data-edit="attrs" class="nv-apply">Salvar atributos</button><details><summary>HTML do elemento</summary><label>Editar HTML<textarea id="nvElementHtml" rows="8" spellcheck="false"></textarea></label><button id="nvApplyHtml" data-edit="html" class="nv-apply">Substituir elemento</button></details></div>
  <div data-nv-pane="assets" hidden><strong>Biblioteca de mídia</strong><small>Imagens de até 2 MB são salvas com o projeto.</small><label>Adicionar imagens<input id="nvAssetUpload" type="file" multiple accept="image/png,image/jpeg,image/webp,image/gif"></label><div id="nvAssetList"></div></div>
  <div data-nv-pane="pages" hidden><strong>Páginas do projeto</strong><small>Edite cada página separadamente. A exportação reúne as páginas em um ZIP.</small><label>Nome da nova página<input id="nvPageName" maxlength="50" placeholder="Ex. Contato"></label><button id="nvAddPage" class="nv-apply">＋ Criar página</button><div id="nvPageList"></div></div>
  </aside></div>`;
  document.querySelector('#engineStudio').before(root);frame=$('iframe');
  root.addEventListener('keydown',e=>{
   if(!(e.ctrlKey||e.metaKey)||e.altKey||e.isComposing||e.target.closest('input,textarea,select,[contenteditable]'))return;
   const key=e.key.toLowerCase(),action=key==='z'?(e.shiftKey?redoAction:undoAction):key==='y'&&!e.shiftKey?redoAction:null;
   if(action&&action()){e.preventDefault();e.stopPropagation()}
  });
  const updateManip=()=>{$('#nvManip').setAttribute('aria-pressed',String(manipEnabled));$('#nvManip').title='Segure Ctrl para arrastar ou usar a roda. Ctrl+Z desfaz. Delete exclui.'};
  updateManip();$('#nvManip').onclick=()=>{manipEnabled=!manipEnabled;manip?.setEnabled(manipEnabled);updateManip()};
  $('#nvProMode').onclick=()=>{
   if(!window.NolvyaPro){alert('A IDE profissional não carregou. Atualize a página.');return}
   flush();window.NolvyaPro.open(workspace,save,pageId)
  };
  const menu=$('.nv-more');
  const inspector=$('#nvInspector'),panelToggle=$('#nvPanelToggle');
  const showPanel=(on,focus=true)=>{
   inspector.hidden=!on;panelToggle.setAttribute('aria-expanded',String(on));
   root.classList.toggle('nv-panel-open',on);
   if(focus)(on?$('#nvPanelSection'):panelToggle).focus()
  };
  panelToggle.onclick=()=>showPanel(inspector.hidden);
  $('#nvPanelClose').onclick=()=>showPanel(false);
  $('#nvPanelSection').onchange=e=>switchTab(e.target.value);
  root.addEventListener('click',e=>{if(!e.target.closest('.nv-more'))menu.open=false});
  menu.addEventListener('focusout',e=>{if(!menu.contains(e.relatedTarget))menu.open=false});
  [$('#nvProMode'),$('#nvRestore')].forEach(b=>b.addEventListener('click',()=>{menu.open=false}));
  $('#nvExpand').onclick=()=>{
   const on=root.classList.toggle('nv-expanded');document.body.classList.toggle('nv-canvas-expanded',on);
   $('#nvExpand').setAttribute('aria-pressed',String(on));$('#nvExpand').textContent=on?'Recolher tela cheia':'Expandir tela';
   menu.open=false
  };
  const styleBox=$('#nvStyles');
  styleBox.insertAdjacentHTML('beforebegin','<p id="nvPickStatus" role="status" aria-live="polite"></p>');
  groups.forEach(([group,rows])=>{
   const section=document.createElement('details');section.className='nv-style-group';section.open=group==='Layout';
   const title=document.createElement('summary');title.textContent=group;section.append(title);styleBox.append(section);
   rows.forEach(([key,label])=>{
    const row=document.createElement('div'),l=document.createElement('label');l.textContent=label+' · '+cssName(key);
    const el=document.createElement(choices[key]?'select':key==='backgroundImage'?'textarea':'input');el.dataset.style=key;
    if(choices[key])choices[key].forEach(v=>el.add(new Option(v||'Padrão',v)));else el.placeholder='Valor CSS';
    if(key==='backgroundImage')el.rows=2;
    el.spellcheck=false;bindStyle(el);l.append(el);row.append(l);section.append(row);
    if(['color','backgroundColor','borderColor'].includes(key)){
     const control=window.NolvyaManip.colorControl(value=>{el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}))},'Escolher '+label);
     const swatch=control.box.querySelector('input[type=color]');swatch.dataset.colorFor=key;swatch._setColor=control.set;
     swatch.onchange=()=>{commitLive();liveField=null;liveRecorded=false;refreshStyles(false)};
     row.append(control.box);
     const actions=document.createElement('div');actions.className='nv-pick-actions';
     const pick=document.createElement('button');pick.type='button';pick.dataset.pick=key;pick.textContent='Copiar elemento';pick.onclick=()=>beginPick(key);actions.append(pick);
     if(window.EyeDropper){const screen=document.createElement('button');screen.type='button';screen.dataset.pick=key;screen.textContent='Pipeta da tela';screen.onclick=()=>screenPick(key);actions.append(screen)}
     row.append(actions);
    }
    if(key==='backgroundImage'){
     const urlLabel=document.createElement('label');urlLabel.textContent='URL da imagem';
     const url=document.createElement('input');url.type='text';url.placeholder='https://...';urlLabel.append(url);row.append(urlLabel);
     url.onchange=()=>{
      if(!url.value.trim()||!selected)return;
      try{const parsed=new URL(url.value.trim(),location.href);if(!['http:','https:'].includes(parsed.protocol))throw Error();
       setStyle(key,'url('+JSON.stringify(parsed.href)+')');url.value='';
      }catch{url.setCustomValidity('Informe uma URL HTTP ou HTTPS válida.');url.reportValidity()}
     };
     url.oninput=()=>url.setCustomValidity('');
     const upload=document.createElement('input');upload.type='file';upload.accept='image/png,image/jpeg,image/webp,image/gif';
     const fileLabel=document.createElement('label');fileLabel.textContent='Enviar imagem de fundo';fileLabel.append(upload);row.append(fileLabel);
     upload.onchange=()=>{
      const file=upload.files[0],target=selected,current=project;upload.value='';if(!file||!target)return;
      if(file.size>2*1024*1024){alert('Escolha uma imagem de até 2 MB.');return}
      const reader=new FileReader();reader.onload=()=>{if(selected===target&&project===current)setStyle(key,'url('+JSON.stringify(reader.result)+')')};
      reader.onerror=()=>alert('Não foi possível ler a imagem.');reader.readAsDataURL(file);
     };
     const clear=document.createElement('button');clear.type='button';clear.textContent='Remover imagem';clear.onclick=()=>setStyle(key,'none');row.append(clear);
    }
   });
  });
  const motion=document.createElement('div');motion.className='nv-motion-presets';
  motion.innerHTML='<label>Efeitos rápidos<select id="nvMotion"><option value="">Escolher efeito</option><option value="fade">Aparecer</option><option value="rise">Subir</option><option value="zoom">Zoom</option><option value="none">Remover efeito</option></select></label>';
  styleBox.prepend(motion);
  $('#nvMotion').onchange=e=>{
   if(!selected||!e.target.value)return;const effect=e.target.value;e.target.value='';remember();
   const keys={fade:'from{opacity:0}to{opacity:1}',rise:'from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:translateY(0)}',zoom:'from{opacity:0;transform:scale(.94)}to{opacity:1;transform:scale(1)}'};
   if(effect==='none'){selected.style.removeProperty('animation');selected.classList.remove('nolvyaVisual_fade','nolvyaVisual_rise','nolvyaVisual_zoom')}
   else{
    const name='nolvyaVisual_'+effect;
    if(!project.css?.includes('@keyframes '+name))project.css=(project.css||'')+'\n@keyframes '+name+' {'+keys[effect]+'}\n@media (prefers-reduced-motion: reduce) { .'+name+' { animation: none !important; } }\n';
    selected.classList.remove('nolvyaVisual_fade','nolvyaVisual_rise','nolvyaVisual_zoom');
    const live=frame.contentDocument.createElement('style');live.dataset.nvMotion='';live.textContent='@keyframes '+name+' {'+keys[effect]+'}';frame.contentDocument.head.append(live);
    selected.style.animation=name+' .7s ease both';selected.classList.add(name);
   }
   serialize()
  };
  const all=document.createElement('details');all.id='nvAllDetails';
  all.innerHTML='<summary>CSS completo calculado</summary><small>Valores resolvidos pelo navegador. Edite qualquer propriedade ao vivo.</small><label>Buscar propriedade<input id="nvCssSearch" type="search" placeholder="Ex. margin, color"></label><div id="nvAllStyles"></div><label>Outra propriedade<input id="nvCustomName" placeholder="Ex. --cor"></label><label>Valor CSS<input id="nvCustomValue" placeholder="Valor"></label>';
  styleBox.parentElement.after(all);
  all.ontoggle=()=>{if(all.open)renderAll()};$('#nvCssSearch').oninput=renderAll;
  const custom=$('#nvCustomValue');bindStyle(custom);
  const setCustomName=()=>{custom.dataset.style=$('#nvCustomName').value.trim()};
  $('#nvCustomName').oninput=setCustomName;
  const rules=document.createElement('details');rules.id='nvRulesDetails';
  rules.innerHTML='<summary>Regras CSS correspondentes</summary><small>Regras ativas que correspondem ao elemento selecionado.</small><div id="nvRules"></div>';
  all.after(rules);rules.ontoggle=()=>{if(rules.open)renderRules()};
  root.addEventListener('keydown',e=>{
   if(e.key==='Escape'){
    if(pickMode)cancelPick();
    else if(menu.open){menu.open=false;menu.querySelector('summary').focus()}
    else if(!inspector.hidden){showPanel(false)}
    else if(root.classList.contains('nv-expanded'))$('#nvExpand').click()
   }
   if(e.key==='Delete'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.shiftKey&&!pickMode&&!e.target.closest('input,textarea,select,[contenteditable]')&&selected&&selected.tagName!=='BODY'){
    e.preventDefault();remember();const el=selected;select(null);el.remove();serialize();
   }
  });
  ['id','class','title','href','src','alt','name','placeholder'].forEach(key=>{const l=document.createElement('label');l.textContent=key;const el=document.createElement('input');el.dataset.attr=key;l.append(el);$('#nvAttrs').append(l)});
  root.querySelectorAll('[data-edit]').forEach(b=>{if(!['attr','attrs','html'].includes(b.dataset.edit))b.onclick=()=>action(b.dataset.edit)});
  $('#nvSearch').oninput=blocks;$('#nvDevice').onchange=e=>{frame.dataset.device=e.target.value};
  $('#nvApply').onclick=apply;
  $('#nvUndo').onclick=undoAction;
  $('#nvRedo').onclick=redoAction;
  $('#nvRestore').disabled=!workspace.presetId;
  $('#nvRestore').onclick=async()=>{
   if(!confirm('Restaurar o modelo original? Você pode desfazer nesta sessão.'))return;
   const current=project;
   try{const r=await fetch('/preset-data/'+encodeURIComponent(current.presetId)+'.json');if(!r.ok)throw Error();const p=await r.json();if(project!==current)return;remember();Object.assign(project,{code:p.code,css:p.css,js:p.js||''});delete workspace.gjs;changed();render()}catch{alert('Não foi possível carregar o modelo original.')}
  };
  $('#nvAssetUpload').onchange=async e=>{
   const files=[...e.target.files],owner=workspace;e.target.value='';
   for(const file of files){
    if(file.size>2*1024*1024){alert('Cada imagem deve ter até 2 MB.');continue}
    try{
     const src=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(file)});
     if(workspace!==owner)return;
     remember();owner.visualAssets.push({src,name:file.name});changed();renderCollections()
    }catch{alert('Não foi possível ler a imagem.')}
   }
  };
  $('#nvApplyAttrs').onclick=apply;
  $('#nvAddAttr').onclick=()=>{
   if(!selected)return;const key=$('#nvAttrName').value.trim(),value=$('#nvAttrValue').value;
   if(!/^[a-zA-Z_:][\w:.-]*$/.test(key)||/^on/i.test(key)||key.startsWith('data-nv-')){alert('Informe um nome de atributo HTML válido.');return}
   if(['href','src','action','formaction'].includes(key.toLowerCase())&&/^\s*(javascript|vbscript):/i.test(value)){alert('URL inválida.');return}
   remember();selected.setAttribute(key,value);$('#nvAttrName').value='';$('#nvAttrValue').value='';serialize()
  };
  $('#nvApplyHtml').onclick=()=>{
   if(!selected||selected.tagName==='BODY')return;const tpl=frame.contentDocument.createElement('template');tpl.innerHTML=$('#nvElementHtml').value.trim();
   const node=tpl.content.firstElementChild;if(!node){alert('Informe um elemento HTML válido.');return}
   if(!confirm('Substituir o elemento selecionado?'))return;
   remember();selected.replaceWith(node);select(node);serialize()
  };
  $('#nvAddPage').onclick=()=>{
   const name=$('#nvPageName').value.trim();if(!name)return;
   remember();const id='page-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,6);
   const doc=document.implementation.createHTMLDocument(name);doc.documentElement.lang='pt-BR';
   const h=doc.createElement('h1');h.textContent=name;doc.body.append(h);
   workspace.visualPages.push({id,name,code:'<!doctype html>\n'+doc.documentElement.outerHTML,css:workspace.css||'',js:''});
   $('#nvPageName').value='';selectPage(id);changed();render();renderCollections()
  };

  blocks();switchTab('blocks');renderCollections();
 }
 function guideContext(){
  const d=frame?.contentDocument;
  return {available:!!(root&&d&&project),page:pageId,tag:selected?.tagName.toLowerCase()||'',
   selectedText:selected?.textContent?.trim().slice(0,70)||'',
   text:([workspace?.name,project?.name,d?.querySelector('h1')?.textContent].filter(Boolean).join(' ')).slice(0,250),
   sections:d?[...d.querySelectorAll('[data-nv-section]')].map(n=>n.dataset.nvSection):[],
   pages:workspace?.visualPages?.length||0};
 }
 function guideApply(id,values={}){
  const d=frame?.contentDocument,core=window.NolvyaGuideCore;
  if(!root||!d||!project||!core)throw Error('O editor ainda não está pronto.');
  const offered=core.suggestions(guideContext());
  if(!offered.some(x=>x.id===id))throw Error('O contexto mudou. Escolha uma sugestão atual.');
  if(id==='link'&&!core.safeURL(values.url))throw Error('Informe um endereço HTTPS válido.');
  if(id==='page'&&(!values.title?.trim()||values.title.trim().length>80))throw Error('Informe um nome de até 80 caracteres.');
  if(id==='section:custom'&&(!values.title?.trim()||!values.description?.trim()||values.description.length>1000))throw Error('Informe título e descrição para a seção.');
  if(id.startsWith('section:')&&values.title?.length>80)throw Error('Use um título de até 80 caracteres.');
  const template=d.createElement('template');let node;
  if(id.startsWith('section:')){
   const key=id.slice(8);
   if(key==='custom'){
    const section=d.createElement('section'),h=d.createElement('h2'),p=d.createElement('p');
    section.className='nv-section';section.dataset.nvSection='custom';h.textContent=values.title.trim();p.textContent=values.description.trim();section.append(h,p);template.content.append(section);
   }else template.innerHTML=core.sectionHTML(key,values.title).replace('<section ','<section id="'+key+'" ');
   node=template.content.firstElementChild;if(!node)throw Error('Seção indisponível.');
   if(key==='custom')node.removeAttribute('id');
   remember();(d.querySelector('main')||d.body).append(node);
  }else if(id==='page'){
   const title=values.title.trim(),newId='page-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8);
   const page=core.build({name:title,subject:title,goal:'divulgar'});
   remember();workspace.visualPages.push({id:newId,name:title,code:page.code,css:page.css,js:page.js});
   const a=d.createElement('a');a.href=newId+'.html';a.textContent=title;
   (d.querySelector('nav')||d.querySelector('main')||d.body).append(a);
   select(a);serialize();renderCollections();return;
  }else{
   if(!selected||selected.tagName==='BODY')throw Error('Selecione um elemento na página.');
   remember();node=selected;
   if(id==='size'){
    const size=parseFloat(d.defaultView.getComputedStyle(node).fontSize)||16;
    node.style.fontSize=Math.min(160,Math.round(size*1.2))+'px';
   }else if(id==='effect'){
    node.classList.add('nv-guide-hover');
    if(!project.css?.includes('/* nolvya-guide-hover */')){
     const css='\n/* nolvya-guide-hover */\n.nv-guide-hover{transition:transform .2s ease,box-shadow .2s ease}.nv-guide-hover:hover{transform:translateY(-2px);box-shadow:0 8px 22px rgba(0,0,0,.16)}@media(prefers-reduced-motion:reduce){.nv-guide-hover{transition:none}.nv-guide-hover:hover{transform:none}}';
     project.css=(project.css||'')+css;
     const style=d.createElement('style');style.textContent=css;d.head.append(style);
    }
   }else if(id==='link'){
    if(node.tagName==='BUTTON'){
     const a=d.createElement('a');[...node.attributes].forEach(v=>{if(!['type','data-nv-selected'].includes(v.name))a.setAttribute(v.name,v.value)});
     a.innerHTML=node.innerHTML;node.replaceWith(a);node=a;
    }
    
    node.setAttribute('href',core.safeURL(values.url));
   }
  }
  select(node);serialize();node.scrollIntoView({block:'nearest'});renderCollections();
 }
 function unmount(){document.body.classList.remove('nv-canvas-expanded');flush();manip?.destroy();manip=null;cancelPick();if(root){root.remove();root=null}const engine=document.querySelector('#engineStudio');if(engine)engine.style.display='';project=null;workspace=null;pageId='main';save=null;frame=null;selected=null;undo=[];redo=[];dragId=null}
 function mount(p,onSave,initialPage='main'){
  if(!p)return false;
  unmount();ensureWorkspace(p);workspace=p;selectPage(initialPage);save=onSave;
  createRoot();document.querySelector('#engineStudio').style.display='none';render();document.dispatchEvent(new Event('nv-guide-mounted'));return true
 }
 window.NolvyaNative={mount,unmount,flush,guideContext,guideApply,guideUndo:undoAction};
})();


