const {test}=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
test('seleção CSS destaca os elementos na prévia e respeita o botão de destaque',async()=>{
 const root=path.join(__dirname,'..','public'),fallback=process.env.NOLVYA_TEST_PUBLIC||root;
 const server=http.createServer((req,res)=>{
  const p=new URL(req.url,'http://localhost').pathname;
  if(p==='/auth-client.js'){res.setHeader('Content-Type','text/javascript');return res.end("window.NolvyaAuth={session:async()=>({user:{id:'test',email:'test@example.com'}}),db:async()=>[]}") }
  if(p==='/engine.js'){res.setHeader('Content-Type','text/javascript');return res.end("window.NolvyaEngine={tab(){},flush(){}}") }
  if(p==='/presets.json'){res.setHeader('Content-Type','application/json');return res.end('[]')}
  let file=path.join(root,p==='/'?'studio.html':p);if(!fs.existsSync(file))file=path.join(fallback,p);
  if(!fs.existsSync(file)){res.writeHead(404);return res.end()}
  res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json'})[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res)
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
  const context=await browser.newContext({viewport:{width:1440,height:900}}),page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>window===window.top&&localStorage.setItem('nolvya.projects.test',JSON.stringify([{id:'p1',name:'Site teste',title:'Olá',type:'site',tech:'HTML, CSS e JavaScript',preset:'Projeto em branco',updated:1,code:'<!doctype html><html><body><h1 class="a">Olá</h1><p class="a">Texto</p><button class="b">Botão</button></body></html>',css:'.a { color: red; }\n.b:hover::before { color: blue; }',js:''}])));
  await page.goto('http://127.0.0.1:'+server.address().port+'/studio.html');
  await page.getByRole('article',{name:'Abrir projeto Site teste'}).click();
  const pp=page.waitForEvent('popup');await page.locator('#nvNativeCanvas .nv-more summary').click();await page.locator('#nvProMode').click();const popup=await pp;
  const frame=popup.frameLocator('#preview');
  await page.locator('[data-file="css"]').click();
  const editor=page.locator('#proCode .cm-content');await editor.click();await page.keyboard.press('Control+Home');
  await frame.locator('.a[data-nv-code-highlight]').first().waitFor();assert.equal(await frame.locator('.a[data-nv-code-highlight]').count(),2);
  await page.keyboard.press('ArrowDown');await frame.locator('.b[data-nv-code-highlight]').waitFor();
  assert.equal(await frame.locator('.a[data-nv-code-highlight]').count(),0);
  await page.locator('#proSyncHighlight').click();await frame.locator('[data-nv-code-highlight]').waitFor({state:'detached'});
  await page.locator('#proSyncHighlight').click();await frame.locator('.b[data-nv-code-highlight]').waitFor();
  assert.deepEqual(errors,[]);await context.close()
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r))}
});

