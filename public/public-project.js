(()=>{
 'use strict';
 const status=document.querySelector('#status'),frame=document.querySelector('#site');
 async function run(){
  const slug=new URLSearchParams(location.search).get('slug');
  if(!/^[a-f0-9]{32}$/.test(slug||''))throw Error('Projeto não encontrado.');
  const r=await fetch('/api/public-project?slug='+encodeURIComponent(slug),{cache:'no-store'});
  if(!r.ok)throw Error(r.status===404?'Projeto não encontrado ou despublicado.':'Não foi possível carregar o projeto.');
  const {html}=await r.json();if(typeof html!=='string')throw Error('Projeto inválido.');
  const doc=new DOMParser().parseFromString(html,'text/html');
  const policy=doc.createElement('meta');policy.httpEquiv='Content-Security-Policy';
  policy.content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src https: data:; font-src https: data:; media-src https: data:; connect-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'";
  doc.head.prepend(policy);
  frame.srcdoc='<!doctype html>'+doc.documentElement.outerHTML;frame.hidden=false;status.remove()
 }
 run().catch(e=>status.textContent=e.message||'Não foi possível carregar o projeto.');
})();
