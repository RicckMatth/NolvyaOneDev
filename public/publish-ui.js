(()=>{
 'use strict';
 const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n};
 function open({project,cloud,render,save}){
  const d=el('dialog');d.className='nv-ai-dialog';d.setAttribute('aria-label','Publicação do projeto');
  const h=el('div');h.className='nv-ai-head';h.append(el('h2','Publicar por link'));
  const close=el('button','Fechar');close.onclick=()=>d.close();h.append(close);d.append(h);
  const status=el('p');status.setAttribute('role','status');
  const link=el('a');link.target='_blank';link.rel='noopener noreferrer';link.hidden=true;
  const publish=el('button','Publicar versão atual'),remove=el('button','Despublicar');
  const row=el('div');row.className='nv-ai-head';row.append(publish,remove);
  const refresh=()=>{link.hidden=!project.publicSlug;remove.hidden=!project.publicSlug;
   if(project.publicSlug){link.href=location.origin+'/p.html?slug='+project.publicSlug;link.textContent='Abrir link público'}};
  if(!cloud)status.textContent='A publicação por link exige armazenamento em nuvem habilitado no plano pago. Você pode exportar o HTML como backup.';
  else if(project.visualPages?.length)status.textContent='A publicação por link está disponível para projetos de uma página. Exporte o projeto multipágina como ZIP.';
  else status.textContent='A versão publicada fica acessível a qualquer pessoa com o link. Revise o conteúdo antes de publicar.';
  publish.disabled=!cloud||!!project.visualPages?.length;
  async function rpc(name,body){return NolvyaAuth.db('rpc/'+name,{method:'POST',body})}
  if(cloud){
   publish.disabled=remove.disabled=true;
   rpc('nolvya_publication_status',{p_id:project.id}).then(slug=>{
    if(typeof slug==='string'&&/^[a-f0-9]{32}$/.test(slug))project.publicSlug=slug;
    else delete project.publicSlug;
    refresh();publish.disabled=!!project.visualPages?.length
   }).catch(()=>{status.textContent='Publicação ainda não configurada ou indisponível. Confira o SQL no Supabase.'})
   .finally(()=>{remove.disabled=false})
  }
  publish.onclick=async()=>{
   if(!cloud||!confirm('Publicar uma cópia pública desta página?'))return;
   publish.disabled=remove.disabled=true;status.textContent='Publicando…';
   try{
    const source=render();if(new TextEncoder().encode(source).length>1048576)throw Error('A página excede o limite de 1 MB.');
    const slug=await rpc('nolvya_publish',{p_id:project.id,p_html:source});
    if(typeof slug!=='string'||!/^[a-f0-9]{32}$/.test(slug))throw Error('Resposta de publicação inválida.');
    project.publicSlug=slug;refresh();await save();status.textContent='Versão publicada.'
   }catch(e){status.textContent=e.message||'Não foi possível publicar. Confira a configuração do plano.'}
   finally{publish.disabled=false;remove.disabled=false}
  };
  remove.onclick=async()=>{
   if(!confirm('Despublicar o link?'))return;publish.disabled=remove.disabled=true;
   try{await rpc('nolvya_unpublish',{p_id:project.id});delete project.publicSlug;refresh();await save();status.textContent='Link despublicado.'}
   catch(e){status.textContent=e.message||'Não foi possível despublicar.'}
   finally{publish.disabled=!cloud||!!project.visualPages?.length;remove.disabled=false}
  };
  d.append(status,link,row);refresh();document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal()
 }
 window.NolvyaPublish={open}
})();
