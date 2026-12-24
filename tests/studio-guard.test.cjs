'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
test('Studio redireciona ao login sem sessão',async()=>{
 const nodes=new Map(),redirects=[];let cleared=false;
 const document={body:{inert:false},querySelector(s){if(!nodes.has(s))nodes.set(s,{addEventListener(){},classList:{add(){},remove(){},toggle(){}}});return nodes.get(s)},querySelectorAll(){return []},addEventListener(){}};
 const location={replace:p=>redirects.push(p)};
 const window={NolvyaAuth:{session:async()=>{throw Error('Sem sessão')},clear:()=>{cleared=true}},addEventListener(){}};
 vm.runInNewContext(fs.readFileSync(require.resolve('../public/app.js'),'utf8'),{
  window,document,location,console:{error(){}},setTimeout,clearTimeout,URL,URLSearchParams,Date,Math
 });
 await new Promise(r=>setImmediate(r));
 assert.deepEqual(redirects,['/login.html']);assert.equal(cleared,true)
});
