'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createSyncStore,validateFiles,sha,syncPath}=require('../lib/live-sync');

function fixture(){
 const tables={nolvya_sync_sessions:[],nolvya_sync_batches:[],nolvya_sync_incoming:[]};
 let time=Date.now();
 const fetcher=async(url,opts)=>{
  const u=new URL(url),table=u.pathname.split('/').pop(),rows=tables[table];
  if(!rows)return new Response('{}',{status:404});
  const q=u.searchParams;
  const matches=row=>[...q].every(([k,v])=>{
   if(['select','order','limit'].includes(k))return true;
   if(v==='is.null')return row[k]==null;
   if(v.startsWith('eq.'))return row[k]===v.slice(3);
   if(v.startsWith('in.('))return v.slice(4,-1).split(',').includes(row[k]);
   return false;
  });
  let result;
  if(opts.method==='POST'){
   const row={created_at:new Date(time).toISOString(),updated_at:new Date(time).toISOString(),...JSON.parse(opts.body)};
   if(table==='nolvya_sync_batches'&&rows.some(r=>r.session_id===row.session_id&&['pending','processing'].includes(r.status)))return new Response('{}',{status:409});
   rows.push(row);result=[row];
  }else if(opts.method==='PATCH'){
   result=rows.filter(matches);for(const row of result)Object.assign(row,JSON.parse(opts.body));
  }else{
   result=rows.filter(matches);if(q.has('limit'))result=result.slice(0,Number(q.get('limit')));
  }
  return Response.json(result);
 };
 return {store:createSyncStore({env:{SUPABASE_URL:'https://test.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'test'},fetcher,now:()=>time}),tables,advance:n=>time+=n};
}
const base='a'.repeat(40),identity={repo:'owner/repo',branch:'main',baseSha:base,codespace:'test-space'};
const file={path:'src/index.html',content:'<p>novo</p>',expectedHash:sha('antigo')};
test('sincronização autenticada, isolada e idempotente',async()=>{
 const {store,tables}=fixture();
 const s=await store.create('user1','owner/repo','main',base,'test-space');
 assert.notEqual(tables.nolvya_sync_sessions[0].token_hash,s.token);
 await assert.rejects(store.status(s.id,'other'),{status:404});
 await assert.rejects(store.poll(s.token,{...identity,branch:'other'}),{status:403});
 const b=await store.enqueue(s.id,'user1',[file]);
 await assert.rejects(store.enqueue(s.id,'user1',[file]),{status:409});
 const poll=await store.poll(s.token,identity);assert.equal(poll.batch.id,b.id);
 assert.equal((await store.poll(s.token,identity)).batch,null);
 await assert.rejects(store.ack(s.token,b.id,[{path:'wrong',status:'applied'}]),{status:400});
 await store.ack(s.token,b.id,[{path:file.path,status:'applied'}]);
 await store.ack(s.token,b.id,[{path:file.path,status:'applied'}]);
 const status=await store.status(s.id,'user1');
 assert.equal(status.batch.results[0].hash,sha(file.content));
 assert.equal(tables.nolvya_sync_batches[0].payload,null);
 await store.close(s.id,'user1');
 await assert.rejects(store.poll(s.token,identity),{status:404});
});
test('lote interrompido pode ser reclamado após a concessão expirar',async()=>{
 const {store,advance}=fixture();
 const s=await store.create('user1','owner/repo','main',base,'test-space');
 const b=await store.enqueue(s.id,'user1',[file]);
 await store.poll(s.token,identity);advance(91000);
 assert.equal((await store.poll(s.token,identity)).batch.id,b.id);
});
test('sessão expira e arquivos sensíveis são bloqueados',async()=>{
 const {store,advance}=fixture();
 for(const p of ['../x','.env','.env.example','.git/config','.github/workflows/x.yml','x/private.pem','a\\b'])assert.equal(syncPath(p),false,p);
 assert.throws(()=>validateFiles([{...file,content:'-----BEGIN PRIVATE KEY-----'}]),{status:400});
 assert.throws(()=>validateFiles([{...file,content:'x'.repeat(131073)}]),{status:413});
 const s=await store.create('user1','owner/repo','main',base,'test-space');
 advance(7200001);await assert.rejects(store.status(s.id,'user1'),{status:404});
});
test('configuração ausente falha sem enviar dados',async()=>{
 const store=createSyncStore({env:{},fetcher:()=>{throw Error('unexpected')}});
 await assert.rejects(store.create('user1','owner/repo','main',base,'test-space'),{status:503});
});

test('alterações do Codespace exigem revisão e isolam a sessão',async()=>{
 const {store,tables}=fixture();const s=await store.create('user1','owner/repo','main',base,'test-space');
 const file={path:'src/index.html',content:'remoto',baseHash:sha('antigo')};
 await assert.rejects(store.offer(s.token,{...identity,branch:'other'},file),{status:403});
 const offered=await store.offer(s.token,identity,file);
 assert.equal((await store.offer(s.token,identity,file)).id,offered.id);
 await assert.rejects(store.offer(s.token,identity,{...file,content:'outro'}),{status:409});
 await assert.rejects(store.incoming(s.id,'other'),{status:404});
 assert.equal((await store.incoming(s.id,'user1')).items[0].content,'remoto');
 await store.resolve(s.id,'user1',offered.id,'accepted');
 assert.equal(tables.nolvya_sync_incoming[0].content,null);
 assert.equal((await store.incoming(s.id,'user1')).items.length,0);
 await assert.rejects(store.offer(s.token,identity,{...file,content:'-----BEGIN PRIVATE KEY-----'}),{status:400});
});
