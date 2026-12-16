(()=>{
 'use strict';
 // Runs inside the sandboxed project preview. Source offsets belong to the
 // current HTML revision and are never written to the project.
 function bootstrap(config){
  let enabled=!!config.enabled,hover=null;
  function clear(){if(hover)hover.removeAttribute('data-nv-locate-hover');hover=null}
  function target(e){return e.target?.closest?.('[data-nv-pro-source]')||null}
  addEventListener('message',e=>{
   if(e.source!==parent||e.data?.id!==config.id||e.data.type!=='nv-locate-mode')return;
   enabled=!!e.data.enabled;if(!enabled)clear()
  });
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
  style.textContent='[data-nv-locate-hover]{outline:2px dashed #16a382!important;outline-offset:2px!important}[data-nv-locate-selected]{outline:2px solid #4263eb!important;outline-offset:2px!important}';
  doc.head.append(style);
 }
 window.NolvyaProLocate={install};
})();
