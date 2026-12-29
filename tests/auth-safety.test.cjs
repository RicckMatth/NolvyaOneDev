const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../public/auth-client.js'),'utf8');
class Storage{constructor(){this.m=new Map()}getItem(k){return this.m.get(k)??null}setItem(k,v){this.m.set(k,String(v))}removeItem(k){this.m.delete(k)}}
function locks(){let q=Promise.resolve();return {request(_k,fn){const p=q.then(fn);q=p.catch(()=>{});return p}}}
function tab(shared,lock,fetch){
 const handlers={},context={localStorage:shared,sessionStorage:new Storage(),navigator:{locks:lock},fetch,Date,JSON,Promise,Error,atob,AbortController,setTimeout,clearTimeout,
  Event:class{constructor(type){this.type=type}},addEventListener:(k,f)=>handlers[k]=f,dispatchEvent:e=>handlers[e.type]?.(e),location:{origin:'https://example.test'}};
 context.window=context;vm.runInNewContext(source,context);return {auth:context.NolvyaAuth,context,handlers};
}
const response=(status,data)=>({ok:status>=200&&status<300,status,json:async()=>data});
const config=()=>response(200,{configured:true,supabaseUrl:'https://db.test',supabaseAnonKey:'anon'});
const session={access_token:'access',refresh_token:'refresh',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:'u'}};
test('login é compartilhado entre abas e logout impede ressuscitar sessão antiga',()=>{
 const storage=new Storage(),lock=locks(),a=tab(storage,lock,()=>{}),b=tab(storage,lock,()=>{});
 b.context.sessionStorage.setItem(b.auth.KEY,JSON.stringify(session));
 a.auth.save(session);assert.equal(b.auth.read().access_token,'access');
 a.auth.clear();assert.equal(b.auth.read(),null);
});
test('migra sessão antiga da aba sem removê-la antes de persistir',()=>{
 const storage=new Storage(),a=tab(storage,locks(),()=>{});a.context.sessionStorage.setItem(a.auth.KEY,JSON.stringify(session));
 assert.equal(a.auth.read().access_token,'access');assert.ok(storage.getItem(a.auth.KEY));assert.equal(a.context.sessionStorage.getItem(a.auth.KEY),null);
});
test('rede e erros temporários não encerram sessão',async()=>{
 let fail=false;const storage=new Storage(),a=tab(storage,locks(),async url=>{
  if(url==='/api/config')return config();if(fail)throw Error('network');return response(200,{id:'u'})
 });
 a.auth.save(session);fail=true;
 await assert.rejects(a.auth.session(),e=>!a.auth.isAuthError(e));assert.equal(a.auth.read().access_token,'access');
});
test('falha de refresh temporária preserva token e erro de sessão real é distinguido',async()=>{
 let invalid=false;const a=tab(new Storage(),locks(),async url=>{
  if(url==='/api/config')return config();
  return invalid?response(400,{code:'refresh_token_not_found',message:'Invalid Refresh Token'}):response(503,{message:'Unavailable'})
 });
 a.auth.save({...session,expires_at:1});
 await assert.rejects(a.auth.accessToken(),e=>!a.auth.isAuthError(e));assert.ok(a.auth.read());
 invalid=true;await assert.rejects(a.auth.accessToken(),e=>a.auth.isAuthError(e));assert.ok(a.auth.read());
});
test('reconhece error_code do GoTrue mesmo com code numérico',async()=>{
 const a=tab(new Storage(),locks(),async url=>url==='/api/config'?config():response(400,{code:400,error_code:'session_not_found',msg:'Session unavailable'}));
 a.auth.save({...session,expires_at:1});
 await assert.rejects(a.auth.session(),e=>a.auth.isAuthError(e)&&e.code==='session_not_found');
});
test('401 de configuração não é tratado como expiração de sessão',async()=>{
 const a=tab(new Storage(),locks(),async url=>url==='/api/config'?config():response(401,{message:'Invalid API key'}));
 a.auth.save(session);await assert.rejects(a.auth.session(),e=>!a.auth.isAuthError(e));assert.ok(a.auth.read());
});
test('refresh concorrente é serializado entre abas',async()=>{
 let calls=0;const storage=new Storage(),lock=locks(),fetch=async url=>{
  if(url==='/api/config')return config();
  if(url.includes('refresh_token')){calls++;return response(200,{...session,access_token:'new',refresh_token:'rotated'})}
  return response(200,{id:'u'})
 };
 const a=tab(storage,lock,fetch),b=tab(storage,lock,fetch);a.auth.save({...session,expires_at:1});
 const tokens=await Promise.all([a.auth.accessToken(),b.auth.accessToken()]);assert.deepEqual(tokens,['new','new']);assert.equal(calls,1);
});
test('token expirado recebe uma tentativa de renovação antes de invalidar sessão',async()=>{
 let users=0;const a=tab(new Storage(),locks(),async url=>{
  if(url==='/api/config')return config();
  if(url.includes('refresh_token'))return response(200,{...session,access_token:'new'});
  if(++users===1)return response(401,{code:'bad_jwt',message:'Invalid JWT'});
  return response(200,{id:'u'})
 });
 a.auth.save(session);assert.equal((await a.auth.session()).user.id,'u');assert.equal(a.auth.read().access_token,'new');
});
test('erro antigo não invalida uma sessão nova de outra aba',async()=>{
 const a=tab(new Storage(),locks(),async url=>url==='/api/config'?config():response(400,{code:'refresh_token_not_found'}));
 a.auth.save({...session,expires_at:1});
 let failure;try{await a.auth.session()}catch(e){failure=e}
 assert.ok(a.auth.isAuthError(failure));
 a.auth.save({...session,access_token:'outra-sessao',refresh_token:'outra'});
 assert.equal(a.auth.invalidate(failure),false);assert.equal(a.auth.read().access_token,'outra-sessao');
});
test('requisição de banco não usa token de outra conta',async()=>{
 let dbCalls=0;const a=tab(new Storage(),locks(),async url=>{if(url==='/api/config')return config();dbCalls++;return response(200,{})});
 const token='x.'+Buffer.from(JSON.stringify({sub:'outra-conta'})).toString('base64url')+'.x';
 a.auth.save({...session,access_token:token});
 await assert.rejects(a.auth.db('rpc/nolvya_write_project',{method:'POST',userId:'conta-original',body:{}}),/conta mudou/);
 assert.equal(dbCalls,0);
});
test('validação reinicia se a conta mudar durante a requisição',async()=>{
 let release,started;const began=new Promise(r=>started=r),wait=new Promise(r=>release=r);
 const a=tab(new Storage(),locks(),async (url,opts)=>{
  if(url==='/api/config')return config();
  if(opts.headers.Authorization==='Bearer access'){started();await wait;return response(200,{id:'antiga'})}
  return response(200,{id:'nova'})
 });
 a.auth.save(session);const checking=a.auth.session();await began;
 a.auth.save({...session,access_token:'new',refresh_token:'new-refresh'});release();
 assert.equal((await checking).user.id,'nova');
});
