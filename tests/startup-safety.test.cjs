const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const app=fs.readFileSync(require.resolve('../public/app.js'),'utf8'),authJs=fs.readFileSync(require.resolve('../public/auth.js'),'utf8');
const tick=()=>new Promise(r=>setImmediate(r));
class Node{
 constructor(){this.children=[];this.value='';this.textContent='';this.dataset={};this.style={};this.classList={add(){},remove(){},toggle(){},contains(){return false}}}
 remove(){} insertBefore(){} replaceChildren(){} addEventListener(){} querySelectorAll(){return []} querySelector(){return new Node()} append(){} setAttribute(){} focus(){}
}
function page(auth,fetch){
 const nodes=new Map(),redirects=[],storage=new Map(),document={body:new Node(),querySelector(s){if(!nodes.has(s))nodes.set(s,new Node());return nodes.get(s)},querySelectorAll(){return []},addEventListener(){},createElement(){return new Node()}};
 const context={document,NolvyaAuth:auth,NolvyaDataSafety:require('../public/data-safety.js'),fetch,
  localStorage:{get length(){return storage.size},key(i){return [...storage.keys()][i]},getItem(k){return storage.get(k)??null},setItem(k,v){storage.set(k,v)}},
  navigator:{locks:{request:(_k,fn)=>fn()}},location:{replace:p=>redirects.push(p),reload(){},search:'',hash:'',pathname:'/login.html'},
  addEventListener(){},setTimeout:()=>1,clearTimeout(){},URLSearchParams,console:{error(){},log(){}},Date,Math,Promise,JSON};
 context.window=context;return {context,nodes,redirects,document};
}
test('falha de rede na inicialização oferece retry sem sair',async()=>{
 let clears=0;const auth={session:async()=>{throw Error('network')},isAuthError:()=>false,clear:()=>clears++};
 const p=page(auth,async()=>{throw Error('network')});vm.runInNewContext(app,p.context);await tick();
 assert.equal(clears,0);assert.deepEqual(p.redirects,[]);assert.equal(p.nodes.get('#confirmOkay').textContent,'Tentar novamente');
});
test('sessão comprovadamente inválida redireciona apenas após invalidar a sessão correspondente',async()=>{
 let invalidated=0;const auth={session:async()=>{throw Error('expired')},isAuthError:()=>true,invalidate:()=>{invalidated++;return true}};
 const p=page(auth,async()=>{});vm.runInNewContext(app,p.context);await tick();
 assert.equal(invalidated,1);assert.deepEqual(p.redirects,['/login.html']);
});
test('falha ao carregar presets não apaga sessão nem projetos',async()=>{
 let invalidated=0;const auth={session:async()=>({user:{id:'u',email:'u@test'}}),db:async()=>[],isAuthError:()=>false,invalidate:()=>invalidated++};
 const p=page(auth,async()=>{throw Error('network')});vm.runInNewContext(app,p.context);await tick();await tick();
 assert.equal(invalidated,0);assert.deepEqual(p.redirects,[]);assert.equal(p.nodes.get('#confirmOkay').textContent,'Tentar novamente');
});
test('migração ausente pausa a nuvem sem encerrar a sessão',async()=>{
 let invalidated=0;const auth={session:async()=>({user:{id:'u',email:'u@test'}}),isAuthError:()=>false,invalidate:()=>invalidated++,
  db:async path=>{if(path.startsWith('nolvya_entitlements'))return [{cloud_storage_enabled:true}];throw Object.assign(Error('column version does not exist'),{code:'42703'})}};
 const p=page(auth,async()=>({ok:true,json:async()=>[]}));vm.runInNewContext(app,p.context);await tick();await tick();
 assert.equal(invalidated,0);assert.deepEqual(p.redirects,[]);assert.equal(p.nodes.get('#confirmOkay').textContent,'Tentar novamente');
});
test('login mantém sessão em falha de configuração e habilita retry',async()=>{
 let cleared=0;const auth={config:async()=>{throw Error('network')},read:()=>({access_token:'x'}),clear:()=>cleared++};
 const p=page(auth,async()=>{});p.context.history={replaceState(){}};
 vm.runInNewContext(authJs,p.context);await tick();
 assert.equal(cleared,0);assert.equal(p.nodes.get('#submit').type,'button');assert.match(p.nodes.get('#submit').innerHTML,/Tentar novamente/);
});
