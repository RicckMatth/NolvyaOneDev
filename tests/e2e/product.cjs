// Execute com npm run test:e2e depois de instalar o Chromium do Playwright.
'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'../../public');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp'};
async function serve(){
 const server=http.createServer((req,res)=>{
  const u=new URL(req.url,'http://localhost'),file=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
  if(!file.startsWith(root+path.sep)){res.writeHead(403);return res.end()}
  fs.readFile(file,(err,data)=>{if(err){res.writeHead(404);return res.end()}res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});res.end(data)})
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));return {server,url:'http://127.0.0.1:'+server.address().port}
}
async function mock(context,{cloud=false}={}){
 const state={projects:[],publications:new Map(),signupCalls:0,cloud};
 const user={id:'11111111-1111-4111-8111-111111111111',email:'teste@example.org',user_metadata:{full_name:'Teste',nolvya_terms_version:'2026-12-23'},app_metadata:{provider:'email'}};
 const session={access_token:'test-access',refresh_token:'test-refresh',expires_in:3600,user};
 const reply=(route,data,status=200)=>route.fulfill({status,contentType:'application/json',headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PUT,DELETE,OPTIONS'},body:JSON.stringify(data)});
 await context.route('https://nolvya-test.supabase.co/**',async route=>{
  const req=route.request(),u=new URL(req.url()),p=u.pathname,body=()=>JSON.parse(req.postData()||'{}');
  if(req.method()==='OPTIONS')return reply(route,{});
  if(p==='/auth/v1/user')return reply(route,user);
  if(p==='/auth/v1/token'){return body().password==='senha123'?reply(route,session):reply(route,{msg:'Invalid login credentials'},400)}
  if(p==='/rest/v1/nolvya_entitlements')return reply(route,cloud?[{cloud_storage_enabled:true}]:[]);
  if(p==='/rest/v1/nolvya_projects'){
   if(req.method()==='POST'){for(const p of JSON.parse(req.postData())){const i=state.projects.findIndex(x=>x.project_id===p.project_id);if(i<0)state.projects.push(p);else state.projects[i]=p}return reply(route,null)}
   return reply(route,state.projects)
  }
  if(p.endsWith('/rpc/nolvya_publication_status'))return reply(route,null);
  if(p.endsWith('/rpc/nolvya_publish')){const b=body(),slug='a'.repeat(32);state.publications.set(slug,b.p_html);return reply(route,slug)}
  if(p.endsWith('/rpc/nolvya_unpublish')){state.publications.clear();return reply(route,true)}
  return reply(route,{},404)
 });
 await context.route('**/api/config',r=>reply(r,{configured:true,supabaseUrl:'https://nolvya-test.supabase.co',supabaseAnonKey:'test-public'}));
 await context.route('**/api/signup',async r=>{state.signupCalls++;return reply(r,{confirmationRequired:true})});
 await context.route('**/api/generate',r=>reply(r,{title:'Café Teste',html:'<!doctype html><html><head><title>Café Teste</title></head><body><h1>Café Teste</h1><button>Contato</button></body></html>',css:'body {color: #123456}',javascript:'',reply:'Criei o café.'}));
 await context.route('**/api/public-project?**',r=>{const slug=new URL(r.request().url()).searchParams.get('slug'),html=state.publications.get(slug);return reply(r,html?{html}:{error:'Não encontrado'},html?200:404)});
 return state
}
async function login(page,url){
 await page.goto(url+'/login.html');await page.locator('#email').fill('teste@example.org');await page.locator('#password').fill('senha123');await page.locator('#submit').click();await page.waitForURL('**/studio.html')
}
for(const viewport of [{width:1365,height:900},{width:390,height:844}]){
 test('fluxos principais em '+viewport.width+'px',{timeout:120000},async()=>{
  const {server,url}=await serve();let browser;
  try{
   browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
   const context=await browser.newContext({viewport}),state=await mock(context);
   const page=await context.newPage();
   await page.goto(url+'/studio.html');await page.waitForURL('**/login.html');
   await page.locator('#switch').click();await page.locator('#submit').click();
   for(const id of ['name','email','password','accepted'])assert.ok(await page.locator('#'+id+'Error').textContent());
   await page.locator('#name').fill('Teste');await page.locator('#email').fill('invalido');await page.locator('#password').fill('123');await page.locator('#confirm').fill('456');await page.locator('#submit').click();
   assert.ok(await page.locator('#emailError').textContent());assert.ok(await page.locator('#passwordError').textContent());assert.ok(await page.locator('#confirmError').textContent());assert.equal(state.signupCalls,0);
   await page.locator('#email').fill('teste@example.org');await page.locator('#password').fill('senha123');await page.locator('#confirm').fill('senha123');await page.locator('#accepted').check();await page.locator('#submit').click();await page.locator('#checkEmail').waitFor();assert.equal(state.signupCalls,1);
   await page.locator('#backLogin').click();await page.locator('#email').fill('teste@example.org');await page.locator('#password').fill('errada');await page.locator('#submit').click();await page.locator('#message').getByText(/incorretos/).waitFor();
   await page.locator('#password').fill('senha123');await page.locator('#submit').click();await page.waitForURL('**/studio.html');
   // Criar com IA, editar, salvar, recarregar e abrir a prévia.
   await page.locator('#topCreate').click();await page.locator('[data-example]').first().click();await page.locator('#wizardNext').click();await page.locator('#editorProjectName').getByText('Café Teste').waitFor();
   await page.locator('.editor-tab[data-editor-tab="code"]').click();
   await page.locator('#codeEditor').evaluate(n=>{n.value='<!doctype html><html><head><title>Teste</title></head><body><h1>Café editado</h1><button>Contato</button></body></html>';n.dispatchEvent(new Event('input',{bubbles:true}))});
   await page.locator('#saveProject').click();await page.reload();
   await page.locator('[data-open]').filter({hasText:'Café Teste'}).click();
   await page.locator('.editor-tab[data-editor-tab="preview"]').click();
   const frame=page.frameLocator('#liveFrame');await frame.getByRole('heading',{name:'Café editado'}).waitFor();assert.ok(await frame.getByRole('button',{name:'Contato'}).isVisible());
   await page.locator('#backProjects').click();
   // Fluxos manual e preset.
   await page.locator('#topCreate').click();await page.locator('[data-start="blank"]').click();await page.locator('#projectNameInput').fill('Projeto vazio');await page.locator('#wizardNext').click();await page.locator('#wizardNext').click();await page.locator('#wizardNext').click();await page.locator('#editorProjectName').getByText('Projeto vazio').waitFor();
   await page.locator('#backProjects').click();await page.locator('#topCreate').click();await page.locator('[data-start="preset"]').click();await page.locator('#projectNameInput').fill('Projeto preset');await page.locator('#wizardNext').click();await page.locator('[data-preset]').first().click();await page.locator('#wizardNext').click();await page.locator('#wizardNext').click();await page.locator('#editorProjectName').getByText('Projeto preset').waitFor();
   await context.close()
  }finally{await browser?.close();await new Promise(r=>server.close(r))}
 });
}
test('publicar e despublicar em sessão limpa com plano habilitado',{timeout:120000},async()=>{
 const {server,url}=await serve();let browser;
 try{
  browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
  const ctx=await browser.newContext(),state=await mock(ctx,{cloud:true}),page=await ctx.newPage();
  await page.addInitScript(()=>{window.confirm=()=>true});await login(page,url);
  await page.locator('#topCreate').click();await page.locator('[data-example]').first().click();await page.locator('#wizardNext').click();await page.locator('#editorProjectName').getByText('Café Teste').waitFor();
  await page.locator('#publishProject').click();await page.getByRole('button',{name:'Publicar versão atual'}).click();
  const link=page.getByRole('link',{name:'Abrir link público'});await link.waitFor();const href=await link.getAttribute('href');
  const clean=await browser.newContext();await mock(clean); // Publicação é servida pelo estado do contexto de origem.
  await clean.route('**/api/public-project?**',r=>r.fulfill({json:{html:state.publications.get('a'.repeat(32))}}));
  const publicPage=await clean.newPage();await publicPage.goto(href);await publicPage.frameLocator('#site').getByRole('heading',{name:'Café Teste'}).waitFor();
  await page.getByRole('button',{name:'Despublicar'}).click();await page.getByText('Link despublicado.').waitFor();assert.equal(state.publications.size,0);
  await clean.close();await ctx.close()
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
});
