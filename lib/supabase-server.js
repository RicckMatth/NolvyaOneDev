'use strict';
const fail=(status,message)=>{const e=new Error(message);e.status=status;throw e};
function settings(env=process.env){
 const url=(env.SUPABASE_URL||'').trim().replace(/\/$/,'');
 const key=(env.SUPABASE_PUBLISHABLE_KEY||env.SUPABASE_ANON_KEY||'').trim();
 try{const u=new URL(url);if(u.protocol!=='https:'&&!(u.protocol==='http:'&&u.hostname==='localhost'))throw Error()}catch{fail(503,'O Supabase ainda não foi configurado no servidor.')}
 if(!key)fail(503,'O Supabase ainda não foi configurado no servidor.');
 return {url,key}
}
async function request(path,{env=process.env,fetcher=fetch,method='GET',body,token,timeout=15000}={}){
 const {url,key}=settings(env);let response;
 try{response=await fetcher(url+path,{method,headers:{apikey:key,Accept:'application/json',...(body!==undefined?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(timeout)})}
 catch{fail(502,'Não foi possível conectar ao Supabase. Tente novamente.')}
 const data=await response.json().catch(()=>null);
 return {ok:response.ok,status:response.status,data}
}
async function user(token,options={}){
 if(typeof token!=='string'||!token||token.length>8192)fail(401,'Entre na sua conta para continuar.');
 const r=await request('/auth/v1/user',{...options,token});
 if(!r.ok||!r.data?.id)fail(401,'Sua sessão expirou. Entre novamente.');
 return r.data
}
function bearer(req){return /^Bearer ([^\s]+)$/i.exec(req.headers?.authorization||'')?.[1]||''}
function jsonBody(req){let b=req.body;if(typeof b==='string'){try{b=JSON.parse(b)}catch{fail(400,'JSON inválido.')}}if(!b||typeof b!=='object'||Array.isArray(b))fail(400,'Dados inválidos.');return b}
function respond(res,status,data){res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');return res.status(status).json(data)}
function errorResponse(res,e){return respond(res,e.status||500,{error:e.status?e.message:'Ocorreu uma falha interna. Tente novamente.'})}
function allowedOrigin(origin,env=process.env){
 try{
  const u=new URL(origin);if(u.origin!==origin||u.username||u.password)return false;
  const allowed=[env.APP_URL,env.VERCEL_URL&&'https://'+env.VERCEL_URL,env.VERCEL_PROJECT_PRODUCTION_URL&&'https://'+env.VERCEL_PROJECT_PRODUCTION_URL].filter(Boolean).map(x=>{try{return new URL(x).origin}catch{return ''}});
  return allowed.includes(origin)||(['localhost','127.0.0.1'].includes(u.hostname)&&u.protocol==='http:')
 }catch{return false}
}
function requireOrigin(req,env=process.env){
 const origin=req.headers?.origin;if(!allowedOrigin(origin,env))fail(403,'Origem da solicitação não autorizada.');
 return origin
}
module.exports={fail,settings,request,user,bearer,jsonBody,respond,errorResponse,allowedOrigin,requireOrigin};
