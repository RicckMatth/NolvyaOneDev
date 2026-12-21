'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {createCodespacesService,previewUrl}=require('../lib/github-codespaces');
const runner=require('../public/repo-runner');
function mock(){
 const calls=[];
 const gh=async(path,token,method='GET',body)=>{
  calls.push({path,token,method,body});
  if(path.includes('/machines?'))return {data:{machines:[{name:'basic',display_name:'2 cores'}]},link:''};
  if(path.includes('/repos/')&&path.includes('/codespaces?'))return {data:{codespaces:[
   {name:'demo-one',state:'Available',git_status:{ref:'feature/test'},web_url:'https://demo-one.github.dev'},
   {name:'other',state:'Available',git_status:{ref:'main'},web_url:'https://evil.example'}
  ]},link:''};
  return {data:{name:'demo-one',state:method==='POST'&&path.endsWith('/stop')?'Shutdown':'Available',git_status:{ref:'feature/test'},web_url:'https://demo-one.github.dev'},link:''}
 };
 return {calls,service:createCodespacesService({gh,repoPath:r=>'/repos/'+r})}
}
test('prepara porta e nomes de segredos sem valores',()=>{
 const files=new Map(runner.phpFiles(true,{port:3000,secrets:'API_KEY, MAIL_PASSWORD'}).map(f=>[f.path,f.content]));
 const cfg=JSON.parse(files.get('.devcontainer/devcontainer.json'));
 assert.deepEqual(cfg.forwardPorts,[3000]);
 assert.equal(cfg.portsAttributes['3000'].onAutoForward,'openPreview');
 assert.deepEqual(Object.keys(cfg.secrets),['API_KEY','MAIL_PASSWORD']);
 assert.match(files.get('.devcontainer/start.sh'),/php -S 0\.0\.0\.0:3000 -t public/);
 assert.match(files.get('.devcontainer/start.sh'),/\$\{CODESPACE_NAME:-\}/);
 assert.throws(()=>runner.phpFiles(false,{port:1}));
 assert.throws(()=>runner.secretNames('API_KEY=secret'));
 assert.throws(()=>runner.secretNames('GITHUB_TOKEN'));
});
test('links de prévia aceitam apenas nome e porta válidos',()=>{
 assert.equal(previewUrl('demo-one',3000),'https://demo-one-3000.app.github.dev');
 assert.equal(previewUrl('evil.example',3000),'');
 assert.equal(runner.previewUrl('demo-one',70000),'');
});
test('lista somente a branch e limita ações aos ambientes associados',async()=>{
 const {service,calls}=mock();
 assert.equal((await service.list('alice/demo','feature/test','token')).length,1);
 await assert.rejects(service.change('alice/demo','feature/test','other','stop','token'),e=>e.status===404);
 assert.ok(!calls.some(c=>c.path.endsWith('/stop')));
 const stopped=await service.change('alice/demo','feature/test','demo-one','stop','token');
 assert.equal(stopped.state,'Shutdown');
 assert.ok(calls.some(c=>c.path==='/user/codespaces/demo-one/stop'&&c.method==='POST'));
});
test('criação exige confirmação e máquina retornada pelo GitHub',async()=>{
 const {service,calls}=mock();
 await assert.rejects(service.create('alice/demo','main','basic',false,'token'),e=>e.status===400);
 await assert.rejects(service.create('alice/demo','main','invalid',true,'token'),e=>e.status===400);
 await service.create('alice/demo','feature/test','basic',true,'token');
 const create=calls.find(c=>c.method==='POST');
 assert.deepEqual(create.body,{ref:'feature/test',machine:'basic',idle_timeout_minutes:30});
});
test('permissão insuficiente recebe orientação sem expor token',async()=>{
 const service=createCodespacesService({repoPath:r=>'/repos/'+r,gh:async()=>{const e=Error('private');e.status=403;throw e}});
 await assert.rejects(service.list('alice/demo','main','secret'),e=>e.status===403&&e.message.includes('Codespaces metadata')&&e.message.includes('lifecycle admin')&&!e.message.includes('secret'));
});

test('gera ambientes Node e Python com comandos validados',()=>{
 for(const kind of ['node-start','node-vite','node-next','flask','fastapi']){
  const files=new Map(runner.runtimeFiles(kind,{port:3000,secrets:'API_KEY',entry:'src.app:app'}).map(f=>[f.path,f.content]));
  const config=JSON.parse(files.get('.devcontainer/devcontainer.json'));
  assert.deepEqual(config.forwardPorts,[3000]);assert.ok(config.secrets.API_KEY);
  assert.match(files.get('.devcontainer/start.sh'),/3000/);
  const {spawnSync}=require('node:child_process');
  for(const path of ['.devcontainer/install.sh','.devcontainer/start.sh']){
   const r=spawnSync('sh',['-n'],{input:files.get(path),encoding:'utf8'});assert.equal(r.status,0,r.stderr)
  }
 }
 assert.throws(()=>runner.runtimeFiles('flask',{port:3000,entry:'app:app; touch /tmp/x'}));
 assert.throws(()=>runner.runtimeFiles('unknown',{port:3000}));
});
test('diagnóstico Node respeita scripts e arquivos de lock',()=>{
 const raw=JSON.stringify({scripts:{dev:'vite',test:'node --test','bad;cmd':'echo no'},devDependencies:{vite:'1'}});
 const plan=runner.inspectNode(['package.json','package-lock.json'],raw);
 assert.equal(plan.framework,'Vite');assert.equal(plan.recommended,'dev');assert.equal(plan.automatic,true);
 assert.deepEqual(plan.scripts,['dev']);assert.equal(plan.modes.dev,'vite');
 assert.equal(runner.inspectNode(['package.json','pnpm-lock.yaml'],raw).automatic,false);
 assert.equal(runner.inspectNode(['package.json','yarn.lock','package-lock.json'],raw).conflicts,true);
 assert.equal(runner.inspectNode(['package.json','vercel.json'],JSON.stringify({scripts:{test:'node --test'}})).recommended,'');
 assert.throws(()=>runner.inspectNode(['package.json'],'{'));
 const files=new Map(runner.runtimeFiles('node-script',{port:3000,script:'dev:server',mode:'vite'}).map(f=>[f.path,f.content]));
 assert.match(files.get('.devcontainer/start.sh'),/npm run dev:server/);
 assert.match(files.get('.devcontainer/start.sh'),/--host 0\.0\.0\.0 --port 3000 --strictPort/);
 assert.throws(()=>runner.runtimeFiles('node-script',{port:3000,script:'dev; rm -rf /'}));
});

