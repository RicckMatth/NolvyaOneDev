(()=>{
 'use strict';
 const ids=new Set(['traco','grao','terra','rota','ritmo','mesa','fluxo','codigo','forma','encontro']);
 let project=null,save=null,frame=null,selected=null,root=null,timer=null,dirty=false,undo=[],redo=[],initial={};
 const $=s=>root.querySelector(s);
 const parse=s=>new DOMParser().parseFromString(s||'','text/html');
 const state=()=>({code:project.code,css:project.css||'',js:project.js||''});
 function flush(){if(timer){clearTimeout(timer);timer=null}if(dirty&&save){dirty=false;save()}}
 function remember(){undo.push(state());if(undo.length>40)undo.shift();redo=[]}
 function changed(){dirty=true;clearTimeout(timer);timer=setTimeout(flush,350);updateButtons()}
 function updateButtons(){if(!root)return;$('#nvUndo').disabled=!undo.length;$('#nvRedo').disabled=!redo.length;root.querySelectorAll('[data-edit]').forEach(b=>b.disabled=!selected);$('#nvSelection').textContent=selected?'Elemento: '+selected.tagName.toLowerCase():'Selecione um elemento na página.'}
 function serialize(){
  const doc=parse(project.code),body=frame.contentDocument?.body;if(!body)return;
  const copy=body.cloneNode(true);copy.querySelectorAll('[data-nv-selected]').forEach(n=>n.removeAttribute('data-nv-selected'));
  doc.body.innerHTML=copy.innerHTML;
  project.code='<!doctype html>\n'+doc.documentElement.outerHTML;delete project.gjs;changed();
 }
 function color(v){const m=String(v).match(/^rgba?\((\d+)[, ]+\s*(\d+)[, ]+\s*(\d+)/);return m?'#'+m.slice(1,4).map(n=>Number(n).toString(16).padStart(2,'0')).join(''):'#000000'}
 function select(el){
  if(selected)selected.removeAttribute('data-nv-selected');
  selected=el&&el!==frame.contentDocument.body&&el!==frame.contentDocument.documentElement?el:null;
  if(selected){selected.setAttribute('data-nv-selected','');const st=frame.contentWindow.getComputedStyle(selected);
   $('#nvText').value=selected.textContent||'';$('#nvText').disabled=selected.children.length>0;
   $('#nvTextHint').textContent=selected.children.length?'Selecione um elemento de texto para editá-lo.':'Texto do elemento selecionado.';
   $('#nvColor').value=color(st.color);$('#nvBackground').value=color(st.backgroundColor);$('#nvSize').value=parseFloat(st.fontSize)||16;
   initial={color:$('#nvColor').value,background:$('#nvBackground').value,size:$('#nvSize').value};
  }else{$('#nvText').value='';$('#nvText').disabled=true}
  updateButtons();
 }
 function render(){
  selected=null;updateButtons();
  const doc=parse(project.code);
  doc.querySelectorAll('link[rel=stylesheet]').forEach(n=>{if(/(^|\/)styles\.css(?:\?|$)/.test(n.getAttribute('href')||''))n.remove()});
  const style=doc.createElement('style');style.textContent=project.css||'';doc.head.append(style);
  const marker=doc.createElement('style');marker.textContent='[data-nv-selected]{outline:2px solid #315cf5!important;outline-offset:1px!important}';doc.head.append(marker);
  frame.onload=()=>{
   if(!frame||!project)return;const d=frame.contentDocument;if(!d)return;
   d.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();const el=e.target?.closest?.('body *');if(el)select(el)},true);
   d.addEventListener('submit',e=>e.preventDefault(),true);
  };
  frame.srcdoc='<!doctype html>'+doc.documentElement.outerHTML;
 }
 function restore(s){Object.assign(project,s);delete project.gjs;changed();render()}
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
  serialize();
 }
 function createRoot(){
  root=document.createElement('section');root.id='nvNativeCanvas';root.className='nv-native';
  root.innerHTML='<div class="nv-native-bar"><strong>Canvas Nolvya</strong><label>Visualização <select id="nvDevice"><option value="fit">Ajustar à tela</option><option value="tablet">Tablet · 768 px</option><option value="mobile">Celular · 390 px</option></select></label><button id="nvUndo">↶ Desfazer</button><button id="nvRedo">↷ Refazer</button><button id="nvRestore">Restaurar modelo</button></div><div class="nv-native-grid"><div class="nv-native-stage"><iframe title="Página em edição" sandbox="allow-same-origin"></iframe></div><aside class="nv-native-panel"><strong id="nvSelection" role="status"></strong><div class="nv-native-actions"><button data-edit="parent">Selecionar pai</button><button data-edit="up">Mover antes</button><button data-edit="down">Mover depois</button><button data-edit="duplicate">Duplicar</button><button data-edit="remove">Excluir</button></div><label>Texto<textarea id="nvText" rows="4"></textarea></label><small id="nvTextHint"></small><label>Cor do texto<input type="color" id="nvColor"></label><label>Cor de fundo<input type="color" id="nvBackground"></label><label>Tamanho da fonte (px)<input type="number" min="8" max="180" id="nvSize"></label><button id="nvApply" class="nv-apply">Aplicar alterações</button><small>Use a aba Prévia para testar os botões e formulários.</small></aside></div>';
  document.querySelector('#engineStudio').before(root);frame=$('iframe');
  $('#nvDevice').onchange=e=>{frame.dataset.device=e.target.value};
  root.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>action(b.dataset.edit));
  $('#nvApply').onclick=()=>{
   if(!selected)return;remember();
   if(!$('#nvText').disabled&&selected.textContent!==$('#nvText').value)selected.textContent=$('#nvText').value;
   if($('#nvColor').value!==initial.color)selected.style.color=$('#nvColor').value;
   if($('#nvBackground').value!==initial.background)selected.style.backgroundColor=$('#nvBackground').value;
   const size=Number($('#nvSize').value);if($('#nvSize').value!==initial.size&&size>=8&&size<=180)selected.style.fontSize=size+'px';
   initial={color:$('#nvColor').value,background:$('#nvBackground').value,size:$('#nvSize').value};
   serialize();
  };
  $('#nvUndo').onclick=()=>{if(undo.length){redo.push(state());restore(undo.pop())}};
  $('#nvRedo').onclick=()=>{if(redo.length){undo.push(state());restore(redo.pop())}};
  $('#nvRestore').onclick=async()=>{
   if(!confirm('Restaurar o modelo original? Suas alterações visuais e de código serão substituídas. Você pode desfazer nesta sessão.'))return;
   try{const r=await fetch('/preset-data/'+encodeURIComponent(project.presetId)+'.json');if(!r.ok)throw Error();const p=await r.json();if(!project)return;remember();restore({code:p.code,css:p.css,js:p.js||''})}
   catch{alert('Não foi possível carregar o modelo original.')}
  };
 }
 function unmount(){flush();if(root){root.remove();root=null}const engine=document.querySelector('#engineStudio');if(engine)engine.style.display='';project=null;save=null;frame=null;selected=null;undo=[];redo=[]}
 function mount(p,onSave){
  if(!p||!ids.has(p.presetId)){unmount();return false}
  unmount();project=p;save=onSave;createRoot();document.querySelector('#engineStudio').style.display='none';render();return true;
 }
 window.NolvyaNative={mount,unmount,flush};
})();
