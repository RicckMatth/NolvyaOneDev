const {test}=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const root=path.join(__dirname,'..','public'),fallback=process.env.NOLVYA_TEST_PUBLIC||root;
test('IDE profissional sincroniza prévia em janela independente',async()=>{
 const server=http.createServer((req,res)=>{
  const p=new URL(req.url,'http://localhost').pathname;
  if(p==='/auth-client.js'){res.setHeader('Content-Type','text/javascript');return res.end("window.NolvyaAuth={session:async()=>({user:{id:'test',email:'test@example.com'}}),db:async()=>[]}") }
  if(p==='/engine.js'){res.setHeader('Content-Type','text/javascript');return res.end("window.NolvyaEngine={tab(){},flush(){}}") }
  if(p==='/presets.json'){res.setHeader('Content-Type','application/json');return res.end('[]')}
  let file=path.join(root,p==='/'?'studio.html':p);
  if(!fs.existsSync(file))file=path.join(fallback,p);
  if(!fs.existsSync(file)){res.writeHead(404);return res.end()}
  res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json'})[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res)
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
 try{
  const context=await browser.newContext({viewport:{width:1440,height:900}}),page=await context.newPage(),errors=[];
  context.on('page',p=>p.on('pageerror',e=>errors.push(e.stack)));page.on('pageerror',e=>errors.push(e.stack));
  await page.addInitScript(()=>window===window.top&&localStorage.setItem('nolvya.projects.test',JSON.stringify([{id:'p1',name:'Site teste',title:'Olá',type:'site',tech:'HTML, CSS e JavaScript',preset:'Projeto em branco',updated:1,code:'<!doctype html><html><head></head><body><h1>Olá</h1><button id="counter">0</button></body></html>',css:'body { background: rgb(1, 2, 3); }',js:"document.querySelector('#counter')?.addEventListener('click', e => e.target.textContent = Number(e.target.textContent) + 1);"}])));
  await page.goto('http://127.0.0.1:'+server.address().port+'/studio.html');
  await page.getByRole('article',{name:'Abrir projeto Site teste'}).click();
  const popupPromise=page.waitForEvent('popup');await page.locator('#nvNativeCanvas .nv-more summary').click();await page.locator('#nvProMode').click();const popup=await popupPromise;
  const frame=popup.frameLocator('#preview');await frame.getByText('Olá').waitFor();
  await frame.locator('#counter').click();assert.equal(await frame.locator('#counter').textContent(),'1');
  await page.locator('[data-file="css"]').click();const code=page.locator('#proCode .cm-content');
  await code.click();await page.keyboard.press('Control+a');await page.keyboard.insertText('body { background: rgb(90, 80, 70); }');
  await frame.locator('body').evaluate(async e=>{for(let i=0;i<50&&getComputedStyle(e).backgroundColor!=='rgb(90, 80, 70)';i++)await new Promise(r=>setTimeout(r,50))});
  assert.equal(await frame.locator('body').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(90, 80, 70)');
  assert.equal(await frame.locator('#counter').textContent(),'1','CSS ao vivo mantém o estado da página');
  await page.locator('[data-file="code"]').click();await code.click();await page.keyboard.press('Control+a');await page.keyboard.insertText('<!doctype html><html><body><h1>Atualizado</h1></body></html>');
  await frame.getByText('Atualizado').waitFor();await page.waitForTimeout(900);
  await page.waitForFunction(pattern=>new RegExp(pattern).test(JSON.parse(localStorage.getItem('nolvya.projects.test.safe-v2')).projects[0].code),(/Atualizado/).source);
  await page.locator('#proExit').click();await page.locator('#nvNativeCanvas').waitFor();assert.equal(popup.isClosed(),true);
  assert.deepEqual(errors,[]);await context.close()
 }finally{await browser.close();await new Promise(r=>server.close(r))}
});

