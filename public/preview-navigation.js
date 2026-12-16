(()=>{
 'use strict';
 // This function is serialized into the isolated preview before project scripts.
 function inFrame(config){
  function anchor(hash){
   if(!hash||hash==='#'){window.scrollTo(0,0);return}
   let id;try{id=decodeURIComponent(hash.slice(1))}catch{id=hash.slice(1)}
   const target=document.getElementById(id)||[...document.getElementsByName(id)].find(n=>n.tagName==='A');
   if(target)target.scrollIntoView({block:'start'});
  }
  function tell(kind,href){parent.postMessage({type:'nolvya-preview-navigation',id:config.id,kind,href},'*')}
  document.addEventListener('click',e=>{
   if(e.defaultPrevented)return;
   const link=e.target?.closest?.('a[href],area[href]');if(!link)return;
   const href=(link.getAttribute('href')||'').trim();
   e.preventDefault();
   if(!href||href.startsWith('#')){anchor(href);return}
   if(href==='/'||href==='.'||href==='./'){anchor('');return}
   tell('link',href);
  });
  document.addEventListener('auxclick',e=>{if(e.target?.closest?.('a[href],area[href]'))e.preventDefault()});
  document.addEventListener('submit',e=>{
   if(e.defaultPrevented||e.target?.method==='dialog')return;
   e.preventDefault();tell('form','');
  });
  try{HTMLFormElement.prototype.submit=function(){tell('form','')}}catch{}
  if(config.hash)addEventListener('DOMContentLoaded',()=>anchor(config.hash),{once:true});
 }
 function install(doc,id,hash=''){
  doc.querySelectorAll('meta[http-equiv]').forEach(n=>{if(n.httpEquiv.toLowerCase()==='refresh')n.remove()});
  const script=doc.createElement('script');
  const config=JSON.stringify({id,hash}).replace(/</g,'\\u003c');
  script.textContent='('+inFrame.toString()+')('+config+');';doc.head.prepend(script);
 }
 function resolve(href,currentId='main'){
  if(typeof href!=='string'||!href.trim())return null;
  const raw=href.trim();if(/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(raw))return null;
  let url;try{url=new URL(raw,'https://project.invalid/')}catch{return null}
  if(url.origin!=='https://project.invalid')return null;
  const file=url.pathname.replace(/^\/+/, '');
  if(!file||file==='index.html')return {id:'main',hash:url.hash};
  if(!/^[a-z0-9_-]+\.html$/i.test(file))return null;
  return {id:file.slice(0,-5),hash:url.hash};
 }
 window.NolvyaPreviewNav={install,resolve};
})();
