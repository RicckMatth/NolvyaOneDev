const {test}=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const root=path.join(__dirname,'..','public');
async function fixture(fn){
 let release;
 let gate=Promise.resolve();
 const server=http.createServer(async(req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  if(pathname==='/auth-client.js'){res.setHeader('Content-Type','text/javascript');return res.end("window.NolvyaAuth={session:async()=>{await fetch('/__session');return {user:{id:'os-test',email:'teste@example.invalid'}}},db:async()=>[]}")}
  if(pathname==='/__session'){await gate;return res.end('ok')}
  if(pathname==='/presets.json'){res.setHeader('Content-Type','application/json');return res.end('[]')}
  const file=path.join(root,pathname);
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end()}
  res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.svg':'image/svg+xml'})[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res)
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 let b;try{b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
 await fn(b,'http://127.0.0.1:'+server.address().port+'/studio.html',()=>{gate=new Promise(r=>release=r)},()=>release?.())
 }finally{release?.();await b?.close();await new Promise(r=>server.close(r))}
}
function projects(count){const names=['Portfólio fictício','Painel financeiro fictício','Cafeteria fictícia'];return Array.from({length:count},(_,i)=>({id:'os-'+i,name:names[i]||'Projeto fictício '+(i+1),title:'Teste',type:i%2?'app':'site',tech:'HTML, CSS e JavaScript',preset:'Projeto em branco',updated:Date.now()-i*3600000,code:'<!doctype html><h1>Teste local</h1>',css:'',js:''}))}
async function page(browser,url,w,h,count,theme){
 const p=await browser.newPage({viewport:{width:w,height:h},reducedMotion:'reduce'});
 await p.route('**/*',r=>r.request().url().startsWith(new URL(url).origin+'/')?r.continue():r.abort());
 await p.addInitScript(({data,theme})=>{if(window!==window.top)return;localStorage.setItem('nolvya.projects.os-test',JSON.stringify(data));if(theme&&!sessionStorage.getItem('os-test-seeded-theme')){localStorage.setItem('nolvya.workspace.appearance',theme);sessionStorage.setItem('os-test-seeded-theme','1')}},{data:projects(count),theme});
 return p;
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
   assert.equal(await p.locator('#projectGrid article').count(),n);assert.equal(await p.locator('#firstEmpty').isVisible(),n===0);
   assert.equal(await p.locator('body').getAttribute('data-workspace-theme'),'aurora');
   assert.equal(await p.locator('#osStorage').isVisible(),true);
   await screenshot(p,'os-'+n+'-projetos-'+w);
   await p.locator('#osStorage summary').click();assert(await p.locator('#userDataNote').isVisible());await p.locator('#osStorage summary').click();
   if(n){await p.locator('#projectSearch').fill('nenhum nome encontrado');assert(await p.locator('#osNoResults').isVisible());await p.locator('#projectSearch').fill('');assert.equal(await p.locator('#projectGrid article').count(),n)}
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
  await p.keyboard.press('Control+k');await p.locator('#osCommandQuery').fill('fictício');await p.keyboard.press('ArrowDown');assert.equal(await p.locator('#osCommandResults button[data-selected=true]').textContent(),'Painel financeiro fictícioProjeto');
  await p.keyboard.press('ArrowUp');await p.keyboard.press('Enter');await p.locator('#editorView.active').waitFor();
  await p.keyboard.press('Control+k');await p.locator('#osCommandQuery').fill('styles.css');await p.getByRole('button',{name:'styles.css Arquivo'}).click();assert.equal(await p.locator('#currentFileLabel').textContent(),'styles.css');
  await p.keyboard.press('Control+k');await p.locator('#osCommandQuery').fill('início');await p.keyboard.press('Enter');await p.locator('#homeView').waitFor();
  await p.locator('#osCommandOpen').click();await p.locator('#osCommandQuery').fill('biblioteca de presets');await p.keyboard.press('Enter');await p.locator('#presetsView').waitFor();
  await p.locator('#menuToggle').click();await p.getByRole('button',{name:'Projetos',exact:true}).click();await p.locator('#homeView').waitFor();await viewport(p);
  await p.locator('#workspaceTheme').selectOption('dark');await p.reload();await ready(p);assert.equal(await p.locator('body').getAttribute('data-workspace-theme'),'dark');
  await p.close();
 })
});
