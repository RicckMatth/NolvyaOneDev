const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..','public');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
function setup(initial='default'){
  const values=new Map([['nolvya.visual.theme',initial]]),events={};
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
test('workspace acompanha o tema da apresentação e alterna claro e escuro',()=>{
  const {body,picker,events,values}=setup('tech');
  assert.equal(body.dataset.workspaceTheme,'tech');
  assert.equal(body.dataset.scheme,'dark');
  assert.equal(picker.options.length,9);
  picker.value='food';events['picker:change']();
  assert.equal(values.get('nolvya.visual.theme'),'food');
  assert.equal(body.dataset.scheme,'light');
  assert.notEqual(body.style['--nv-surface'],body.style['--nv-ink']);
  values.set('nolvya.visual.theme','games');events.storage({key:'nolvya.visual.theme'});
  assert.equal(body.dataset.workspaceTheme,'games');
  assert.equal(body.dataset.scheme,'dark');
});
test('tema inválido usa Nolvya One e atualização sem projetos é segura',()=>{
  const {body,ui}=setup('inexistente');
  assert.equal(body.dataset.workspaceTheme,'default');
  assert.doesNotThrow(()=>ui.update([]));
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
