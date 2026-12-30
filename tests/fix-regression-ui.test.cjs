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
const shot=async(p,name)=>{if(process.env.FIX_SHOTS)await p.screenshot({path:path.join(process.env.FIX_SHOTS,name+'.png')})};
test('3 · arquivo de 1,5 MiB: cria, move, exclui e desfaz pela interface inclusive após reload',async()=>{
 const contents='x'.repeat(1536*1024),p0=project(F.importProject('Grande',[{path:'index.html',kind:'text',content:'<h1>Grande</h1>'},{path:'assets/big.txt',kind:'text',content:contents}]),'Grande');
 await fixture([p0],async p=>{
  await p.locator('[data-open=p1]').click();await p.locator('.editor-tab[data-editor-tab=code]').click();
  const submit=async value=>{await p.locator('#fsValue').fill(value);await p.locator('#fsDialog button[type=submit]').click();await p.waitForFunction(()=>!document.querySelector('#fsDialog').open||document.querySelector('#fsDialogError').textContent.trim());assert.equal(await p.locator('#fsDialogError').textContent(),'');await p.locator('#fsDialog').waitFor({state:'hidden'})};
  await p.locator('#fsNewFolder').click();await submit('src');
  await p.locator('#fsNewFile').click();await submit('src/extra.js');
  await p.getByRole('button',{name:'Arquivo assets/big.txt',exact:true}).click();
  await p.locator('#fsMove').click();await submit('src/renomeado.txt');
  await p.getByRole('button',{name:'Arquivo src/renomeado.txt',exact:true}).click();
  await p.locator('#fsDelete').click();await p.locator('#fsDialog').getByRole('button',{name:'Excluir',exact:true}).click();await p.locator('#fsDialog').waitFor({state:'hidden'});
  assert.equal(await p.locator('#fsTree [data-file="src/renomeado.txt"]').count(),0);
  await p.locator('#backProjects').click();await p.reload();await p.locator('[data-open=p1]').click();await p.locator('.editor-tab[data-editor-tab=code]').click();
  await p.locator('.desk-more>summary').click();await p.locator('#fsHistory').click();await p.getByRole('button',{name:'Desfazer última operação',exact:true}).click();await p.locator('#fsDialog').getByRole('button',{name:'Confirmar',exact:true}).click();
  await p.locator('#fsDialogTitle').getByText('Histórico de versões').waitFor();await shot(p,'03-desfazer-grande');
  await p.locator('#fsClose').click();assert.equal(await p.evaluate(()=>NolvyaFiles.find(NolvyaBridge.get(),'src/renomeado.txt').content.length),contents.length);
  assert.equal(await p.evaluate(()=>NolvyaFiles.find(NolvyaBridge.get(),'src/renomeado.txt').content=== 'x'.repeat(1536*1024)),true);
  await p.locator('#backProjects').click();await p.reload();await p.locator('[data-open=p1]').click();await p.locator('.editor-tab[data-editor-tab=code]').click();assert.equal(await p.evaluate(()=>NolvyaFiles.find(NolvyaBridge.get(),'src/renomeado.txt').content.length),contents.length);
 })
});
test('5 · ZIP mostra aviso explícito de recurso externo bloqueado sem requisição de rede',async()=>{
 const p0=project(F.importProject('ZIP',[{path:'index.html',kind:'text',content:'<h1>Teste ZIP</h1><img src="https://assets.invalid/picture.png"><script src="https://assets.invalid/app.js"></script>'}]),'ZIP');
 await fixture([p0],async p=>{
  let external=0;await p.route('https://assets.invalid/**',route=>{external++;return route.abort()});
  await p.locator('[data-open=p1]').click();await p.locator('.editor-tab[data-editor-tab=preview]').click();await p.frameLocator('#liveFrame').getByText('Teste ZIP').waitFor();
  await p.locator('#previewConsoleLog li').first().waitFor({state:'attached'});assert.equal(external,0);
  assert.equal(await p.locator('#previewExternalWarning').count(),1,'o aviso específico de recurso bloqueado ainda não existe');
  await p.locator('#previewExternalWarning').waitFor();await p.locator('#previewConsoleLog').getByText(/Recurso externo bloqueado/).first().waitFor();
  assert.match(await p.locator('#previewExternalWarning').textContent(),/recurso.*externo.*bloqueado/i);
  assert.equal((await p.locator('#liveFrame').getAttribute('sandbox')).includes('allow-same-origin'),false);await shot(p,'05-aviso-externo');
  await p.locator('.editor-tab[data-editor-tab=code]').click();await p.locator('#files').selectOption('index.html');await p.locator('#cmEditor .cm-content').fill('<h1>Sem recurso</h1>');await p.locator('.editor-tab[data-editor-tab=preview]').click();await p.frameLocator('#liveFrame').getByText('Sem recurso').waitFor();assert(!await p.locator('#previewExternalWarning').isVisible());
 })
});
test('2 UI · projeto excluído limpo aparece em recuperação, restaurar cria novo projeto',async()=>{
 const p0=project({code:'<h1>Original</h1>',css:'',js:''},'Projeto limpo'),state={format:2,projects:[p0],base:{p1:{version:'v1',hash:await D.hash(p0)}},deletions:{},legacyHash:null,seen:[]};
 await fixture([],async p=>{await p.locator('#osRecoveryFlag').waitFor();await p.locator('#osStorageShortcut').click();await p.locator('#cloudRecoverySection').waitFor();assert.equal(await p.locator('[data-open=p1]').count(),0);assert.equal(await p.evaluate(()=>mockWrites.length),0);await shot(p,'02-recuperacao-remota');
  await p.getByRole('button',{name:'Restaurar como novo projeto'}).click();await p.locator('#confirmOkay').click();await p.waitForFunction(()=>[...document.querySelectorAll('#projectGrid article')].some(el=>el.getAttribute('aria-label').includes('Projeto limpo · cópia')));await p.locator('#sidebar [data-view=home]').click();await p.getByRole('article',{name:/Abrir projeto Projeto limpo · cópia/}).waitFor();assert.equal(await p.locator('[data-open=p1]').count(),0);
  assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('nolvya.projects.test.safe-v2')).cloudRecoveries.length),1);await shot(p,'02-restaurado')
 },{state,cloud:true})
});

test('3 UI limite · ZIP binário em 2 MiB exatos mantém exclusão e desfazer persistidos',async()=>{
 const html='<h1>Binário</h1>',rawBytes=F.maxBytes-Buffer.byteLength(html),content=Buffer.alloc(rawBytes,0xa5).toString('base64');
 const p0=project(F.importProject('Limite',[{path:'index.html',kind:'text',content:html},{path:'media/bin.png',kind:'binary',content}]),'Limite');
 await fixture([p0],async p=>{
  await p.locator('[data-open=p1]').click();await p.locator('.editor-tab[data-editor-tab=code]').click();
  await p.locator('#fsNewFolder').click();await p.locator('#fsValue').fill('backup');await p.locator('#fsDialog button[type=submit]').click();await p.locator('#fsDialog').waitFor({state:'hidden'});
  await p.getByRole('button',{name:'Arquivo media/bin.png',exact:true}).click();await p.locator('#fsMove').click();await p.locator('#fsValue').fill('backup/bin.png');await p.locator('#fsDialog button[type=submit]').click();await p.locator('#fsDialog').waitFor({state:'hidden'});
  await p.locator('#fsDelete').click();await p.locator('#fsDialog').getByRole('button',{name:'Excluir',exact:true}).click();await p.locator('#fsDialog').waitFor({state:'hidden'});
  await p.locator('#backProjects').click();await p.reload();await p.locator('[data-open=p1]').click();await p.locator('.editor-tab[data-editor-tab=code]').click();
  await p.locator('.desk-more>summary').click();await p.locator('#fsHistory').click();await p.getByRole('button',{name:'Desfazer última operação',exact:true}).click();await p.locator('#fsDialog').getByRole('button',{name:'Confirmar',exact:true}).click();await p.locator('#fsDialogTitle').getByText('Histórico de versões').waitFor();
  assert.equal(await p.evaluate(()=>atob(NolvyaFiles.find(NolvyaBridge.get(),'backup/bin.png').content).length),rawBytes);await shot(p,'03-limite-binario');
  await p.locator('#fsClose').click();await p.locator('#backProjects').click();await p.reload();await p.locator('[data-open=p1]').click();await p.locator('.editor-tab[data-editor-tab=code]').click();
  assert.equal(await p.evaluate(()=>{const bytes=atob(NolvyaFiles.find(NolvyaBridge.get(),'backup/bin.png').content);return bytes.length&&[...bytes.slice(0,16)].every(c=>c.charCodeAt(0)===0xa5)?bytes.length:0}),rawBytes);
 })
});
test('2 race · edição feita durante listagem remota atrasada não desaparece antes do autosave',async()=>{
 const original=project({code:'<h1>Original</h1>',css:'',js:'',visualPages:[],visualAssets:[]},'Original'),state={format:2,projects:[original],base:{p1:{version:'v1',hash:await D.hash(original)}},deletions:{},legacyHash:null,seen:[]};
 const cloudScript=`window.mockWrites=[];window.pauseRows=false;window.waitingRows=false;window.NolvyaAuth={session:async()=>({user:{id:'test',email:'mock@example.test'}}),db:async(path,opt)=>{if(path.startsWith('nolvya_entitlements'))return [{cloud_storage_enabled:true}];if(path.startsWith('rpc/')){mockWrites.push(opt.body);return pauseRows&&opt.body.p_expected_version?{ok:false}:{ok:true,version:'v3'}}if(path.includes('offset=0')){if(pauseRows){waitingRows=true;await new Promise(r=>window.releaseRows=r);return []}return [{project_id:'p1',project_data:${JSON.stringify(original)},version:'v1'}]}return []}}`;
 await fixture([],async p=>{
  await p.locator('[data-open=p1]').click();await p.locator('.editor-tab[data-editor-tab=code]').click();
  await p.evaluate(()=>{pauseRows=true;document.querySelector('#workspaceButton').click()});await p.waitForFunction(()=>waitingRows);
  await p.locator('#cmEditor .cm-content').fill('<h1>Edição local durante a rede</h1>');await p.evaluate(()=>releaseRows());
  await p.waitForTimeout(1200);
  const saved=await p.evaluate(()=>JSON.parse(localStorage.getItem('nolvya.projects.test.safe-v2')));
  assert(saved.projects.some(q=>q.code.includes('Edição local durante a rede')),'edição local feita durante a requisição desapareceu');
  assert(saved.cloudRecoveries.some(a=>a.data.code.includes('Original')));assert(!saved.projects.some(q=>q.id==='p1'&&q.code.includes('Original')))
 },{state,cloudScript})
});
