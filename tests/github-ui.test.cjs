const {test}=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
test('IDE revisa e publica o projeto pelo GitHub',async()=>{
 const root=path.join(__dirname,'..','public'),fallback=process.env.NOLVYA_TEST_PUBLIC||root,requests=[];
 const server=http.createServer(async(req,res)=>{
  const p=new URL(req.url,'http://localhost').pathname;
  if(p.startsWith('/api/github/')){
   let body='';for await(const chunk of req)body+=chunk;
   const action=p.split('/').pop();requests.push({action,body:body?JSON.parse(body):null});
   const data={status:{configured:true,connected:true,login:'alice'},repos:{items:[{name:'alice/demo',canPush:true}],more:false},branches:{items:['main'],more:false},review:{sha:'a'.repeat(40),changes:[{path:'index.html',kind:'modified',before:'<old>',content:'<h1>Olá</h1>'}]},publish:{sha:'b'.repeat(40),url:'https://github.com/alice/demo/commit/'+'b'.repeat(40)}}[action];
   res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(data))
  }
  if(p==='/auth-client.js'){res.setHeader('Content-Type','text/javascript');return res.end("window.NolvyaAuth={session:async()=>({user:{id:'test',email:'test@example.com'}}),accessToken:async()=>'test-token',db:async()=>[]}") }
  if(p==='/engine.js'){res.setHeader('Content-Type','text/javascript');return res.end("window.NolvyaEngine={tab(){},flush(){}}") }
  if(p==='/presets.json'){res.setHeader('Content-Type','application/json');return res.end('[]')}
  let file=path.join(root,p==='/'?'studio.html':p);if(!fs.existsSync(file))file=path.join(fallback,p);
  if(!fs.existsSync(file)){res.writeHead(404);return res.end()}
  res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json'})[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res)
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
  const page=await browser.newPage();page.on('dialog',d=>d.accept());
  await page.addInitScript(()=>window===window.top&&localStorage.setItem('nolvya.projects.test',JSON.stringify([{id:'p1',name:'Site teste',title:'Olá',type:'site',tech:'HTML, CSS e JavaScript',preset:'Projeto em branco',updated:1,code:'<!doctype html><html><body><h1>Olá</h1></body></html>',css:'body { color: red; }',js:''}])));
  await page.goto('http://127.0.0.1:'+server.address().port+'/studio.html');
  await page.getByRole('article',{name:'Abrir projeto Site teste'}).click();await page.locator('#nvNativeCanvas .nv-more summary').click();await page.locator('#nvProMode').click();
  await page.locator('#proGitHubOpen').click();
  const dialog=page.locator('#nolvya-github-dialog').locator('dialog');
  await dialog.waitFor();
  assert.equal(await dialog.evaluate(n=>getComputedStyle(n).backgroundColor),'rgb(255, 255, 255)');
  await dialog.getByRole('button',{name:'Revisar arquivos'}).click();await dialog.getByText('Alterado · index.html').waitFor();
  await dialog.getByRole('button',{name:'Publicar commit'}).click();await dialog.getByText('Commit publicado com sucesso.').waitFor();
  assert.ok(requests.some(r=>r.action==='publish'&&r.body.baseSha==='a'.repeat(40)&&r.body.files.some(f=>f.path==='styles.css')));
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r))}
});

