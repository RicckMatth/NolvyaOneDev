const test=require('node:test'),assert=require('node:assert/strict');
const D=require('../public/data-safety.js');
class Storage{
 constructor(){this.m=new Map();this.fail=false}
 get length(){return this.m.size}
 key(i){return [...this.m.keys()][i]??null}
 getItem(k){return this.m.get(k)??null}
 setItem(k,v){if(this.fail)throw Error('Quota exceeded');this.m.set(k,String(v))}
 removeItem(k){this.m.delete(k)}
}
function locks(){let q=Promise.resolve();return {request(_key,fn){const p=q.then(fn);q=p.catch(()=>{});return p}}}
const p=(id,name)=>({id,name,code:'<main>'+name+'</main>',updated:1});
function store(storage=new Storage(),lock=locks()){return D.createStore({storage,key:'projects.user',locks:lock})}
function cloud(initial=[]){
 const rows=new Map(initial.map(r=>[r.project_id,structuredClone(r)]));let n=10;
 return {rows,async read(id){return structuredClone(rows.get(id)||null)},async write(id,data,version,del){
  const old=rows.get(id);
  if(del){if(!old||old.version!==version)return {ok:false};rows.delete(id);return {ok:true}}
  if(old?old.version!==version:version!==null)return {ok:false};
  const next={project_id:id,project_data:structuredClone(data),version:'v'+(++n)};rows.set(id,next);return {ok:true,version:next.version}
 }};
}
test('JSON inválido é preservado e a recuperação continua disponível após reabrir',async()=>{
 const storage=new Storage();storage.setItem('projects.user','{quebrado');
 const a=store(storage);const s=await a.open();
 assert.equal(storage.getItem('projects.user'),'{quebrado');assert.equal(a.recoveries[0].raw,'{quebrado');
 assert.equal(a.recoveries[0].saved,true);assert.deepEqual(s.projects,[]);
 const b=store(storage);await b.open();assert.ok(b.recoveries.some(r=>r.raw==='{quebrado'));
});
test('sem espaço, dados danificados não são sobrescritos e nuvem não é chamada',async()=>{
 const storage=new Storage();storage.setItem('projects.user.safe-v2','{inválido');storage.fail=true;
 const s=store(storage);assert.ok((await s.open()).storageError);assert.equal(storage.getItem(s.stateKey),'{inválido');
 let called=false;await assert.rejects(s.transact(()=>{called=true}));assert.equal(called,false);assert.equal(s.recoveries[0].raw,'{inválido');
});
test('mescla inicial preserva projetos locais, remotos e divergentes',async()=>{
 const storage=new Storage();storage.setItem('projects.user',JSON.stringify([p('a','local'),p('b','somente local')]));
 const s=store(storage);await s.open();
 const rows=[{project_id:'a',project_data:p('a','remoto'),version:'v1'},{project_id:'c',project_data:p('c','somente nuvem'),version:'v2'}];
 const r=await s.transact(state=>D.reconcileCloud(state,rows,()=> 'copia'));
 assert.equal(r.state.projects.length,4);assert.ok(r.state.projects.some(x=>x.name==='local · cópia'));
 assert.equal(r.state.projects.find(x=>x.id==='a').name,'remoto');assert.ok(r.state.projects.some(x=>x.id==='b'));
 assert.equal(r.state.base.a.version,'v1');assert.equal(storage.getItem('projects.user'),JSON.stringify([p('a','local'),p('b','somente local')]));
});
test('CAS impede sobrescrita entre dispositivos e permite preservar ambas as versões',async()=>{
 const original=p('a','original'),api=cloud([{project_id:'a',project_data:original,version:'v1'}]);
 const state={projects:[p('a','edição local')],base:{a:{version:'v1',hash:await D.hash(original)}},deletions:{}};
 await api.write('a',p('a','outro aparelho'),'v1',false);
 const conflicts=await D.syncCloud(state,api,()=>{});assert.deepEqual(conflicts,['a']);
 assert.equal((await api.read('a')).project_data.name,'outro aparelho');
 await D.resolveKeepBoth(state,'a',await api.read('a'),()=> 'copia');
 assert.equal(state.projects.length,2);assert.ok(state.projects.some(x=>x.name==='edição local · cópia'));
 await D.syncCloud(state,api,()=>{});assert.equal(api.rows.size,2);assert.equal((await api.read('a')).project_data.name,'outro aparelho');
});
test('exclusão usa versão e não apaga edição remota',async()=>{
 const storage=new Storage(),s=store(storage),original=p('a','original');await s.open();
 await s.save([original],[]);
 await s.transact(async state=>{state.base.a={version:'v1',hash:await D.hash(original)}});
 const removed=await s.save([],[original]);assert.equal(removed.state.deletions.a.version,'v1');
 const api=cloud([{project_id:'a',project_data:p('a','mudou'),version:'v2'}]);
 const r=await s.transact((state,write)=>D.syncCloud(state,api,write));assert.deepEqual(r.result,['a']);
 assert.equal((await api.read('a')).project_data.name,'mudou');
 const restored=await s.transact(async state=>D.resolveKeepBoth(state,'a',await api.read('a')));
 assert.equal(restored.state.projects[0].name,'mudou');assert.equal(restored.state.deletions.a,undefined);
});
test('resposta perdida após gravação é reconhecida sem duplicar',async()=>{
 const original=p('a','original'),edited=p('a','editado'),api=cloud([{project_id:'a',project_data:original,version:'v1'}]);
 await api.write('a',edited,'v1',false);
 const state={projects:[edited],base:{a:{version:'v1',hash:await D.hash(original)}},deletions:{}};
 assert.deepEqual(await D.syncCloud(state,api,()=>{}),[]);assert.equal(api.rows.size,1);assert.equal(state.base.a.version,(await api.read('a')).version);
});
test('falha de rede mantém a edição local pendente',async()=>{
 const storage=new Storage(),s=store(storage);await s.open();const edited=p('a','offline');await s.save([edited],[]);
 await assert.rejects(s.transact((state,write)=>D.syncCloud(state,{write:async()=>{throw Error('network')}},write)));
 assert.equal((await s.open()).projects[0].name,'offline');
});
test('abas com edições divergentes mantêm ambas as versões locais',async()=>{
 const storage=new Storage(),lock=locks(),a=store(storage,lock),b=store(storage,lock),old=p('a','original');
 await a.open();await a.save([old],[]);await b.open();
 await a.save([p('a','aba A')],[old]);const r=await b.save([p('a','aba B')],[old]);
 assert.equal(r.state.projects.length,2);assert.ok(r.state.projects.some(x=>x.name==='aba A'));assert.ok(r.state.projects.some(x=>x.name==='aba B · cópia'));
});
test('rascunho de encerramento é recuperado e não aplicado duas vezes',async()=>{
 const storage=new Storage(),s=store(storage);await s.open();s.emergency([],[p('a','rascunho')]);
 assert.equal((await s.open()).projects[0].name,'rascunho');assert.equal((await s.open()).projects.length,1);
});
test('sem Web Locks a nuvem é bloqueada e o diário local preserva alterações',async()=>{
 const storage=new Storage(),s=D.createStore({storage,key:'projects.user',locks:null});await s.open();
 await s.save([p('a','local')],[]);assert.ok([...storage.m.keys()].some(k=>k.includes('.journal.')));
 await assert.rejects(s.transact(()=>{}),/bloqueio seguro/);assert.equal((await s.open()).projects[0].name,'local');
});
test('alteração por aba antiga na chave legada é importada sem substituir a atual',async()=>{
 const storage=new Storage();storage.setItem('projects.user',JSON.stringify([p('a','antigo')]));
 const s=store(storage);await s.open();await s.save([p('a','novo')],[p('a','antigo')]);
 storage.setItem('projects.user',JSON.stringify([p('a','outra aba antiga')]));
 const state=await s.open();assert.ok(state.projects.some(x=>x.name==='novo'));assert.ok(state.projects.some(x=>x.name==='outra aba antiga · cópia'));
});
