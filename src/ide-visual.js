import {mapHTML,atPosition,openingWithStyle,escapeText} from './visual-source.js';

export function createVisual(panel,api){
 const $=s=>panel.querySelector(s);
 panel.innerHTML=`<div class="pro-visual-head"><div><strong>Editor visual</strong><small>Selecione um elemento para localizar seu código.</small></div><button id="proVisualClose" title="Fechar editor visual">×</button></div>
 <div class="pro-visual-stage"><iframe title="Canvas visual da IDE" sandbox="allow-same-origin"></iframe></div>
 <div class="pro-visual-props"><div id="proVisualSelection" role="status">Nenhum elemento selecionado</div>
 <button id="proLocate">Localizar no código</button>
 <label>Texto <textarea id="proVisualText" rows="2"></textarea></label>
 <div class="pro-prop-grid">
 <label>Cor do texto <input data-css="color" placeholder="#223344"></label>
 <label>Cor de fundo <input data-css="background-color" placeholder="#ffffff"></label>
 <label>Margem <input data-css="margin" placeholder="16px"></label>
 <label>Espaçamento interno <input data-css="padding" placeholder="16px"></label>
 </div><small>As alterações são gravadas no HTML. Scripts são executados na janela de prévia.</small></div>`;
 const frame=$('iframe');let map=null,selectedFrom=null,timer=null,visible=false,renderId=0;
 function entry(){return map?.entries.find(x=>x.from===selectedFrom)||null}
 function mark(scroll=false){
  const doc=frame.contentDocument;if(!doc)return;
  doc.querySelectorAll('[data-nv-pro-selected]').forEach(n=>n.removeAttribute('data-nv-pro-selected'));
  const el=selectedFrom===null?null:doc.querySelector('[data-nv-pro-source="'+selectedFrom+'"]');
  if(el){el.setAttribute('data-nv-pro-selected','');if(scroll)el.scrollIntoView({block:'nearest',inline:'nearest'})}
  const item=entry(),line=item?map.source.slice(0,item.from).split('\n').length:0;
  $('#proVisualSelection').textContent=item?'<'+item.tag+'> · linha '+line:'Nenhum elemento selecionado';
  $('#proLocate').disabled=!item;$('#proVisualText').disabled=!item?.leaf;
  if(document.activeElement!==$('#proVisualText'))$('#proVisualText').value=item?.leaf&&el?el.textContent:'';
  const cs=el?doc.defaultView.getComputedStyle(el):null;
  panel.querySelectorAll('[data-css]').forEach(n=>{
   n.disabled=!item;if(document.activeElement!==n)n.value=cs?.getPropertyValue(n.dataset.css)||''
  });
 }
 function render(){
  if(!visible)return;
  const source=api.getSource();map=mapHTML(source);if(!entry())selectedFrom=null;
  const doc=new DOMParser().parseFromString(map.marked,'text/html');
  doc.querySelectorAll('script,base,meta[http-equiv="refresh" i]').forEach(n=>n.remove());
  doc.querySelectorAll('link[rel=stylesheet]').forEach(n=>{if(/(^|\/)styles\.css(?:[?#]|$)/.test(n.getAttribute('href')||''))n.remove()});
  const style=doc.createElement('style');style.id='nv-pro-visual-css';style.textContent=api.getCss();doc.head.append(style);
  const outline=doc.createElement('style');outline.textContent='[data-nv-pro-selected]{outline:2px solid #4263eb!important;outline-offset:2px!important}';doc.head.append(outline);
  const id=++renderId;
  frame.onload=()=>{
   if(id!==renderId)return;const d=frame.contentDocument;if(!d)return;
   d.addEventListener('click',e=>{
    e.preventDefault();e.stopPropagation();const el=e.target?.closest?.('[data-nv-pro-source]');
    if(!el)return;selectedFrom=Number(el.dataset.nvProSource);mark();const item=entry();if(item)api.onSelect(item)
   },true);
   d.addEventListener('submit',e=>e.preventDefault(),true);d.addEventListener('auxclick',e=>e.preventDefault(),true);
   mark()
  };
  frame.srcdoc='<!doctype html>'+doc.documentElement.outerHTML;
 }
 function update(kind){
  if(!visible)return;
  if(kind==='css'){const style=frame.contentDocument?.querySelector('#nv-pro-visual-css');if(style)style.textContent=api.getCss();return}
  if(kind==='js')return;
  clearTimeout(timer);timer=setTimeout(render,120)
 }
 function fresh(){
  const source=api.getSource();if(!map||source!==map.source)map=mapHTML(source);return entry();
 }
 function replace(from,to,value){
  api.replace(from,to,value);clearTimeout(timer);timer=setTimeout(render,100)
 }
 $('#proVisualText').oninput=e=>{
  const item=fresh();if(!item?.leaf||item.closeFrom===null)return;
  replace(item.openTo,item.closeFrom,escapeText(e.target.value))
 };
 panel.querySelectorAll('[data-css]').forEach(n=>n.oninput=()=>{
  const item=fresh(),value=n.value.trim();if(!item||value&&!CSS.supports(n.dataset.css,value))return;
  const open=openingWithStyle(map.source,item,n.dataset.css,value);if(open)replace(item.from,item.openTo,open)
 });
 $('#proLocate').onclick=()=>{const item=fresh();if(item)api.onSelect(item)};
 $('#proVisualClose').onclick=()=>api.close();
 return {
  show(on){visible=on;if(on)render();else{clearTimeout(timer);renderId++;frame.removeAttribute('srcdoc')}},
  update,
  selectAt(pos,scroll=false){
   if(!visible)return;
   if(!map||map.source!==api.getSource())map=mapHTML(api.getSource());
   const item=atPosition(map,pos);const next=item?.from??null;
   if(next!==selectedFrom){selectedFrom=next;mark(scroll)}
  },
  destroy(){clearTimeout(timer);renderId++;frame.onload=null;frame.removeAttribute('srcdoc')}
 };
}
