(()=>{
 'use strict';
 const active=new WeakMap();
 function documentFor(project,token){
  const doc=new DOMParser().parseFromString(project.code||'','text/html');
  doc.querySelectorAll('link[rel=stylesheet]').forEach(n=>{if(/(^|\/)styles\.css(?:[?#]|$)/.test(n.getAttribute('href')||''))n.remove()});
  doc.querySelectorAll('script[src]').forEach(n=>{if(/(^|\/)app\.js(?:[?#]|$)/.test(n.getAttribute('src')||''))n.remove()});
  const base=doc.createElement('base');base.href=location.origin+'/';if(!doc.querySelector('base'))doc.head.prepend(base);
  const viewport=doc.querySelector('meta[name=viewport]')||doc.createElement('meta');
  viewport.name='viewport';viewport.content='width=device-width,initial-scale=1';if(!viewport.parentNode)doc.head.append(viewport);
  const style=doc.createElement('style');style.textContent=(project.css||'').replace(/<\/style/gi,'<\\/style');doc.head.append(style);
  const boot=doc.createElement('script');
  boot.textContent='(()=>{const id='+JSON.stringify(token)+';let errors=0;addEventListener("error",()=>errors++);addEventListener("DOMContentLoaded",()=>{const nodes=[...document.body.querySelectorAll("*")].filter(e=>!["SCRIPT","STYLE","LINK","META"].includes(e.tagName)&&e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0);parent.postMessage({type:"nolvya-preview-ready",id,visible:nodes.length,errors},"*")})})();';
  doc.head.prepend(boot);
  const script=doc.createElement('script');script.textContent=(project.js||'').replace(/<\/script/gi,'<\\/script');doc.body.append(script);
  return '<!doctype html>'+doc.documentElement.outerHTML;
 }
 function stop(frame){
  const old=active.get(frame);if(old){clearTimeout(old.timer);if(old.listener)removeEventListener('message',old.listener);if(old.onLoad)frame.removeEventListener('load',old.onLoad);if(old.url)URL.revokeObjectURL(old.url);active.delete(frame)}
  frame.removeAttribute('srcdoc');frame.removeAttribute('src');
 }
 function show(frame,project,status){
  stop(frame);
  if(!project||!String(project.code||'').trim()){status('O projeto está sem HTML. Abra Visual e use Restaurar modelo, se desejar.','error');return}
  const token=globalThis.crypto?.randomUUID?.()||String(Date.now())+Math.random();
  let source;try{source=documentFor(project,token)}catch{status('Não foi possível preparar a prévia. Confira o HTML em Código.','error');return}
  const entry={url:null,timer:null,listener:null,attempt:0};active.set(frame,entry);
  function load(useBlob){
   frame.removeAttribute('srcdoc');frame.removeAttribute('src');
   if(useBlob&&typeof URL.createObjectURL==='function'){
    entry.url=URL.createObjectURL(new Blob([source],{type:'text/html;charset=utf-8'}));frame.src=entry.url;
   }else frame.srcdoc=source;
   clearTimeout(entry.timer);
   entry.timer=setTimeout(()=>{
    if(active.get(frame)!==entry)return;
    if(entry.attempt===0){entry.attempt++;if(entry.url){URL.revokeObjectURL(entry.url);entry.url=null}load(false)}
    else{status('A prévia não respondeu. Tente recarregar ou abrir o modelo original.','error');removeEventListener('message',entry.listener)}
   },4500);
  }
  entry.listener=e=>{
   if(e.source!==frame.contentWindow||e.data?.type!=='nolvya-preview-ready'||e.data.id!==token)return;
   clearTimeout(entry.timer);removeEventListener('message',entry.listener);
   if(!e.data.visible)status('O HTML não contém elementos visíveis. Confira Código ou abra o modelo original.','error');
   else status(e.data.errors?'Página carregada com avisos de JavaScript.':'Prévia carregada.','ok');
  };
  addEventListener('message',entry.listener);status('Carregando prévia…','loading');
  try{load(true)}catch{entry.attempt++;load(false)}
 }
 function showStatic(frame,id,status){
  if(!/^[a-z0-9-]+$/.test(id||'')){status('Modelo inválido.','error');return}
  stop(frame);
  const entry={timer:null,onLoad:null};active.set(frame,entry);
  entry.onLoad=()=>{if(active.get(frame)!==entry)return;clearTimeout(entry.timer);frame.removeEventListener('load',entry.onLoad);status('Modelo carregado.','ok')};
  frame.addEventListener('load',entry.onLoad);status('Carregando modelo…','loading');
  entry.timer=setTimeout(()=>{if(active.get(frame)===entry)status('O modelo demorou a carregar. Tente recarregar.','error')},10000);
  frame.src='/previews/'+encodeURIComponent(id)+'.html';
 }
 window.NolvyaPreview={show,showStatic,stop,documentFor};
})();
