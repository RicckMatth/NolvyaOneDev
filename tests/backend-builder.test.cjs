'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawn,spawnSync}=require('node:child_process');
const builder=require('../public/backend-builder.js');
const fields=[{name:'nome',type:'string'},{name:'preco',type:'number'},{name:'ativo',type:'boolean'}];
test('valida identificadores e constrói consultas parametrizadas',()=>{
 const c=builder.config('produtos',fields);
 assert.match(c.queries.insert,/VALUES \(\?, \?, \?\)/);
 for(const f of [[{name:'id',type:'string'}],[{name:'x";drop',type:'string'}],[{name:'x',type:'other'}],[fields[0],fields[0]]])assert.throws(()=>builder.config('produtos',f));
 assert.throws(()=>builder.config('sqlite_master',fields));
});
test('gera arquivos e ZIP válidos',async()=>{
 const files=builder.files('produtos',fields,'node','server','test');
 assert.ok(files['server.cjs']);assert.ok(files['smoke_test.py']);
 const zip=Buffer.from(await builder.zip(files).arrayBuffer());
 assert.equal(zip.readUInt32LE(0),0x04034b50);
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'nvzip-'));
 try{
  fs.writeFileSync(path.join(dir,'test.zip'),zip);
  const r=spawnSync('python3',['-c','import zipfile,sys; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; assert "server.cjs" in z.namelist()',path.join(dir,'test.zip')]);
  assert.equal(r.status,0,r.stderr.toString());
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});
for(const lang of ['node','python'])test('API gerada executa teste local em '+lang,{timeout:20000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'nvapi-'));
 const net=require('node:net'),socket=net.createServer();await new Promise(r=>socket.listen(0,'127.0.0.1',r));
 const port=socket.address().port;await new Promise(r=>socket.close(r));
 const template=name=>fs.readFileSync(path.join(__dirname,'../public/backend-templates',name+'.txt'),'utf8');
 const files=builder.files('produtos',fields,lang,template(lang),template('smoke'));
 for(const [name,content] of Object.entries(files))fs.writeFileSync(path.join(dir,name),content);
 const env={...process.env,PORT:String(port),NOLVYA_API_TOKEN:'test-token-'.repeat(5)};
 const child=spawn(lang==='node'?process.execPath:'python3',[lang==='node'?'server.cjs':'server.py'],{cwd:dir,env,stdio:'ignore'});
 try{
  let ready=false;for(let i=0;i<80;i++){try{const r=await fetch('http://127.0.0.1:'+port+'/health');if(r.ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,50))}
  assert.ok(ready,'servidor não iniciou');
  const run=spawnSync('python3',['smoke_test.py'],{cwd:dir,env,timeout:10000,encoding:'utf8'});
  assert.equal(run.status,0,run.stderr);
 }finally{child.kill();await new Promise(r=>child.once('exit',r));fs.rmSync(dir,{recursive:true,force:true})}
});
