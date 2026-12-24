'use strict';
const {signup}=require('../lib/account');
const {respond,errorResponse}=require('../lib/supabase-server');
module.exports=async(req,res)=>{
 if(req.method!=='POST')return respond(res,405,{error:'Método não permitido.'});
 try{const r=await signup(req);return respond(res,r.status,r.body)}catch(e){return errorResponse(res,e)}
};
