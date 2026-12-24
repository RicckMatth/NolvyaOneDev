'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {validateSignup,signup}=require('../lib/account');
const {generate,validateInput,validateOutput}=require('../lib/generation');
const {allowedOrigin}=require('../lib/supabase-server');
const env={SUPABASE_URL:'https://test.supabase.co',SUPABASE_PUBLISHABLE_KEY:'public',APP_URL:'https://app.example',OPENAI_API_KEY:'test-key'};
const valid={name:'Maria',email:'maria@example.org',password:'senha-segura',confirm:'senha-segura',accepted:true};
const req=body=>({headers:{origin:'https://app.example',authorization:'Bearer valid-token'},body});
const json=(data,status=200)=>Response.json(data,{status});
const output={title:'Café',html:'<!doctype html><html><head><title>Café</title></head><body><h1>Café</h1><button>Contato</button></body></html>',css:'body {color: black}',javascript:'',reply:'Criei a página.'};
test('cadastro valida todos os campos antes de chamar Supabase',async()=>{
 let calls=0;
 const r=await signup(req({name:'',email:'ruim',password:'123',confirm:'outra',accepted:false}),{env,fetcher:()=>{calls++;throw Error()}});
 assert.equal(r.status,400);assert.deepEqual(Object.keys(r.body.fields).sort(),['accepted','confirm','email','name','password']);assert.equal(calls,0);
 assert.deepEqual(validateSignup(valid),{});
 assert.equal(allowedOrigin('https://evil.example',env),false);
 await assert.rejects(signup({...req(valid),headers:{origin:'https://evil.example'}},{env}),{status:403})
});
test('cadastro válido cobre confirmação, sessão e e-mail duplicado',async()=>{
 let sent;
 const fetcher=async(url,options)=>{sent={url,body:JSON.parse(options.body)};return json({id:'id',identities:[{}]})};
 const r=await signup(req(valid),{env,fetcher});
 assert.equal(r.body.confirmationRequired,true);assert.match(sent.url,/redirect_to=https%3A%2F%2Fapp.example%2Flogin.html/);
 assert.equal(sent.body.data.nolvya_terms_version,'2026-12-23');assert.equal(sent.body.confirm,undefined);
 const direct=await signup(req(valid),{env,fetcher:async()=>json({access_token:'session',refresh_token:'refresh'})});
 assert.equal(direct.body.session.access_token,'session');
 const duplicate=await signup(req(valid),{env,fetcher:async()=>json({id:'id',identities:[]})});
 assert.equal(duplicate.status,400);
 const weak=await signup(req(valid),{env,fetcher:async()=>json({code:'weak_password'},422)});
 assert.match(weak.body.error,/senha/i);assert.ok(weak.body.fields.password);
 const registered=await signup(req(valid),{env,fetcher:async()=>json({code:'user_already_exists'},422)});
 assert.ok(registered.body.fields.email)
});
test('IA exige sessão e cota e valida resposta estruturada',async()=>{
 const calls=[];
 const fetcher=async(url,options)=>{
  calls.push(url);
  if(url.endsWith('/auth/v1/user'))return json({id:'user'});
  if(url.endsWith('/rpc/nolvya_consume_ai'))return json(true);
  if(url==='https://api.openai.com/v1/responses'){
   const body=JSON.parse(options.body);assert.equal(body.text.format.strict,true);
   assert.equal(options.headers.Authorization,'Bearer test-key');
   return json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(output)}]}]})
  }
  throw Error('unexpected')
 };
 assert.deepEqual(await generate(req({prompt:'Crie uma cafeteria'}),{env,fetcher}),output);
 assert.equal(calls.length,3);
 await assert.rejects(generate({headers:{},body:{prompt:'Crie uma cafeteria'}},{env,fetcher}),{status:401});
 await assert.rejects(generate(req({prompt:'Crie uma cafeteria'}),{env,fetcher:async url=>url.endsWith('/auth/v1/user')?json({id:'u'}):json(false)}),{status:429});
 assert.throws(()=>validateInput({prompt:'curto'}),{status:400});
 assert.throws(()=>validateOutput({...output,html:'<p>incompleto</p>'}),{status:502});
});
test('falhas de configuração e rede são claras',async()=>{
 await assert.rejects(generate(req({prompt:'Crie uma cafeteria'}),{env:{...env,OPENAI_API_KEY:''},fetcher:async()=>json({id:'u'})}),{status:503});
 await assert.rejects(signup(req(valid),{env,fetcher:async()=>{throw Error('offline')}}),{status:502});
});
test('páginas legais e controles têm destinos locais',()=>{
 const fs=require('node:fs'),path=require('node:path'),root=path.join(__dirname,'../public');
 const html=fs.readFileSync(path.join(root,'login.html'),'utf8');
 for(const name of ['termos.html','privacidade.html']){assert.ok(html.includes('/'+name));assert.ok(fs.existsSync(path.join(root,name)))}
 for(const marker of ['data-provider="google"','data-provider="github"','id="accepted"'])assert.ok(html.includes(marker));
});
