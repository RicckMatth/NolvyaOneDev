'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const handler=require('../api/public-project');
function response(){return {headers:{},setHeader(k,v){this.headers[k]=v},status(s){this.code=s;return this},json(data){this.data=data;return this}}}
test('link público valida slug e só devolve o snapshot publicado',async()=>{
 const oldFetch=global.fetch,oldUrl=process.env.SUPABASE_URL,oldKey=process.env.SUPABASE_PUBLISHABLE_KEY;
 process.env.SUPABASE_URL='https://test.supabase.co';process.env.SUPABASE_PUBLISHABLE_KEY='public';
 try{
  let calls=0;global.fetch=async(url,options)=>{calls++;assert.match(url,/rpc\/nolvya_read_public$/);assert.equal(JSON.parse(options.body).p_slug,'a'.repeat(32));return Response.json('<html><body>Teste</body></html>')};
  let r=response();await handler({method:'GET',query:{slug:'../x'}},r);assert.equal(r.code,404);assert.equal(calls,0);
  r=response();await handler({method:'GET',query:{slug:'a'.repeat(32)}},r);assert.equal(r.code,200);assert.match(r.data.html,/Teste/);
  global.fetch=async()=>Response.json(null);
  r=response();await handler({method:'GET',query:{slug:'a'.repeat(32)}},r);assert.equal(r.code,404);
 }finally{global.fetch=oldFetch;if(oldUrl===undefined)delete process.env.SUPABASE_URL;else process.env.SUPABASE_URL=oldUrl;if(oldKey===undefined)delete process.env.SUPABASE_PUBLISHABLE_KEY;else process.env.SUPABASE_PUBLISHABLE_KEY=oldKey}
});
