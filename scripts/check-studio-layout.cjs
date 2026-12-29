/* Run locally: CHROMIUM_PATH=/usr/bin/chromium node scripts/check-studio-layout.cjs [public-dir] [output-dir] [before|after] */
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||'public'),out=path.resolve(process.argv[3]||'screenshots'),phase=process.argv[4]||'after';
const projects=[
 ['Catálogo Aurora','Edição de verão','Curadoria de peças para o dia a dia.','#f7e8c8','#29332e','site'],
 ['Painel de receitas','Receitas em foco','Resumo mensal de entradas e lançamentos.','#173538','#dfefe4','app'],
 ['Portfólio Oficina','Design e código','Experimentos, projetos e ideias em movimento.','#e9e1f4','#382e54','site']
].map(([name,title,desc,bg,fg,type],i)=>({id:'demo-'+i,name,title,type,preset:'Projeto em branco',tech:'HTML, CSS e JavaScript',updated:1798153200000-i*86400000,
code:['<main>','  <header>OFICINA / DIGITAL</header>','  <section>','    <small>COLEÇÃO  /  01</small>','    <h1>'+title+'</h1>','    <p>'+desc+'</p>','  </section>','</main>'].join('\n'),
css:'body { margin: 0; background: '+bg+'; color: '+fg+'; font: 18px/1.5 system-ui; }\nmain { padding: 6vw; }\nheader, small { font-weight: 700; letter-spacing: .14em; }\nsection { margin-top: 7vw; }\nh1 { font: 600 clamp(32px, 6vw, 80px)/1.1 Georgia; margin: .3em 0; }',js:''}));
(async()=>{fs.mkdirSync(out,{recursive:true});
 const srv=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost').pathname;
  if(u==='/auth-client.js'){res.setHeader('content-type','text/javascript');return res.end("window.NolvyaAuth={session:async()=>({user:{id:'demo',email:'oficina@example.test',user_metadata:{full_name:'Oficina Demo'}}}),db:async()=>[]}")}
  const f=path.resolve(root,'.'+u);if(!f.startsWith(root+'/')||!fs.existsSync(f)){res.writeHead(404);return res.end()}
  res.setHeader('content-type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml'})[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(res)});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));let browser;try{browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
 for(const [width,height] of [[1366,768],[390,844]]){
  const p=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,reducedMotion:'reduce',locale:'pt-BR'});const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(projects=>{if(window===top&&!localStorage.getItem('fixture')){localStorage.setItem('fixture','1');localStorage.setItem('nolvya.projects.demo',JSON.stringify(projects))}},projects);
  await p.goto('http://127.0.0.1:'+srv.address().port+'/studio.html');const card=p.locator('[data-open="demo-0"]');await card.waitFor();await p.waitForTimeout(350);
  const shot=async view=>p.screenshot({path:path.join(out,phase+'-'+view+'-'+width+'x'+height+'.png'),animations:'disabled'});
  const audit=async view=>{if(!process.env.AXE_PATH)return; if(!await p.evaluate(()=>!!window.axe)) await p.addScriptTag({path:process.env.AXE_PATH});
   const result=await p.evaluate(async()=>{const {violations}=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}});return violations.map(x=>[x.id,x.nodes.map(n=>[n.target,n.failureSummary])])});console.log('audit',width,view,JSON.stringify(result));assert.deepEqual(result,[],'Acessibilidade: '+view);return result};
  if(phase==='after')for(const theme of ['dark','contrast','light']){await p.locator('#workspaceTheme').selectOption(theme);await audit('home-'+theme)}
  await shot('projetos');await card.click();await p.locator('#nvNativeCanvas iframe').waitFor();if(phase==='after'){const v=await p.locator('#nvNativeCanvas iframe').boundingBox();console.log('visualTop',width,v.y);await audit('visual')}await p.locator('.editor-tab[data-editor-tab=code]').click();
  await p.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));await p.waitForTimeout(350);await shot('editor');const edit=p.locator('#codePane .cm-content:visible, #codePane #codeEditor:visible, #codePane .CodeMirror-code:visible').first();const rect=await edit.boundingBox();console.log(phase,width,{codeTop:rect.y});
  if(phase==='after'){assert(rect);if(width===1366)assert(rect.y<=120,'code starts at '+rect.y);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)}
  if(phase==='after'){
   for(const theme of ['dark','contrast','light']){await p.locator('.desk-more>summary').click();await p.locator('#deskTheme').selectOption(theme);await p.keyboard.press('Escape');await audit('editor-'+theme)}
   const pane=n=>p.locator('[data-desk-panel="'+n+'"]'),box=n=>p.locator({files:'#nvProjectFiles',code:'#codePane',peek:'#deskPeek'}[n]);
   if(width===1366){const grip=p.locator('#deskFileGrip');await grip.focus();const w=(await box('files').boundingBox()).width;await p.keyboard.press('ArrowRight');assert((await box('files').boundingBox()).width>w);const g=await p.locator('#deskPreviewGrip').boundingBox(),w0=(await box('peek').boundingBox()).width;await p.mouse.move(g.x+4,g.y+100);await p.mouse.down();await p.mouse.move(g.x-50,g.y+100);await p.mouse.up();assert((await box('peek').boundingBox()).width>w0);for(const n of ['files','code','peek']){await pane(n).click();assert(!await box(n).isVisible());await pane(n).click();assert(await box(n).isVisible())}}
   else{await p.locator('#deskMobileFiles').click();assert(await box('files').isVisible());assert(!await box('code').isVisible());await p.locator('.editor-tab[data-editor-tab=preview]').click();assert(await p.locator('#liveFrame').isVisible());assert(!await box('files').isVisible());await p.locator('.editor-tab[data-editor-tab=code]').click();assert(await box('code').isVisible());assert(!await box('peek').isVisible())}
   const js=p.locator('#files');await js.selectOption('app.js');await js.selectOption('index.html');const input=width===390?p.locator('#codeEditor'):p.locator('#codePane .cm-content');await input.fill('<main><h1>Alteração guardada</h1></main>');await p.locator('#saveProject').click();await p.getByRole('status').filter({hasText:'Projeto salvo.'}).waitFor();await shot('teste-salvar');await p.locator('.editor-tab[data-editor-tab=preview]').click();await p.frameLocator('#liveFrame').getByText('Alteração guardada').waitFor();const previewTop=(await p.locator('#liveFrame').boundingBox()).y;console.log('preview',width,previewTop);if(width===1366)assert(previewTop<=120);
   await p.locator('#backProjects').click();await p.reload();await card.click();await p.locator('.editor-tab[data-editor-tab=code]').click();assert.match(await p.locator('#codeEditor').inputValue(),/Alteração guardada/);await p.locator('.editor-tab[data-editor-tab=preview]').click();await p.frameLocator('#liveFrame').getByText('Alteração guardada').waitFor();await p.locator('#previewStatus[data-kind=ok]').waitFor();await shot('teste-reabrir');
  }assert.deepEqual(errors,[]);await p.close()
 }
 }finally{await browser?.close();srv.close()}})().catch(e=>{console.error(e);process.exitCode=1});

