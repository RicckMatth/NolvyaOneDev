(()=>{
 'use strict';
 const frame=document.querySelector('#preview'),waiting=document.querySelector('#waiting'),label=document.querySelector('#connection');
 const session=decodeURIComponent(location.hash.slice(1));let current=null,revision=0,token='',ready=false,locating=false,sourceRevision=0,codeHighlight=null;
 const valid=/^[a-f0-9-]{20,80}$/i.test(session),owner=window.opener;
 const tell=msg=>{if(owner&&!owner.closed&&valid)owner.postMessage({...msg,session},location.origin)};
 function status(text,state){label.textContent=text;label.dataset.state=state}
 function sendHighlight(){
  if(!ready||!codeHighlight||codeHighlight.sourceRevision!==sourceRevision)return;
  frame.contentWindow?.postMessage({type:'nv-code-highlight',id:token,enabled:codeHighlight.enabled,from:codeHighlight.from,selector:codeHighlight.selector},'*')
 }
 function render(hash=''){
  if(!current)return;
  token=globalThis.crypto?.randomUUID?.()||String(Date.now())+Math.random();
  const doc=new DOMParser().parseFromString(current.code||'','text/html');
  doc.querySelectorAll('link[rel=stylesheet]').forEach(n=>{if(/(^|\/)styles\.css(?:[?#]|$)/.test(n.getAttribute('href')||''))n.remove()});
  doc.querySelectorAll('script[src]').forEach(n=>{if(/(^|\/)app\.js(?:[?#]|$)/.test(n.getAttribute('src')||''))n.remove()});
  if(!doc.querySelector('base')){const b=doc.createElement('base');b.href=location.origin+'/';doc.head.prepend(b)}
  const viewport=doc.querySelector('meta[name=viewport]')||doc.createElement('meta');
  viewport.name='viewport';viewport.content='width=device-width,initial-scale=1';if(!viewport.parentNode)doc.head.append(viewport);
  const style=doc.createElement('style');style.id='__nolvya_pro_css';style.textContent=(current.css||'').replace(/<\/style/gi,'<\\/style');doc.head.append(style);
  const bridge=doc.createElement('script');
  bridge.textContent='(()=>{const id='+JSON.stringify(token)+';let errors=0;addEventListener("error",()=>errors++);addEventListener("unhandledrejection",()=>errors++);addEventListener("message",e=>{if(e.source!==parent||e.data?.id!==id||e.data.type!=="nv-pro-css")return;const style=document.getElementById("__nolvya_pro_css");if(style)style.textContent=e.data.css});addEventListener("DOMContentLoaded",()=>parent.postMessage({type:"nv-pro-frame-ready",id,errors},"*"))})();';
  doc.head.prepend(bridge);
  window.NolvyaPreviewNav?.install(doc,token,hash);
  window.NolvyaProLocate?.install(doc,token,locating);
  const script=doc.createElement('script');script.textContent=(current.js||'').replace(/<\/script/gi,'<\\/script');doc.body.append(script);
  ready=false;waiting.hidden=true;status('Atualizando…','sync');
  frame.srcdoc='<!doctype html>'+doc.documentElement.outerHTML;
 }
 const requestHighlightToggle=()=>tell({type:'nolvya-pro-highlight-toggle'});
 document.querySelector('#codeHighlight').onclick=requestHighlightToggle;
 document.addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&e.altKey&&!e.getModifierState('AltGraph')&&(e.code==='KeyL'||e.key.toLowerCase()==='l')){
   e.preventDefault();if(!e.repeat)requestHighlightToggle()
  }
 });
 document.querySelector('#locateElement').onclick=()=>{
  locating=!locating;document.querySelector('#locateElement').setAttribute('aria-pressed',String(locating));
  frame.contentWindow?.postMessage({type:'nv-locate-mode',id:token,enabled:locating},'*');
  status(locating?'Localização ativa':'Prévia interativa',locating?'locating':'live')
 };
 addEventListener('message',e=>{
  if(e.source===frame.contentWindow&&e.data?.type==='nv-highlight-toggle'&&e.data.id===token){requestHighlightToggle();return}
  if(e.source===frame.contentWindow&&e.data?.type==='nv-pro-locate'&&e.data.id===token&&locating){
   tell({type:'nolvya-pro-locate',from:e.data.from,sourceRevision});status('Elemento localizado no código','live');return
  }
  if(e.source===frame.contentWindow&&e.data?.type==='nolvya-preview-navigation'&&e.data.id===token){
   if(e.data.kind==='form'){status('Envio de formulário desativado na prévia.','idle');return}
   tell({type:'nolvya-pro-navigate',href:e.data.href});return
  }
  if(e.source===frame.contentWindow&&e.data?.type==='nv-pro-frame-ready'&&e.data.id===token){
   ready=true;sendHighlight();status(e.data.errors?'JavaScript com erros':'Sincronizada',e.data.errors?'error':'live');
   tell({type:'nolvya-pro-status',revision,error:!!e.data.errors});return
  }
  if(!valid||e.source!==owner||e.origin!==location.origin||e.data?.session!==session)return;
  const m=e.data;if(m.type!=='nolvya-pro-highlight'&&(!Number.isSafeInteger(m.revision)||m.revision<revision))return;
  if(m.type==='nolvya-pro-highlight'&&Number.isSafeInteger(m.sourceRevision)){
   codeHighlight={sourceRevision:m.sourceRevision,enabled:!!m.enabled,from:Number.isSafeInteger(m.from)?m.from:null,selector:typeof m.selector==='string'&&m.selector.length<=4096?m.selector:null};
   document.querySelector('#codeHighlight').setAttribute('aria-pressed',String(codeHighlight.enabled));
   sendHighlight();return
  }
  if(m.type==='nolvya-pro-render'&&m.project&&typeof m.project.code==='string'){
   current={code:m.project.code,css:String(m.project.css||''),js:String(m.project.js||'')};revision=m.revision;sourceRevision=m.revision;render(typeof m.anchor==='string'?m.anchor:'')
  }else if(m.type==='nolvya-pro-css'&&current){
   current.css=String(m.css||'');revision=m.revision;
   if(ready){frame.contentWindow.postMessage({type:'nv-pro-css',id:token,css:current.css},'*');status('Sincronizada','live');tell({type:'nolvya-pro-status',revision,error:false})}
   else render()
  }
 });
 document.querySelector('#reload').onclick=()=>render();
 document.querySelector('#fullscreen').onclick=async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await frame.requestFullscreen()}
  catch{status('Tela cheia indisponível neste navegador.','error')}
 };
 const dialog=document.querySelector('#screenDialog'),list=document.querySelector('#screenList');
 document.querySelector('#closeDialog').onclick=()=>dialog.close();
 document.querySelector('#screen').onclick=async()=>{
  list.replaceChildren();dialog.showModal();
  if(!window.getScreenDetails){list.textContent='Arraste esta janela para o monitor desejado. O navegador não oferece seleção automática.';return}
  try{
   const details=await window.getScreenDetails();
   for(const s of details.screens){
    const b=document.createElement('button');b.textContent=(s.label||'Monitor')+' · '+s.width+' × '+s.height+(s.isPrimary?' · principal':'');
    b.onclick=()=>{try{window.moveTo(s.availLeft,s.availTop);window.resizeTo(s.availWidth,s.availHeight);dialog.close();status('Se necessário, arraste a janela até o monitor.','idle')}catch{status('Movimente a janela manualmente.','error')}};
    list.append(b)
   }
  }catch{list.textContent='Permissão indisponível. Arraste a janela para o monitor desejado.'}
 };
 addEventListener('pagehide',()=>tell({type:'nolvya-pro-closing'}));
 if(valid&&owner&&!owner.closed){tell({type:'nolvya-pro-ready'})}
 else{status('Sem conexão com a IDE','error');waiting.hidden=false}
 setInterval(()=>{if(owner?.closed){status('IDE desconectada','error')}},2000);
})();
