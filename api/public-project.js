'use strict';
const {request,respond,errorResponse}=require('../lib/supabase-server');
module.exports=async(req,res)=>{
 if(req.method!=='GET')return respond(res,405,{error:'Método não permitido.'});
 const slug=req.query?.slug;
 if(typeof slug!=='string'||!/^[a-f0-9]{32}$/.test(slug))return respond(res,404,{error:'Projeto não encontrado.'});
 try{
  const r=await request('/rest/v1/rpc/nolvya_read_public',{method:'POST',body:{p_slug:slug}});
  if(!r.ok)throw Object.assign(Error('Publicação indisponível.'),{status:503});
  if(typeof r.data!=='string')return respond(res,404,{error:'Projeto não encontrado.'});
  return respond(res,200,{html:r.data})
 }catch(e){return errorResponse(res,e)}
};
