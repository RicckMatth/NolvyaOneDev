(()=>{
 'use strict';
 const node=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n};
 const hash=async text=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))].map(x=>x.toString(16).padStart(2,'0')).join('');
 const safe=p=>typeof p==='string'&&p.length>0&&!/[\x00-\x1f\x7f\\:]/.test(p)&&p.split('/').every(x=>x&&x!=='.'&&x!=='..'&&!/^\.(?:git|github|devcontainer|nolvya|env)(?:\.|$)/i.test(x)&&! /^(?:\.npmrc|\.pypirc|\.netrc|id_(?:rsa|ed25519|ecdsa|dsa)(?:\.pub)?)$/i.test(x))&&!/\.(?:pem|key|p12|pfx|keystore)$/i.test(p);
 function attach(opts){
  let session=null,known=new Map(),originals=new Map(),pending=null,timer=null,busy=false,blocked=false,generation=0,disposed=false,idle=0,urgent=false;
  const panel=node('dialog');panel.className='nv-repo-dialog nv-live-sync';panel.setAttribute('aria-label','Sincronização ao vivo');
  const wrap=node('div');wrap.className='stack';panel.append(wrap);document.body.append(panel);
  const title=node('h2','Sincronização ao vivo'),desc=node('p','Envie alterações de arquivos existentes para um Codespace ativo, sem criar commits. O código passa pelo servidor Nolvya e pelo Supabase. Use apenas ambientes de desenvolvimento confiáveis.');
  const status=node('p','Selecione um ambiente ativo para começar.');status.setAttribute('role','status');
  const label=node('label','Codespace ativo'),select=node('select');label.append(select);
  const start=node('button','Iniciar sincronização'),stop=node('button','Encerrar sessão'),resume=node('button','Retomar sincronização'),close=node('button','Fechar');
  start.className='primary';stop.hidden=true;resume.hidden=true;
  const setup=node('section');setup.hidden=true;setup.className='stack';
  const cmd=node('pre'),tokenLabel=node('label','Token temporário da sessão'),token=node('input');token.type='password';token.readOnly=true;token.autocomplete='off';tokenLabel.append(token);
  const copyCmd=node('button','Copiar comando'),copyToken=node('button','Copiar token');
  const note=node('small','No terminal do Codespace, execute o comando na pasta do projeto e cole o token quando solicitado. A entrada fica oculta. O token expira em 2 horas.');
  setup.append(note,cmd,copyCmd,tokenLabel,copyToken);
  const row=node('div');row.className='row';row.append(start,stop,resume,close);wrap.append(title,desc,label,setup,status,row);
  const tell=s=>{status.textContent=s;opts.notice(s)};
  const call=(operation,extra={})=>opts.api('sync',{operation,repo:opts.repo,branch:opts.branch,baseSha:opts.baseSha,...extra});
  const copy=async value=>{try{await navigator.clipboard.writeText(value);tell('Copiado.')}catch{tell('Não foi possível copiar. Selecione e copie manualmente.')}};
  copyCmd.onclick=()=>copy(cmd.textContent);copyToken.onclick=()=>copy(token.value);
  close.onclick=()=>panel.close();
  panel.addEventListener('cancel',()=>{});
  function reset(){
   clearTimeout(timer);timer=null;session=null;pending=null;known.clear();originals.clear();blocked=false;idle=0;urgent=false;generation++;
   token.value='';cmd.textContent='';setup.hidden=true;start.hidden=false;stop.hidden=true;resume.hidden=true;label.hidden=false;
  }
  async function end(){
   const old=session;reset();
   if(old){try{await call('close',{id:old.id});tell('Sessão encerrada.')}catch{tell('Sincronização local encerrada. A sessão remota expirará em até 2 horas.')}}
  }
  stop.onclick=()=>end();
  function schedule(delay){
   clearTimeout(timer);timer=setTimeout(()=>{timer=null;tick()},delay)
  }
  resume.onclick=()=>{blocked=false;resume.hidden=true;idle=0;schedule(0)};
  async function list(){
   select.replaceChildren();start.disabled=true;
   try{
    const r=await opts.codespaces({operation:'list'});
    for(const s of r.spaces.filter(s=>s.state==='Available')){const o=node('option',s.name);o.value=s.name;select.append(o)}
    if(!select.options.length){const o=node('option','Nenhum Codespace ativo');o.value='';select.append(o);tell('Inicie um Codespace pelo painel Executar projeto.')}
    start.disabled=!select.value;
   }catch(e){tell(e.message)}
  }
  start.onclick=async()=>{
   if(session||!select.value)return;
   const origin=location.origin;
   if(!/^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(origin)){tell('A sincronização requer o domínio HTTPS do Nolvya.');return}
   start.disabled=true;
   try{
    const s=await call('create',{codespace:select.value});
    if(disposed){await call('close',{id:s.id}).catch(()=>{});return}
    session=s;generation++;token.value=s.token;
    cmd.textContent='d=$(mktemp -d) && curl --proto "=https" --tlsv1.2 -fsS '+origin+'/sync-agent.py -o "$d/agent.py" && python3 "$d/agent.py" '+origin;
    setup.hidden=false;start.hidden=true;stop.hidden=false;label.hidden=true;
    tell('Aguardando o agente no Codespace.');schedule(0);
   }catch(e){tell(e.message);start.disabled=false}
  };
  async function original(p){
   if(!originals.has(p))originals.set(p,await opts.original(p));
   return originals.get(p)
  }
  async function tick(){
   if(!session||blocked||disposed)return;
   if(busy){urgent=true;return}
   const g=generation;busy=true;let delay=8000;
   try{
    const state=await call('status',{id:session.id});if(g!==generation)return;
    if(pending){
     if(state.batch?.id!==pending.id||['pending','processing'].includes(state.batch.status)){tell('Aguardando processamento do lote.');return}
     if(!['applied','conflict'].includes(state.batch.status))throw Error('Lote encerrado.');
     for(const r of state.batch.results||[])if(r.status==='applied')known.set(r.path,r.hash);
     pending=null;
     if(state.batch.status==='conflict'){
      blocked=true;resume.hidden=false;tell('Conflito ou arquivo indisponível. Confira os arquivos no Codespace antes de retomar.');return
     }
     tell('Alterações sincronizadas com o Codespace.');
    }
    if(!state.lastSeen||Date.now()-Date.parse(state.lastSeen)>90000){delay=30000;tell('Aguardando conexão do agente no Codespace.');return}
    const edits=new Map(opts.edits().map(e=>[e.path,e.content])),tree=new Map(opts.tree().map(e=>[e.path,e]));
    const paths=[...new Set([...edits.keys(),...known.keys()])],files=[];let bytes=0,skipped=0;
    for(const p of paths){
     const entry=tree.get(p),value=edits.has(p)?edits.get(p):undefined;
     if(!safe(p)||!entry||entry.type!=='blob'||!['100644','100755'].includes(entry.mode)||entry.size>131072||value===null){skipped++;continue}
     const base=await original(p);if(g!==generation)return;
     const desired=value===undefined?base:value;if(typeof desired!=='string'){skipped++;continue}
     const expectedHash=known.get(p)||await hash(base),target=await hash(desired),size=new TextEncoder().encode(desired).length;
     if(target===expectedHash)continue;
     if(size>131072){skipped++;continue}
     if(files.length===10||bytes+size>524288)break;
     files.push({path:p,content:desired,expectedHash});bytes+=size;
    }
    if(!files.length){
     delay=[15000,30000,60000,120000][Math.min(idle++,3)];
     if(skipped)tell('Arquivos novos, excluídos, protegidos ou grandes foram ignorados.');
     return
    }
    idle=0;
    const result=await call('enqueue',{id:session.id,files});if(g!==generation)return;
    pending={id:result.id};tell('Alterações enviadas. Aguardando o agente.');
   }catch(e){if(g===generation){blocked=true;resume.hidden=false;tell('Sincronização pausada. '+e.message)}}
   finally{
    busy=false;
    if(session&&!blocked&&!disposed){
     if(g!==generation||urgent){urgent=false;schedule(1200)}
     else schedule(delay)
    }
   }
  }
  return {
   async open(){if(!panel.open)panel.showModal();if(!session)await list()},
   changed(){if(session&&!blocked){idle=0;if(busy)urgent=true;else schedule(1200)}},
   async dispose(){disposed=true;await end();panel.remove()},
   async resetBase(){await end()}
  }
 }
 window.NolvyaLiveSync={attach,hash,safe};
})();
