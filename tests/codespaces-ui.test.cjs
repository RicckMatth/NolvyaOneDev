'use strict';
// A small DOM harness exercises the runner without requiring a browser binary.
const {test}=require('node:test'),assert=require('node:assert/strict');
class Element{
 constructor(tag){this.tag=tag;this.children=[];this.attrs={};this.open=false;this._value=''}
 append(...nodes){for(const n of nodes){n.parent=this;this.children.push(n)}}
 replaceChildren(...nodes){this.children=[];this.append(...nodes)}
 setAttribute(k,v){this.attrs[k]=v}
 addEventListener(){}
 get value(){return this._value||((this.tag==='select'&&this.children[0])?this.children[0].value:'')}
 set value(v){this._value=v}
 showModal(){this.open=true}
 close(){this.open=false}
 remove(){if(this.parent)this.parent.children=this.parent.children.filter(n=>n!==this)}
 querySelector(s){return this.find(n=>s.startsWith('[')?Object.hasOwn(n.attrs,s.slice(1,-1)):n.tag===s)}
 find(fn){for(const c of this.children){if(fn(c))return c;const n=c.find(fn);if(n)return n}return null}
}
test('painel consulta ambientes e exige confirmação para criar',async()=>{
 const body=new Element('body');global.document={body,createElement:t=>new Element(t)};
 const runner=require('../public/repo-runner');const calls=[];
 try{
  runner.open({repo:'alice/demo',branch:'main',baseSha:'a'.repeat(40),paths:['public/index.php','database/schema.sql','.devcontainer/devcontainer.json'],canPush:true,
   stage(){},codespaces:async body=>{calls.push(body);if(body.operation==='machines')return {machines:[{name:'basic',label:'2 cores'}]};
    if(body.operation==='list')return {spaces:[{name:'demo-one',state:'Available',branch:'main',webUrl:'https://demo-one.github.dev'}]};
    return {space:{name:'new-one',state:'Queued',branch:'main'}}}});
  await new Promise(r=>setImmediate(r));
  const dialog=body.children[0],create=dialog.find(n=>n.tag==='button'&&n.textContent==='Criar ambiente de desenvolvimento');
  assert.ok(create);assert.equal(create.disabled,true);assert.ok(calls.some(c=>c.operation==='list'));
  const advanced=dialog.find(n=>n.tag==='details');assert.ok(advanced);assert.equal(advanced.open,false);assert.equal(advanced.children[0].textContent,'Ajustes opcionais');
  assert.equal(dialog.find(n=>n.tag==='input'&&n.type==='number').value,'8080');
  assert.ok(dialog.find(n=>n.tag==='button'&&n.textContent==='Abrir prévia no Nolvya'));
  const boxes=[];const walk=n=>{if(n.tag==='input'&&n.type==='checkbox')boxes.push(n);n.children.forEach(walk)};walk(dialog);
  boxes.at(-1).checked=true;boxes.at(-1).onchange();assert.equal(create.disabled,false);
  create.onclick();await new Promise(r=>setImmediate(r));
  assert.ok(calls.some(c=>c.operation==='create'&&c.acknowledgeBilling===true&&c.machine==='basic'&&c.baseSha==='a'.repeat(40)));
 }finally{delete global.document}
});
test('projeto Node sem servidor não prepara nem cria ambiente por engano',async()=>{
 const body=new Element('body');global.document={body,createElement:t=>new Element(t)};
 const runner=require('../public/repo-runner');let staged=false;
 try{
  runner.open({repo:'alice/demo',branch:'main',baseSha:'a'.repeat(40),paths:['package.json','vercel.json','api/index.js'],canPush:true,
   load:async()=>JSON.stringify({scripts:{test:'node --test',build:'node build.js'}}),stage:()=>{staged=true},
   codespaces:async b=>b.operation==='machines'?{machines:[{name:'basic',label:'2 cores'}]}:{spaces:[]}});
  await new Promise(r=>setImmediate(r));
  const dialog=body.children[0],prep=dialog.find(n=>n.textContent==='Preparar e revisar configuração');
  const create=dialog.find(n=>n.textContent==='Criar ambiente de desenvolvimento');
  assert.equal(prep.disabled,true);assert.equal(create.disabled,true);
  assert.ok(dialog.find(n=>n.textContent?.includes('Nenhum script dev ou start')));
  assert.equal(staged,false);
 }finally{delete global.document}
});

