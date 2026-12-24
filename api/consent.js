'use strict';
const {TERMS_VERSION}=require('../lib/account');
const {user,request,bearer,jsonBody,requireOrigin,fail,respond,errorResponse}=require('../lib/supabase-server');
module.exports=async(req,res)=>{
 if(req.method!=='POST')return respond(res,405,{error:'Método não permitido.'});
 try{
  requireOrigin(req);const token=bearer(req);await user(token);
  if(jsonBody(req).accepted!==true)fail(400,'Aceite os termos para continuar.');
  const r=await request('/auth/v1/user',{method:'PUT',token,body:{data:{nolvya_terms_version:TERMS_VERSION,nolvya_terms_accepted_at:new Date().toISOString()}}});
  if(!r.ok)fail(502,'Não foi possível registrar o aceite.');
  return respond(res,200,{ok:true})
 }catch(e){return errorResponse(res,e)}
};
