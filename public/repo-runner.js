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
  const hasContainer=set.has('.devcontainer.json')||set.has('.devcontainer/devcontainer.json');
  return {html,preferred,php,mysql,hasContainer,phpPublic:set.has('public/index.php'),node:set.has('package.json'),python:set.has('requirements.txt')||set.has('pyproject.toml')||set.has('manage.py')};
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
 function validPort(value){const n=Number(value);return Number.isInteger(n)&&n>=1024&&n<=65535?n:0}
 // Inspect metadata only. Never execute package scripts in the browser.
 function inspectNode(paths,raw){
  let pkg;try{pkg=JSON.parse(raw)}catch{throw Error('package.json inválido. Corrija o arquivo antes de preparar o ambiente.')}
  if(!pkg||typeof pkg!=='object'||Array.isArray(pkg))throw Error('package.json inválido.');
  const set=new Set(paths),declared=typeof pkg.packageManager==='string'?pkg.packageManager.split('@')[0]:'',
   locks=[['pnpm-lock.yaml','pnpm'],['yarn.lock','yarn'],['bun.lock','bun'],['bun.lockb','bun'],['package-lock.json','npm'],['npm-shrinkwrap.json','npm']];
  const managers=[...new Set(locks.filter(([file])=>set.has(file)).map(([,name])=>name))];
  const manager=declared||managers[0]||'npm';
  const scripts=Object.entries(pkg.scripts&&typeof pkg.scripts==='object'?pkg.scripts:{})
   .filter(([name,cmd])=>/^[a-zA-Z][a-zA-Z0-9:_-]{0,63}$/.test(name)&&typeof cmd==='string'&&cmd.trim())
   .map(([name])=>name);
  const servers=scripts.filter(s=>/^(?:dev|start|serve)(?::[a-zA-Z0-9_-]+)?$/.test(s));
  const modes=Object.fromEntries(servers.map(s=>{const cmd=pkg.scripts[s].trim();
   return [s,/^vite(?:\s|$)/.test(cmd)?'vite':/^next\s+dev(?:\s|$)/.test(cmd)?'next':'plain']}));
  const vercel=set.has('vercel.json')||paths.some(p=>/^api\/.*\.(?:js|mjs|ts|php|py)$/.test(p));
  const deps={...pkg.dependencies,...pkg.devDependencies};
  const framework=deps.next?'Next.js':deps.vite?'Vite':vercel?'Vercel / funções':'Node.js';
  const conflicts=managers.length>1||!!(declared&&managers.length&&managers[0]!==declared);
  return {manager,scripts:servers,modes,framework,vercel,conflicts,automatic:manager==='npm'&&!conflicts,
   recommended:['dev','start','serve'].find(s=>servers.includes(s))||''};
 }
 function secretNames(value){
  const names=[...new Set(String(value||'').split(/[\s,;]+/).filter(Boolean).map(x=>x.toUpperCase()))];
  if(names.length>30||names.some(x=>! /^[A-Z_][A-Z0-9_]{0,99}$/.test(x)||x.startsWith('GITHUB_')))throw Error('Use apenas nomes de segredos válidos, sem valores e sem o prefixo GITHUB_.');
  return names
 }
 function previewUrl(name,port){
  return typeof name==='string'&&/^[a-z0-9][a-z0-9-]{0,127}$/.test(name)&&validPort(port)?'https://'+name+'-'+validPort(port)+'.app.github.dev':''
 }
 function phpFiles(withDb,options={}){
  const port=options.port===undefined?8080:validPort(options.port);
  if(!port)throw Error('Informe uma porta entre 1024 e 65535.');
  const names=secretNames(options.secrets);
  const config={name:'Nolvya · PHP de desenvolvimento',dockerComposeFile:'compose.yml',service:'app',workspaceFolder:'/workspaces/project',forwardPorts:[port],portsAttributes:{[String(port)]:{label:'Prévia PHP',onAutoForward:'openPreview'}},postStartCommand:'sh .devcontainer/start.sh',overrideCommand:false};
  if(names.length)config.secrets=Object.fromEntries(names.map(n=>[n,{description:'Segredo de desenvolvimento para a aplicação.'}]));
  const app=['services:','  app:','    build:','      context: .','      dockerfile: Dockerfile','    volumes:','      - ..:/workspaces/project:cached','    working_dir: /workspaces/project','    command: sleep infinity'];
  if(withDb)app.push('    environment:','      APP_ENV: development','      APP_DEBUG: "false"','      APP_URL: http://localhost:'+port,'      SESSION_SECURE_COOKIE: "false"','      ALLOW_REGISTRATION: "true"','      DB_HOST: db','      DB_PORT: "3306"','      DB_DATABASE: nolvya_dev','      DB_USERNAME: nolvya_dev','      DB_PASSWORD: nolvya_dev_only','    depends_on:','      db:','        condition: service_healthy','  db:','    image: mysql:8.4','    environment:','      MYSQL_DATABASE: nolvya_dev','      MYSQL_USER: nolvya_dev','      MYSQL_PASSWORD: nolvya_dev_only','      MYSQL_ROOT_PASSWORD: root_dev_only','    volumes:','      - db_data:/var/lib/mysql','      - ../database/schema.sql:/docker-entrypoint-initdb.d/001-schema.sql:ro','    healthcheck:','      test: ["CMD-SHELL", "mysqladmin ping -h localhost -p$$MYSQL_ROOT_PASSWORD --silent"]','      interval: 5s','      timeout: 5s','      retries: 30','volumes:','  db_data:');
  return [
   {path:'.devcontainer/devcontainer.json',content:JSON.stringify(config,null,2)+'\n'},
   {path:'.devcontainer/Dockerfile',content:'FROM composer:2 AS composer\nFROM php:8.3-cli-bookworm\nCOPY --from=composer /usr/bin/composer /usr/local/bin/composer\nRUN apt-get update && apt-get install -y --no-install-recommends git unzip libonig-dev && docker-php-ext-install pdo_mysql mbstring && rm -rf /var/lib/apt/lists/*\n'},
   {path:'.devcontainer/compose.yml',content:app.join('\n')+'\n'},
   {path:'.devcontainer/start.sh',content:'#!/bin/sh\nset -eu\ncd /workspaces/project\nif [ -n "\${CODESPACE_NAME:-}" ] && [ -n "\${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-}" ]; then export APP_URL="https://\${CODESPACE_NAME}-'+port+'.\${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN}"; fi\nif [ -f composer.json ]; then composer install --no-interaction --no-scripts; fi\nif [ -f /tmp/nolvya-php.pid ] && kill -0 "$(cat /tmp/nolvya-php.pid)" 2>/dev/null; then exit 0; fi\nnohup php -S 0.0.0.0:'+port+' -t public > /tmp/nolvya-php.log 2>&1 < /dev/null &\necho $! > /tmp/nolvya-php.pid\n'}
  ]
 }
 function runtimeFiles(kind,options={}){
  const port=validPort(options.port),names=secretNames(options.secrets);
  if(!port)throw Error('Informe uma porta entre 1024 e 65535.');
  if(!['node-start','node-vite','node-next','node-script','flask','fastapi'].includes(kind))throw Error('Tecnologia inválida.');
  const python=kind==='flask'||kind==='fastapi',entry=String(options.entry||'app:app');
  const script=String(options.script||'');
  if(kind==='node-script'&&!/^[a-zA-Z][a-zA-Z0-9:_-]{0,63}$/.test(script))throw Error('Selecione um script válido do package.json.');
  if(python&&!/^[a-zA-Z_][\w]*(?:\.[a-zA-Z_][\w]*)*:[a-zA-Z_][\w]*$/.test(entry))throw Error('Use uma entrada Python como app:app.');
  const config={name:'Nolvya · '+kind, image:python?'mcr.microsoft.com/devcontainers/python:1-3.12-bookworm':'mcr.microsoft.com/devcontainers/javascript-node:1-22-bookworm',
   forwardPorts:[port],portsAttributes:{[String(port)]:{label:'Prévia',onAutoForward:'openPreview'}},
   postCreateCommand:'sh .devcontainer/install.sh',postStartCommand:'sh .devcontainer/start.sh'};
  if(names.length)config.secrets=Object.fromEntries(names.map(n=>[n,{description:'Segredo de desenvolvimento para a aplicação.'}]));
  const install=python?'python -m venv .venv\nif [ -f requirements.txt ]; then .venv/bin/pip install -r requirements.txt; elif [ -f pyproject.toml ]; then .venv/bin/pip install -e .; fi':
   'if [ -f package-lock.json ]; then npm ci; else npm install; fi';
  const flags=options.mode==='vite'?' -- --host 0.0.0.0 --port '+port+' --strictPort':options.mode==='next'?' -- --hostname 0.0.0.0 --port '+port:'';
  const command=kind==='node-script'?'HOST=0.0.0.0 PORT='+port+' npm run '+script+flags:
   kind==='node-start'?'HOST=0.0.0.0 PORT='+port+' npm start':
   kind==='node-vite'?'npm run dev -- --host 0.0.0.0 --port '+port+' --strictPort':
   kind==='node-next'?'npm run dev -- --hostname 0.0.0.0 --port '+port:
   kind==='flask'?'.venv/bin/python -m flask --app '+entry+' run --host 0.0.0.0 --port '+port:
   '.venv/bin/python -m uvicorn '+entry+' --host 0.0.0.0 --port '+port;
  const start='#!/bin/sh\nset -eu\ncd "$(git rev-parse --show-toplevel)"\nif [ -f /tmp/nolvya-runtime.pid ] && kill -0 "$(cat /tmp/nolvya-runtime.pid)" 2>/dev/null; then exit 0; fi\n('+command+') > /tmp/nolvya-runtime.log 2>&1 < /dev/null &\necho $! > /tmp/nolvya-runtime.pid\n';
  return [{path:'.devcontainer/devcontainer.json',content:JSON.stringify(config,null,2)+'\n'},
   {path:'.devcontainer/install.sh',content:'#!/bin/sh\nset -eu\ncd "$(git rev-parse --show-toplevel)"\n'+install+'\n'},
   {path:'.devcontainer/start.sh',content:start}]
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
 const disclosure=(text)=>{const d=node('details',undefined,'run-advanced');d.append(node('summary',text));return d};
 function open(opts){
  if(dialog?.open)dialog.close();if(dialog)dialog.remove();
  const id=++session,info=inspect(opts.paths);
  dialog=node('dialog',undefined,'nv-repo-dialog nv-runner');dialog.setAttribute('aria-labelledby','nvRunTitle');
  const wrap=node('div',undefined,'run-wrap'),head=node('div',undefined,'head'),heading=node('div'),title=node('h2','Executar projeto');
  title.id='nvRunTitle';heading.append(node('small',opts.repo+' / '+opts.branch),title);
  const close=node('button','Fechar');close.onclick=()=>dialog.close();head.append(heading,close);wrap.append(head);
  const status=node('p','','run-status');status.setAttribute('role','status');
  const features=[info.php&&'PHP',info.mysql&&'MySQL',info.node&&'Node.js',info.python&&'Python',info.html.length&&'HTML'].filter(Boolean);
  wrap.append(node('p','Detectado na estrutura · '+(features.join(' · ')||'Tecnologia não identificada'),'run-sub'));
  if(info.php||info.hasContainer||info.node||info.python){
   const panel=node('section',undefined,'run-panel');panel.append(node('h3','Executar o sistema no GitHub'));
   panel.append(node('p','O GitHub inicia a versão publicada da branch em um computador temporário de desenvolvimento. O Nolvya pode abrir a prévia no próprio painel ou em uma nova aba.'));
   const settings=disclosure('Ajustes opcionais'),portLabel=node('label','Porta do aplicativo'),portInput=node('input');portInput.type='number';portInput.min='1024';portInput.max='65535';portInput.value=info.php?'8080':info.python?'8000':'3000';portLabel.append(portInput);settings.append(portLabel);panel.append(settings);
   const notice=node('p','','run-status');notice.setAttribute('role','status');
   let pending=!!opts.hasEdits;
   const runtimeReady=info.hasContainer;
   const markPending=()=>{pending=true;const b=panel.querySelector('[data-create-codespace]');if(b)b.disabled=true};
   if(info.phpPublic&&!info.hasContainer){
    const dbLabel=node('label','Usar MySQL de teste'),db=node('input');db.type='checkbox';db.checked=info.mysql;dbLabel.append(db);settings.append(dbLabel);db.onchange=()=>{prep.textContent=db.checked?'Preparar PHP e banco de teste':'Preparar PHP'};
    const namesLabel=node('label','Nomes das chaves privadas (opcional)'),names=node('input');names.placeholder='Ex.: API_KEY, MAIL_PASSWORD';names.autocomplete='off';namesLabel.append(names);settings.append(namesLabel);
    settings.append(node('small','Se não conhece esses nomes, deixe o campo vazio. Informe apenas os nomes, nunca os valores secretos. O banco de teste usa dados locais do esquema SQL e credenciais descartáveis.'));
    const prep=node('button',db.checked?'Preparar PHP e banco de teste':'Preparar PHP','primary');prep.disabled=!opts.canPush;
    prep.onclick=()=>{
     try{
      if(db.checked&&!info.mysql)throw Error('O arquivo database/schema.sql é necessário para preparar o banco.');
      const files=phpFiles(db.checked,{port:portInput.value,secrets:names.value});
      if(files.some(f=>opts.paths.includes(f.path)))throw Error('Já existe uma configuração. Nenhum arquivo foi substituído.');
      opts.stage(files);markPending();prep.disabled=true;notice.textContent='Configuração adicionada. Feche esta janela, revise o commit e publique na branch. Depois, volte aqui para iniciar o ambiente.';
     }catch(e){notice.textContent=e.message}
    };panel.append(prep);if(!opts.canPush)panel.append(node('small','Para preparar os arquivos automaticamente, sua conta precisa ter permissão para publicar nesta branch.'))
   }else if((info.node||info.python)&&!info.hasContainer){
    const kindLabel=node('label','Como seu sistema começa?'),kind=node('select'),scriptLabel=node('label','Script do package.json'),scriptSelect=node('select');
    scriptLabel.append(scriptSelect);scriptLabel.hidden=true;
    const diagnostic=node('p',info.node?'Verificando scripts e gerenciador de pacotes…':'','run-status');diagnostic.setAttribute('role','status');panel.append(diagnostic);
    let nodePlan=null;
    const add=(select,value,label)=>{const o=node('option',label);o.value=value;select.append(o)};
    const update=()=>{
     const isNode=kind.value==='node-script';scriptLabel.hidden=!isNode;
     entryLabel.hidden=!['flask','fastapi'].includes(kind.value);
     prep.disabled=!opts.canPush||!kind.value||(isNode&&(!nodePlan?.automatic||!scriptSelect.value));
    };
    if(info.python){add(kind,'flask','Sistema Python (Flask)');add(kind,'fastapi','API Python (FastAPI)')}
    kindLabel.append(kind);panel.append(kindLabel,scriptLabel);
    const entryLabel=node('label','Arquivo principal do servidor (ex.: app:app)'),entry=node('input');entry.value='app:app';entryLabel.append(entry);entryLabel.hidden=!['flask','fastapi'].includes(kind.value);
    kind.onchange=update;scriptSelect.onchange=update;settings.append(entryLabel);
    const namesLabel=node('label','Nomes das chaves privadas (opcional)'),names=node('input');names.placeholder='Ex.: API_KEY, MAIL_PASSWORD';names.autocomplete='off';namesLabel.append(names);settings.append(namesLabel);
    settings.append(node('small','Se não conhece esses nomes, deixe o campo vazio. Nunca informe os valores das chaves aqui.'));
    const prep=node('button','Preparar e revisar configuração','primary');prep.disabled=!opts.canPush;
    prep.onclick=()=>{
     try{
      if(kind.value==='node-script'&&(!nodePlan?.automatic||!nodePlan.scripts.includes(scriptSelect.value)))throw Error('Selecione um script válido do projeto.');
      const files=runtimeFiles(kind.value,{port:portInput.value,secrets:names.value,entry:entry.value,script:scriptSelect.value,mode:nodePlan?.modes[scriptSelect.value]});
      if(files.some(f=>opts.paths.includes(f.path)))throw Error('Já existe uma configuração. Nenhum arquivo foi substituído.');
      opts.stage(files);markPending();prep.disabled=true;notice.textContent='Configuração adicionada. Feche esta janela, revise o commit e publique na branch. Depois, volte aqui para iniciar o ambiente.';
     }catch(e){notice.textContent=e.message}
    };panel.append(prep);update();
    if(info.node){
     Promise.resolve().then(()=>opts.load('package.json')).then(raw=>{
      nodePlan=inspectNode(opts.paths,raw);
      diagnostic.textContent=nodePlan.framework+' · '+nodePlan.manager+'. '+(nodePlan.recommended?'Script sugerido: '+nodePlan.recommended+'.':'Nenhum script dev ou start declarado.')+
       (nodePlan.vercel?' Funções Vercel exigem um runtime compatível e variáveis configuradas.':'');
      if(nodePlan.automatic&&nodePlan.scripts.length){
       add(kind,'node-script','Script Node.js do projeto');
       add(scriptSelect,'','Selecione um script');
       for(const s of nodePlan.scripts)add(scriptSelect,s,s);
       if(nodePlan.recommended)scriptSelect.value=nodePlan.recommended;
       kind.value='node-script';
      }else if(!nodePlan.automatic)diagnostic.textContent+=' Gerenciador ou arquivos de lock exigem configuração manual.';
      else diagnostic.textContent+=' Defina um script de servidor antes de preparar o ambiente.';
      update()
     }).catch(e=>{diagnostic.textContent='Não foi possível verificar package.json: '+e.message;update()})
    }
    if(!opts.canPush)panel.append(node('small','Para preparar os arquivos automaticamente, sua conta precisa ter permissão para publicar nesta branch.'))
   }else if(info.hasContainer)panel.append(node('small','Este repositório já tem um ambiente configurado. Confira a porta e use a lista abaixo para iniciar ou abrir a prévia.'));
   else panel.append(node('small','Para preparar PHP automaticamente, inclua public/index.php no repositório. Outros formatos precisam de uma configuração própria.'));
   const links=node('div',undefined,'row');
   const secretLink=node('a','Gerenciar chaves privadas no GitHub ↗','run-link');
   secretLink.href='https://github.com/'+opts.repo.split('/').map(encodeURIComponent).join('/')+'/settings/secrets/codespaces';
   secretLink.target='_blank';secretLink.rel='noopener noreferrer';
   const external=node('a','Abrir ambientes no GitHub ↗','run-link');external.href=codespacesUrl(opts.repo,opts.branch);external.target='_blank';external.rel='noopener noreferrer';
   links.append(secretLink,external);panel.append(links);
   panel.append(node('small','O GitHub Codespaces pode gerar cobrança por uso. O servidor e a porta precisam corresponder ao projeto. Chaves privadas são cadastradas diretamente no GitHub e nunca são enviadas ao Nolvya.'));
   if(opts.codespaces){
    const controls=node('div',undefined,'run-panel'),list=node('div',undefined,'run-panel'),machineLabel=node('label','Máquina do GitHub'),machine=node('select');
    machineLabel.append(machine);
    const refresh=node('button','Atualizar lista'),create=node('button','Criar ambiente de desenvolvimento','primary');
    const ackLabel=node('label','Entendo que o GitHub pode cobrar pelo uso deste ambiente'),ack=node('input');ack.type='checkbox';ackLabel.append(ack);
    create.setAttribute('data-create-codespace','');create.disabled=true;ack.onchange=()=>{create.disabled=!ack.checked||!machine.value||pending||!runtimeReady};
    let busy=false,alive=()=>id===session&&dialog?.open;
    const call=async(operation,extra={})=>opts.codespaces({operation,...extra});
    const draw=spaces=>{
     list.replaceChildren();
     if(!spaces.length)list.append(node('small','Nenhum Codespace encontrado para esta branch.'));
     for(const space of spaces){
      const item=node('div',undefined,'run-panel');item._space=space;item.append(node('strong',space.name),node('small',space.state+' · '+(space.machine||'Máquina GitHub')));
      const row=node('div',undefined,'row');
      const action=space.state==='Available'?'stop':space.state==='Shutdown'?'start':'';
      if(action){const b=node('button',action==='stop'?'Parar':'Iniciar');b.onclick=()=>{if(confirm(action==='start'?'Iniciar o Codespace pode gerar cobrança. Continuar?':'Parar o Codespace interrompe os processos em execução. Continuar?'))operate(action,{name:space.name})};row.append(b)}
      const url=previewUrl(space.name,portInput.value);
      if(url&&space.state==='Available'){
       const preview=node('button','Abrir prévia no Nolvya');preview.onclick=()=>{
        const target=previewUrl(space.name,portInput.value);if(!target){notice.textContent='Informe uma porta válida.';return}
        const frame=node('iframe',undefined,'run-frame');frame.title='Prévia do Codespaces';frame.referrerPolicy='no-referrer';
        frame.setAttribute('sandbox','allow-scripts allow-forms allow-same-origin allow-popups');frame.src=target;
        const old=item.querySelector('iframe');if(old)old.replaceWith(frame);else item.append(frame);
        notice.textContent='Se a autenticação ou o navegador bloquear a incorporação, abra a prévia em nova aba.'
       };
       const open=node('a','Abrir prévia em nova aba ↗','run-link');open.href=url;open.target='_blank';open.rel='noopener noreferrer';
       portInput.addEventListener('change',()=>{const next=previewUrl(space.name,portInput.value);if(next)open.href=next;else open.removeAttribute('href')});
       row.append(preview,open)
      }
      if(space.webUrl){const a=node('a','Abrir ambiente de edição ↗','run-link');a.href=space.webUrl;a.target='_blank';a.rel='noopener noreferrer';row.append(a)}
      item.append(row);list.append(item)
     }
    };
    async function operate(operation,extra={}){
     if(busy)return;busy=true;refresh.disabled=true;create.disabled=true;notice.textContent='Consultando GitHub…';
     try{
      const data=await call(operation,extra);if(!alive())return;
      if(operation==='machines'){
       machine.replaceChildren();for(const m of data.machines){const o=node('option',m.label);o.value=m.name;machine.append(o)}
       const result=await call('list');if(!alive())return;draw(result.spaces);
       notice.textContent='Ambientes consultados. Confira a máquina e os preços no GitHub.'
      }else{
       if(operation==='list'){draw(data.spaces);notice.textContent='Lista atualizada.'}
       else{
        if(operation==='create')ack.checked=false;
        if(data.space){const current=[...list.children].map(n=>n._space).filter(Boolean).filter(s=>s.name!==data.space.name);draw([...current,data.space])}
        notice.textContent='Solicitação aceita pelo GitHub. Atualize para acompanhar o estado.';
        try{const result=await call('list');if(alive())draw(result.spaces)}catch{if(alive())notice.textContent='Solicitação aceita. Consulte os ambientes novamente para atualizar o estado.'}
       }
      }
     }catch(e){if(alive())notice.textContent='Não foi possível confirmar: '+e.message+' Consulte os ambientes no GitHub antes de repetir a criação.'}
     finally{busy=false;refresh.disabled=false;create.disabled=!ack.checked||!machine.value||pending||!runtimeReady}
    }
    refresh.onclick=()=>operate('machines');
    create.onclick=()=>{if(ack.checked&&machine.value&&!pending&&runtimeReady)operate('create',{machine:machine.value,acknowledgeBilling:true,baseSha:opts.baseSha})};
    controls.append(node('h3','Seus ambientes do GitHub'),node('small',opts.hasEdits?'Há alterações neste workspace. Publique-as na branch e volte para criar um ambiente atualizado.':'O ambiente usa os arquivos que já estão publicados nesta branch.'),refresh,machineLabel,ackLabel,create,list);
    if(!runtimeReady)controls.append(node('small','Prepare e publique um arquivo devcontainer antes de criar o ambiente.'));
    panel.append(controls);queueMicrotask(()=>operate('machines'))
   }
   panel.append(notice);wrap.append(panel)
  }
  if(info.html.length){
   const panel=node('section',undefined,'run-panel');panel.append(node('h3','Prévia rápida no navegador'),node('p','Use esta prévia para páginas HTML, estilos e scripts locais. Ela não inicia PHP, APIs, bancos de dados nem serviços externos. Para testar um servidor, use o ambiente do GitHub acima.'));
   const label=node('label','Qual página quer visualizar?'),select=node('select');
   for(const p of info.html){const o=node('option',p);o.value=p;select.append(o)}select.value=info.preferred;label.append(select);
   const run=node('button','Abrir prévia do site','primary'),frame=node('iframe',undefined,'run-frame');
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
  if(!info.php&&!info.node&&!info.python&&!info.hasContainer&&!info.html.length)wrap.append(node('p','Não encontrei uma página que possa abrir automaticamente. Selecione o repositório no GitHub e configure a execução para a tecnologia desse projeto.'));
  wrap.append(status);dialog.append(wrap);document.body.append(dialog);dialog.showModal()
 }
 return {open,inspect,inspectNode,codespacesUrl,localPath,phpFiles,buildStatic,validPort,secretNames,previewUrl,runtimeFiles}
});

