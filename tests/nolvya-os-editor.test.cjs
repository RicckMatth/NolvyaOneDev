const {test}=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const root=path.join(__dirname,'..','public');
const project={id:'os-editor-test',name:'Meu portfólio',title:'Meu portfólio',type:'site',tech:'HTML, CSS e JavaScript',preset:'Projeto em branco',updated:1,
 code:['<!doctype html>','<html lang="pt-BR">','<head>','  <meta charset="utf-8">','  <title>Meu portfólio</title>','  <link rel="stylesheet" href="styles.css">','</head>','<body>','  <header class="nav">','    <a class="brand">Matheus.dev</a>','    <a href="#projetos">Projetos</a>','  </header>','  <main class="hero">','    <section>','      <p>DESIGN & DESENVOLVIMENTO</p>','      <h1>Ideias que viram','        <em>realidade.</em></h1>','      <p>Crio sites e produtos digitais.</p>','      <button id="contact">Contato</button>','    </section>','    <div class="art" aria-hidden="true"></div>','  </main>','  <script src="app.js"></script>','</body>','</html>'].join('\n'),
 css:'* { box-sizing:border-box }\nbody { margin:0; background:#141024; color:#fbf3ff; font:15px/1.5 Arial,sans-serif }\n.nav { display:flex; justify-content:space-between; padding:16px 20px; border-bottom:1px solid #3c3157 }\n.nav a { color:#d8cde9; font-size:13px }\n.nav .brand { font-weight:bold; color:white; font-size:15px }\n.hero { padding:34px 21px; display:grid; gap:21px }\n.hero h1 { font-size:clamp(34px,9vw,56px); line-height:1.02; margin:7px 0 9px; letter-spacing:-.055em }\n.hero h1 em { color:#c8a7ff; font-style:normal }\n.hero p { color:#d4c8e4; margin:6px 0; font-size:14px }\n.hero p:first-child { font-size:10px; color:#cbb3fd; letter-spacing:.09em }\n.hero button { background:#8152dc; color:white; border:0; border-radius:9px; padding:10px 17px; font:bold 13px Arial; margin-top:8px }\n.art { height:134px; display:grid; place-items:center; border-radius:15px; overflow:hidden; background:radial-gradient(circle at 30% 25%,#f6beff,#7940cb 50%,#381b70); position:relative }\n.art:before { content:""; width:127px; height:127px; border-radius:50%; position:absolute; border:1px solid #fff9; box-shadow:0 0 0 15px #fff2,0 0 0 30px #ffffff15 }\n.art:after { content:"✳"; font:80px Arial; color:white; position:relative }\n@media(min-width:440px) { .hero { padding:35px 24px; grid-template-columns:1.1fr .9fr; align-items:center; gap:14px } .hero h1 { font-size:43px } .art { height:216px } }',
 js:"console.info('Prévia local atualizada.');\nconst contato = document.querySelector('#contato');\n// O id no HTML é contact.\ncontato.addEventListener('click', () => {});"};
const shots=process.env.OS_EDITOR_SHOTS;
const shot=async(p,name)=>{if(shots)await p.screenshot({path:path.join(shots,name+'.png')})};
async function fixture(fn){
 const server=http.createServer((req,res)=>{
  const u=new URL(req.url,'http://localhost'),p=u.pathname;
  if(p==='/auth-client.js'){res.setHeader('Content-Type','text/javascript');return res.end("window.NolvyaAuth={session:async()=>({user:{id:'os-editor',email:'teste@example.invalid'}}),db:async()=>[]}")}
  if(p==='/presets.json'){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify([{id:'os-demo',name:'Modelo de teste',title:'Teste',type:'Site',label:'Teste',theme:'cool',tech:'HTML, CSS e JavaScript',desc:'Fixture local'}]))}
  if(p==='/preset-data/os-demo.json'){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({...project,previewMode:'source'}))}
  const f=path.join(root,p==='/'?'studio.html':p);
  if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404);return res.end()}
  res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.ttf':'font/ttf'})[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(res)
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});await fn(browser,'http://127.0.0.1:'+server.address().port+'/studio.html')}finally{await browser?.close();await new Promise(r=>server.close(r))}
}
async function open(browser,url,width,height,p0=project){
 const p=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});p.setDefaultTimeout(6500);
 await p.route('**/*',r=>r.request().url().startsWith(new URL(url).origin+'/')?r.continue():r.abort());
 await p.addInitScript(x=>{if(window===top&&!localStorage.getItem('os-editor-seeded')){localStorage.setItem('os-editor-seeded','1');localStorage.setItem('nolvya.projects.os-editor',JSON.stringify([x]))}},p0);
 await p.goto(url);await p.locator('[data-open="'+p0.id+'"]').click();await p.locator('.editor-tab[data-editor-tab=code]').click();
 await p.locator('#codePane').waitFor();return p
}
const bounds=async p=>p.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth,editorTop:document.querySelector('.editor-layout').getBoundingClientRect().top,bottom:document.querySelector('.editor-layout').getBoundingClientRect().bottom,dockTop:document.querySelector('.os-editor-bottom').getBoundingClientRect().top,font:[...document.fonts].some(f=>f.family.includes('Bricolage')&&f.status==='loaded')}));
const verifyLayout=async p=>{await p.evaluate(()=>document.fonts.ready);const b=await bounds(p);assert(!b.overflow&&b.editorTop<=120&&b.bottom<=b.dockTop+1&&b.font,JSON.stringify(b))};
test('OS editor desktop: quatro painéis reais, execução explícita isolada, largura e modo janela',async()=>fixture(async(browser,url)=>{
 const p=await open(browser,url,1366,768);await verifyLayout(p);
 for(const s of ['#nvProjectFiles','#codePane','#deskPeek','#previewConsole'])assert(await p.locator(s).isVisible(),s);
 assert.equal(await p.locator('#deskReadFrame').getAttribute('sandbox'),'');assert(await p.locator('#deskReadFrame').isVisible());assert(!(await p.locator('#liveFrame').isVisible()));
 assert.equal(await p.locator('#osCodeTabs button').count(),3);
 const old=Number(await p.locator('#deskFileGrip').getAttribute('aria-valuenow'));await p.locator('#deskFileGrip').focus();await p.keyboard.press('ArrowRight');assert(Number(await p.locator('#deskFileGrip').getAttribute('aria-valuenow'))>old);
 await p.locator('#osExecute').click();await p.locator('#previewConsoleLog li[data-level=error]').waitFor();assert(await p.locator('#codePane').isVisible());assert(await p.locator('#liveFrame').isVisible());assert.equal((await p.locator('#liveFrame').getAttribute('sandbox')).includes('allow-same-origin'),false);
 const log=await p.locator('#previewConsoleLog li[data-level=error]').innerText();assert.match(log,/app\.js:4/);assert.match(log,/addEventListener/);
 await p.locator('#previewDevice').selectOption('mobile');assert.equal(await p.locator('#liveFrame').getAttribute('data-device'),'mobile');assert.equal(await p.locator('#liveFrame').contentFrame().locator('html').evaluate(()=>innerWidth),390);await p.locator('#previewDevice').selectOption('desktop');assert.equal(await p.locator('#liveFrame').contentFrame().locator('html').evaluate(()=>innerWidth),1366);await p.locator('#previewDevice').selectOption('fit');
 await shot(p,'editor-real-1366x768');
 assert.equal(await p.locator('body').evaluate(b=>b.classList.contains('os-editor-window')),false);await p.locator('#osWindowToggle').click();assert(await p.locator('body').evaluate(b=>b.classList.contains('os-editor-window')));assert((await p.locator('#editorView').boundingBox()).width<1366);await shot(p,'editor-janela-real-1366x768');await p.locator('#osWindowToggle').click();assert.equal(await p.locator('body').evaluate(b=>b.classList.contains('os-editor-window')),false);
 await p.locator('#osClearConsole').click();assert.equal(await p.locator('#previewConsoleLog li').count(),0);await p.locator('#backProjects').click();assert.equal(await p.locator('#liveFrame').getAttribute('srcdoc'),null);await p.close()
}));
test('OS editor mobile: um painel por vez, navegação, preview PC/celular e console acessível',async()=>fixture(async(browser,url)=>{
 const p=await open(browser,url,390,844);await verifyLayout(p);
 const only=async selector=>{for(const s of ['#nvProjectFiles','#codePane','#deskPeek','#previewConsole'])assert.equal(await p.locator(s).isVisible(),s===selector,s)};
 await only('#codePane');await shot(p,'editor-real-390x844');await p.locator('#deskMobileFiles').click();await only('#nvProjectFiles');await shot(p,'editor-arquivos-real-390x844');
 await p.locator('.editor-tab[data-editor-tab=code]').click();await p.locator('#osExecute').click();await only('#deskPeek');await p.locator('#previewDevice').selectOption('mobile');assert.equal(await p.locator('#liveFrame').getAttribute('data-device'),'mobile');await shot(p,'editor-previa-real-390x844');
 await p.locator('#deskConsoleTab').click();await only('#previewConsole');await p.locator('#previewConsoleLog li[data-level=error]').waitFor();await shot(p,'editor-console-real-390x844');
 await p.locator('.editor-tab[data-editor-tab=code]').click();await only('#codePane');await p.locator('.desk-more>summary').click();await p.locator('#osWindowMenu').click();assert(await p.locator('body').evaluate(b=>b.classList.contains('os-editor-window')));await p.locator('.desk-more>summary').click();await p.locator('#osWindowMenu').click();assert.equal(await p.locator('body').evaluate(b=>b.classList.contains('os-editor-window')),false);await p.close()
}));
for(const rerun of [false,true])test('OS editor mobile: Executar a partir do Console '+(rerun?'novamente':'pela primeira vez'),async()=>fixture(async(browser,url)=>{
 const p=await open(browser,url,390,844);
 const preview=p.locator('.editor-tab[data-editor-tab=preview]'),consoleTab=p.locator('#deskConsoleTab'),execute=p.locator('#osExecute');
 const errors=p.locator('#previewConsoleLog li[data-level=error]');
 if(rerun){await execute.click();await errors.waitFor({state:'attached'});assert(await p.locator('#liveFrame').isVisible())}
 await consoleTab.click();assert(await p.locator('#previewConsole').isVisible());assert.equal(await consoleTab.getAttribute('aria-pressed'),'true');
 await p.locator('#osClearConsole').click();assert.equal(await errors.count(),0);
 // Count real writes into the isolated iframe; one Execute must not navigate twice.
 await p.evaluate(()=>{const prop=Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype,'srcdoc');window.osTestRuns=0;Object.defineProperty(HTMLIFrameElement.prototype,'srcdoc',{...prop,set(value){if(this.id==='liveFrame')window.osTestRuns++;return prop.set.call(this,value)}})});
 const prefs=await p.evaluate(()=>localStorage.getItem('nolvya.studio.layout.v1'));
 await execute.click();await errors.waitFor({state:'attached'});
 assert.equal(await p.locator('.editor-layout').getAttribute('data-mobile-panel'),'peek','Executar deve selecionar a Prévia mesmo com o Console aberto');
 for(const s of ['#nvProjectFiles','#codePane','#deskPeek','#previewConsole'])assert.equal(await p.locator(s).isVisible(),s==='#deskPeek',s);
 assert.equal(await preview.getAttribute('aria-pressed'),'true');assert.equal(await consoleTab.getAttribute('aria-pressed'),'false');
 const frame=p.locator('#liveFrame');assert(await frame.isVisible());assert(!(await frame.getAttribute('sandbox')).includes('allow-same-origin'));
 assert.match(await frame.contentFrame().locator('h1').textContent(),/Ideias que viram/);
 assert.equal(await p.evaluate(()=>window.osTestRuns),1);
 assert.equal(await p.evaluate(()=>localStorage.getItem('nolvya.studio.layout.v1')),prefs,'A navegação mobile não altera preferências do desktop');
 await shot(p,rerun?'executar-console-repeticao-390x844':'executar-console-primeira-390x844');
 await consoleTab.click();assert(await p.locator('#previewConsole').isVisible());assert(!(await frame.isVisible()));
 assert.match(await errors.innerText(),/app\.js:4/);assert.match(await errors.innerText(),/addEventListener/);
 await shot(p,rerun?'console-apos-repeticao-390x844':'console-apos-primeira-390x844');await p.close()
}));
test('OS editor: estados de gravação refletem bloqueio real, sucesso e falha local',async()=>fixture(async(browser,url)=>{
 const p=await open(browser,url,1366,768);await p.waitForFunction(()=>document.querySelector('#osEditorSaveStatus').textContent.includes('Salvo'));
 await p.evaluate(()=>{window.holdWrite=false;navigator.locks.request('nolvya.projects.os-editor.safe-v2',()=>new Promise(r=>{window.releaseWrite=r;window.holdWrite=true}))});await p.waitForFunction(()=>window.holdWrite);
 await p.locator('#saveProject').click();await p.locator('#osEditorSaveStatus').getByText('Salvando…',{exact:true}).waitFor();await shot(p,'editor-salvando-real');await p.evaluate(()=>releaseWrite());await p.waitForFunction(()=>document.querySelector('#osEditorSaveStatus').textContent.includes('Salvo'));await shot(p,'editor-salvo-real');
 await p.evaluate(()=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='nolvya.projects.os-editor.safe-v2')throw new DOMException('Quota fictícia','QuotaExceededError');return original.call(this,k,v)}});
 await p.locator('#saveProject').click();await p.locator('#confirmOverlay.open').waitFor();assert.equal(await p.locator('#osEditorSaveStatus').textContent(),'Não salvo');assert.match(await p.locator('#confirmText').textContent(),/dados continuam na memória/i);assert(!(await p.locator('#toast.show').count()));await shot(p,'editor-erro-salvar-real');await p.locator('#confirmCancel').click();await p.close()
}));

test('OS editor: carregamento de modelo real mantido até a resposta da prévia',async()=>fixture(async(browser,url)=>{
 const p=await open(browser,url,1366,768,{...project,presetId:'os-demo',preset:'Modelo de teste'});
 let release;const gate=new Promise(r=>release=r);
 await p.route('**/preset-data/os-demo.json',async r=>{await gate;await r.continue()});
 await p.locator('#osExecute').click();await p.locator('#previewOriginal').click();
 await p.waitForFunction(()=>document.querySelector('#previewStatus').dataset.kind==='loading'&&document.querySelector('#previewStatus').textContent.includes('Carregando modelo'));
 assert(await p.locator('#osPreviewLoading').isVisible());await shot(p,'editor-carregando-previa-real');release();
 await p.waitForFunction(()=>document.querySelector('#previewStatus').dataset.kind==='ok');
 await p.locator('#liveFrame').contentFrame().locator('h1').waitFor();assert(!(await p.locator('#osPreviewLoading').isVisible()));await p.close()
}));

for(const [w,h] of [[1919,902],[1366,768],[390,844]])test('OS dock preserva tamanho e Visual não cria scroll externo '+w,async()=>fixture(async(browser,url)=>{
 const p=await open(browser,url,w,h);await verifyLayout(p);
 await p.locator('.editor-tab[data-editor-tab=visual]').click();await p.locator('#nvNativeCanvas iframe').waitFor();
 await p.locator('#nvNativeCanvas iframe').contentFrame().locator('h1').waitFor();await p.evaluate(()=>document.fonts.ready);
 await shot(p,'visual-dock-'+w+'x'+h);
 const m=await p.evaluate(()=>{
  const box=s=>document.querySelector(s).getBoundingClientRect().toJSON(),dock=document.querySelector('#osEditorDock'),pane=document.querySelector('#visualPane');
  return {height:innerHeight,dock:box('#osEditorDock'),footer:box('.os-editor-bottom'),layout:box('.editor-layout'),canvas:box('#nvNativeCanvas iframe'),visualScroll:pane.scrollHeight-pane.clientHeight,rootScroll:document.documentElement.scrollHeight-innerHeight,overflow:document.documentElement.scrollWidth-innerWidth,labels:[...dock.querySelectorAll('button span')].map(e=>({text:e.textContent,bounds:e.getBoundingClientRect().toJSON(),display:getComputedStyle(e).display})),buttonHeights:[...dock.querySelectorAll('button')].map(b=>b.getBoundingClientRect().height)}
 });
 console.log('Visual dock',w,JSON.stringify(m));
 assert(m.rootScroll<=1&&m.overflow<=1,'sem rolagem da janela no editor');
 assert(m.layout.bottom<=m.footer.top+1&&m.canvas.bottom<=m.footer.top+1,'dock nunca cobre o canvas');
 assert(m.dock.height>=(w>900?76:60),'dock não comprimido');
 assert(m.buttonHeights.every(h=>h>=(w>900?61:55)),'alvos do dock mantêm tamanho legível');
 assert.equal(m.labels.length,5);assert(m.labels.every(s=>s.display!=='none'&&s.bounds.height>0&&s.bounds.bottom<=m.dock.bottom),'todos os cinco rótulos visíveis');
 assert(m.visualScroll<=1,'área Visual ajustada ao espaço disponível, sem rolagem duplicada');
 await p.locator('.editor-tab[data-editor-tab=code]').click();await verifyLayout(p);await shot(p,'codigo-dock-'+w+'x'+h);
 await p.locator('#osEditorDock button').first().click();await p.locator('#homeView:not(.hidden)').waitFor();assert(await p.locator('#sidebar').isVisible());await p.close()
}));
