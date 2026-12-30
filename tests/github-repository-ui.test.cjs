const {test}=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
test('clona, edita, revisa e publica uma cópia de trabalho',async()=>{
 const root=path.join(__dirname,'..','public'),fallback=process.env.NOLVYA_TEST_PUBLIC||root,requests=[];
 const base='a'.repeat(40),next='b'.repeat(40),tree=[{path:'README.md',sha:'c'.repeat(40),type:'blob',mode:'100644',size:6},{path:'asset.bin',sha:'d'.repeat(40),type:'blob',mode:'100644',size:10}];
 const server=http.createServer(async(req,res)=>{
  const u=new URL(req.url,'http://localhost'),p=u.pathname;
  if(p.startsWith('/api/github/')){
   let body='';for await(const c of req)body+=c;const action=p.split('/').pop();requests.push({action,body:body?JSON.parse(body):null});
   const result={status:{configured:true,connected:true,login:'alice'},installations:{items:[{id:1,login:'alice'}],more:false},'installed-repos':{items:[{name:'alice/demo',branch:'main',canPush:true}],more:false},branches:{items:['main'],more:false},clone:{repo:'alice/demo',branch:'main',baseSha:base,canPush:true,tree},'repo-file':{content:'# Demo',sha:'c'.repeat(40),mode:'100644'},'repo-review':{sha:base,changes:[{path:'README.md',kind:'modified',before:'# Demo',content:'# Editado'}]},'repo-publish':{sha:next,url:'https://github.com/alice/demo/commit/'+next,tree}}[action];
   res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(result))
  }
  if(p==='/auth-client.js'){res.setHeader('Content-Type','text/javascript');return res.end("window.NolvyaAuth={session:async()=>({user:{id:'test',email:'test@example.com'}}),accessToken:async()=>'test',db:async()=>[]}") }
  if(p==='/engine.js'){res.setHeader('Content-Type','text/javascript');return res.end("window.NolvyaEngine={tab(){},flush(){}}") }
  if(p==='/presets.json'){res.setHeader('Content-Type','application/json');return res.end('[]')}
  let f=path.join(root,p==='/'?'studio.html':p);if(!fs.existsSync(f))f=path.join(fallback,p);
  if(!fs.existsSync(f)){res.writeHead(404);return res.end()}
  res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json'})[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(res)
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
  const page=await browser.newPage();page.setDefaultTimeout(7000);page.on('dialog',d=>d.accept());
  await page.addInitScript(()=>localStorage.setItem('nolvya.workspace.appearance','light'));
  await page.goto('http://127.0.0.1:'+server.address().port+'/studio.html');
  await page.locator('#newProject').click();
  const wizard=page.locator('#createOverlay');
  await wizard.getByRole('button',{name:/Clonar do GitHub/}).click();
  assert.equal(await wizard.locator('#projectNameInput').isVisible(),false);
  await wizard.getByRole('button',{name:/Site/}).click();
  assert.equal(await wizard.locator('#projectNameInput').isVisible(),true);
  await wizard.getByRole('button',{name:/Clonar do GitHub/}).click();
  await wizard.locator('#wizardNext').click();
  const clone=page.locator('.nv-clone');await clone.waitFor();
  assert.equal(await clone.evaluate(n=>getComputedStyle(n).backgroundColor),'rgb(255, 255, 255)');
  await page.setViewportSize({width:390,height:844});
  const bounds=await clone.boundingBox();assert.ok(bounds.x>=0&&bounds.x+bounds.width<=390);
  await clone.locator('[data-clone]').click();
  const editor=page.locator('.nv-repo-editor');await editor.locator('.cm-content').waitFor();
  assert.equal(await editor.evaluate(n=>getComputedStyle(n).backgroundColor),'rgb(255, 255, 255)');
  assert.equal(await editor.locator('.cm-editor').evaluate(n=>getComputedStyle(n).backgroundColor),'rgb(255, 255, 255)');
  await page.keyboard.press('Control+k');await page.locator('#osCommand[open]').waitFor();await page.locator('#osCommandQuery').fill('README.md');await page.getByRole('button',{name:'README.md Arquivo GitHub'}).click();await editor.locator('.cm-content').waitFor();
  await page.setViewportSize({width:1280,height:800});
  await editor.getByRole('button',{name:'▶ Executar projeto'}).click();
  const runner=page.locator('.nv-runner');await runner.getByRole('heading',{name:'Executar projeto'}).waitFor();
  await runner.getByRole('button',{name:'Fechar'}).click();
  await editor.locator('.cm-content').click();await page.keyboard.press('Control+a');await page.keyboard.insertText('# Editado');
  await editor.getByRole('button',{name:'Revisar commit'}).click();await editor.getByText('Alterado · README.md').waitFor();
  await editor.getByRole('button',{name:'Publicar commit'}).click();await editor.getByText('Commit publicado.').waitFor();
  assert.ok(requests.some(r=>r.action==='repo-publish'&&r.body.baseSha===base&&r.body.edits[0].content==='# Editado'));
  await editor.getByRole('button',{name:'Fechar',exact:true}).click();
  await page.getByRole('article',{name:/Abrir projeto demo/}).click();await editor.locator('.cm-content').waitFor()
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r))}
});
