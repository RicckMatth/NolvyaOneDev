'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
class Element {
 constructor(tag){this.tag=tag;this.children=[];this.value='';this.textContent='';this.open=false}
 append(...nodes){this.children.push(...nodes);if(this.tag==='select'&&!this.value&&nodes.length)this.value=nodes[0].value}
 replaceChildren(...nodes){this.children=[];this.value='';this.append(...nodes)}
 get options(){return this.children}
 setAttribute(){}
 addEventListener(){}
 showModal(){this.open=true}
 close(){this.open=false}
 remove(){}
}
test('consultas desaceleram no editor ocioso e retomam ao editar',async()=>{
 const timers=new Map();let seq=0,calls=0;
 const document={body:new Element('body'),createElement:t=>new Element(t)};
 const context={document,window:{},location:{origin:'https://example.com'},navigator:{},
  setTimeout:(fn,delay)=>{const id=++seq;timers.set(id,{fn,delay});return id},
  clearTimeout:id=>timers.delete(id),TextEncoder,Date};
 vm.runInNewContext(fs.readFileSync(require.resolve('../public/live-sync-ui.js'),'utf8'),context);
 const controller=context.window.NolvyaLiveSync.attach({repo:'a/b',branch:'main',baseSha:'a'.repeat(40),
  codespaces:async()=>({spaces:[{name:'space',state:'Available'}]}),
  api:async(_,body)=>{
   if(body.operation==='create')return {id:'session',token:'token'};
   if(body.operation==='status'){calls++;return {lastSeen:new Date().toISOString(),batch:null}}
   return {ok:true}
  },edits:()=>[],tree:()=>[],notice:()=>{}});
 const panel=document.body.children[0],wrap=panel.children[0],row=wrap.children.at(-1);
 const [start,stop]=row.children;
 const next=async()=>{assert.equal(timers.size,1);const [id,t]=timers.entries().next().value;timers.delete(id);t.fn();await new Promise(setImmediate);return t.delay};
 await controller.open();await start.onclick();
 assert.equal(await next(),0);
 assert.equal(await next(),15000);
 assert.equal(await next(),30000);
 assert.equal(await next(),60000);
 assert.equal([...timers.values()][0].delay,120000);
 controller.changed();assert.equal(await next(),1200);
 assert.equal(calls,5);
 await stop.onclick();assert.equal(timers.size,0);
 await controller.dispose();
});
