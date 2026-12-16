(()=>{
 'use strict';
 const ids=new Set(['traco','grao','terra','rota','ritmo','mesa','fluxo','codigo','forma','encontro']);
 const containers=new Set(['BODY','DIV','SECTION','MAIN','ARTICLE','HEADER','FOOTER','ASIDE','NAV','FORM','FIELDSET','UL','OL','LI','LABEL','DETAILS','FIGURE','FIGCAPTION','TD','TH','TR','TBODY','THEAD','BLOCKQUOTE']);
 const ignored=new Set(['SCRIPT','STYLE','LINK','META','TITLE','NOSCRIPT']);
 const groups=[
  ['Layout',[['display','Exibição'],['position','Posição'],['top','Topo'],['right','Direita'],['bottom','Base'],['left','Esquerda'],['zIndex','Camada'],['width','Largura'],['height','Altura'],['minWidth','Largura mínima'],['maxWidth','Largura máxima'],['minHeight','Altura mínima'],['maxHeight','Altura máxima'],['overflow','Excesso']]],
  ['Espaçamento',[['margin','Margem'],['marginTop','Margem superior'],['marginRight','Margem direita'],['marginBottom','Margem inferior'],['marginLeft','Margem esquerda'],['padding','Espaçamento interno'],['paddingTop','Interno superior'],['paddingRight','Interno direito'],['paddingBottom','Interno inferior'],['paddingLeft','Interno esquerdo'],['gap','Gap']]],
  ['Flex e Grid',[['flexDirection','Direção flex'],['flexWrap','Quebra flex'],['flex','Flex'],['justifyContent','Distribuição'],['alignItems','Alinhamento'],['alignSelf','Alinhamento próprio'],['gridTemplateColumns','Colunas grid'],['gridTemplateRows','Linhas grid'],['gridColumn','Coluna']]],
  ['Tipografia',[['fontFamily','Fonte'],['fontSize','Tamanho'],['fontWeight','Peso'],['lineHeight','Altura da linha'],['letterSpacing','Espaçamento entre letras'],['textAlign','Alinhamento'],['textDecoration','Decoração'],['color','Cor do texto']]],
  ['Fundo',[['backgroundColor','Cor de fundo'],['backgroundImage','Imagem de fundo'],['backgroundSize','Tamanho da imagem'],['backgroundPosition','Posição da imagem'],['backgroundRepeat','Repetição']]],
  ['Borda e efeitos',[['border','Borda'],['borderColor','Cor da borda'],['borderRadius','Arredondamento'],['boxShadow','Sombra'],['opacity','Opacidade'],['transform','Transformação'],['transition','Transição'],['filter','Filtro']]]
 ];
 const choices={display:['','block','inline','inline-block','flex','grid','none'],position:['','static','relative','absolute','fixed','sticky'],flexDirection:['','row','column','row-reverse','column-reverse'],justifyContent:['','start','center','end','space-between','space-around'],alignItems:['','start','center','end','stretch'],textAlign:['','left','center','right','justify']};
 let project=null,save=null,frame=null,selected=null,root=null,timer=null,dirty=false,undo=[],redo=[],dragId=null,tab='blocks';
 let liveTimer=null,livePending=false,liveField=null,liveRecorded=false,pickMode=null,pickMark=null;
 const advanced=new WeakSet(),backups=new WeakMap();
 const $=s=>root.querySelector(s);
 const parse=s=>new DOMParser().parseFromString(s||'','text/html');
 const state=()=>({code:project.code,css:project.css||'',js:project.js||'',gjs:project.gjs});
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
 function elements(doc){return [...doc.body.querySelectorAll('*')].filter(n=>!ignored.has(n.tagName))}
 function serialize(updateControls=true){
  const doc=parse(project.code),body=frame.contentDocument?.body;if(!body)return;
  const copy=body.cloneNode(true);copy.querySelectorAll('[data-nv-selected],[data-nv-drop],[data-nv-pick]').forEach(n=>{n.removeAttribute('data-nv-selected');n.removeAttribute('data-nv-drop');n.removeAttribute('data-nv-pick')});
  doc.body.innerHTML=copy.innerHTML;
  project.code='<!doctype html>\n'+doc.documentElement.outerHTML;delete project.gjs;changed(updateControls);
 }
 function select(el){
  commitLive();if(pickMode)cancelPick();liveField=null;liveRecorded=false;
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
  refreshStyles();
  root.querySelectorAll('[data-attr]').forEach(el=>{el.disabled=!selected;el.value=selected?.getAttribute(el.dataset.attr)||''});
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
  selected=null;refresh();
  const doc=parse(project.code);
  doc.querySelectorAll('link[rel=stylesheet]').forEach(n=>{if(/(^|\/)styles\.css(?:\?|$)/.test(n.getAttribute('href')||''))n.remove()});
  const style=doc.createElement('style');style.textContent=project.css||'';doc.head.append(style);
  const marker=doc.createElement('style');marker.dataset.nvMarker='';marker.textContent='[data-nv-selected]{outline:2px solid #315cf5!important;outline-offset:1px!important}[data-nv-drop],[data-nv-pick]{outline:3px dashed #19a77d!important}html[data-nv-picking] *{cursor:crosshair!important}';doc.head.append(marker);
  frame.onload=()=>{
   if(!frame||!project)return;const d=frame.contentDocument;if(!d)return;
   d.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();const el=e.target?.closest?.('body *');if(pickMode){if(el)pickElement(el);return}if(el)select(el)},true);
   d.addEventListener('mouseover',e=>{if(!pickMode)return;if(pickMark)pickMark.removeAttribute('data-nv-pick');pickMark=e.target?.closest?.('body *');if(pickMark)pickMark.setAttribute('data-nv-pick','')},true);
   d.addEventListener('keydown',e=>{if(e.key==='Escape'&&pickMode)cancelPick()},true);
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
 }
 function beginPick(key){
  if(!selected)return;commitLive();cancelPick();pickMode=key;
  frame.contentDocument.documentElement.setAttribute('data-nv-picking','');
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
 function createRoot(){
  root=document.createElement('section');root.id='nvNativeCanvas';root.className='nv-native';
  root.innerHTML='<div class="nv-native-bar"><strong>Editor visual</strong><label>Dispositivo <select id="nvDevice"><option value="fit">Desktop</option><option value="tablet">Tablet</option><option value="mobile">Celular</option></select></label><button id="nvUndo">↶ Desfazer</button><button id="nvRedo">↷ Refazer</button><button id="nvRestore">Restaurar modelo</button><button id="nvAdvanced">Editor avançado</button></div><div class="nv-native-grid"><div class="nv-native-stage"><iframe title="Página em edição" sandbox="allow-same-origin"></iframe></div><aside class="nv-native-panel"><div class="nv-native-tabs"><button data-nv-tab="blocks">Elementos</button><button data-nv-tab="styles">Estilos</button><button data-nv-tab="layers">Camadas</button></div><div data-nv-pane="blocks"><label>Buscar elemento<input id="nvSearch" type="search" placeholder="Ex. div, botão, formulário"></label><label>Inserir em<select id="nvPosition"><option value="root">Final da página</option><option value="inside">Dentro do selecionado</option><option value="before">Antes do selecionado</option><option value="after">Depois do selecionado</option></select></label><small>Clique para inserir ou arraste para a página.</small><div id="nvBlocks"></div></div><div data-nv-pane="styles" hidden><strong id="nvSelection" role="status"></strong><div class="nv-native-actions"><button data-edit="parent">Pai</button><button data-edit="up">Antes</button><button data-edit="down">Depois</button><button data-edit="duplicate">Duplicar</button><button data-edit="remove">Excluir</button></div><label>Texto<textarea id="nvText" rows="3"></textarea></label><small id="nvTextHint"></small><details><summary>Atributos HTML</summary><div id="nvAttrs"></div></details><details open><summary>CSS do elemento · ao vivo</summary><small>As mudanças válidas aparecem enquanto você digita.</small><div id="nvStyles"></div></details><button id="nvApply" class="nv-apply">Aplicar texto e atributos</button><label>Imagem do computador<input id="nvUpload" type="file" accept="image/png,image/jpeg,image/webp,image/gif"></label><small>Imagens de até 2 MB ficam no projeto.</small></div><div data-nv-pane="layers" hidden><p>Selecione um elemento na estrutura da página.</p><div id="nvLayers"></div></div></aside></div>';
  document.querySelector('#engineStudio').before(root);frame=$('iframe');
  const styleBox=$('#nvStyles');
  styleBox.insertAdjacentHTML('beforebegin','<p id="nvPickStatus" role="status" aria-live="polite"></p>');
  groups.forEach(([group,rows])=>{
   const section=document.createElement('section');section.className='nv-style-group';
   const title=document.createElement('h4');title.textContent=group;section.append(title);styleBox.append(section);
   rows.forEach(([key,label])=>{
    const row=document.createElement('div'),l=document.createElement('label');l.textContent=label+' · '+cssName(key);
    const el=document.createElement(choices[key]?'select':key==='backgroundImage'?'textarea':'input');el.dataset.style=key;
    if(choices[key])choices[key].forEach(v=>el.add(new Option(v||'Padrão',v)));else el.placeholder='Valor CSS';
    if(key==='backgroundImage')el.rows=2;
    el.spellcheck=false;bindStyle(el);l.append(el);row.append(l);section.append(row);
    if(['color','backgroundColor','borderColor'].includes(key)){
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
  root.addEventListener('keydown',e=>{if(e.key==='Escape'&&pickMode)cancelPick()});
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
 function unmount(){flush();cancelPick();removeAdvancedBar();if(root){root.remove();root=null}const engine=document.querySelector('#engineStudio');if(engine)engine.style.display='';project=null;save=null;frame=null;selected=null;undo=[];redo=[];dragId=null}
 function mount(p,onSave){
  if(!p||!ids.has(p.presetId)){if(root)unmount();removeAdvancedBar();return false}
  unmount();
  if(advanced.has(p)){advancedBar(p,onSave);return false}
  project=p;save=onSave;createRoot();document.querySelector('#engineStudio').style.display='none';render();return true
 }
 window.NolvyaNative={mount,unmount,flush};
})();

