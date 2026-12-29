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
  assert.equal(await page.locator('#nvInspector').isVisible(),false,'prévia ocupa a área sem painel');
  await page.locator('#nvPanelToggle').click();assert.equal(await page.locator('#nvInspector').isVisible(),true);
  await page.locator('#nvPanelSection').selectOption('pages');
  assert.equal(await page.locator('[data-nv-pane="pages"]').isVisible(),true);
  await page.locator('#nvPanelClose').click();assert.equal(await page.locator('#nvInspector').isVisible(),false);
  const simple=page.frameLocator('#nvNativeCanvas iframe');await simple.locator('#jump').waitFor();
  await simple.locator('#jump').click();assert.match(page.url(),/studio\.html/);
  const popupPromise=page.waitForEvent('popup');await page.locator('#nvNativeCanvas .nv-more summary').click();await page.locator('#nvProMode').click();const popup=await popupPromise;
  const live=popup.frameLocator('#preview');await live.locator('#jump').waitFor();await live.locator('#jump').click();
  assert.ok(await live.locator('body').evaluate(()=>window.scrollY)>0,'âncora rola na janela profissional');
  await live.locator('#counter').click();assert.equal(await live.locator('#counter').textContent(),'1');
  await live.locator('#contact').click();await live.getByText('Contato do projeto').waitFor();
  await page.locator('#proPage').selectOption('main');await live.locator('#jump').waitFor();
  const line=page.locator('#proCode .cm-line').filter({hasText:'Conteúdo'});
  await line.click({position:{x:55,y:10}});
  for(let i=0;i<50;i++){if(await live.locator('h2').getAttribute('data-nv-code-highlight')!==null)break;await page.waitForTimeout(40)}
  assert.notEqual(await live.locator('h2').getAttribute('data-nv-code-highlight'),null,'seleção no código destaca a prévia');
  await page.keyboard.press('Control+Alt+l');
  for(let i=0;i<50;i++){if(await live.locator('h2').getAttribute('data-nv-code-highlight')===null)break;await page.waitForTimeout(40)}
  assert.equal(await live.locator('h2').getAttribute('data-nv-code-highlight'),null);
  assert.equal(await page.locator('#proSyncHighlight').getAttribute('aria-pressed'),'false');
  await page.keyboard.press('Control+Alt+l');
  for(let i=0;i<50;i++){if(await live.locator('h2').getAttribute('data-nv-code-highlight')!==null)break;await page.waitForTimeout(40)}
  assert.notEqual(await live.locator('h2').getAttribute('data-nv-code-highlight'),null);
  await popup.locator('#codeHighlight').click();
  for(let i=0;i<50;i++){if(await page.locator('#proSyncHighlight').getAttribute('aria-pressed')==='false')break;await page.waitForTimeout(40)}
  assert.equal(await page.locator('#proSyncHighlight').getAttribute('aria-pressed'),'false');
  await popup.locator('#codeHighlight').click();
  for(let i=0;i<50;i++){if(await page.locator('#proSyncHighlight').getAttribute('aria-pressed')==='true')break;await page.waitForTimeout(40)}
  await live.locator('h2').press('Control+Alt+l');
  for(let i=0;i<50;i++){if(await page.locator('#proSyncHighlight').getAttribute('aria-pressed')==='false')break;await page.waitForTimeout(40)}
  assert.equal(await page.locator('#proSyncHighlight').getAttribute('aria-pressed'),'false','atalho na prévia');
  await page.locator('#proSyncHighlight').click();
  await page.locator('[data-file="css"]').click();
  for(let i=0;i<50;i++){if(await live.locator('h2').getAttribute('data-nv-code-highlight')===null)break;await page.waitForTimeout(40)}
  assert.equal(await live.locator('h2').getAttribute('data-nv-code-highlight'),null,'CSS não seleciona HTML');
  await page.locator('[data-file="code"]').click();
  assert.equal(await page.locator('#proVisualPanel').count(),0,'IDE sem canvas embutido');
  await popup.locator('#locateElement').click();
  assert.equal(await popup.locator('#locateElement').getAttribute('aria-pressed'),'true');
  await live.locator('h2').click();
  for(let i=0;i<60;i++){if((await page.locator('#proPosition').textContent()).includes('Ln 8,'))break;await page.waitForTimeout(50)}
  assert.match(await page.locator('#proPosition').textContent(),/Ln 8,/);
  await popup.locator('#locateElement').click();
  await live.locator('#counter').click();assert.equal(await live.locator('#counter').textContent(),'1');
  await page.locator('#proTheme').selectOption('github-light');
  assert.equal(await page.locator('.nv-pro').getAttribute('data-theme'),'github-light');
  assert.equal(await page.locator('#proCode .cm-editor').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(255, 255, 255)');
  await page.locator('#proTheme').selectOption('dracula');
  assert.equal(await page.evaluate(()=>localStorage.getItem('nolvya.ide.theme')),'dracula');
  assert.equal(await page.locator('#proCode .cm-editor').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(40, 42, 54)');
  if(process.env.NV_SCREENSHOT)await page.screenshot({path:process.env.NV_SCREENSHOT});
  await page.setViewportSize({width:780,height:850});
  await page.locator('#proToolsToggle').click();
  assert.equal(await page.locator('#proInfoPanel').isVisible(),true);
  await page.locator('#proToolsClose').click();
  assert.equal(await page.locator('#proInfoPanel').isVisible(),false);
  await page.locator('#proToolsToggle').click();
  await page.setViewportSize({width:1440,height:900});
  const code=page.locator('#proCode .cm-content');
  await code.click();await page.keyboard.press('Control+End');
  await page.locator('#proBlocksMenu input').fill('div');
  await page.locator('#proBlocksList').getByRole('button',{name:'Div',exact:true}).click();
  await page.keyboard.press('Control+s');
  await page.waitForFunction(pattern=>new RegExp(pattern).test(JSON.parse(localStorage.getItem('nolvya.projects.test.safe-v2')).projects[0].code),(/<div style=/).source);
  await page.locator('#proBlocksMenu input').fill('parágrafo');
  const block=page.locator('#proBlocksList').getByRole('button',{name:'Parágrafo',exact:true});
  await block.dragTo(code);
  await page.keyboard.press('Control+s');
  await page.waitForFunction(pattern=>new RegExp(pattern).test(JSON.parse(localStorage.getItem('nolvya.projects.test.safe-v2')).projects[0].code),(/<p>Escreva seu texto aqui.<\/p>/).source);
  await page.locator('[data-file="css"]').click();
  await page.locator('#proBlocksMenu input').fill('Título H1');
  await page.locator('#proBlocksList').getByRole('button',{name:'Título H1',exact:true}).click();
  assert.equal(await page.locator('#proFileName').textContent(),'index.html');
  await page.keyboard.press('Control+s');
  await page.waitForFunction(pattern=>new RegExp(pattern).test(JSON.parse(localStorage.getItem('nolvya.projects.test.safe-v2')).projects[0].code),(/<h1>Seu título principal<\/h1>/).source);
  // Every item in the shared catalog can be inserted into the HTML editor.
  const count=await page.evaluate(()=>{
   const catalog=window.NolvyaElements,open=document.querySelector('#proBlocksOpen'),search=document.querySelector('#proBlocksMenu input');
   for(const item of catalog){
    search.value=item.label;search.dispatchEvent(new Event('input'));
    const b=[...document.querySelectorAll('#proBlocksList button')].find(b=>b.textContent===item.label);
    if(!b)throw Error('Elemento ausente: '+item.id);b.click()
   }
   return catalog.length
  });
  assert.ok(count>=40);
  await page.keyboard.press('Control+s');
  await page.locator('#proExit').click();assert.deepEqual(errors,[]);await context.close()
 }finally{await browser.close();await new Promise(r=>server.close(r))}
});

