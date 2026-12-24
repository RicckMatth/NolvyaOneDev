'use strict';
const {generate}=require('../lib/generation');
const {respond,errorResponse}=require('../lib/supabase-server');
module.exports=async(req,res)=>{
 if(req.method!=='POST')return respond(res,405,{error:'Método não permitido.'});
 try{return respond(res,200,await generate(req))}catch(e){return errorResponse(res,e)}
};
