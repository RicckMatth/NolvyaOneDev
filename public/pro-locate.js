(()=>{
 'use strict';
 // Runs inside the sandboxed project preview. Source offsets belong to the
 // current HTML revision and are never written to the project.
 function bootstrap(config){
  let enabled=!!config.enabled,hover=null;
  function clear(){if(hover)hover.removeAttribute('data-nv-locate-hover');hover=null}
  function target(e){return e.target?.closest?.('[data-nv-pro-source]')||null}
  function highlight(from,enabled){
   const previous=document.querySelector('[data-nv-code-highlight]');
   const next=enabled&&Number.isSafeInteger(from)?document.querySelector('[data-nv-pro-source="'+from+'"]'):null;
   if(previous===next)return;
   previous?.removeAttribute('data-nv-code-highlight');
   if(next){next.setAttribute('data-nv-code-highlight','');next.scrollIntoView({block:'nearest',inline:'nearest'})}
  }
  addEventListener('message',e=>{
   if(e.source!==parent||e.data?.id!==config.id)return;
   if(e.data.type==='nv-code-highlight'){highlight(e.data.from,!!e.data.enabled);return}
   if(e.data.type!=='nv-locate-mode')return;
   enabled=!!e.data.enabled;if(!enabled)clear()
  });
  addEventListener('keydown',e=>{
   if((e.ctrlKey||e.metaKey)&&e.altKey&&!e.getModifierState('AltGraph')&&(e.code==='KeyL'||e.key.toLowerCase()==='l')){
    e.preventDefault();if(!e.repeat)parent.postMessage({type:'nv-highlight-toggle',id:config.id},'*')
   }
  },true);
  addEventListener('pointermove',e=>{
   if(!enabled)return;const el=target(e);if(el===hover)return;clear();hover=el;if(el)el.setAttribute('data-nv-locate-hover','')
  },true);
  addEventListener('pointerout',e=>{if(!e.relatedTarget)clear()},true);
  addEventListener('click',e=>{
   if(!enabled)return;e.preventDefault();e.stopImmediatePropagation();
   const el=target(e);if(!el)return;
   document.querySelectorAll('[data-nv-locate-selected]').forEach(n=>n.removeAttribute('data-nv-locate-selected'));
   el.setAttribute('data-nv-locate-selected','');
   parent.postMessage({type:'nv-pro-locate',id:config.id,from:Number(el.getAttribute('data-nv-pro-source'))},'*')
  },true);
  addEventListener('submit',e=>{if(enabled){e.preventDefault();e.stopImmediatePropagation()}},true);
  addEventListener('auxclick',e=>{if(enabled){e.preventDefault();e.stopImmediatePropagation()}},true);
 }
 function install(doc,id,enabled){
  const script=doc.createElement('script');
  script.textContent='('+bootstrap.toString()+')('+JSON.stringify({id,enabled}).replace(/</g,'\\u003c')+');';
  doc.head.prepend(script);
  const style=doc.createElement('style');
  style.textContent='[data-nv-code-highlight]{outline:3px solid #ad63f5!important;outline-offset:2px!important}[data-nv-locate-hover]{outline:2px dashed #16a382!important;outline-offset:2px!important}[data-nv-locate-selected]{outline:2px solid #4263eb!important;outline-offset:2px!important}';
  doc.head.append(style);
 }
 window.NolvyaProLocate={install};
})();
