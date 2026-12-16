const {test}=require('node:test'),assert=require('node:assert/strict');
const {createRepositoryService,pathOK,protectedPath}=require('../lib/github-repository');
const {blobSha}=require('../lib/github');
const base='a'.repeat(40),tree='b'.repeat(40),next='c'.repeat(40);
function fixture(){
 let head=base;const calls=[],contents=new Map();
 const file=(path,content,mode='100644')=>{const sha=blobSha(content);contents.set(sha,content);return {path,sha,mode,type:'blob',size:Buffer.byteLength(content)}};
 const entries=[{path:'src',type:'tree',mode:'040000',sha:'d'.repeat(40)},file('src/main.js','const x = 1;\n','100755'),file('README.md','# Demo'),file('image.bin','binary\0data'),{path:'link',type:'blob',mode:'120000',sha:'e'.repeat(40),size:4}];
 const gh=async(path,t,method='GET',body)=>{
  calls.push({path,method,body});
  if(path==='/repos/a/b')return {data:{permissions:{push:true}}};
  if(path.includes('/git/commits/')&&method==='GET')return {data:{tree:{sha:tree}}};
  if(path.includes('/git/trees/')&&method==='GET')return {data:{tree:entries,truncated:false}};
  if(path.includes('/git/blobs/')){const s=contents.get(path.split('/').pop());return {data:{encoding:'base64',size:Buffer.byteLength(s),content:Buffer.from(s).toString('base64')}}}
  if(path.endsWith('/git/trees')&&method==='POST')return {data:{sha:'f'.repeat(40)}};
  if(path.endsWith('/git/commits')&&method==='POST')return {data:{sha:next}};
  if(path.includes('/git/refs/heads/')&&method==='PATCH')return {data:{}};
  throw Error(path)
 };
 return {service:createRepositoryService({gh,head:async()=>head,repoPath:r=>'/repos/'+r}),calls,setHead:s=>head=s}
}
test('clona manifesto e lê texto sem alterar binários ou links',async()=>{
 const {service}=fixture(),s=await service.snapshot('a/b','main','token');
 assert.equal(s.baseSha,base);assert.equal(s.tree.length,4);assert.equal(s.canPush,true);
 assert.equal((await service.readFile('a/b',base,'src/main.js','token')).content,'const x = 1;\n');
 await assert.rejects(service.readFile('a/b',base,'image.bin','token'),{status:415});
 await assert.rejects(service.readFile('a/b',base,'link','token'),{status:415});
 assert.equal(pathOK('../x'),false);assert.equal(protectedPath('.env'),true);assert.equal(protectedPath('.env.example'),false)
});
test('revisão e commit preservam árvore, modos, exclusões e bloqueiam branch desatualizada',async()=>{
 const f=fixture(),edits=[{path:'src/main.js',content:'const x = 2;\n'},{path:'README.md',content:null},{path:'src/new.ts',content:'export {}'}];
 const r=await f.service.review('a/b','feature/x',base,edits,'t');assert.equal(r.changes.length,3);assert.equal(r.changes[0].mode,'100755');
 f.setHead(next);await assert.rejects(f.service.publish('a/b','feature/x',base,edits,'Teste','t'),{status:409});
 f.setHead(base);const p=await f.service.publish('a/b','feature/x',base,edits,'Teste','t');
 assert.equal(p.sha,next);assert.ok(!p.tree.some(x=>x.path==='README.md'));assert.ok(p.tree.some(x=>x.path==='image.bin'));
 const t=f.calls.find(x=>x.path.endsWith('/git/trees')&&x.method==='POST').body;
 assert.equal(t.base_tree,tree);assert.equal(t.tree[0].mode,'100755');assert.equal(t.tree[1].sha,null);
 assert.equal(f.calls.find(x=>x.method==='PATCH').body.force,false)
});
test('protege segredos e caminhos não editáveis',async()=>{
 const {service}=fixture();
 for(const edit of [{path:'../outside',content:'x'},{path:'.env',content:'x'},{path:'src/new.js',content:'-----BEGIN PRIVATE KEY-----'},{path:'link',content:'x'}]){
  await assert.rejects(service.review('a/b','main',base,[edit],'t'))
 }
});
