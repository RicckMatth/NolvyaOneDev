(()=>{'use strict';
const $=s=>document.querySelector(s),form=$('#authForm'),message=$('#message'),email=$('#email'),password=$('#password');
let mode=new URLSearchParams(location.search).get('mode')==='signup'?'signup':'login',ready=false,recoveryToken='',retryInit=false,pendingSession=false;
function authMessage(err){const msg=String(err?.message||'');if(/invalid login credentials|invalid.*credentials/i.test(msg))return 'E-mail ou senha incorretos. Confira a grafia do e-mail ou use “Esqueci minha senha”.';if(/email not confirmed/i.test(msg))return 'Confirme seu e-mail pelo link enviado antes de entrar.';if(/rate limit|too many requests|over_request_rate_limit/i.test(msg))return 'Muitas tentativas. Aguarde um pouco e tente novamente.';if(/failed to fetch|networkerror|load failed/i.test(msg))return 'Não foi possível conectar ao serviço de login. Confira sua conexão e tente novamente.';return msg||'Não foi possível concluir. Tente novamente.'}
function say(text,kind=''){message.textContent=text;message.className='message '+kind;message.hidden=false}
function render(){
 const signup=mode==='signup',recovery=mode==='recovery',retry=retryInit||pendingSession,submit=$('#submit');
 $('#nameWrap').hidden=!signup;$('#emailWrap').hidden=recovery;email.required=!recovery;$('#passwordWrap').hidden=false;$('#confirmWrap').hidden=!(signup||recovery);$('#forgot').hidden=signup||recovery;$('#switchText').hidden=recovery;
 $('#title').textContent=recovery?'Crie uma nova senha.':signup?'Crie seu espaço.':'Entre no seu espaço.';
 $('#subtitle').textContent=recovery?'Escolha uma senha nova para proteger sua conta.':signup?'Seus projetos ficam reunidos no seu workspace.':'Acesse seus projetos e continue de onde parou.';
 submit.innerHTML=(retry?'Tentar novamente':recovery?'Salvar nova senha':signup?'Criar minha conta':'Entrar')+' <span>→</span>';
 submit.type=retry?'button':'submit';submit.onclick=retry?()=>init():null;
 if(!recovery)$('#switchText').innerHTML=signup?'Já tem uma conta? <button id="switch" type="button">Entrar</button>':'Ainda não tem conta? <button id="switch" type="button">Criar conta</button>';
 $('#switch')?.addEventListener('click',()=>{mode=signup?'login':'signup';message.hidden=true;render()});
 password.autocomplete=signup||recovery?'new-password':'current-password';$('#confirm').autocomplete='new-password';submit.disabled=!ready&&!retry;
}
function setBusy(value){$('#submit').disabled=value||(!ready&&!retryInit&&!pendingSession);$('#forgot').disabled=value||!ready}
async function init(){
 retryInit=false;
 try{
  const hash=new URLSearchParams(location.hash.slice(1)),access=hash.get('access_token');
  if(access){
   history.replaceState(null,'',location.pathname+location.search);
   if(hash.get('type')==='recovery'){recoveryToken=access;mode='recovery';say('Link recebido. Escolha sua nova senha.','success')}
   else{NolvyaAuth.save({access_token:access,refresh_token:hash.get('refresh_token')||'',expires_in:Number(hash.get('expires_in'))||3600});pendingSession=true}
  }
  const c=await NolvyaAuth.config();
  if(!c.configured){retryInit=true;say('Login ainda não configurado. Confira a configuração do serviço e tente novamente.','error');return}
  ready=true;
  if(mode!=='recovery'&&(pendingSession||NolvyaAuth.read()?.access_token)){
   pendingSession=true;
   try{await NolvyaAuth.session();location.replace('/studio.html');return}
   catch(e){if(NolvyaAuth.isAuthError(e)&&NolvyaAuth.invalidate(e)){pendingSession=false;say('Sua sessão expirou. Entre novamente.','error')}else{say(authMessage(e)+' Tente novamente.','error');return}}
  }
 }catch(e){retryInit=true;say(authMessage(e)+' Tente novamente.','error')}
 finally{render()}
}
render();init();
window.addEventListener('nolvya-auth-change',()=>{
 if(mode!=='recovery'&&NolvyaAuth.read()?.access_token){pendingSession=true;init()}
});
$('#togglePassword').onclick=()=>{password.type=password.type==='password'?'text':'password';$('#togglePassword').setAttribute('aria-label',password.type==='password'?'Mostrar senha':'Ocultar senha')};
$('#forgot').onclick=async()=>{if(!ready)return;const value=email.value.trim();if(!value){say('Informe seu e-mail para receber o link de recuperação.','error');email.focus();return}setBusy(true);try{await NolvyaAuth.call('/auth/v1/recover?redirect_to='+encodeURIComponent(NolvyaAuth.originRedirect()),{method:'POST',body:{email:value}});say('Se houver uma conta para este e-mail, enviaremos um link para redefinir sua senha.','success')}catch(e){say(authMessage(e),'error')}finally{setBusy(false)}};
form.onsubmit=async e=>{
 e.preventDefault();if(!ready||pendingSession){init();return}
 const mail=email.value.trim().toLowerCase(),pass=password.value;setBusy(true);
 try{
  if(mode==='recovery'){
   if(pass!==$('#confirm').value)throw Error('As senhas não correspondem.');
   await NolvyaAuth.call('/auth/v1/user',{method:'PUT',token:recoveryToken,body:{password:pass}});
   NolvyaAuth.clear();recoveryToken='';mode='login';form.reset();render();say('Senha atualizada. Entre com a nova senha.','success');return
  }
  if(mode==='signup'){
   if(pass!==$('#confirm').value)throw Error('As senhas não correspondem.');
   const data=await NolvyaAuth.call('/auth/v1/signup?redirect_to='+encodeURIComponent(NolvyaAuth.originRedirect()),{method:'POST',body:{email:mail,password:pass,data:{full_name:$('#name').value.trim()}}});
   if(data.access_token){NolvyaAuth.save(data);location.replace('/studio.html');return}
   say('Cadastro iniciado. Confira seu e-mail para confirmar a conta e depois entre.','success')
  }else{
   const data=await NolvyaAuth.call('/auth/v1/token?grant_type=password',{method:'POST',body:{email:mail,password:pass}});
   NolvyaAuth.save(data);location.replace('/studio.html');return
  }
 }catch(err){say(authMessage(err),'error')}finally{setBusy(false);render()}
};
})();
