const {test}=require('node:test'),assert=require('node:assert/strict'),D=require('../public/data-safety.js');
const make=(text)=>({id:'projeto',name:'Estúdio',code:'<h1>'+text+'</h1>',css:'a{}',js:''});
const row=(p,version)=>({project_id:p.id,project_data:p,version});
async function state(local=make('original'),base=make('original')){return {projects:[local],base:{projeto:{version:'v1',hash:await D.hash(base)}},deletions:{}}}
class Storage{constructor(){this.m=new Map;this.fail=false}get length(){return this.m.size}key(i){return [...this.m.keys()][i]??null}getItem(k){return this.m.get(k)??null}setItem(k,v){if(this.fail)throw Error('Quota');this.m.set(k,String(v))}removeItem(k){this.m.delete(k)}}
const locks={request:(_key,fn)=>fn()};
test('1 · remoto mudou e local está limpo: adota remoto sem gerar cópia ou conflito',async()=>{
 const old=make('original'),remote=make('remoto'),s=await state(old);
 const r=await D.reconcileCloud(s,[row(remote,'v2')],()=> 'copy');
 assert.deepEqual(s.projects,[remote]);assert.deepEqual(r.copies,[]);assert.deepEqual(r.conflicts,[]);assert.deepEqual(s.base.projeto,{version:'v2',hash:await D.hash(remote)});
});
test('2 · exclusão remota limpa é adotada e cópia recuperável persiste após reabrir, sem reenvio',async()=>{
 const storage=new Storage(),key='projects.user',s0=await state();
 storage.setItem(key+'.safe-v2',JSON.stringify({format:2,...s0,legacyHash:null,seen:[]}));
 const s=D.createStore({storage,key,locks});const r=await s.transact(item=>D.reconcileCloud(item,[],()=> 'backup'));
 assert.equal(r.state.projects.length,0);assert.deepEqual(r.result.conflicts,[]);assert.equal(r.state.base.projeto,undefined);assert.equal(r.state.cloudRecoveries.length,1);assert.deepEqual(r.state.cloudRecoveries[0].data,make('original'));
 const reopened=await D.createStore({storage,key,locks}).open();assert.equal(reopened.cloudRecoveries.length,1);assert.equal(reopened.projects.length,0);
 let writes=0;assert.deepEqual(await D.syncCloud(reopened,{write:async()=>{writes++;throw Error('não deve subir recuperação')}},()=>{}),[]);assert.equal(writes,0);
 const restored=D.restoreCloudRecovery(reopened,reopened.cloudRecoveries[0].id,()=> 'recovered');assert.equal(restored.id,'p-recovered');assert.equal(restored.code,make('original').code);assert.equal(reopened.projects.length,1);assert.equal(reopened.cloudRecoveries.length,1);
});
test('2b · excluído remotamente com edição local: preserva projeto e exige resolução; sem base é projeto novo',async()=>{
 const edited=make('local alterado'),s=await state(edited);
 const r=await D.reconcileCloud(s,[]);assert.deepEqual(s.projects,[edited]);assert.deepEqual(r.conflicts,['projeto']);
 const newProject={projects:[edited],base:{},deletions:{}};assert.deepEqual((await D.reconcileCloud(newProject,[])).conflicts,[]);assert.deepEqual(newProject.projects,[edited]);
});
test('2c · falha na gravação não remove a única cópia persistida',async()=>{
 const storage=new Storage(),key='projects.user',s0=await state();const raw=JSON.stringify({format:2,...s0,legacyHash:null,seen:[]});storage.setItem(key+'.safe-v2',raw);
 const s=D.createStore({storage,key,locks});await assert.rejects(s.transact(async item=>{await D.reconcileCloud(item,[],()=> 'backup');storage.fail=true}));
 storage.fail=false;assert.deepEqual(JSON.parse(storage.getItem(key+'.safe-v2')).projects,[make('original')]);
});

