(()=>{
 'use strict';
 const active=new WeakMap();
 function documentFor(project,token,hash=''){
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
  window.NolvyaPreviewNav?.install(doc,token,hash);
  const script=doc.createElement('script');script.textContent=(project.js||'').replace(/<\/script/gi,'<\\/script');doc.body.append(script);
  return '<!doctype html>'+doc.documentElement.outerHTML;
 }
 function stop(frame){
  const old=active.get(frame);if(old){clearTimeout(old.timer);old.controller?.abort();if(old.listener)removeEventListener('message',old.listener);active.delete(frame)}
  frame.removeAttribute('srcdoc');frame.removeAttribute('src');
 }
 function show(frame,project,status,root=project,id='main',hash=''){
  stop(frame);
  if(!project||!String(project.code||'').trim()){status('O projeto está sem HTML. Abra Visual e use Restaurar modelo, se desejar.','error');return}
  const token=globalThis.crypto?.randomUUID?.()||String(Date.now())+Math.random();
  let source;try{source=documentFor(project,token,hash)}catch{status('Não foi possível preparar a prévia. Confira o HTML em Código.','error');return}
  const entry={timer:null,listener:null};active.set(frame,entry);
  entry.listener=e=>{
   if(e.source!==frame.contentWindow||e.data?.id!==token)return;
   if(e.data.type==='nolvya-preview-ready'){
    clearTimeout(entry.timer);
    status(!e.data.visible?'O HTML não contém elementos visíveis.':e.data.errors?'Página carregada com avisos de JavaScript.':'Prévia carregada.',!e.data.visible?'error':'ok');
   }
   if(e.data.type==='nolvya-preview-navigation'){
    if(e.data.kind==='form'){status('Envio de formulário desativado na prévia.','info');return}
    const target=window.NolvyaPreviewNav?.resolve(e.data.href,id);
    const next=target?.id==='main'?root:root.visualPages?.find(p=>p.id===target?.id);
    if(!target||!next){status('Este link não pertence às páginas do projeto.','info');return}
    show(frame,next,status,root,target.id,target.hash||'');
   }
  };
  addEventListener('message',entry.listener);status('Carregando prévia…','loading');
  frame.srcdoc=source;
  entry.timer=setTimeout(()=>{if(active.get(frame)===entry)status('A prévia não respondeu. Tente recarregar.','error')},8000);
 }
 function showStatic(frame,id,status){
  if(!/^[a-z0-9-]+$/.test(id||'')){status('Modelo inválido.','error');return}
  stop(frame);const controller=new AbortController(),entry={controller};active.set(frame,entry);status('Carregando modelo…','loading');
  (async()=>{
   let project=null;
   const response=await fetch('/preset-data/'+encodeURIComponent(id)+'.json',{signal:controller.signal});
   if(response.ok){const data=await response.json();if(data.previewMode==='source')project=data}
   if(!project){
    const legacy=await fetch('/previews/'+encodeURIComponent(id)+'.html',{signal:controller.signal});
    if(!legacy.ok)throw Error();
    project={code:await legacy.text(),css:'',js:''};
   }
   if(active.get(frame)===entry)show(frame,project,status);
  })().catch(e=>{
   if(e.name!=='AbortError'&&active.get(frame)===entry)status('Não foi possível carregar o modelo.','error')
  });
 }
 window.NolvyaPreview={show,showStatic,stop,documentFor};
})();

