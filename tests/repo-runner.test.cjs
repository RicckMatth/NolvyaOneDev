const {test}=require('node:test'),assert=require('node:assert/strict');
const runner=require('../public/repo-runner.js');
test('detecta PHP/MySQL e preserva configurações existentes',()=>{
 const info=runner.inspect(['public/index.php','database/schema.sql','.devcontainer/devcontainer.json','docs/example.html','node_modules/x.html']);
 assert.equal(info.php,true);assert.equal(info.mysql,true);assert.equal(info.phpPublic,true);
 assert.equal(info.hasContainer,true);assert.deepEqual(info.html,['docs/example.html']);
});
test('prepara ambiente de desenvolvimento sem arquivo .env',()=>{
 const files=runner.phpFiles(true),map=new Map(files.map(f=>[f.path,f.content]));
 assert.equal(files.length,4);assert.ok(!files.some(f=>f.path==='.env'));
 const config=JSON.parse(map.get('.devcontainer/devcontainer.json'));
 assert.deepEqual(config.forwardPorts,[8080]);
 assert.match(map.get('.devcontainer/compose.yml'),/database\/schema.sql/);
 assert.match(map.get('.devcontainer/compose.yml'),/DB_HOST: db/);
 assert.match(map.get('.devcontainer/start.sh'),/php -S 0\.0\.0\.0:8080 -t public/);
});
test('resolve recursos locais e links para a branch correta',()=>{
 assert.equal(runner.localPath('public/index.html','../styles/site.css?v=1'),'styles/site.css');
 assert.equal(runner.localPath('public/index.html','https://example.com/a.js'),'');
 assert.equal(runner.localPath('public/index.html','//example.com/a.js'),'');
 assert.equal(runner.codespacesUrl('alice/demo','feature/test'),'https://codespaces.new/alice/demo/tree/feature/test');
 assert.equal(runner.codespacesUrl('bad?repo','main'),'');
});
test('abre prévia isolada e prepara arquivos sem publicar',async()=>{
 const {chromium}=require('playwright');
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
 try{
  const page=await browser.newPage();await page.setContent('<!doctype html><html><body></body></html>');
  await page.addScriptTag({path:require.resolve('../public/repo-runner.js')});
  await page.addStyleTag({path:require.resolve('../public/github-workspace.css')});
  await page.evaluate(()=>{
   const files={'index.html':'<!doctype html><html><head><link rel="stylesheet" href="style.css"></head><body><h1>Olá</h1><script src="app.js"></script></body></html>','style.css':'h1 {color: rgb(1, 2, 3)}','app.js':'document.querySelector("h1").dataset.ready="yes"'};
   window.NolvyaRepoRunner.open({repo:'alice/demo',branch:'main',paths:[...Object.keys(files),'public/index.php','database/schema.sql'],canPush:true,load:async p=>files[p],stage:files=>window.staged=files});
  });
  await page.getByRole('button',{name:'Abrir prévia local'}).click();
  const frame=page.frameLocator('.run-frame');await frame.locator('h1[data-ready=yes]').waitFor();
  assert.equal(await frame.locator('h1').evaluate(n=>getComputedStyle(n).color),'rgb(1, 2, 3)');
  assert.equal(await page.locator('.run-frame').getAttribute('sandbox'),'allow-scripts');
  await page.getByRole('button',{name:'Preparar configuração PHP'}).click();
  assert.equal(await page.evaluate(()=>window.staged.length),4);
  await page.getByText(/Configuração adicionada à cópia/).waitFor();
 }finally{await browser.close()}
});
