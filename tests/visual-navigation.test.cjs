const {test}=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const root=path.join(__dirname,'..','public'),fallback=process.env.NOLVYA_TEST_PUBLIC||root;
test('Navegação isolada e seleção visual ligada ao código',async()=>{
 const server=http.createServer((req,res)=>{
  const p=new URL(req.url,'http://localhost').pathname;
  if(p==='/auth-client.js'){res.setHeader('Content-Type','text/javascript');return res.end("window.NolvyaAuth={session:async()=>({user:{id:'test',email:'test@example.com'}}),db:async()=>[]}") }
  if(p==='/engine.js'){res.setHeader('Content-Type','text/javascript');return res.end("window.NolvyaEngine={tab(){},flush(){}}") }
  if(p==='/presets.json'){res.setHeader('Content-Type','application/json');return res.end('[]')}
  let file=path.join(root,p==='/'?'studio.html':p);if(!fs.existsSync(file))file=path.join(fallback,p);
  if(!fs.existsSync(file)){res.writeHead(404);return res.end()}
  res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json'})[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res)
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
 try{
  const context=await browser.newContext({viewport:{width:1440,height:900}}),page=await context.newPage(),errors=[];
  context.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));page.on('pageerror',e=>errors.push(e.message));
  const project={id:'p1',name:'Site teste',type:'site',preset:'Projeto em branco',updated:1,
   code:'<!doctype html>\n<html>\n<head><title>Teste</title></head>\n<body>\n<a id="jump" href="#detalhes">Detalhes</a>\n<a id="external" href="https://example.org/">Externo</a>\n<section style="margin-top:1200px" id="detalhes">\n<h2>Conteúdo</h2>\n<button type="button" id="counter">0</button>\n</section>\n<form action="/"><button id="submit">Enviar</button></form>\n<a id="contact" href="page-test.html">Contato</a>\n</body>\n</html>',
   css:'body { color: rgb(20, 30, 40); }',js:"document.querySelector('#counter')?.addEventListener('click', e => e.target.textContent = Number(e.target.textContent) + 1);",
   visualPages:[{id:'page-test',name:'Contato',code:'<!doctype html><html><body><h1>Contato do projeto</h1></body></html>',css:'',js:''}]};
  await page.addInitScript(p=>window===window.top&&localStorage.setItem('nolvya.projects.test',JSON.stringify([p])),project);
  await page.goto('http://127.0.0.1:'+server.address().port+'/studio.html');
  await page.getByRole('article',{name:'Abrir projeto Site teste'}).click();
  await page.locator('[data-editor-tab="preview"].editor-tab').click();
  const preview=page.frameLocator('#liveFrame');await preview.locator('#jump').waitFor();
  await preview.locator('#jump').click();await preview.locator('#detalhes').waitFor();
  assert.ok(await preview.locator('body').evaluate(()=>window.scrollY)>0,'âncora rola dentro da prévia');
  await preview.locator('#external').click();
  await page.locator('#previewStatus').getByText('Este link não pertence às páginas do projeto.').waitFor();
  await preview.locator('#submit').click();
  await page.locator('#previewStatus').getByText('Envio de formulário desativado na prévia.').waitFor();
  assert.match(page.url(),/studio\.html/);
  await preview.locator('#contact').click();await preview.getByText('Contato do projeto').waitFor();
  await page.locator('[data-editor-tab="visual"].editor-tab').click();
  const simple=page.frameLocator('#nvNativeCanvas iframe');await simple.locator('#jump').waitFor();
  await simple.locator('#jump').click();assert.match(page.url(),/studio\.html/);
  const popupPromise=page.waitForEvent('popup');await page.locator('#nvProMode').click();const popup=await popupPromise;
  const live=popup.frameLocator('#preview');await live.locator('#jump').waitFor();await live.locator('#jump').click();
  assert.ok(await live.locator('body').evaluate(()=>window.scrollY)>0,'âncora rola na janela profissional');
  await live.locator('#counter').click();assert.equal(await live.locator('#counter').textContent(),'1');
  await live.locator('#contact').click();await live.getByText('Contato do projeto').waitFor();
  await page.locator('#proPage').selectOption('main');await live.locator('#jump').waitFor();
  await page.locator('#proVisualToggle').click();
  const canvas=page.frameLocator('#proVisualPanel iframe');await canvas.locator('h2').click();
  assert.match(await page.locator('#proVisualSelection').textContent(),/<h2> · linha 8/);
  assert.match(await page.locator('#proPosition').textContent(),/Ln 8,/);
  await page.locator('#proVisualText').fill('Título editado');
  await live.getByText('Título editado').waitFor();
  await page.locator('#proVisualPanel [data-css="color"]').fill('#ff0000');
  for(let i=0;i<60;i++){try{if(await live.locator('h2').evaluate(e=>getComputedStyle(e).color)==='rgb(255, 0, 0)')break}catch{}await page.waitForTimeout(50)}
  assert.equal(await live.locator('h2').evaluate(e=>getComputedStyle(e).color),'rgb(255, 0, 0)');
  await canvas.locator('#counter').click();assert.match(await page.locator('#proVisualSelection').textContent(),/<button> · linha 9/);
  assert.match(await page.locator('#proPosition').textContent(),/Ln 9,/);
  await page.locator('.pro-blocks summary').click();
  await page.locator('#proBlockSearch').fill('div');
  await page.locator('#proInsertPosition').selectOption('after');
  await page.locator('#proBlockList').getByRole('button',{name:'Div',exact:true}).click();
  await canvas.locator('div[data-nv-pro-source]').first().waitFor();
  assert.match(await page.locator('#proVisualSelection').textContent(),/<div>/);
  assert.match(await page.locator('#proPosition').textContent(),/Ln \d+,/);
  await live.locator('div[data-nv-pro-source]').first().waitFor();
  await popup.locator('#locateElement').click();
  assert.equal(await popup.locator('#locateElement').getAttribute('aria-pressed'),'true');
  await live.locator('h2').click();
  for(let i=0;i<60;i++){if((await page.locator('#proPosition').textContent()).includes('Ln 8,'))break;await page.waitForTimeout(50)}
  assert.match(await page.locator('#proPosition').textContent(),/Ln 8,/);
  assert.match(await page.locator('#proVisualSelection').textContent(),/<h2>/);
  await popup.locator('#locateElement').click();
  await live.locator('#counter').click();assert.equal(await live.locator('#counter').textContent(),'1');
  await page.locator('#proBlockSearch').fill('parágrafo');
  const block=page.locator('#proBlockList').getByRole('button',{name:'Parágrafo',exact:true});
  const destination=canvas.locator('h2');
  await block.dragTo(destination);
  await page.waitForTimeout(250);
  assert.match(await page.locator('#proVisualSelection').textContent(),/<p>/);
  await page.locator('#proExit').click();assert.deepEqual(errors,[]);await context.close()
 }finally{await browser.close();await new Promise(r=>server.close(r))}
});
