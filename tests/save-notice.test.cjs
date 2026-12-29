const {test}=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright'),D=require('../public/data-safety.js'),F=require('../public/studio-files.js');
const root=path.join(__dirname,'..','public'),project=(p,name,id='p1')=>Object.assign(p,{id,name,title:name,type:'site',tech:'HTML, CSS e JavaScript',preset:'Projeto em branco',updated:Date.now()});
async function fixture(projects,run,{state,cloud=false,cloudScript=null}={}){
 const auth=cloudScript||(cloud?"window.mockWrites=[];window.NolvyaAuth={session:async()=>({user:{id:'test',email:'mock@example.test'}}),db:async(path,opt)=>{if(path.startsWith('nolvya_entitlements'))return [{cloud_storage_enabled:true}];if(path.startsWith('rpc/')){mockWrites.push(opt.body);return {ok:true,version:'v3'}}return []}}":"window.NolvyaAuth={session:async()=>({user:{id:'test',email:'mock@example.test'}}),db:async()=>[]}");
 const server=http.createServer((req,res)=>{
  const p=new URL(req.url,'http://localhost').pathname;if(p==='/auth-client.js'){res.setHeader('Content-Type','text/javascript');return res.end(auth)}
  if(p==='/presets.json'){res.setHeader('Content-Type','application/json');return res.end('[]')}
  const f=path.join(root,p==='/'?'studio.html':p);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)){res.writeHead(404);return res.end()}
  res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json'})[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(res)
 });await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
  const p=await browser.newPage({viewport:{width:1366,height:768},reducedMotion:'reduce'});p.setDefaultTimeout(6000);
  await p.addInitScript(initial=>{if(window===top&&!localStorage.getItem('fixture')){localStorage.setItem('fixture','1');localStorage.setItem('nolvya.projects.test.safe-v2',JSON.stringify(initial))}},state||{format:2,projects,base:{},deletions:{},legacyHash:null,seen:[]});
  await p.goto('http://127.0.0.1:'+server.address().port+'/studio.html');await p.waitForFunction(()=>!document.body.inert);
  await run(p)
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
}
const shot=async(p,name)=>{if(process.env.SAVE_SHOTS)await p.screenshot({path:path.join(process.env.SAVE_SHOTS,name+'.png')})};

const key='nolvya.projects.test.safe-v2';
const basic=()=>project(F.importProject('Salvar',[{path:'index.html',kind:'text',content:'<h1>Original</h1>'}]),'Salvar');
const open=async p=>{await p.locator('[data-open=p1]').click();await p.locator('.editor-tab[data-editor-tab=code]').click()};
const saved=async p=>p.evaluate(key=>JSON.parse(localStorage.getItem(key)).projects.find(q=>q.id==='p1'),key);
const notice=async(p,pattern)=>{await p.locator('#toast').filter({hasText:pattern}).waitFor();assert(await p.locator('#toast').isVisible())};
test('Salvar: grava versão completa nova e confirma após persistência',async()=>{
 await fixture([basic()],async p=>{
  await open(p);await p.locator('#saveProject').click();
  await notice(p,/Projeto salvo neste dispositivo\. Versão completa criada\./);
  const q=await saved(p);assert.equal(q.fileHistory.length,1);assert.equal(q.fileHistory[0].data.code,'<h1>Original</h1>');await shot(p,'01-versao-criada');
 })
});
test('Salvar: conteúdo inalterado não cria snapshot duplicado',async()=>{
 const q=basic();F.remember(q);
 await fixture([q],async p=>{
  await open(p);await p.locator('#saveProject').click();
  await notice(p,/Nenhuma nova versão: conteúdo inalterado/);
  const r=await saved(p);assert.equal(r.fileHistory.length,1);assert.equal(r.fileHistory[0].id,q.fileHistory[0].id);await shot(p,'02-inalterado')
 })
});
test('Salvar: projeto acima de 1 MiB grava, avisa sem snapshot e conserva undo/redo após reload',async()=>{
 const q=project(F.importProject('Grande',[{path:'index.html',kind:'text',content:'<h1>Grande</h1>'},{path:'big.txt',kind:'text',content:'x'.repeat(1536*1024)}]),'Grande');
 F.recordOperation(q,{type:'move',from:'big.txt',to:'novo.txt'},'Mover');
 await fixture([q],async p=>{
  await open(p);await p.locator('#saveProject').click();await notice(p,/Nenhuma versão completa: limite de 1 MiB/);
  let r=await saved(p);assert.equal(r.fileHistory?.length||0,0);assert.equal(F.find(r,'novo.txt').content.length,1536*1024);assert.equal(r.fileUndo.length,1);await shot(p,'03-limite');
  await p.locator('#backProjects').click();await p.reload();await open(p);
  const op=async label=>{await p.locator('.desk-more>summary').click();await p.locator('#fsHistory').click();await p.getByRole('button',{name:label,exact:true}).click();await p.locator('#fsDialog').getByRole('button',{name:'Confirmar',exact:true}).click();await p.locator('#fsDialogTitle').getByText('Histórico de versões').waitFor();await p.locator('#fsClose').click();await p.waitForFunction(()=>JSON.parse(localStorage.getItem('nolvya.projects.test.safe-v2')).projects[0].fileTree.files.some(f=>f.path=== (document.querySelector('#fsTree [data-file="big.txt"]')?'big.txt':'novo.txt')))};
  await op('Desfazer última operação');assert.equal(F.find(await saved(p),'big.txt').content.length,1536*1024);
  await p.locator('#backProjects').click();await p.reload();await open(p);
  await op('Refazer última operação');assert.equal(F.find(await saved(p),'novo.txt').content.length,1536*1024);
 })
});
test('Salvar: cota cheia mantém estado anteriormente confirmado e oferece exportação do snapshot em memória',async()=>{
 await fixture([basic()],async p=>{
  await open(p);await p.evaluate(()=>{let lo=0,hi=6*1024*1024;while(hi-lo>1){const m=(lo+hi)>>1;try{localStorage.setItem('quota-fixture','x'.repeat(m));lo=m}catch{hi=m}}});
  await p.locator('#saveProject').click();await p.locator('#confirmTitle').getByText('Não foi possível salvar',{exact:true}).waitFor();
  assert.equal(await p.locator('#saveLabel').textContent(),'Não salvo');assert.equal((await saved(p)).fileHistory?.length||0,0);
  assert(!(await p.locator('#toast').textContent()).includes('Versão completa criada'));await shot(p,'04-cota');
  const download=p.waitForEvent('download');await p.locator('#confirmOkay').click();const file=await download;const data=JSON.parse(fs.readFileSync(await file.path(),'utf8'));assert.equal(data[0].fileHistory.length,1);assert.equal(data[0].fileHistory[0].data.code,'<h1>Original</h1>');
 })
});
test('Salvar: falha de sincronização não afirma gravado na nuvem; snapshot local permanece em novos saves',async()=>{
 const q=basic();const state={format:2,projects:[q],base:{p1:{version:'v1',hash:await D.hash(q)}},deletions:{},legacyHash:null,seen:[]};
 const cloudScript=`window.failSync=false;window.NolvyaAuth={session:async()=>({user:{id:'test',email:'mock@example.test'}}),db:async(path,opt)=>{if(path.startsWith('nolvya_entitlements'))return [{cloud_storage_enabled:true}];if(path.startsWith('rpc/')){if(failSync)throw Error('rede simulada');return {ok:true,version:'v2'}}if(path.includes('offset=0'))return [{project_id:'p1',project_data:${JSON.stringify(q)},version:'v1'}];return []}}`;
 await fixture([],async p=>{
  await p.waitForFunction(()=>document.querySelector('#saveLabel').textContent==='Salvo na nuvem');
  await open(p);await p.evaluate(()=>{failSync=true});await p.locator('#saveProject').click();
  await notice(p,/Salvo neste dispositivo; sincronização pendente\. Versão completa criada/);
  assert.equal((await saved(p)).fileHistory.length,1);assert.match(await p.locator('#saveLabel').textContent(),/nuvem pendente/);await shot(p,'05-sync-pendente');
  await p.locator('#saveProject').click();await notice(p,/Salvo neste dispositivo; sincronização pendente\. Nenhuma nova versão/);assert.equal((await saved(p)).fileHistory.length,1)
 },{state,cloudScript})
});

test('Salvar: confirmação de nuvem só aparece após RPC bem-sucedida',async()=>{
 const q=basic();const state={format:2,projects:[q],base:{p1:{version:'v1',hash:await D.hash(q)}},deletions:{},legacyHash:null,seen:[]};
 const cloudScript=`window.mockWrites=[];window.NolvyaAuth={session:async()=>({user:{id:'test',email:'mock@example.test'}}),db:async(path,opt)=>{if(path.startsWith('nolvya_entitlements'))return [{cloud_storage_enabled:true}];if(path.startsWith('rpc/')){mockWrites.push(opt.body);return {ok:true,version:'v2'}}if(path.includes('offset=0'))return [{project_id:'p1',project_data:${JSON.stringify(q)},version:'v1'}];return []}}`;
 await fixture([],async p=>{
  await p.waitForFunction(()=>document.querySelector('#saveLabel').textContent==='Salvo na nuvem');await open(p);await p.locator('#saveProject').click();
  await notice(p,/Projeto salvo na nuvem\. Versão completa criada/);
  assert.equal((await saved(p)).fileHistory.length,1);assert(await p.evaluate(()=>mockWrites.some(w=>w.p_project_data?.fileHistory?.length===1)));
 },{state,cloudScript})
});
