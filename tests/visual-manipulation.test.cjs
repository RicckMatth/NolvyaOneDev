const {test}=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
test('manipulação visual simples e profissional salva alterações',async()=>{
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
  page.setDefaultTimeout(6000);page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>window===window.top&&localStorage.setItem('nolvya.projects.test',JSON.stringify([{id:'p1',name:'Site teste',title:'Olá',type:'site',tech:'HTML, CSS e JavaScript',preset:'Projeto em branco',updated:1,code:'<!doctype html><html><body><h1 class="a">Olá</h1><p class="a">Texto</p><button class="b">Botão</button></body></html>',css:'.a { color: red; }\n.b:hover::before { color: blue; }',js:''}])));
  await page.goto('http://127.0.0.1:'+server.address().port+'/studio.html');
  await page.getByRole('article',{name:'Abrir projeto Site teste'}).click();
  const canvas=page.frameLocator('#nvNativeCanvas iframe'),h=canvas.locator('h1');
  await h.click();const box=await h.boundingBox();
  await page.mouse.move(box.x+10,box.y+10);await page.mouse.down();await page.mouse.move(box.x+30,box.y+20,{steps:4});await page.mouse.up();
  await page.mouse.wheel(0,-80);await page.waitForTimeout(150);
  assert.doesNotMatch((await h.getAttribute('style'))||'',/left:|width:/);
  await page.keyboard.down('Control');await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.wheel(0,-80);
  await page.waitForTimeout(350);
  assert.match(await h.getAttribute('style'),/width:/);
  const b=await h.boundingBox();await page.mouse.move(b.x+10,b.y+10);await page.mouse.down();await page.mouse.move(b.x+30,b.y+25,{steps:5});await page.mouse.up();
  await page.keyboard.up('Control');
  await page.waitForTimeout(400);assert.match(await h.getAttribute('style'),/left:|inset:/);
  await page.keyboard.press('Control+z');await h.waitFor();
  await page.waitForFunction(()=>{const h=document.querySelector('#nvNativeCanvas iframe')?.contentDocument?.querySelector('h1');return h&&!h.style.left});
  assert.match(await h.getAttribute('style'),/width:/);
  await h.click();await page.keyboard.press('Control+z');
  await page.waitForFunction(()=>{const h=document.querySelector('#nvNativeCanvas iframe')?.contentDocument?.querySelector('h1');return h&&!h.style.width});
  await h.click();await page.keyboard.press('Control+Shift+z');
  await page.waitForFunction(()=>!!document.querySelector('#nvNativeCanvas iframe')?.contentDocument?.querySelector('h1')?.style.width);
  await h.click();
  await page.locator('#nvPanelToggle').click();
  await page.locator('#nvNativeCanvas details summary').filter({hasText:'Tipografia'}).click();
  await page.locator('#nvNativeCanvas input[aria-label="Escolher Cor do texto em hexadecimal"]').fill('#123abc');
  await page.locator('#nvNativeCanvas .nv-color-control').filter({has:page.locator('input[aria-label="Escolher Cor do texto em hexadecimal"]')}).getByRole('button',{name:'Aplicar cor'}).click();
  assert.match(await h.getAttribute('style'),/color:/);
  await h.click();await page.keyboard.press('Delete');await h.waitFor({state:'detached'});
  await page.locator('#nvUndo').click();await h.waitFor();
  const pp=page.waitForEvent('popup');await page.locator('#nvNativeCanvas .nv-more summary').click();await page.locator('#nvProMode').click();const popup=await pp;
  popup.setDefaultTimeout(6000);const frame=popup.frameLocator('#preview'),title=frame.locator('h1');
  await popup.locator('#manipMode').click();await title.click();
  await popup.locator('#manipDelete').waitFor();await popup.waitForFunction(()=>!document.querySelector('#manipDelete').disabled);
  const baseline=await title.getAttribute('style'),baselineWidth=await title.evaluate(el=>el.style.width);
  const pb=await title.boundingBox();await popup.keyboard.down('Control');await popup.mouse.move(pb.x+10,pb.y+10);await popup.mouse.wheel(0,-80);
  await popup.waitForTimeout(700);await title.waitFor();assert.match(await title.getAttribute('style'),/width:/);
  assert.notEqual(await title.evaluate(el=>el.style.width),baselineWidth);
  const drag=await title.boundingBox();await popup.mouse.move(drag.x+8,drag.y+8);await popup.mouse.down();
  await popup.mouse.move(drag.x+28,drag.y+20,{steps:4});await popup.mouse.up();await popup.waitForTimeout(700);
  await popup.keyboard.up('Control');
  await title.waitFor();assert.match(await title.getAttribute('style'),/left:|inset:/);
  await popup.keyboard.press('Control+z');
  await popup.waitForTimeout(500);await title.waitFor();
  assert.doesNotMatch((await title.getAttribute('style'))||'',/left:/);
  assert.match(await title.getAttribute('style'),/width:/);
  await title.click();await popup.keyboard.press('Control+z');await popup.waitForTimeout(500);await title.waitFor();
  assert.equal(await title.getAttribute('style'),baseline);
  await title.click();await popup.waitForFunction(()=>!document.querySelector('#manipDelete').disabled);
  await popup.locator('#manipColors summary').click();
  await popup.locator('#manipColorControl input[type=text]').fill('#abcdef');
  await popup.locator('#manipColorControl button').click();await popup.waitForTimeout(700);
  await title.waitFor();assert.match(await title.getAttribute('style'),/color:/);
  await title.click();await popup.keyboard.press('Delete');await title.waitFor({state:'detached'});
  await context.close()
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r))}
});

