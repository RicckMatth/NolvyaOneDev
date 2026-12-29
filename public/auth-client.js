(()=>{'use strict';
const KEY='nolvya.auth.session',OUT=KEY+'.signed-out',LOCK=KEY+'.refresh',FALLBACK=KEY+'.tab-only';
let configPromise,temporary=null;
class AuthError extends Error{constructor(message,code='session_missing'){super(message);this.code=code;this.authFailure=true}}
function read(){
 try{if(sessionStorage.getItem(FALLBACK))return JSON.parse(sessionStorage.getItem(KEY)||'null')}catch{}
 try{
  const raw=localStorage.getItem(KEY);
  if(raw)return JSON.parse(raw);
  if(localStorage.getItem(OUT))return null;
  const old=sessionStorage.getItem(KEY);
  if(old){const s=JSON.parse(old);try{localStorage.setItem(KEY,old);sessionStorage.removeItem(KEY)}catch{}return s}
 }catch{}
 try{return temporary||JSON.parse(sessionStorage.getItem(KEY)||'null')}catch{return temporary}
}
function save(data){
 if(typeof data?.access_token!=='string'||!data.access_token)throw Error('Resposta de login inválida. Tente novamente.');
 const s={access_token:data.access_token,refresh_token:data.refresh_token,expires_at:data.expires_at||Math.floor(Date.now()/1000)+(data.expires_in||3600)};
 if(data.user?.id)s.user={id:data.user.id};
 temporary=s;
 try{localStorage.setItem(KEY,JSON.stringify(s));localStorage.removeItem(OUT);sessionStorage.removeItem(KEY);sessionStorage.removeItem(FALLBACK)}
 catch{
  try{sessionStorage.setItem(KEY,JSON.stringify(s));sessionStorage.setItem(FALLBACK,'1')}
  catch{throw Error('O navegador bloqueou o armazenamento da sessão. Habilite-o e tente novamente.')}
 }
 return s;
}
function clear(){
 temporary=null;
 try{localStorage.setItem(OUT,String(Date.now()));localStorage.removeItem(KEY)}catch{}
 try{sessionStorage.removeItem(KEY);sessionStorage.removeItem(FALLBACK)}catch{}
}
function isAuthError(e){return e?.authFailure===true}
function invalidate(e){
 if(!isAuthError(e)||(read()?.access_token||null)!==(e.sessionToken||null))return false;
 clear();return true
}
function authFailure(status,data,path){
 if(status!==400&&status!==401&&status!==403)return false;
 const code=String(data?.code||data?.error_code||data?.error||'').toLowerCase();
 const msg=String(data?.msg||data?.message||data?.error_description||'');
 const known=/^(invalid_grant|refresh_token_not_found|refresh_token_already_used|session_not_found|session_expired|bad_jwt|jwt_expired|user_not_found|user_banned)$/;
 return known.test(code)||(/\/auth\/v1\/(user|token)/.test(path)&&
  /invalid refresh token|refresh token (?:not found|already used|expired)|session (?:not found|expired)|invalid jwt|jwt (?:expired|invalid)|invalid claim:.*exp|user from sub claim.*not found/i.test(msg));
}
async function request(url,options={}){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
 try{
  const r=await fetch(url,{...options,signal:controller.signal});
  const data=await r.json().catch(()=>({}));return {r,data}
 }finally{clearTimeout(timer)}
}
async function config(){
 if(!configPromise)configPromise=request('/api/config',{cache:'no-store'}).then(({r,data})=>{if(!r.ok)throw Error('Configuração do login indisponível.');if(!data.configured)configPromise=null;return data}).catch(e=>{configPromise=null;throw e});
 return configPromise;
}
async function call(path,{method='GET',body,token}={}){
 const c=await config();if(!c.configured)throw Error('Login não configurado.');
 const headers={apikey:c.supabaseAnonKey,Accept:'application/json'};
 if(body!==undefined)headers['Content-Type']='application/json';if(token)headers.Authorization='Bearer '+token;
 const {r,data}=await request(c.supabaseUrl.replace(/\/$/,'')+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});
 if(!r.ok){
  const msg=data.msg||data.message||data.error_description||'Não foi possível concluir a solicitação.';
  if(authFailure(r.status,data,path))throw new AuthError(msg,data.code||data.error_code||'invalid_session');
  const e=Error(msg);e.status=r.status;e.code=data.code||data.error_code||'';throw e;
 }
 return data;
}
let refreshPromise;
async function refresh(force=false){
 const task=async()=>{
  const s=read();if(!s?.access_token)throw new AuthError('Entre na sua conta para continuar.');
  if(!force&&s.expires_at>=Math.floor(Date.now()/1000)+60)return s;
  if(!s.refresh_token)throw new AuthError('Sua sessão expirou. Entre novamente.');
  try{
   const next=await call('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:s.refresh_token}});
   // Do not resurrect a session signed out while the request was in flight.
   const current=read();if(!current?.access_token)throw new AuthError('Sessão encerrada.');
   if(current.refresh_token!==s.refresh_token)return current;
   return save(next);
  }catch(e){
   const newer=read();
   if(newer?.refresh_token&&newer.refresh_token!==s.refresh_token)return newer;
   if(!globalThis.navigator?.locks?.request&&isAuthError(e)&&/already.used/i.test((e.code||'')+' '+e.message))
    throw Error('A sessão pode estar sendo renovada em outra aba. Tente novamente.');
   throw e;
  }
 };
 if(globalThis.navigator?.locks?.request)return navigator.locks.request(LOCK,task);
 return task();
}
async function accessToken(){
 const s=read();if(!s?.access_token)throw new AuthError('Entre na sua conta para continuar.');
 if(s.expires_at>=Math.floor(Date.now()/1000)+60)return s.access_token;
 if(!refreshPromise)refreshPromise=refresh().finally(()=>refreshPromise=null);
 return (await refreshPromise).access_token;
}
async function session(){
 for(let attempt=0;attempt<2;attempt++){
  let token=read()?.access_token||null;
  try{
   token=await accessToken();
   let user;
   try{user=await call('/auth/v1/user',{token})}
   catch(e){
    if(!isAuthError(e))throw e;
    const s=await refresh(true);token=s.access_token;
    user=await call('/auth/v1/user',{token})
   }
   if(read()?.access_token!==token)continue;
   if(typeof user?.id!=='string'||!user.id)throw Error('Resposta de sessão inválida. Tente novamente.');
   return {session:read(),user}
  }catch(e){
   if(!isAuthError(e))throw e;
   if(attempt===0&&(read()?.access_token||null)!==token)continue;
   e.sessionToken=token;throw e
  }
 }
 throw Error('A sessão mudou em outra aba. Tente novamente.');
}
function tokenSubject(token){
 try{return JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).sub||null}catch{return null}
}
async function db(path,{method='GET',body,prefer,userId}={}){
 const c=await config(),token=await accessToken(),headers={apikey:c.supabaseAnonKey,Authorization:'Bearer '+token,Accept:'application/json'};
 // The server verifies the JWT. Binding requests to the verified workspace
 // identity prevents a tab from sending old-account data with a new token.
 if(userId&&tokenSubject(token)!==userId)throw Error('A conta mudou em outra aba. Reabra o workspace.');
 if(body!==undefined)headers['Content-Type']='application/json';if(prefer)headers.Prefer=prefer;
 const {r,data}=await request(c.supabaseUrl.replace(/\/$/,'')+'/rest/v1/'+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});
 if(!r.ok){const e=Error(data?.message||data?.error_description||'Falha ao acessar o banco de dados.');e.code=data?.code||'';e.status=r.status;throw e}
 return data;
}
if(typeof window!=='undefined')window.addEventListener('storage',e=>{
 if(e.key===KEY||e.key===OUT){
  temporary=null;try{sessionStorage.removeItem(FALLBACK);sessionStorage.removeItem(KEY)}catch{}
  window.dispatchEvent(new Event('nolvya-auth-change'))
 }
});
function originRedirect(){return location.origin+'/login.html'}
window.NolvyaAuth={KEY,read,save,clear,config,call,session,accessToken,db,originRedirect,isAuthError,invalidate,AuthError};
})();
