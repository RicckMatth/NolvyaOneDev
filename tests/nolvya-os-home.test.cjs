const {test}=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const root=path.join(__dirname,'..','public'),samples=require('./fixtures/os-projects.cjs');
async function fixture(fn){
 let release;
 let gate=Promise.resolve();
 const server=http.createServer(async(req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  if(pathname==='/auth-client.js'){res.setHeader('Content-Type','text/javascript');return res.end("window.NolvyaAuth={session:async()=>{await fetch('/__session');return {user:{id:'os-test',email:'teste@example.invalid'}}},db:async()=>[]}")}
  if(pathname==='/__session'){await gate;return res.end('ok')}
  if(pathname==='/presets.json'){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(JSON.parse(fs.readFileSync(path.join(root,'presets.json'),'utf8')).slice(0,3)))}
  const file=path.join(root,pathname);
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end()}
  res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.svg':'image/svg+xml'})[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res)
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 let b;try{b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
 await fn(b,'http://127.0.0.1:'+server.address().port+'/studio.html',()=>{gate=new Promise(r=>release=r)},()=>release?.())
 }finally{release?.();await b?.close();await new Promise(r=>server.close(r))}
}
function projects(count){const names=['Meu portfólio','Cafeteria','Painel financeiro'],html=Object.values(samples);return Array.from({length:count},(_,i)=>({id:'os-'+i,name:names[i]||'Projeto fictício '+(i+1),title:'Teste',type:i%2?'app':'site',tech:'HTML, CSS e JavaScript',preset:'Projeto em branco',updated:new Date(2026,11,30,15,15).getTime()-i*86400000,code:html[i%html.length],css:'',js:''}))}
async function page(browser,url,w,h,count,theme){
 const p=await browser.newPage({viewport:{width:w,height:h},reducedMotion:'reduce'});
 await p.route('**/*',r=>r.request().url().startsWith(new URL(url).origin+'/')?r.continue():r.abort());
 await p.addInitScript(({data,theme})=>{if(window!==window.top)return;localStorage.setItem('nolvya.projects.os-test',typeof data==='string'?data:JSON.stringify(data));if(theme&&!sessionStorage.getItem('os-test-seeded-theme')){localStorage.setItem('nolvya.workspace.appearance',theme);sessionStorage.setItem('os-test-seeded-theme','1')}},{data:typeof count==='number'?projects(count):count,theme});
 await p.clock.setFixedTime(new Date(2026,11,30,15,20));return p;
}
const screenshot=async(p,filename)=>{if(process.env.OS_SHOTS)await p.screenshot({path:path.join(process.env.OS_SHOTS,filename+'.png')})};
const viewport=async p=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Sem rolagem horizontal');
const ready=async p=>{await p.waitForFunction(()=>!document.body.inert&&!document.body.classList.contains('os-booting'));assert.equal(await p.locator('#osLoading').isVisible(),false)};
test('OS Home: estados reais de carregamento, zero, três e vinte projetos em 1366 e 390',async()=>{
 await fixture(async(b,url,hold,go)=>{
 for(const [w,h] of [[1366,768],[390,844]]){
  hold();const loading=await page(b,url,w,h,0);await loading.goto(url,{waitUntil:'domcontentloaded'});await loading.locator('#osLoading').waitFor();assert(await loading.evaluate(()=>document.body.inert));assert.equal(await loading.locator('#homeView').isVisible(),false);await screenshot(loading,'os-loading-'+w);go();await ready(loading);await loading.close();
  for(const n of [0,3,20]){
   const p=await page(b,url,w,h,n);await p.goto(url);await ready(p);await viewport(p);
   assert.equal(await p.locator('#projectGrid article').count(),n);assert.equal(await p.locator('#firstEmpty').isVisible(),n===0);assert.equal(await p.locator('#visibleCount').isVisible(),n>0);assert.equal(await p.locator('#osFilters').isVisible(),n>0);if(!n){await p.locator('#osDockEditor').click();assert(await p.locator('#createOverlay.open').isVisible());await p.locator('#closeCreate').click()}
   assert.equal(await p.locator('body').getAttribute('data-workspace-theme'),'aurora');
   assert.equal(await p.locator('#osStorageShortcut').isVisible(),true);assert.equal(await p.locator('#sidebar .nav-item').count(),4);assert.equal(await p.locator('.sidebar').count(),0);assert(await p.evaluate(async()=>{await document.fonts.ready;return [...document.fonts].some(f=>f.family.includes('Bricolage')&&f.status==='loaded')}));
   if(n){await p.locator('#projectGrid iframe').first().waitFor();await p.waitForFunction(()=>[...document.querySelectorAll('.os-thumb iframe')].every(x=>x.srcdoc.includes('Content-Security-Policy')));assert.equal(await p.locator('#projectGrid article iframe[sandbox=""]').count()>0,true)}else{assert.equal(await p.locator('#osEmptyPresets article').count(),3)};await screenshot(p,'os-'+n+'-projetos-'+w);
   if(n){for(const card of await p.locator('#projectGrid article').all()){await card.scrollIntoViewIfNeeded();await card.locator('iframe').waitFor();await card.locator('iframe').contentFrame().locator('h1').waitFor()}assert.equal(await p.locator('#projectGrid article iframe').count(),n);if(n===20){const last=p.locator('#projectGrid article').last();assert.match(await last.getAttribute('aria-label'),/Projeto fictício 20/);await p.evaluate(()=>{const area=document.querySelector('.page');area.scrollTop=area.scrollHeight});assert(await p.evaluate(()=>{const area=document.querySelector('.page').getBoundingClientRect(),dock=document.querySelector('#sidebar').getBoundingClientRect(),last=[...document.querySelectorAll('#projectGrid article')].at(-1).getBoundingClientRect();return last.top>=area.top-1&&last.bottom<=area.bottom+1&&last.bottom<=dock.top-1}));await screenshot(p,'os-fim-20-projetos-'+w)}await p.evaluate(()=>document.querySelector('.page').scrollTop=0)}
   await p.locator('#osStorageShortcut').click();assert(await p.locator('#userDataNote').isVisible());await p.locator('#sidebar [data-view=home]').click();
   if(n){await p.locator('#osFilters summary').click();await p.locator('#projectSearch').fill('nenhum nome encontrado');assert(await p.locator('#osNoResults').isVisible());assert(await p.locator('#osFilters').isVisible());assert.equal(await p.locator('#visibleCount').textContent(),'0 projetos');assert(await p.locator('#visibleCount').isVisible());await p.locator('#projectSearch').fill('');assert.equal(await p.locator('#projectGrid article').count(),n);await p.locator('#osFilters summary').click();await p.locator('#osNewCard').scrollIntoViewIfNeeded();assert(await p.evaluate(()=>{const page=document.querySelector('.page'),dock=document.querySelector('#sidebar'),card=document.querySelector('#osNewCard');return page.getBoundingClientRect().bottom<=dock.getBoundingClientRect().top+2&&card.getBoundingClientRect().bottom<=dock.getBoundingClientRect().top+2}))}
   await p.close();
  }
 }
 })
});
test('OS Ctrl+K, foco, busca por arquivo somente no editor, tema já escolhido e navegação',async()=>{
 await fixture(async(b,url)=>{
  const p=await page(b,url,390,844,3,'light');await p.goto(url);await ready(p);
  assert.equal(await p.locator('body').getAttribute('data-workspace-theme'),'light');
  await p.locator('#osCommandOpen').focus();await p.keyboard.press('Control+k');await p.locator('#osCommand[open]').waitFor();
  assert.equal(await p.evaluate(()=>document.activeElement.id),'osCommandQuery');
  await p.locator('#osCommandQuery').fill('index.html');assert.match(await p.locator('#osCommandResults').textContent(),/Nenhum resultado/);
  await p.keyboard.press('Escape');assert.equal(await p.locator('#osCommand').isVisible(),false);await p.waitForFunction(()=>document.activeElement.id==='osCommandOpen');
  await p.keyboard.press('Control+k');await p.locator('#osCommandQuery').fill('Projeto');const second=await p.locator('#osCommandResults button').nth(1).textContent();await p.keyboard.press('ArrowDown');assert.equal(await p.locator('#osCommandResults button[data-selected=true]').textContent(),second);
  await p.keyboard.press('ArrowUp');assert.equal(await p.locator('#osCommandResults button[data-selected=true] small').textContent(),'Projeto');await p.keyboard.press('Enter');await p.locator('#editorView.active').waitFor();
  await p.keyboard.press('Control+k');await p.locator('#osCommandQuery').fill('styles.css');await p.getByRole('button',{name:'styles.css Arquivo'}).click();assert.equal(await p.locator('#currentFileLabel').textContent(),'styles.css');
  await p.keyboard.press('Control+k');await p.locator('#osCommandQuery').fill('início');await p.keyboard.press('Enter');await p.locator('#homeView').waitFor();
  await p.locator('#osCommandOpen').click();await p.locator('#osCommandQuery').fill('biblioteca de presets');await p.keyboard.press('Enter');await p.locator('#presetsView').waitFor();
  await p.locator('#sidebar [data-view=home]').click();await p.locator('#homeView').waitFor();await viewport(p);
  await p.locator('#sidebar [data-view=settings]').click();await p.locator('#workspaceTheme').selectOption('dark');await p.reload();await ready(p);assert.equal(await p.locator('body').getAttribute('data-workspace-theme'),'dark');
  await p.close();
 })
});

test('Editor do dock sem projetos abre criação; miniaturas hostis não executam nem saem do sandbox',async()=>{
 await fixture(async(b,url)=>{
  const p=await page(b,url,1366,768,0);await p.goto(url);await ready(p);await p.locator('#osDockEditor').click();assert(await p.locator('#createOverlay.open').isVisible());await p.locator('#closeCreate').click();await p.close();
  const q=await page(b,url,1366,768,[{id:'hostil',name:'Hostil fictício',type:'site',tech:'HTML',preset:'Teste',updated:new Date(2026,11,30,15,15).getTime(),code:'<h1 id="static">Conteúdo real</h1><script>parent.postMessage("oops","*");fetch("https://hostil.invalid/script")</script><img src="https://hostil.invalid/image" onerror="fetch(\'https://hostil.invalid/error\')"><iframe src="https://hostil.invalid/frame"></iframe><form action="https://hostil.invalid/form"><input type="submit"></form><a href="https://hostil.invalid/link">link</a><style>@import url("https://hostil.invalid/style");h1{color:rgb(1,2,3);background:url(https://hostil.invalid/css)}</style>',css:'',js:'fetch("https://hostil.invalid/js")'}]);
  const attempts=[];await q.route('**/hostil.invalid/**',r=>{attempts.push(r.request().url());return r.abort()});
  await q.goto(url);await ready(q);const frame=q.locator('#projectGrid iframe');await frame.waitFor();
  assert.equal(await frame.getAttribute('sandbox'),'');const src=await frame.getAttribute('srcdoc');assert(!src.includes('hostil.invalid'));assert(!/<script|<iframe|<form|onerror=|<a href/i.test(src));assert(src.includes("default-src 'none'"));const inside=frame.contentFrame();await inside.locator('#static').waitFor();assert.equal(await inside.locator('#static').textContent(),'Conteúdo real');assert.equal(await inside.locator('#static').evaluate(el=>getComputedStyle(el).color),'rgb(1, 2, 3)');assert(await inside.locator('body').evaluate(()=>{try{void parent.document;return false}catch{return true}}));assert.deepEqual(attempts,[]);await q.close();
 })
});

test('recuperação de JSON inválido pelo indicador baixa bytes exatos e projeto vazio tem fallback',async()=>{
 await fixture(async(b,url)=>{
  const raw='{ "projeto antigo": [quebrado ]';
  const p=await page(b,url,1366,768,raw);
  await p.goto(url);await ready(p);await p.locator('#osRecoveryFlag').waitFor();if(await p.locator('#confirmOverlay.open').isVisible()){assert(await p.locator('#confirmCancel').isVisible());await p.locator('#confirmCancel').click()}await p.locator('#osStorageShortcut').click();
  const dl=p.waitForEvent('download');await p.getByRole('button',{name:'Baixar recuperação 1'}).click();const download=await dl;assert.equal(fs.readFileSync(await download.path(),'utf8'),raw);await p.close();
  const q=await page(b,url,1366,768,[{id:'empty',name:'Sem código',type:'site',tech:'HTML',preset:'Teste',updated:1,code:'',css:'',js:''}]);
  await q.goto(url);await ready(q);await q.getByText('Sem miniatura disponível').waitFor();assert.equal(await q.locator('#projectGrid iframe').count(),0);await q.close()
 })
});

for(const [w,h] of [[1919,902],[1366,768],[390,844]])test('OS Home scroll no limite da tela e fim livre acima do dock '+w,async()=>fixture(async(b,url)=>{
 const p=await page(b,url,w,h,20);await p.goto(url);await ready(p);
 await p.evaluate(()=>document.fonts.ready);
 const last=p.locator('#projectGrid article').last();await last.scrollIntoViewIfNeeded();await last.locator('iframe').contentFrame().locator('h1').waitFor();
 await p.evaluate(()=>{const area=document.querySelector('.page');area.scrollTop=area.scrollHeight});
 await screenshot(p,'home-fim-'+w+'x'+h);
 const metrics=await p.evaluate(()=>{
  const box=e=>e.getBoundingClientRect().toJSON(),scroller=document.querySelector('.page'),dock=document.querySelector('#sidebar'),last=[...document.querySelectorAll('#projectGrid article')].at(-1),style=getComputedStyle(scroller);
  return {width:innerWidth,height:innerHeight,page:box(scroller),dock:box(dock),last:box(last),scrollTop:scroller.scrollTop,scrollEnd:scroller.scrollHeight-scroller.clientHeight,scrollbar:style.scrollbarWidth,rootScroll:document.documentElement.scrollHeight-innerHeight,overflow:document.documentElement.scrollWidth-innerWidth}
 });
 console.log('Home scroll',w,JSON.stringify(metrics));
 assert(metrics.scrollEnd>0&&Math.abs(metrics.scrollTop-metrics.scrollEnd)<=1,'último cartão alcançável');
 assert(metrics.last.top>=metrics.page.top&&metrics.last.bottom<=metrics.dock.top-1,'último cartão inteiro acima do dock');
 assert(metrics.rootScroll<=1&&metrics.overflow<=1,'sem scroll externo/horizontal');
 assert(metrics.page.left<=1&&metrics.page.right>=w-1,'barra de rolagem deve ficar na borda da viewport, não na coluna de cartões');
 assert.equal(metrics.scrollbar,'thin','trilho fino coerente com a interface');
 await p.close()
}));

for(const [w,h,motion] of [[1366,768,'no-preference'],[390,844,'no-preference'],[390,844,'reduce']])test('OS loading marca legível e tempo real '+w+' '+motion,async()=>fixture(async(b,url,hold,go)=>{
 hold();const p=await page(b,url,w,h,3);await p.emulateMedia({reducedMotion:motion});
 let releaseCatalog;
 const catalogGate=new Promise(r=>releaseCatalog=r);
 await p.route('**/presets.json',async route=>{await catalogGate;await route.continue()});
 try{
  await p.goto(url,{waitUntil:'domcontentloaded'});await p.locator('#osLoading').waitFor();await p.evaluate(()=>document.fonts.ready);
  assert(await p.evaluate(()=>document.body.inert));assert(!(await p.locator('#homeView').isVisible()));
  await screenshot(p,'loading-'+w+'x'+h+'-'+motion);
  const metric=await p.evaluate(()=>{
   const overlay=document.querySelector('#osLoading'),svg=overlay.querySelector('svg'),path=svg.querySelector('path'),symbol=overlay.querySelector('.os-load-symbol'),c=getComputedStyle(svg),line=getComputedStyle(path),ring=getComputedStyle(symbol,'::before'),bar=getComputedStyle(overlay.querySelector('i')),r=svg.getBoundingClientRect(),o=overlay.getBoundingClientRect();
   return {svg:{w:r.width,h:r.height,padding:c.padding,border:c.borderBottomWidth,position:c.position,stroke:line.stroke,fill:line.fill,strokeWidth:line.strokeWidth},overlay:{w:o.width,h:o.height},brand:overlay.querySelector('strong').textContent,ringAnimation:ring.animationName,ringDuration:ring.animationDuration,barAnimation:bar.animationName,font:getComputedStyle(overlay).fontFamily,overflow:document.documentElement.scrollWidth-innerWidth}
  });
  console.log('Loading',w,motion,JSON.stringify(metric));
  assert.notEqual(metric.svg.stroke,'none','asterisco SVG precisa de traço visível');
  assert.equal(metric.svg.fill,'none','asterisco é um símbolo de linhas, não um preenchimento');
  assert(metric.svg.w>=40&&metric.svg.w<=80&&metric.svg.h===metric.svg.w,'símbolo quadrado, sem o tamanho de cabeçalho');
  assert.equal(metric.svg.padding,'0px');assert.equal(metric.svg.border,'0px');assert.notEqual(metric.svg.position,'sticky');
  assert.equal(metric.brand,'Nolvya OS');assert.equal(metric.overlay.w,w);assert.equal(metric.overlay.h,h);assert(metric.overflow<=1);assert.match(metric.font,/Bricolage/);
  if(motion==='reduce'){assert.equal(metric.ringAnimation,'none');assert.equal(metric.barAnimation,'none')}else{assert.notEqual(metric.ringAnimation,'none');assert.notEqual(metric.barAnimation,'none');assert(parseFloat(metric.ringDuration)<=1.5)}
  if(process.env.OS_LOADING_FRAMES&&w===1366&&motion==='no-preference'){for(let i=0;i<12;i++){await screenshot(p,'loading-frame-'+String(i).padStart(2,'0'));await p.waitForTimeout(90)}}
  const catalogRequest=p.waitForRequest('**/presets.json');go();await catalogRequest;
  await p.waitForFunction(()=>document.body.inert);
  assert(await p.locator('#osLoading').isVisible(),'loader permanece durante catálogo pendente');
  releaseCatalog();await ready(p);assert.equal(await p.locator('#projectGrid article').count(),3);
 }finally{go();releaseCatalog();await p.close()}
}));
