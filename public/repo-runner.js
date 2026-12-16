/* Project runner. The local preview is an isolated static document. Server
   processes are prepared for GitHub Codespaces and never run on Nolvya. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.NolvyaRepoRunner=api;
})(typeof window==='object'?window:globalThis,function(){
 'use strict';
 function inspect(paths){
  const set=new Set(paths),html=paths.filter(p=>/\.html?$/i.test(p)&&!/(^|\/)(node_modules|vendor|dist|build)\//i.test(p)).sort();
  const preferred=['index.html','public/index.html','src/index.html'].find(p=>html.includes(p))||html[0]||'';
  const php=paths.some(p=>/\.php$/i.test(p)),mysql=set.has('database/schema.sql');
  const hasContainer=paths.some(p=>p==='.devcontainer.json'||p.startsWith('.devcontainer/'));
  return {html,preferred,php,mysql,hasContainer,phpPublic:set.has('public/index.php'),node:set.has('package.json')};
 }
 function codespacesUrl(repo,branch){
  if(!/^[\w.-]+\/[\w.-]+$/.test(repo)||!branch)return '';
  return 'https://codespaces.new/'+repo.split('/').map(encodeURIComponent).join('/')+'/tree/'+branch.split('/').map(encodeURIComponent).join('/');
 }
 function localPath(page,ref){
  if(!ref||/^(?:[a-z][\w+.-]*:|\/\/|#)/i.test(ref.trim()))return '';
  try{
   const base='https://workspace.invalid/'+page.split('/').map(encodeURIComponent).join('/');
   const u=new URL(ref,base);
   if(u.origin!=='https://workspace.invalid')return '';
   const p=decodeURIComponent(u.pathname).replace(/^\//,'');
   return p&&!p.split('/').some(x=>!x||x==='.'||x==='..')?p:'';
  }catch{return ''}
 }
 function phpFiles(withDb){
  const config={name:'Nolvya · PHP de desenvolvimento',dockerComposeFile:'compose.yml',service:'app',workspaceFolder:'/workspaces/project',forwardPorts:[8080],portsAttributes:{'8080':{label:'PHP local',onAutoForward:'notify'}},postStartCommand:'sh .devcontainer/start.sh',overrideCommand:false};
  const app=['services:','  app:','    build:','      context: .','      dockerfile: Dockerfile','    volumes:','      - ..:/workspaces/project:cached','    working_dir: /workspaces/project','    command: sleep infinity'];
  if(withDb)app.push('    environment:','      APP_ENV: development','      APP_DEBUG: "false"','      APP_URL: http://localhost:8080','      SESSION_SECURE_COOKIE: "false"','      ALLOW_REGISTRATION: "true"','      DB_HOST: db','      DB_PORT: "3306"','      DB_DATABASE: nolvya_dev','      DB_USERNAME: nolvya_dev','      DB_PASSWORD: nolvya_dev_only','    depends_on:','      db:','        condition: service_healthy','  db:','    image: mysql:8.4','    environment:','      MYSQL_DATABASE: nolvya_dev','      MYSQL_USER: nolvya_dev','      MYSQL_PASSWORD: nolvya_dev_only','      MYSQL_ROOT_PASSWORD: root_dev_only','    volumes:','      - db_data:/var/lib/mysql','      - ../database/schema.sql:/docker-entrypoint-initdb.d/001-schema.sql:ro','    healthcheck:','      test: ["CMD-SHELL", "mysqladmin ping -h localhost -p$$MYSQL_ROOT_PASSWORD --silent"]','      interval: 5s','      timeout: 5s','      retries: 30','volumes:','  db_data:');
  return [
   {path:'.devcontainer/devcontainer.json',content:JSON.stringify(config,null,2)+'\n'},
   {path:'.devcontainer/Dockerfile',content:'FROM php:8.3-cli-bookworm\nRUN apt-get update && apt-get install -y --no-install-recommends git libonig-dev && docker-php-ext-install pdo_mysql mbstring && rm -rf /var/lib/apt/lists/*\n'},
   {path:'.devcontainer/compose.yml',content:app.join('\n')+'\n'},
   {path:'.devcontainer/start.sh',content:'#!/bin/sh\nset -eu\ncd /workspaces/project\nif [ -f /tmp/nolvya-php.pid ] && kill -0 "$(cat /tmp/nolvya-php.pid)" 2>/dev/null; then exit 0; fi\nnohup php -S 0.0.0.0:8080 -t public > /tmp/nolvya-php.log 2>&1 < /dev/null &\necho $! > /tmp/nolvya-php.pid\n'}
  ]
 }
 function buildStatic(html,page,contents){
  const doc=new DOMParser().parseFromString(html,'text/html');
  const get=p=>contents.get(p);
  for(const n of doc.querySelectorAll('base,meta[http-equiv],iframe,frame,object,embed,link[rel]:not([rel="stylesheet"])'))n.remove();
  for(const n of doc.querySelectorAll('link[rel="stylesheet"]')){
   const p=localPath(page,n.getAttribute('href')),v=get(p);
   if(typeof v!=='string'){n.remove();continue}
   const style=doc.createElement('style');style.textContent=v.replace(/<\/style/gi,'<\\/style');n.replaceWith(style)
  }
  for(const n of doc.querySelectorAll('script[src]')){
   const p=localPath(page,n.getAttribute('src')),v=get(p);
   if(typeof v!=='string'){n.remove();continue}
   n.removeAttribute('src');n.textContent=v.replace(/<\/script/gi,'<\\/script')
  }
  const csp=doc.createElement('meta');csp.httpEquiv='Content-Security-Policy';
  csp.content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
  doc.head.prepend(csp);
  // Keep navigation and form submission inside the preview controls.
  const guard=doc.createElement('script');
  guard.textContent="document.addEventListener('click',function(e){if(e.target.closest&&e.target.closest('a[href]'))e.preventDefault()},true);document.addEventListener('submit',function(e){e.preventDefault()},true)";
  doc.head.append(guard);
  return '<!doctype html>\n'+doc.documentElement.outerHTML
 }
 let dialog=null,session=0;
 const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
 function open(opts){
  if(dialog?.open)dialog.close();if(dialog)dialog.remove();
  const id=++session,info=inspect(opts.paths);
  dialog=node('dialog',undefined,'nv-repo-dialog nv-runner');dialog.setAttribute('aria-labelledby','nvRunTitle');
  const wrap=node('div',undefined,'run-wrap'),head=node('div',undefined,'head'),heading=node('div'),title=node('h2','Executar projeto');
  title.id='nvRunTitle';heading.append(node('small',opts.repo+' / '+opts.branch),title);
  const close=node('button','Fechar');close.onclick=()=>dialog.close();head.append(heading,close);wrap.append(head);
  const status=node('p','','run-status');status.setAttribute('role','status');
  const features=[info.php&&'PHP',info.mysql&&'MySQL',info.node&&'Node.js',info.html.length&&'HTML'].filter(Boolean);
  wrap.append(node('p','Detectado na estrutura · '+(features.join(' · ')||'Tecnologia não identificada'),'run-sub'));
  if(info.php){
   const panel=node('section',undefined,'run-panel'),h=node('h3','Servidor PHP');
   panel.append(h,node('p','O PHP precisa de um servidor. Para executar este projeto, prepare um ambiente de desenvolvimento no GitHub Codespaces.'));
   if(info.phpPublic&&info.mysql&&!info.hasContainer){
    panel.append(node('small','A preparação adiciona quatro arquivos à cópia de trabalho. No Codespaces, eles iniciam PHP e um MySQL de teste, importando database/schema.sql em um banco novo. Revise os arquivos e o SQL antes de publicar.'));
    panel.append(node('small','Prefira uma branch de teste. Publicar na branch de produção pode disparar workflows de deploy existentes.'));
    const prep=node('button','Preparar PHP + MySQL','primary');prep.disabled=!opts.canPush;
    prep.onclick=()=>{
     try{
      const files=phpFiles(true);
      if(files.some(f=>opts.paths.includes(f.path)))throw Error('Já existe uma configuração. Nenhum arquivo foi substituído.');
      opts.stage(files);prep.disabled=true;status.textContent='Configuração adicionada à cópia. Feche e use Revisar commit para publicar na branch.';
     }catch(e){status.textContent=e.message}
    };panel.append(prep);
   }else if(info.hasContainer)panel.append(node('small','Já existe uma configuração de contêiner no repositório. Confira-a antes de iniciar.'));
   else panel.append(node('small','Para preparar o servidor automaticamente, a estrutura precisa conter public/index.php e database/schema.sql. Para outras estruturas, configure o ambiente no Codespaces.'));
   const link=node('a','Abrir no GitHub Codespaces ↗','run-link');link.href=codespacesUrl(opts.repo,opts.branch);link.target='_blank';link.rel='noopener noreferrer';panel.append(link);
   panel.append(node('small','O Codespaces abre a versão publicada da branch. Pode gerar custos conforme a conta e a máquina escolhida. Confira o preço antes de criar.'));wrap.append(panel)
  }
  if(info.html.length){
   const panel=node('section',undefined,'run-panel');panel.append(node('h3','Prévia estática local'),node('p','Executa HTML, CSS e JavaScript localizáveis na cópia em uma janela isolada. PHP, APIs, módulos e recursos externos não são executados.'));
   const label=node('label','Página HTML'),select=node('select');
   for(const p of info.html){const o=node('option',p);o.value=p;select.append(o)}select.value=info.preferred;label.append(select);
   const run=node('button','Abrir prévia local','primary'),frame=node('iframe',undefined,'run-frame');
   frame.title='Prévia isolada do projeto';frame.setAttribute('sandbox','allow-scripts');frame.referrerPolicy='no-referrer';frame.hidden=true;
   let runId=0;
   run.onclick=async()=>{
    const rid=++runId;run.disabled=true;status.textContent='Preparando prévia…';
    try{
     const page=select.value,contents=new Map(),html=await opts.load(page);
     const doc=new DOMParser().parseFromString(html,'text/html');
     const refs=[...doc.querySelectorAll('link[rel="stylesheet"][href],script[src]')].map(n=>localPath(page,n.getAttribute('href')||n.getAttribute('src'))).filter(p=>p&&opts.paths.includes(p)&&/\.(css|js|mjs)$/i.test(p));
     const paths=[...new Set(refs)].slice(0,25);
     for(let i=0;i<paths.length;i+=4)await Promise.all(paths.slice(i,i+4).map(async p=>contents.set(p,await opts.load(p))));
     if(id!==session||rid!==runId||!dialog?.open)return;
     frame.srcdoc=buildStatic(html,page,contents);frame.hidden=false;status.textContent='Prévia carregada. Recursos remotos e servidor estão desativados.';
    }catch(e){status.textContent='Não foi possível abrir a prévia: '+e.message}
    finally{run.disabled=false}
   };
   panel.append(label,run,frame);wrap.append(panel)
  }
  if(!info.php&&!info.html.length)wrap.append(node('p','Nenhuma página HTML ou entrada PHP reconhecida. Abra o repositório no seu ambiente de desenvolvimento para executar os comandos específicos.'));
  wrap.append(status);dialog.append(wrap);document.body.append(dialog);dialog.showModal()
 }
 return {open,inspect,codespacesUrl,localPath,phpFiles,buildStatic}
});
