'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'../../public');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 if(pathname==='/auth-client.js'){
  res.writeHead(200,{'content-type':'text/javascript'});res.end("window.NolvyaAuth={session:async()=>({user:{id:'test-user',email:'test@example.com',user_metadata:{full_name:'Teste'}}}),db:async()=>[],accessToken:async()=> 'test',clear:()=>{},read:()=>null}");return
 }
 const file=path.resolve(root,'.'+pathname);
 if(!file.startsWith(root+path.sep)){res.writeHead(403);res.end();return}
 fs.readFile(file,(err,data)=>{if(err){res.writeHead(404);res.end();return}res.writeHead(200,{'content-type':mime[path.extname(file)]||'application/octet-stream'});res.end(data)})
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 let browser;
 try{
  browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
  for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
   const page=await browser.newPage({viewport});const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto('http://127.0.0.1:'+server.address().port+'/studio.html');
   await page.locator('#openGuided').waitFor();await page.waitForFunction(()=>!!window.NolvyaBridge);
   await page.locator('#openGuided').click();
   await page.getByRole('button',{name:'Vender produtos · Catálogo, ofertas e pedidos'}).click();
   await page.getByLabel('Nome do projeto').fill('Doce da Vila');
   await page.getByLabel('Título principal (opcional)').fill('Doces artesanais');
   await page.getByRole('button',{name:'Revisar',exact:true}).click();
   await page.getByRole('button',{name:'Criar e abrir editor'}).click();
   await page.locator('#nvGuideToggle').waitFor();
   await page.waitForFunction(()=>window.NolvyaNative?.guideContext().available);
   await page.locator('#nvGuidePanel').waitFor({state:'visible'});
   await page.getByRole('button',{name:'Criar página',exact:true}).click();
   await page.getByLabel('Nome da página').fill('Bolos personalizados');
   await page.getByRole('button',{name:'Aplicar no projeto'}).click();
   await page.waitForFunction(()=>window.NolvyaBridge.get().visualPages?.length===1);
   await page.getByRole('button',{name:'Desfazer última alteração'}).click();
   await page.waitForFunction(()=>window.NolvyaBridge.get().visualPages?.length===0);
   await page.locator('#nvGuidePanel').getByRole('button',{name:'Fechar',exact:true}).click();
   const frame=page.frameLocator('#nvNativeCanvas iframe');
   await frame.getByRole('heading',{name:'Doces artesanais'}).click();
   await page.locator('#nvGuideToggle').click();
   await page.getByLabel('O que você quer fazer?').fill('deixa maior');
   await page.getByRole('button',{name:'Buscar ação'}).click();
   await page.getByRole('button',{name:'Aplicar no projeto'}).click();
   await page.waitForTimeout(700);
   const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('nolvya.projects.test-user')));
   assert.equal(stored.length,1);assert.match(stored[0].code,/font-size:/);
   assert.deepEqual(errors,[]);
   console.log('PASS guia '+viewport.width+'px: criar, página, desfazer, editar e salvar');
   await page.close()
  }
 }finally{await browser?.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
