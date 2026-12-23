(()=>{
 'use strict';
 const $=s=>document.querySelector(s),form=$('#authForm'),message=$('#message'),email=$('#email'),password=$('#password');
 const TERMS='2026-12-23',OAUTH='nolvya.oauth.intent';
 let mode=new URLSearchParams(location.search).get('mode')==='signup'?'signup':'login',ready=false,busy=false,recoveryToken='',candidate=null,checkEmail=false;
 function say(text,kind=''){message.textContent=text;message.className='message '+kind;message.hidden=false}
 function authMessage(err){
  const msg=String(err?.message||'');
  if(/invalid login credentials|invalid.*credentials/i.test(msg))return 'E-mail ou senha incorretos. Confira os dados ou recupere sua senha.';
  if(/email not confirmed/i.test(msg))return 'Confirme seu e-mail pelo link enviado antes de entrar.';
  if(/rate limit|too many requests/i.test(msg))return 'Muitas tentativas. Aguarde um pouco e tente novamente.';
  if(/failed to fetch|networkerror|load failed/i.test(msg))return 'Não foi possível conectar ao serviço. Confira sua conexão e tente novamente.';
  return msg||'Não foi possível concluir. Tente novamente.'
 }
 function clearErrors(){for(const id of ['name','email','password','confirm','accepted']){const e=$('#'+id);e.removeAttribute('aria-invalid');$('#'+id+'Error').textContent=''}}
 function errors(fields){clearErrors();let first;
  for(const [id,msg] of Object.entries(fields)){const input=$('#'+id),out=$('#'+id+'Error');if(!input||!out)continue;input.setAttribute('aria-invalid','true');out.textContent=msg;first||=input}
  first?.focus();return !!first
 }
 function validate(){
  const e={},mail=email.value.trim(),pass=password.value;
  if(mode==='signup'&&!$('#name').value.trim())e.name='Informe seu nome.';
  if(mode!=='recovery'&&mode!=='consent'&&(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)||mail.length>254))e.email='Informe um e-mail válido.';
  if(mode!=='consent'&&(!pass||(['signup','recovery'].includes(mode)&&pass.length<8)))e.password=mode==='login'?'Informe sua senha.':'Use pelo menos 8 caracteres.';
  if(['signup','recovery'].includes(mode)&&pass!==$('#confirm').value)e.confirm='As senhas precisam ser iguais.';
  if(['signup','consent'].includes(mode)&&!$('#accepted').checked)e.accepted='Aceite os termos e a política para continuar.';
  return e
 }
 function render(){
  const signup=mode==='signup',recovery=mode==='recovery',consent=mode==='consent';
  $('#nameWrap').hidden=!signup;$('#name').required=signup;
  $('#emailWrap').hidden=recovery||consent;email.required=!recovery&&!consent;
  $('#passwordWrap').hidden=consent;password.required=!consent;
  $('#confirmWrap').hidden=!(signup||recovery);$('#confirm').required=signup||recovery;
  $('#termsWrap').hidden=!(signup||consent);$('#accepted').required=signup||consent;
  $('#forgot').hidden=mode!=='login';$('#switchText').hidden=recovery||consent;
  $('#socialArea').hidden=recovery||consent||checkEmail;form.hidden=checkEmail;$('#checkEmail').hidden=!checkEmail;
  $('#title').textContent=consent?'Revise os termos.':recovery?'Crie uma nova senha.':signup?'Crie seu espaço.':'Entre no seu espaço.';
  $('#subtitle').textContent=consent?'Aceite os termos para continuar ao Studio.':recovery?'Escolha uma senha nova para proteger sua conta.':signup?'Campos com * são obrigatórios.':'Acesse seus projetos e continue de onde parou.';
  $('#submit').textContent=consent?'Aceitar e continuar':recovery?'Salvar nova senha':signup?'Criar minha conta':'Entrar';
  if(!recovery&&!consent)$('#switchText').innerHTML=signup?'Já tem uma conta? <button id="switch" type="button">Entrar</button>':'Ainda não tem conta? <button id="switch" type="button">Criar conta</button>';
  $('#switch')?.addEventListener('click',()=>{mode=signup?'login':'signup';checkEmail=false;message.hidden=true;clearErrors();render()});
  password.autocomplete=signup||recovery?'new-password':'current-password';$('#confirm').autocomplete='new-password';
  setBusy(busy)
 }
 function setBusy(v){busy=v;$('#submit').disabled=v||!ready;$('#forgot').disabled=v||!ready;document.querySelectorAll('[data-provider]').forEach(b=>b.disabled=v||!ready)}
 async function post(path,body,token){
  const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
  const d=await r.json().catch(()=>({}));if(!r.ok){const e=Error(d.error||'Não foi possível concluir a solicitação.');e.fields=d.fields;throw e}return d
 }
 async function finishOAuth(session){
  const user=await NolvyaAuth.call('/auth/v1/user',{token:session.access_token});
  const intent=sessionStorage.getItem(OAUTH);sessionStorage.removeItem(OAUTH);
  if(user.user_metadata?.nolvya_terms_version!==TERMS){
   if(intent==='accepted'){await post('/api/consent',{accepted:true},session.access_token)}
   else{candidate=session;mode='consent';$('#accepted').checked=false;render();say('Para continuar com sua conta social, revise e aceite os termos.');return}
  }
  NolvyaAuth.save(session);location.replace('/studio.html')
 }
 async function init(){
  try{
   const c=await NolvyaAuth.config();if(!c.configured){say('O login ainda não foi configurado no servidor.','error');return}
   ready=true;
   const hash=new URLSearchParams(location.hash.slice(1)),query=new URLSearchParams(location.search);
   if(hash.get('error')||query.get('error')){sessionStorage.removeItem(OAUTH);history.replaceState(null,'',location.pathname);say('O login social foi cancelado ou falhou. Tente novamente.','error');return}
   const access=hash.get('access_token');
   if(access){
    const session={access_token:access,refresh_token:hash.get('refresh_token')||'',expires_in:Number(hash.get('expires_in'))||3600};
    history.replaceState(null,'',location.pathname+location.search);
    if(hash.get('type')==='recovery'){await NolvyaAuth.call('/auth/v1/user',{token:access});recoveryToken=access;mode='recovery';say('Link validado. Escolha sua nova senha.','success');return}
    const user=await NolvyaAuth.call('/auth/v1/user',{token:access});
    if(sessionStorage.getItem(OAUTH)||['google','github'].includes(user.app_metadata?.provider)){await finishOAuth(session);return}
    NolvyaAuth.save(session);location.replace('/studio.html');return
   }
  }catch(e){NolvyaAuth.clear();say(authMessage(e),'error')}finally{render()}
 }
 $('#togglePassword').onclick=()=>{password.type=password.type==='password'?'text':'password';$('#togglePassword').setAttribute('aria-label',password.type==='password'?'Mostrar senha':'Ocultar senha')};
 $('#forgot').onclick=async()=>{
  if(busy||!ready)return;const value=email.value.trim();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)){errors({email:'Informe um e-mail válido.'});return}
  setBusy(true);try{await NolvyaAuth.call('/auth/v1/recover?redirect_to='+encodeURIComponent(NolvyaAuth.originRedirect()),{method:'POST',body:{email:value}});say('Se houver uma conta, enviaremos um link de recuperação.','success')}catch(e){say(authMessage(e),'error')}finally{setBusy(false)}
 };
 document.querySelectorAll('[data-provider]').forEach(b=>b.onclick=async()=>{
  if(busy||!ready)return;
  if(mode==='signup'&&!$('#accepted').checked){errors({accepted:'Aceite os termos antes de criar a conta.'});return}
  setBusy(true);
  try{
   const c=await NolvyaAuth.config();sessionStorage.setItem(OAUTH,mode==='signup'?'accepted':'login');
   const url=new URL(c.supabaseUrl.replace(/\/$/,'')+'/auth/v1/authorize');url.searchParams.set('provider',b.dataset.provider);url.searchParams.set('redirect_to',NolvyaAuth.originRedirect());location.assign(url.href)
  }catch(e){sessionStorage.removeItem(OAUTH);say(authMessage(e),'error');setBusy(false)}
 });
 $('#backLogin').onclick=()=>{checkEmail=false;mode='login';password.value='';message.hidden=true;clearErrors();render()};
 form.addEventListener('input',e=>{const id=e.target.id;if(!id)return;e.target.removeAttribute('aria-invalid');const out=$('#'+id+'Error');if(out)out.textContent=''});
 form.onsubmit=async e=>{
  e.preventDefault();if(!ready||busy)return;
  if(errors(validate()))return;
  const pass=password.value,mail=email.value.trim().toLowerCase();setBusy(true);$('#submit').textContent='Aguarde…';message.hidden=true;
  try{
   if(mode==='consent'){
    if(!candidate)throw Error('Entre novamente para continuar.');
    await post('/api/consent',{accepted:true},candidate.access_token);NolvyaAuth.save(candidate);location.replace('/studio.html');return
   }
   if(mode==='recovery'){
    await NolvyaAuth.call('/auth/v1/user',{method:'PUT',token:recoveryToken,body:{password:pass}});
    NolvyaAuth.clear();mode='login';form.reset();say('Senha atualizada. Entre com a nova senha.','success');return
   }
   if(mode==='signup'){
    const data=await post('/api/signup',{name:$('#name').value,email:mail,password:pass,confirm:$('#confirm').value,accepted:$('#accepted').checked});
    if(data.session){NolvyaAuth.save(data.session);location.replace('/studio.html');return}
    if(data.confirmationRequired){checkEmail=true;return}
    throw Error('Resposta inesperada do cadastro.')
   }
   const data=await NolvyaAuth.call('/auth/v1/token?grant_type=password',{method:'POST',body:{email:mail,password:pass}});
   NolvyaAuth.save(data);location.replace('/studio.html')
  }catch(err){if(err.fields)errors(err.fields);say(authMessage(err),'error')}finally{setBusy(false);render()}
 };
 render();init()
})();
