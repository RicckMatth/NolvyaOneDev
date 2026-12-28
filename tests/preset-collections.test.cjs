const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),pub=path.join(root,'public');
const catalog=JSON.parse(fs.readFileSync(path.join(pub,'presets.json'),'utf8'));
const added=catalog.filter(p=>p.collection==='studio-motion-v1');
function run(p){
  const source=JSON.parse(fs.readFileSync(path.join(pub,'preset-data',p.id+'.json'),'utf8'));
  const nodes=new Map(),views=[];
  class Element{
    constructor(tag='div'){this.tag=tag;this.children=[];this.style={setProperty(){}};this.dataset={};this.events={};this.classList={add(){},remove(){},toggle(){}};this.value='';this.textContent='';this.innerHTML='';this.hidden=false;this.elements={name:{value:'',focus(){}},group:{value:''},value:{value:''},state:{value:''}}}
    append(...els){this.children.push(...els)}
    replaceChildren(...els){this.children=els}
    setAttribute(k,v){this[k]=v}
    addEventListener(k,fn){(this.events[k]??=[]).push(fn)}
    emit(k,event={}){for(const fn of this.events[k]||[])fn(event);if(this['on'+k])this['on'+k](event)}
    focus(){} close(){this.open=false} showModal(){this.open=true} scrollIntoView(){}
    getBoundingClientRect(){return {left:0,top:0,width:640,height:400}}
    getContext(){return new Proxy({},{get:()=>()=>{},set:()=>true})}
  }
  for(const m of source.code.matchAll(/\bid="([^"]+)"/g))nodes.set('#'+m[1],new Element());
  for(const m of source.code.matchAll(/data-view="([^"]+)"/g)){const el=new Element('button');el.dataset.view=m[1];views.push(el)}
  const document={
    querySelector(s){assert.ok(nodes.has(s),'Elemento ausente em '+p.id+': '+s);return nodes.get(s)},
    querySelectorAll(s){return s==='[data-view]'?views:[]},
    createElement:t=>new Element(t)
  };
  const storage=new Map();
  const context={document,localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},AbortController,Intl,Date,Math,Set,performance,
    setTimeout:()=>1,clearTimeout(){},setInterval:()=>2,clearInterval(){},requestAnimationFrame:()=>3,cancelAnimationFrame(){},matchMedia:()=>({matches:false}),addEventListener(){}};
  context.window=context;
  vm.runInNewContext(source.js,context,{filename:p.id+'.js',timeout:1000});
  return {source,nodes,storage,views};
}
test('catálogo contém as três coleções e fontes independentes',()=>{
  assert.equal(added.length,24);
  assert.deepEqual(['saas','cafe','game'].map(c=>added.filter(p=>p.category===c).length),[8,5,11]);
  assert.equal(new Set(catalog.map(p=>p.id)).size,catalog.length);
  for(const p of added){const {source}=run(p);assert.equal(source.previewMode,'source');assert.match(source.code,/styles\.css/);assert.match(source.code,/app\.js/);assert.match(p.thumbnail,/^data:image\/svg\+xml;base64,/);assert.ok(source.css.length>1000)}
});
test('SaaS permite criar, editar e excluir registros',()=>{
  const {nodes,storage}=run(added.find(p=>p.id==='saas-orbita'));
  nodes.get('#newRecord').onclick();const form=nodes.get('#recordForm');
  form.elements.name.value='Conta de teste';form.elements.group.value='Direto';form.elements.value.value='42';form.elements.state.value='Ativo';
  form.onsubmit({preventDefault(){}});assert.equal(nodes.get('#metricTotal').textContent,7);assert.ok(storage.size);
  nodes.get('#records').onclick({target:{closest:()=>({dataset:{edit:'7'}})}});
  form.elements.name.value='Conta editada';form.onsubmit({preventDefault(){}});
  nodes.get('#records').onclick({target:{closest:()=>({dataset:{edit:'7'}})}});
  nodes.get('#deleteRecord').onclick();nodes.get('#deleteRecord').onclick();assert.equal(nodes.get('#metricTotal').textContent,6);
});
test('café adiciona itens ao pedido e conclui a demonstração',()=>{
  const {nodes,storage}=run(added.find(p=>p.id==='cafe-aurora'));
  nodes.get('#menuGrid').onclick({target:{closest:()=>({dataset:{item:'0'}})}});
  nodes.get('#quantity').value='2';nodes.get('#orderForm').onsubmit({preventDefault(){}});
  assert.ok(storage.size);nodes.get('#checkout').onclick();
  assert.match(nodes.get('#toast').textContent,/concluído/);
});
test('jogos iniciam e reiniciam seus motores',()=>{
  for(const p of added.filter(p=>p.category==='game')){
    const {nodes}=run(p);nodes.get('#restart').onclick();
    assert.ok(nodes.get('#gameBoard').children.length>0,p.id);
  }
});
test('jogo da velha responde a uma jogada',()=>{
  const {nodes}=run(added.find(p=>p.id==='jogo-velha'));
  const grid=nodes.get('#gameBoard').children[0];
  assert.equal(grid.children.length,9);grid.children[0].emit('click');
  assert.equal(grid.children[0].textContent,'X');assert.ok(grid.children.some(b=>b.textContent==='O'));
});
test('quebra-cabeça contém quinze peças e um espaço',()=>{
  const {nodes}=run(added.find(p=>p.id==='jogo-deslizante'));
  const cells=nodes.get('#gameBoard').children[0].children;
  assert.equal(cells.length,16);
  assert.deepEqual(cells.map(b=>Number(b.textContent)||0).sort((a,b)=>a-b),Array.from({length:16},(_,i)=>i));
});
