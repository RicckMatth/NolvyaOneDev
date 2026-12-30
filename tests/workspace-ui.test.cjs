const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..','public');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
function setup(initial='default'){
  const values=new Map([['nolvya.workspace.appearance',initial],['nolvya.visual.theme','food']]),events={};
  const store={getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,String(v)),removeItem:k=>values.delete(k)};
  const picker={value:'',options:[],append(o){this.options.push(o)},addEventListener(n,f){events['picker:'+n]=f}};
  const body={dataset:{},style:{setProperty(k,v){this[k]=v}}};
  const document={body,hidden:false,querySelector:s=>s==='#workspaceTheme'?picker:null,querySelectorAll:()=>[],
    getElementById:()=>null,createElement:()=>({}),addEventListener:(n,f)=>events[n]=f};
  const env={document,localStorage:store,sessionStorage:store,matchMedia:()=>({matches:true,addEventListener(){}}),
    addEventListener:(n,f)=>events[n]=f};
  env.window=env;vm.createContext(env);
  vm.runInContext(read('nolvya-themes.js'),env);
  vm.runInContext(read('workspace-ui.js'),env);
  return {body,picker,events,values,ui:env.NolvyaWorkspaceUI};
}
test('três temas do studio são independentes da apresentação e acompanham outras abas',()=>{
  const {body,picker,events,values}=setup('dark');
  assert.equal(body.dataset.workspaceTheme,'dark');assert.equal(body.dataset.scheme,'dark');
  assert.deepEqual(picker.options.map(o=>o.textContent),['Aurora','Claro','Escuro','Alto contraste']);
  picker.value='contrast';events['picker:change']();
  assert.equal(values.get('nolvya.workspace.appearance'),'contrast');assert.equal(values.get('nolvya.visual.theme'),'food');
  values.set('nolvya.workspace.appearance','light');events.storage({key:'nolvya.workspace.appearance'});
  assert.equal(body.dataset.scheme,'light');assert.equal(body.dataset.workspaceTheme,'light');
});
test('tema inválido usa Claro e atualização sem projetos é segura',()=>{
  const {body,ui}=setup('inexistente');
  assert.equal(body.dataset.workspaceTheme,'light');assert.doesNotThrow(()=>ui.update([]));
});
test('controles e recursos do workspace estão ligados à página',()=>{
  const html=read('studio.html'),app=read('app.js');
  for(const id of ['workspaceTheme','workspaceField','workspaceActivity','workspaceProjectMenu','workspaceRenameForm']){
    assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1);
  }
  assert.match(html,/workspace-ui\.css/);assert.match(html,/workspace-ui\.js/);
  assert.match(app,/nv-open-project/);assert.match(app,/data-project-menu/);
  assert.match(read('workspace-ui.css'),/prefers-reduced-motion/);
});

test('sem preferência, Aurora é o padrão sem alterar a chave salva',()=>{const {body,values}=setup('');assert.equal(body.dataset.workspaceTheme,'aurora');assert.equal(values.get('nolvya.workspace.appearance'),'')});
