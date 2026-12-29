const {test}=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const root=path.join(__dirname,'..','public');
test('workspace móvel e desktop preserva a edição entre abas',async()=>{
 const server=http.createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  if(pathname==='/auth-client.js'){res.setHeader('Content-Type','text/javascript');return res.end("window.NolvyaAuth={session:async()=>({user:{id:'test',email:'test@example.com'}}),db:async()=>[]}") }
  if(pathname==='/engine.js'){res.setHeader('Content-Type','text/javascript');return res.end("window.NolvyaEngine={tab(){},flush(){}}") }
  if(pathname==='/presets.json'){res.setHeader('Content-Type','application/json');return res.end('[]')}
  const file=path.join(root,pathname==='/'?'studio.html':pathname);
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404);return res.end()}
  res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json'})[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res)
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
 try{
  for(const width of [1440,390]){
   const page=await browser.newPage({viewport:{width,height:850}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.addInitScript(()=>window===window.top&&localStorage.setItem('nolvya.projects.test',JSON.stringify([{id:'p1',name:'Site teste',title:'Olá',type:'site',tech:'HTML, CSS e JavaScript',preset:'Projeto em branco',updated:1,code:'<!doctype html><html><head></head><body><main><h1>Olá</h1></main></body></html>',css:'h1{color:rgb(10,20,30)}',js:''}])));
   await page.goto('http://127.0.0.1:'+server.address().port+'/studio.html');
   await page.getByRole('article',{name:'Abrir projeto Site teste'}).click();
   const frame=page.frameLocator('#nvNativeCanvas iframe');await frame.locator('h1').click();
   await page.locator('#nvPanelToggle').click();await page.locator('#nvPanelSection').selectOption('styles');await page.locator('#nvText').fill('Título editado');await page.locator('#nvApply').click();
   await page.locator('[data-editor-tab="code"]').first().click();
   assert.match(await page.locator('#codeEditor').inputValue(),/Título editado/);
   await page.locator('[data-editor-tab="visual"]').click();await frame.getByText('Título editado').waitFor();
   assert.equal(await page.locator('#nvNativeCanvas').count(),1);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),true);
   assert.deepEqual(errors,[]);await page.close();
  }
 }finally{await browser.close();await new Promise(r=>server.close(r))}
});
