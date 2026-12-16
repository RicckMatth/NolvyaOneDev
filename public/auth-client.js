(()=>{'use strict';
const KEY='nolvya.auth.session';
let configPromise;
function read(){try{return JSON.parse(sessionStorage.getItem(KEY)||'null')}catch{return null}}
function save(data){const s={...data,expires_at:data.expires_at||Math.floor(Date.now()/1000)+(data.expires_in||3600)};sessionStorage.setItem(KEY,JSON.stringify(s));return s}
function clear(){sessionStorage.removeItem(KEY)}
async function config(){if(!configPromise)configPromise=fetch('/api/config',{cache:'no-store'}).then(async r=>{if(!r.ok)throw Error('Configuração do login indisponível.');return r.json()});return configPromise}
async function call(path,{method='GET',body,token}={}){const c=await config();if(!c.configured)throw Error('Login não configurado. Defina SUPABASE_URL e SUPABASE_ANON_KEY no Vercel.');const headers={apikey:c.supabaseAnonKey,Accept:'application/json'};if(body!==undefined)headers['Content-Type']='application/json';if(token)headers.Authorization='Bearer '+token;const r=await fetch(c.supabaseUrl.replace(/\/$/,'')+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});const data=await r.json().catch(()=>({}));if(!r.ok)throw Error(data.msg||data.message||data.error_description||'Não foi possível concluir a solicitação.');return data}
async function session(){let s=read();if(!s?.access_token)throw Error('Entre na sua conta para continuar.');if(s.expires_at<Math.floor(Date.now()/1000)+60){if(!s.refresh_token){clear();throw Error('Sua sessão expirou. Entre novamente.')}try{s=save(await call('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:s.refresh_token}}))}catch(e){clear();throw Error('Sua sessão expirou. Entre novamente.')}}const user=await call('/auth/v1/user',{token:s.access_token});return {session:s,user}}
function originRedirect(){return location.origin+'/login.html'}
window.NolvyaAuth={KEY,read,save,clear,config,call,session,originRedirect};
})();
