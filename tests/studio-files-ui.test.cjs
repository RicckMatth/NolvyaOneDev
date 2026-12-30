const {test}=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright'),vm=require('node:vm');
const root=path.join(__dirname,'..','public');
test('Studio: árvore real, CRUD, busca, importação ZIP, histórico, diagnóstico e persistência',async()=>{
 const server=http.createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  if(pathname==='/auth-client.js'){res.setHeader('Content-Type','text/javascript');return res.end("window.NolvyaAuth={session:async()=>({user:{id:'files-test',email:'files@example.test'}}),db:async()=>[]}")}
  if(pathname==='/presets.json'){res.setHeader('Content-Type','application/json');return res.end('[]')}
  const file=path.join(root,pathname==='/'?'studio.html':pathname);
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404);return res.end()}
  res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json'})[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res)
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
 for(const width of [1366,390]){
  const p=await browser.newPage({viewport:{width,height:width===390?844:768},reducedMotion:'reduce'}),errors=[];p.on('pageerror',e=>{if(!e.message.includes('Falha conhecida'))errors.push(e.message)});
  await p.addInitScript(()=>{if(window===top&&!localStorage.getItem('fixture')){localStorage.setItem('fixture','1');localStorage.setItem('nolvya.projects.files-test',JSON.stringify([{id:'p1',name:'Site teste',title:'Olá',type:'site',tech:'HTML, CSS e JavaScript',preset:'Projeto em branco',updated:1,code:'<main><h1>Olá</h1></main>',css:'h1 {color:rgb(10,20,30)}',js:''}]))}});
  await p.goto('http://127.0.0.1:'+server.address().port+'/studio.html');
  await p.locator('[data-open="p1"]').click();await p.locator('.editor-tab[data-editor-tab=code]').click();
  const selectFiles=async()=>{if(width===390)await p.locator('#deskMobileFiles').click()};
  await selectFiles();assert.deepEqual((await p.locator('#fsTree [data-file]').evaluateAll(rows=>rows.map(r=>r.dataset.file))).sort(),['app.js','index.html','styles.css']);
  await p.locator('#fsNewFolder').click();await p.locator('#fsValue').fill('src');await p.locator('#fsDialog button[type=submit]').click();await p.locator('#fsDialog').waitFor({state:'hidden'});
  await selectFiles();await p.getByRole('button',{name:'Pasta src',exact:true}).click();await p.locator('#fsNewFile').click();await p.locator('#fsValue').fill('src/test.js');await p.locator('#fsDialog button[type=submit]').click();await p.locator('#fsDialog').waitFor({state:'hidden'});
  await p.locator('#codeEditor').fill("console.log('marcador');\nthrow new Error('Falha conhecida');");
  // Search real content and move file, then verify project tree.
  const cmd=async id=>{await p.locator('.desk-more>summary').click();await p.locator('#'+id).click()};
  await cmd('fsSearch');await p.locator('#fsDialog input[type=search]').fill('marcador');await p.locator('#fsDialog .fs-results button').filter({hasText:'src/test.js:1'}).click();
  await selectFiles();await p.getByRole('button',{name:'Arquivo src/test.js',exact:true}).click();await selectFiles();await p.locator('#fsMove').click();await p.locator('#fsValue').fill('src/main.js');await p.locator('#fsDialog button[type=submit]').click();await p.locator('#fsDialog').waitFor({state:'hidden'});
  await p.locator('#files').selectOption('index.html');const input=width===390?p.locator('#codeEditor'):p.locator('#cmEditor .cm-content');await input.fill('<main><h1>Olá</h1></main><script src="src/main.js"></script>');
  // Observe only a fresh notification from the actual Save click, not a toast
  // already displayed by a file operation. This edit must create a new snapshot.
  const saveNotice='Projeto salvo neste dispositivo. Versão completa criada.';
  await p.evaluate(expected=>{
   window.__saveNoticeSeen=false;
   document.querySelector('#saveProject').addEventListener('click',()=>{
    const toast=document.querySelector('#toast');
    const observer=new MutationObserver(()=>{
     if(toast.textContent===expected&&toast.classList.contains('show')){
      window.__saveNoticeSeen=true;observer.disconnect()
     }
    });
    observer.observe(toast,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['class']})
   },{once:true,capture:true})
  },saveNotice);
  await p.locator('#saveProject').click();
  await p.waitForFunction(()=>window.__saveNoticeSeen===true);
  await p.locator('#toast').filter({hasText:saveNotice}).waitFor({state:'visible'});
  assert.equal(await p.locator('#toast').textContent(),saveNotice);
  const persisted=await p.evaluate(()=>JSON.parse(localStorage.getItem('nolvya.projects.files-test.safe-v2')).projects.find(q=>q.id==='p1'));
  assert.match(persisted.code,/src\/main\.js/);
  assert.equal(persisted.fileHistory[0].data.code,persisted.code);
  await p.locator('.editor-tab[data-editor-tab=preview]').click();
  if(width===390)await p.locator('#deskConsoleTab').click();
  await p.locator('#previewConsoleLog li[data-level=error]').filter({hasText:'Falha conhecida'}).waitFor();
  const error=await p.locator('#previewConsoleLog li[data-level=error]').filter({hasText:'Falha conhecida'}).innerText();console.log(width,'diagnóstico:',error);assert.match(error,/src\/main\.js:2/);
  assert.equal((await p.locator('#liveFrame').getAttribute('sandbox')).includes('allow-same-origin'),false);
  await p.evaluate(()=>{const token=document.querySelector('#liveFrame').srcdoc.match(/NV_SOURCE_([^_]+)_/)[1];window.postMessage({type:'nolvya-preview-console',id:token,level:'error',message:'FORJADO',file:'x'},'*')});
  await p.frameLocator('#liveFrame').locator('body').evaluate(()=>parent.postMessage({type:'nolvya-preview-console',id:'spoof',level:'error',message:'FORJADO',file:'x'},'*'));
  await p.waitForTimeout(50);assert.equal(await p.getByText('FORJADO',{exact:true}).count(),0);
  if(process.env.STUDIO_SHOTS)await p.screenshot({path:path.join(process.env.STUDIO_SHOTS,'console-'+width+'.png')});
  await p.locator('.editor-tab[data-editor-tab=code]').click();await selectFiles();await p.getByRole('button',{name:'Arquivo src/main.js',exact:true}).click();await selectFiles();await p.locator('#fsDelete').click();await p.locator('#fsDialog').getByRole('button',{name:'Cancelar'}).click();await p.getByRole('button',{name:'Arquivo src/main.js',exact:true}).waitFor();
  await p.locator('#fsDelete').click();await p.locator('#fsDialog').getByRole('button',{name:'Excluir',exact:true}).click();await p.locator('#fsDialog').waitFor({state:'hidden'});assert.equal(await p.locator('#fsTree [data-file="src/main.js"]').count(),0);
  await cmd('fsHistory');await p.locator('#fsDialog .fs-results button').filter({hasText:'Antes: Exclusão de src/main.js'}).first().click();await p.locator('#fsDialog').getByRole('button',{name:'Restaurar versão'}).click();await p.locator('#fsDialog').getByRole('button',{name:'Confirmar restauração'}).click();await p.locator('#fsDialogTitle').getByText('Histórico de versões').waitFor();
  if(process.env.STUDIO_SHOTS)await p.screenshot({path:path.join(process.env.STUDIO_SHOTS,'historico-'+width+'.png')});
  await p.locator('#fsClose').click();await cmd('fsRenameProject');await p.locator('#fsValue').fill('Site restaurado');await p.locator('#fsDialog button[type=submit]').click();await p.locator('#fsDialog').waitFor({state:'hidden'});await p.locator('#backProjects').click();await p.reload();
  await p.getByRole('article',{name:'Abrir projeto Site restaurado'}).click();await p.locator('.editor-tab[data-editor-tab=code]').click();await selectFiles();await p.getByRole('button',{name:'Arquivo src/main.js',exact:true}).waitFor();
  if(process.env.STUDIO_SHOTS)await p.screenshot({path:path.join(process.env.STUDIO_SHOTS,'arquivos-'+width+'.png')});
  await p.locator('#backProjects').click();
  const ctx={window:{},TextEncoder,Uint8Array,Uint32Array,DataView,Blob};vm.runInNewContext(fs.readFileSync(path.join(root,'project-export.js'),'utf8'),ctx);
  const content=Buffer.from(await ctx.window.NolvyaZip.pack({'index.html':'<h1>ZIP real</h1><script src="scripts/hello.js"></script>','scripts/hello.js':"document.querySelector('h1').textContent='ZIP executado';"}).arrayBuffer());
  await p.locator('#fsZipInput').setInputFiles({name:'importado.zip',mimeType:'application/zip',buffer:content});await p.locator('#fsDialogTitle').getByText('Importar como novo projeto').waitFor();await p.locator('#fsDialog button[type=submit]').click();await p.locator('#fsDialog').waitFor({state:'hidden'});
  await p.locator('.editor-tab[data-editor-tab=preview]').click();await p.frameLocator('#liveFrame').getByText('ZIP executado').waitFor();
  if(process.env.STUDIO_SHOTS)await p.screenshot({path:path.join(process.env.STUDIO_SHOTS,'zip-'+width+'.png')});
  await p.locator('#backProjects').click();await p.locator('#newProject').click();await p.locator('#wizardNext').click();await p.locator('#wizardNext').click();assert.equal(await p.locator('#techOptions .tech-option:not(:disabled)').count(),1);await p.locator('#closeCreate').click();
  assert.deepEqual(errors,[]);await p.close()
 }
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
});

