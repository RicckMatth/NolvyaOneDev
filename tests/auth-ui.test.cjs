'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../public/auth.js'),'utf8');
const tick=()=>new Promise(r=>setImmediate(r));
async function fixture(search=''){
 const nodes=new Map(),events=[],routes=[],posts=[];
 function node(id){
  if(!nodes.has(id))nodes.set(id,{id,value:'',textContent:'',innerHTML:'',hidden:false,disabled:false,checked:false,attrs:{},
   setAttribute(k,v){this.attrs[k]=v},removeAttribute(k){delete this.attrs[k]},focus(){this.focused=true},
   addEventListener(k,fn){this['on'+k]=fn},reset(){}});
  return nodes.get(id)
 }
 const providers=['google','github'].map(provider=>Object.assign(node(provider),{dataset:{provider}}));
 const storage=new Map(),sessionStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
 const location={search,hash:'',pathname:'/login.html',origin:'https://app.example',assign:x=>routes.push(x),replace:x=>routes.push(x)};
 const auth={config:async()=>({configured:true,supabaseUrl:'https://test.supabase.co'}),originRedirect:()=>location.origin+'/login.html',
  call:async(path,opt)=>{if(path.includes('password')&&opt.body.password!=='senha123')throw Error('Invalid login credentials');return {access_token:'access',refresh_token:'refresh',expires_in:3600}},
  save:s=>events.push(s),clear:()=>events.push('clear')};
 const context={document:{querySelector:s=>node(s.slice(1)),querySelectorAll:()=>providers},location,sessionStorage,NolvyaAuth:auth,
  URL,URLSearchParams,history:{replaceState(){}},fetch:async(path,opts)=>{posts.push({path,body:JSON.parse(opts.body)});return Response.json({confirmationRequired:true})}};
 vm.runInNewContext(source,context);await tick();
 return {node,providers,routes,events,posts,storage,submit:()=>node('authForm').onsubmit({preventDefault(){}})}
}
test('cadastro na interface bloqueia entradas inválidas sem enviar e preserva valores',async()=>{
 const f=await fixture('?mode=signup');
 await f.submit();for(const k of ['name','email','password','accepted'])assert.ok(f.node(k+'Error').textContent);
 f.node('name').value='Ana';f.node('email').value='email inválido';f.node('password').value='123';f.node('confirm').value='456';
 await f.submit();assert.ok(f.node('confirmError').textContent);assert.equal(f.node('password').value,'123');assert.equal(f.posts.length,0);
 f.node('email').value='ana@example.org';f.node('password').value='senha123';f.node('confirm').value='senha123';f.node('accepted').checked=true;
 await f.submit();assert.equal(f.posts[0].path,'/api/signup');assert.equal(f.node('checkEmail').hidden,false)
});
test('login errado mostra erro e login válido abre Studio',async()=>{
 const f=await fixture();f.node('email').value='ana@example.org';f.node('password').value='errada';
 await f.submit();assert.match(f.node('message').textContent,/incorretos/);assert.equal(f.routes.length,0);
 f.node('password').value='senha123';await f.submit();assert.equal(f.routes.at(-1),'/studio.html');assert.equal(f.events.length,1)
});
test('login social redireciona ao Supabase com retorno fixo',async()=>{
 const f=await fixture();await f.providers[0].onclick();
 const url=new URL(f.routes[0]);assert.equal(url.searchParams.get('provider'),'google');
 assert.equal(url.searchParams.get('redirect_to'),'https://app.example/login.html')
});
