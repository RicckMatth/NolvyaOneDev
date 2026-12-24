'use strict';
const {fail,request,requireOrigin,jsonBody}=require('./supabase-server');
const TERMS_VERSION='2026-12-23';
function validateSignup(b){
 const errors={};
 if(typeof b.name!=='string'||!b.name.trim()||b.name.trim().length>100)errors.name='Informe seu nome, com até 100 caracteres.';
 if(typeof b.email!=='string'||b.email.length>254||! /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email.trim()))errors.email='Informe um e-mail válido.';
 if(typeof b.password!=='string'||b.password.length<8||b.password.length>128)errors.password='Use uma senha de 8 a 128 caracteres.';
 if(typeof b.confirm!=='string'||b.confirm!==b.password)errors.confirm='As senhas precisam ser iguais.';
 if(b.accepted!==true)errors.accepted='Aceite os Termos de Uso e a Política de Privacidade.';
 return errors
}
function authError(r){
 const code=r.data?.code||'',msg=String(r.data?.msg||r.data?.message||r.data?.error_description||'');
 if(/already|registered|exists/i.test(code+' '+msg))return 'Este e-mail já está cadastrado. Entre ou recupere sua senha.';
 if(/weak|password/i.test(code+' '+msg))return 'A senha foi recusada pelo Supabase. Use uma senha mais forte.';
 if(r.status===429)return 'Muitas tentativas. Aguarde e tente novamente.';
 return 'Não foi possível criar a conta. Confira os dados e tente novamente.'
}
async function signup(req,{env=process.env,fetcher=fetch}={}){
 const origin=requireOrigin(req,env),b=jsonBody(req),errors=validateSignup(b);
 if(Object.keys(errors).length)return {status:400,body:{error:'Revise os campos indicados.',fields:errors}};
 const r=await request('/auth/v1/signup?redirect_to='+encodeURIComponent(origin+'/login.html'),{
  env,fetcher,method:'POST',body:{email:b.email.trim().toLowerCase(),password:b.password,
   data:{full_name:b.name.trim(),nolvya_terms_version:TERMS_VERSION,nolvya_terms_accepted_at:new Date().toISOString()}}
 });
 if(!r.ok){
  const error=authError(r),fields={};
  if(/já está cadastrado/i.test(error))fields.email=error;
  if(/senha foi recusada/i.test(error))fields.password=error;
  return {status:r.status===429?429:400,body:{error,...(Object.keys(fields).length?{fields}:{})}}
 }
 const identities=r.data?.user?.identities||r.data?.identities;
 if(Array.isArray(identities)&&identities.length===0)
  return {status:400,body:{error:'Este e-mail já pode estar cadastrado. Tente entrar ou recuperar a senha.',fields:{email:'Tente entrar ou recuperar a senha.'}}};
 return {status:200,body:r.data?.access_token?{session:r.data}:{confirmationRequired:true}}
}
module.exports={TERMS_VERSION,validateSignup,signup,authError};
