'use strict';
const {createSyncStore}=require('../../lib/live-sync');
module.exports=async function(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 const send=(status,body)=>res.status(status).json(body);
 if(req.method!=='POST')return send(405,{error:'Método não permitido.'});
 try{
  const token=/^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization||'')?.[1];
  if(!token)return send(401,{error:'Credencial inválida.'});
  const store=createSyncStore(),body=req.body||{};
  if(body.operation==='poll')return send(200,await store.poll(token,body.identity));
  if(body.operation==='offer')return send(200,await store.offer(token,body.identity,body.file));
  if(body.operation==='ack')return send(200,await store.ack(token,body.id,body.results));
  return send(400,{error:'Operação inválida.'})
 }catch(e){return send(e.status||500,{error:e.status?e.message:'Falha na sincronização.'})}
};
