(()=>{
 'use strict';
 let host,shadow,dialog,project=null,save=null,connection=null,review=null,oauthWindow=null,epoch=0,busy=false;
 const $=s=>shadow.querySelector(s);
 function element(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n}
 function button(text,fn){const b=element('button',text);b.type='button';b.onclick=fn;return b}
 function note(message,error=false){const n=$('#notice');n.textContent=message;n.className=error?'error':'notice'}
 function mount(){
  if(host)return;
  host=document.createElement('div');host.id='nolvya-github-dialog';document.body.append(host);shadow=host.attachShadow({mode:'open'});
  shadow.innerHTML=`<style>
   *{box-sizing:border-box}dialog{width:min(680px,calc(100vw - 24px));max-height:90dvh;border:1px solid #dce2ec;border-radius:20px;background:#fff;color:#182235;padding:0;font:14px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;box-shadow:0 24px 70px #18223530;color-scheme:light}
   dialog::backdrop{background:#1f293b61;backdrop-filter:blur(4px)}.wrap{padding:24px;display:grid;gap:16px}.head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-bottom:14px;border-bottom:1px solid #e4e9f1}h2,h3,p{margin:0}h2{font-size:23px;letter-spacing:-.035em}h3{font-size:17px;letter-spacing:-.02em}
   button,input,select{font:inherit;color:#182235;border:1px solid #dce2ec;background:#fff;border-radius:9px;padding:9px 12px;min-width:0}button{cursor:pointer;font-weight:600;transition:background .15s,border-color .15s}button:hover:not(:disabled){background:#f2f5fa;border-color:#b9c5d8}button:disabled{opacity:.48;cursor:not-allowed}.primary{background:#315cf5;color:#fff;border-color:#315cf5}.primary:hover:not(:disabled){background:#2449d7;border-color:#2449d7}
   label{display:grid;gap:6px;color:#344258;font-size:13px;font-weight:600}input,select{width:100%;font-weight:400}button:focus-visible,input:focus-visible,select:focus-visible,a:focus-visible{outline:3px solid #a2b4ff;outline-offset:2px}
   .row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}.panel{display:grid;gap:12px;border-top:1px solid #e4e9f1;padding-top:16px}.notice:not(:empty){color:#31519b;background:#f0f4ff;border:1px solid #dbe5ff;border-radius:10px;padding:10px 12px}.error{color:#a12828!important;background:#fff1f1!important;border-color:#f5cccc!important}small{color:#596579}a{color:#254ccc;text-decoration:none;font-weight:600}a:hover{text-decoration:underline}details{border:1px solid #dce2ec;border-radius:9px;padding:10px}summary{cursor:pointer;font-weight:600}
   pre{white-space:pre-wrap;overflow-wrap:anywhere;max-height:220px;overflow:auto;background:#f4f6fa;color:#26354c;border-radius:7px;padding:9px;margin:4px 0;font:12px/1.5 Consolas,monospace}.diff{display:grid;grid-template-columns:1fr 1fr;gap:8px}.before{border-left:3px solid #d45b5b}.after{border-left:3px solid #258665}[hidden]{display:none!important}
   @media(max-width:500px){.wrap{padding:16px}.grid,.diff{grid-template-columns:1fr}}
  </style><dialog aria-labelledby="title"><div class="wrap">
   <div class="head"><div><small>Integrações · Nolvya One</small><h2 id="title">GitHub</h2></div><button id="close" aria-label="Fechar">×</button></div>
   <p id="notice" class="notice" role="status" aria-live="polite"></p>
   <div class="row"><button id="connect" class="primary">Conectar GitHub</button><button id="disconnect" hidden>Desconectar</button><a id="install" target="_blank" rel="noopener noreferrer" hidden>Instalar GitHub App</a><button id="refresh">Atualizar conexão</button><button id="cloneRepo" hidden>Clonar repositório</button></div>
   <section id="projectPanel" class="panel" hidden><h3>Destino da publicação</h3><small>Selecione um repositório e uma branch existentes. A revisão mostra os arquivos que serão substituídos.</small>
    <label>Repositório<select id="repo"></select></label><label>Branch<select id="branch"></select></label>
    <label>Pasta no repositório (opcional)<input id="folder" placeholder="Ex. sites/meu-projeto" maxlength="160"></label>
    <button id="reviewButton">Revisar arquivos</button>
   </section>
   <section id="reviewPanel" class="panel" hidden><h3>Revisão dos arquivos</h3><small id="base"></small><div id="changes" class="panel"></div>
    <label>Mensagem do commit<input id="message" maxlength="200" value="Atualiza projeto pelo Nolvya One"></label>
    <button id="publish" class="primary">Publicar commit</button>
   </section>
   <div id="result" class="panel" hidden></div>
  </div></dialog>`;
  dialog=$('dialog');$('#close').onclick=()=>dialog.close();
  $('#connect').onclick=connect;$('#disconnect').onclick=disconnect;$('#refresh').onclick=()=>refresh().catch(showError);
  $('#cloneRepo').onclick=()=>{dialog.close();window.NolvyaRepo?.openClone()};
  $('#repo').onchange=()=>{invalidate();loadBranches().catch(showError)};
  $('#branch').onchange=invalidate;$('#folder').oninput=invalidate;
  $('#reviewButton').onclick=()=>reviewFiles().catch(showError);
  $('#publish').onclick=()=>publish().catch(showError);
  addEventListener('message',e=>{
   if(e.origin!==location.origin||e.source!==oauthWindow||e.data?.type!=='nolvya-github-auth')return;
   oauthWindow=null;if(e.data.result==='connected')refresh().catch(showError);
   else note('Autorização não concluída. Tente conectar novamente.',true)
  })
 }
 function showError(e){note(e.message||'Falha na integração.',true)}
 async function api(action,body){
  const token=await window.NolvyaAuth.accessToken();
  const r=await fetch('/api/github/'+action,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+token,...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});
  const data=await r.json().catch(()=>({}));if(!r.ok)throw Error(data.error||'Falha na integração GitHub.');return data
 }
 function invalidate(){review=null;$('#reviewPanel').hidden=true;$('#result').hidden=true}
 function option(value,label){const o=element('option',label);o.value=value;return o}
 async function refresh(){
  const id=++epoch;note('Consultando conexão…');$('#connect').hidden=true;$('#disconnect').hidden=true;$('#cloneRepo').hidden=true;$('#projectPanel').hidden=true;$('#install').hidden=true;invalidate();
  const s=await api('status');if(id!==epoch)return;connection=s;
  $('#connect').hidden=!s.configured||s.connected;$('#disconnect').hidden=!s.connected;
  $('#cloneRepo').hidden=!s.connected;
  if(s.installUrl){$('#install').href=s.installUrl;$('#install').hidden=false}
  if(!s.configured){note('A integração precisa ser configurada pelo administrador na Vercel.',true);return}
  if(!s.connected){note('Conecte sua conta GitHub para escolher um repositório.');return}
  note('Conectado como '+s.login+'.');
  if(!project){note('Conectado como '+s.login+'. Abra um projeto para publicar.');return}
  $('#projectPanel').hidden=false;const select=$('#repo');select.replaceChildren();
  let page=1,more=true,items=[];
  while(more&&page<=100){const r=await api('repos?page='+page++);items.push(...r.items);more=r.more}
  if(id!==epoch)return;
  for(const repo of items.filter(r=>r.canPush))select.append(option(repo.name,repo.name+(repo.private?' · privado':'')));
  if(!select.options.length){select.append(option('','Nenhum repositório com escrita'));note('Instale a GitHub App em um repositório com permissão de escrita.',true);return}
  if(project.githubLink&&[...select.options].some(o=>o.value===project.githubLink.repo))select.value=project.githubLink.repo;
  $('#folder').value=project.githubLink?.repo===select.value?project.githubLink.folder||'':'';
  await loadBranches()
 }
 async function loadBranches(){
  const repo=$('#repo').value,select=$('#branch');select.replaceChildren();if(!repo)return;
  const id=++epoch;let page=1,more=true,names=[];
  while(more&&page<=100){const r=await api('branches?repo='+encodeURIComponent(repo)+'&page='+page++);names.push(...r.items);more=r.more}
  if(id!==epoch||repo!==$('#repo').value)return;
  names.forEach(n=>select.append(option(n,n)));
  if(project?.githubLink?.repo===repo&&names.includes(project.githubLink.branch))select.value=project.githubLink.branch
 }
 function connect(){
  if(busy)return;
  oauthWindow=window.open('about:blank','nolvya-github-oauth','popup,width=650,height=760');
  if(!oauthWindow){note('Permita pop-ups para conectar o GitHub.',true);return}
  busy=true;note('Abrindo autorização…');
  api('start',{}).then(r=>{if(oauthWindow&&!oauthWindow.closed)oauthWindow.location.href=r.url;else note('A janela de autorização foi fechada.',true)})
   .catch(e=>{oauthWindow?.close();oauthWindow=null;showError(e)}).finally(()=>busy=false)
 }
 async function disconnect(){
  if(!confirm('Desconectar a conta GitHub deste navegador?'))return;
  try{await api('disconnect',{});await refresh()}catch(e){showError(e)}
 }
 async function files(){
  if(!project)throw Error('Abra um projeto para publicar.');
  const pages=[{id:'index',code:project.code,css:project.css||'',js:project.js||''},...(project.visualPages||[])];
  const output=[];
  for(const p of pages){
   if(p.id!=='index'&&!/^(page-[a-z0-9-]+|legacy-\d+)$/.test(p.id))throw Error('Nome de página incompatível com a publicação.');
   const main=p.id==='index',css=main||p.css===project.css?'styles.css':p.id+'.css',js=main||p.js===project.js?'app.js':p.id+'.js';
   const doc=new DOMParser().parseFromString(p.code||'','text/html');
   let link=[...doc.querySelectorAll('link[rel=stylesheet]')].find(n=>/(^|\/)styles\.css(?:[?#]|$)/.test(n.getAttribute('href')||''));
   if(!link){link=doc.createElement('link');link.rel='stylesheet';doc.head.append(link)}link.setAttribute('href',css);
   let script=[...doc.querySelectorAll('script[src]')].find(n=>/(^|\/)app\.js(?:[?#]|$)/.test(n.getAttribute('src')||''));
   if(!script){script=doc.createElement('script');doc.body.append(script)}script.setAttribute('src',js);
   output.push({path:main?'index.html':p.id+'.html',content:'<!doctype html>\n'+doc.documentElement.outerHTML});
   if(main||css!=='styles.css')output.push({path:css,content:p.css||''});
   if(main||js!=='app.js')output.push({path:js,content:p.js||''})
  }
  if(window.NolvyaFormat?.inlineAssets){
   for(const f of output)f.content=await window.NolvyaFormat.inlineAssets(f.content)
  }
  return output
 }
 async function payload(){return {repo:$('#repo').value,branch:$('#branch').value,folder:$('#folder').value.trim(),files:await files()}}
 async function reviewFiles(){
  if(busy)return;invalidate();const data=await payload();if(!data.repo||!data.branch)throw Error('Selecione repositório e branch.');
  busy=true;note('Comparando arquivos…');
  try{
   const r=await api('review',data);review={data:JSON.stringify(data),baseSha:r.sha};
   $('#changes').replaceChildren();$('#base').textContent='Base '+r.sha.slice(0,12)+' · '+data.repo+' / '+data.branch;
   for(const f of r.changes){
    const d=element('details'),s=element('summary',(f.kind==='added'?'Novo · ':'Alterado · ')+f.path),diff=element('div',undefined,'diff');
    for(const [label,value,cls] of [['Antes',f.before,'before'],['Depois',f.content,'after']]){
     const col=element('div'),pre=element('pre',value||'(vazio)',cls);col.append(element('small',label),pre);diff.append(col)
    }
    d.append(s,diff);$('#changes').append(d)
   }
   $('#reviewPanel').hidden=!r.changes.length;note(r.changes.length? r.changes.length+' arquivo(s) para revisar.':'Nenhuma alteração encontrada.')
  }finally{busy=false}
 }
 async function publish(){
  if(busy||!review)return;
  const data=await payload();if(JSON.stringify(data)!==review?.data){invalidate();throw Error('O projeto mudou. Revise novamente.')}
  const message=$('#message').value.trim();if(!message)throw Error('Informe a mensagem do commit.');
  if(!confirm('Publicar os arquivos revisados em '+data.repo+' / '+data.branch+'?'))return;
  busy=true;$('#publish').disabled=true;note('Publicando commit…');
  try{
   const r=await api('publish',{...data,baseSha:review.baseSha,message});
   project.githubLink={repo:data.repo,branch:data.branch,folder:data.folder};
   invalidate();const a=element('a','Abrir commit '+r.sha.slice(0,7));a.href=r.url;a.target='_blank';a.rel='noopener noreferrer';
   $('#result').replaceChildren(a);$('#result').hidden=false;note('Commit publicado com sucesso.');
   if(save){try{if(await save()===false)throw Error()}catch{note('Commit publicado. Não foi possível salvar a preferência de repositório.',true)}}
  }catch(e){invalidate();throw e}finally{busy=false;$('#publish').disabled=false}
 }
 function open(p=null,saveFn=null){
  mount();project=p;save=saveFn;connection=null;invalidate();dialog.showModal();refresh().catch(showError)
 }
 window.NolvyaGitHub={open,request:api};
})();
