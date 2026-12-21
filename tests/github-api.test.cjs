const {test}=require('node:test'),assert=require('node:assert/strict');
const {createHandler,blobSha,branchName,folderName,filesList}=require('../lib/github');
const origin='https://nolvya.example',base='a'.repeat(40),tree='b'.repeat(40),next='c'.repeat(40);
const env={GITHUB_CLIENT_ID:'client',GITHUB_CLIENT_SECRET:'secret',GITHUB_CALLBACK_URL:origin+'/api/github/callback',GITHUB_TOKEN_ENCRYPTION_KEY:Buffer.alloc(32,7).toString('base64'),SUPABASE_URL:'https://example.supabase.co',SUPABASE_ANON_KEY:'anon',GITHUB_APP_SLUG:'nolvya-test'};
function fixture(){
 const calls=[];let current=base,entries=[{path:'index.html',mode:'100644',type:'blob',sha:blobSha('<old>')}];
 const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
 const fetcher=async(url,opts={})=>{
  const u=new URL(url),method=opts.method||'GET';calls.push({url,method,body:opts.body?JSON.parse(opts.body):null});
  if(u.hostname==='example.supabase.co')return response({id:opts.headers.Authorization==='Bearer sb-alice'?'alice':'bob'});
  if(u.hostname==='github.com')return response({access_token:'test-access',refresh_token:'test-refresh',expires_in:28800});
  const p=u.pathname;
  if(p==='/user')return response({login:'alice'});
  if(p==='/user/repos')return response([{full_name:'alice/demo',default_branch:'main',private:true,permissions:{push:true}}]);
  if(p==='/user/installations')return response({installations:[{id:1,account:{login:'alice'}}]});
  if(p==='/user/installations/1/repositories')return response({repositories:[{full_name:'alice/demo',default_branch:'main',private:true,permissions:{push:true}}]});
  if(p==='/repos/alice/demo')return response({permissions:{push:true}});
  if(p==='/repos/alice/demo/codespaces/machines')return response({machines:[{name:'basic',display_name:'2 cores',cpus:2,memory_in_bytes:8192}]});
  if(p==='/repos/alice/demo/codespaces'&&method==='GET')return response({codespaces:[{name:'demo-one',state:'Available',git_status:{ref:'main'},web_url:'https://demo-one.github.dev',machine:{display_name:'2 cores'}}]});
  if(p==='/repos/alice/demo/codespaces'&&method==='POST')return response({name:'new-space',state:'Queued',git_status:{ref:'main'},web_url:'https://new-space.github.dev'},201);
  if(p==='/user/codespaces/demo-one/stop'&&method==='POST')return response({name:'demo-one',state:'Shutdown',git_status:{ref:'main'},web_url:'https://demo-one.github.dev'});
  if(p==='/repos/alice/demo/codespaces/machines')return response({machines:[{name:'basic',display_name:'2 cores',cpus:2,memory_in_bytes:8192}]});
  if(p==='/repos/alice/demo/codespaces'&&method==='GET')return response({codespaces:[{name:'demo-one',state:'Available',git_status:{ref:'main'},web_url:'https://demo-one.github.dev',machine:{display_name:'2 cores'}}]});
  if(p==='/repos/alice/demo/codespaces'&&method==='POST')return response({name:'new-space',state:'Queued',git_status:{ref:'main'},web_url:'https://new-space.github.dev'},201);
  if(p==='/user/codespaces/demo-one/stop'&&method==='POST')return response({name:'demo-one',state:'Shutdown',git_status:{ref:'main'},web_url:'https://demo-one.github.dev'});
  if(p.endsWith('/branches'))return response([{name:'main'}]);
  if(p.includes('/git/ref/heads/'))return response({object:{type:'commit',sha:current}});
  if(p.includes('/git/commits/')&&method==='GET')return response({tree:{sha:tree}});
  if(p.includes('/git/trees/')&&method==='GET')return response({tree:entries,truncated:false});
  if(p.includes('/git/blobs/'))return response({encoding:'base64',size:5,content:Buffer.from('<old>').toString('base64')});
  if(p.endsWith('/git/trees')&&method==='POST')return response({sha:'d'.repeat(40)});
  if(p.endsWith('/git/commits')&&method==='POST')return response({sha:next});
  if(p.includes('/git/refs/heads/')&&method==='PATCH')return response({object:{sha:next}});
  return response({},404);
 };
 const handler=createHandler({env,fetcher});
 async function request(action,{method='GET',body,cookie='',auth='sb-alice',requestOrigin=origin}={}){
  const headers={cookie,authorization:'Bearer '+auth,...(requestOrigin?{origin:requestOrigin}:{})};
  const h={};const res={setHeader(k,v){h[k.toLowerCase()]=v},getHeader(k){return h[k.toLowerCase()]},status(n){this.statusCode=n;return this},json(data){this.body=data;return this},end(){return this}};
  await handler({url:'/api/github/'+action,method,headers,body},res);
  return {status:res.statusCode||200,body:res.body,headers:h};
 }
 async function connect(){
  const start=await request('start',{method:'POST',body:{}});assert.equal(start.status,200);
  const url=new URL(start.body.url);assert.equal(url.searchParams.get('code_challenge_method'),'S256');assert.ok(url.searchParams.get('code_challenge'));
  const stateCookie=start.headers['set-cookie'][0].split(';')[0];
  const callback=await request('callback?code=test&state='+url.searchParams.get('state'),{cookie:stateCookie});
  assert.equal(callback.headers.location,'/github-connected.html?result=connected');
  const session=callback.headers['set-cookie'].find(x=>x.startsWith('__Host-nvgh-session='));
  assert.match(session,/HttpOnly; Secure; SameSite=Lax/);return session.split(';')[0]
 }
 return {request,connect,calls,setHead:s=>current=s,setEntries:e=>entries=e};
}
test('conexão PKCE vinculada à conta e proteção de origem',async()=>{
 const f=fixture();
 assert.equal((await f.request('start',{method:'POST',body:{},requestOrigin:'https://evil.example'})).status,403);
 const bad=await f.request('callback?code=x&state=invalid');assert.match(bad.headers.location,/cancelled/);
 const cookie=await f.connect();
 assert.equal((await f.request('status',{cookie})).body.login,'alice');
 assert.equal((await f.request('status',{cookie,auth:'sb-bob'})).body.connected,false);
 assert.equal((await f.request('repos',{cookie,auth:'sb-bob'})).status,401);
 assert.equal((await f.request('repos',{cookie})).body.items[0].name,'alice/demo');
 const off=await f.request('disconnect',{method:'POST',cookie,body:{}});assert.match(off.headers['set-cookie'][0],/Max-Age=0/);
});
test('clonagem exige instalação autorizada e sessão vinculada',async()=>{
 const f=fixture(),cookie=await f.connect();
 const list=await f.request('installed-repos?installation=1',{cookie});assert.equal(list.body.items[0].name,'alice/demo');
 const clone=await f.request('clone?repo=alice%2Fdemo&branch=main',{cookie});assert.equal(clone.status,200);assert.equal(clone.body.baseSha,base);
 assert.equal((await f.request('clone?repo=alice%2Fother&branch=main',{cookie})).status,403);
 assert.equal((await f.request('clone?repo=alice%2Fdemo&branch=main',{cookie,auth:'sb-bob'})).status,401);
});
test('revisão preserva árvore e publica somente após conferir a branch',async()=>{
 const f=fixture(),cookie=await f.connect(),body={repo:'alice/demo',branch:'feature/test',folder:'',files:[{path:'index.html',content:'<new>'},{path:'styles.css',content:'body {}'}]};
 const review=await f.request('review',{method:'POST',cookie,body});assert.equal(review.status,200);assert.equal(review.body.changes[0].before,'<old>');assert.equal(review.body.changes[1].kind,'added');
 f.setHead('e'.repeat(40));const stale=await f.request('publish',{method:'POST',cookie,body:{...body,baseSha:base,message:'Teste'}});assert.equal(stale.status,409);assert.ok(!f.calls.some(c=>c.method==='PATCH'));
 f.setHead(base);const published=await f.request('publish',{method:'POST',cookie,body:{...body,baseSha:base,message:'Teste'}});assert.equal(published.body.sha,next);
 const t=f.calls.find(c=>c.method==='POST'&&c.url.endsWith('/git/trees'));assert.equal(t.body.base_tree,tree);assert.equal(t.body.tree.length,2);
 const patch=f.calls.find(c=>c.method==='PATCH');assert.equal(patch.body.force,false);assert.match(patch.url,/feature\/test$/);
});
test('Codespaces fica limitado ao repositório autorizado e exige confirmação de custo',async()=>{
 const f=fixture(),cookie=await f.connect();
 const listed=await f.request('codespaces',{method:'POST',cookie,body:{repo:'alice/demo',branch:'main',operation:'list'}});
 assert.equal(listed.status,200);assert.equal(listed.body.spaces[0].name,'demo-one');
 const machine=await f.request('codespaces',{method:'POST',cookie,body:{repo:'alice/demo',branch:'main',operation:'machines'}});
 assert.equal(machine.body.machines[0].name,'basic');
 const noAck=await f.request('codespaces',{method:'POST',cookie,body:{repo:'alice/demo',branch:'main',operation:'create',machine:'basic',acknowledgeBilling:false}});
 assert.equal(noAck.status,400);assert.ok(!f.calls.some(x=>x.method==='POST'&&x.url==="https://api.github.com/repos/alice/demo/codespaces"));
 const body={repo:'alice/demo',branch:'main',operation:'create',machine:'basic',acknowledgeBilling:true,baseSha:base};
 assert.equal((await f.request('codespaces',{method:'POST',cookie,body})).status,409);
 f.setEntries([{path:'.devcontainer/devcontainer.json',mode:'100644',type:'blob',sha:base,size:100}]);
 assert.equal((await f.request('codespaces',{method:'POST',cookie,body:{...body,baseSha:next}})).status,409);
 assert.equal((await f.request('codespaces',{method:'POST',cookie,body:{...body,baseSha:undefined}})).status,400);
 const created=await f.request('codespaces',{method:'POST',cookie,body});
 assert.equal(created.status,201);assert.equal(created.body.space.name,'new-space');
 const denied=await f.request('codespaces',{method:'POST',cookie,body:{repo:'alice/other',branch:'main',operation:'list'}});
 assert.equal(denied.status,403);
});
test('bloqueia caminhos, segredos e destinos que são links',async()=>{
 assert.throws(()=>branchName('../main'));assert.throws(()=>branchName('bad branch'));assert.throws(()=>folderName('../outside'));
 assert.throws(()=>filesList([{path:'.env',content:'x'}],''));assert.throws(()=>filesList([{path:'app.js',content:'-----BEGIN PRIVATE KEY-----'}],''));
 const f=fixture(),cookie=await f.connect();f.setEntries([{path:'site',mode:'120000',type:'blob',sha:'f'.repeat(40)}]);
 const r=await f.request('review',{method:'POST',cookie,body:{repo:'alice/demo',branch:'main',folder:'site',files:[{path:'index.html',content:'x'}]}});assert.equal(r.status,409);
});

test('sincronização exige conta, instalação, branch e Codespace correspondentes',async()=>{
 const f=fixture(),cookie=await f.connect();
 const body={operation:'create',repo:'alice/demo',branch:'main',baseSha:base,codespace:'demo-one'};
 assert.equal((await f.request('sync',{method:'POST',cookie,body,auth:'sb-bob'})).status,401);
 assert.equal((await f.request('sync',{method:'POST',cookie,body,requestOrigin:'https://evil.example'})).status,403);
 assert.equal((await f.request('sync',{method:'POST',cookie,body:{...body,repo:'alice/other'}})).status,403);
 assert.equal((await f.request('sync',{method:'POST',cookie,body:{...body,baseSha:next}})).status,409);
 assert.equal((await f.request('sync',{method:'POST',cookie,body:{...body,codespace:'other'}})).status,404);
 assert.equal((await f.request('sync',{method:'POST',cookie,body})).status,503);
});
