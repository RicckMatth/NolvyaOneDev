(()=>{
 'use strict';
 const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n};
 async function generate(prompt,current,history=[]){
  const token=await NolvyaAuth.accessToken();
  const r=await fetch('/api/generate',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
   body:JSON.stringify({prompt,...(current?{current,history}: {})}),signal:AbortSignal.timeout(60000)});
  const data=await r.json().catch(()=>({}));
  if(!r.ok)throw Error(data.error||'Não foi possível gerar o projeto.');
  if(!data.title||!data.html||typeof data.css!=='string'||typeof data.javascript!=='string')throw Error('A IA retornou uma resposta inválida.');
  return data
 }
 function preview(data){
  const doc=new DOMParser().parseFromString(data.html,'text/html');
  const style=doc.createElement('style');style.textContent=data.css;doc.head.append(style);
  const script=doc.createElement('script');script.textContent=data.javascript;doc.body.append(script);
  const frame=el('iframe');frame.title='Prévia da sugestão';frame.setAttribute('sandbox','allow-scripts allow-forms');
  frame.srcdoc='<!doctype html>'+doc.documentElement.outerHTML;frame.style.cssText='width:100%;height:260px;border:1px solid #dce2ec;border-radius:10px';return frame
 }
 function chat({read,apply}){
  const d=el('dialog');d.className='nv-ai-dialog';d.setAttribute('aria-label','Ajustes com IA');
  const head=el('div');head.className='nv-ai-head';head.append(el('h2','Ajustar com IA'));
  const close=el('button','Fechar');close.onclick=()=>d.close();head.append(close);
  const log=el('div');log.className='nv-ai-log';log.setAttribute('aria-live','polite');
  const form=el('form'),label=el('label','Descreva o ajuste em português'),input=el('textarea');
  input.rows=4;input.maxLength=4000;input.placeholder='Ex.: deixe o cabeçalho mais compacto e adicione uma seção de depoimentos.';
  label.append(input);const send=el('button','Solicitar ajuste');send.type='submit';form.append(label,send);
  d.append(head,el('p','Revise a sugestão antes de aplicá-la. O código atual será enviado ao serviço de IA.'),log,form);
  document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();
  let draft=null,baseStamp='',history=[];
  form.onsubmit=async e=>{
   e.preventDefault();if(send.disabled)return;const prompt=input.value.trim();
   if(prompt.length<10){log.append(el('p','Descreva o ajuste com pelo menos 10 caracteres.'));return}
   let current;try{current=read()}catch(err){log.append(el('p',err.message));return}
   const stamp=JSON.stringify(current);
   send.disabled=true;send.textContent='Gerando sugestão…';log.append(el('p','Você · '+prompt));
   try{
    const base=baseStamp===stamp&&draft?{html:draft.html,css:draft.css,javascript:draft.javascript}:current;
    const result=await generate(prompt,base,history);
    draft=result;baseStamp=stamp;history=[...history,{role:'user',content:prompt},{role:'assistant',content:result.reply.slice(0,4000)}].slice(-6);
    if(!d.isConnected)return;
    const card=el('section');card.className='nv-ai-suggestion';card.append(el('p','IA · '+result.reply),preview(result));
    const accept=el('button','Aplicar sugestão');accept.type='button';
    accept.onclick=async()=>{
     try{if(JSON.stringify(read())!==stamp)throw Error('O projeto mudou. Solicite uma nova sugestão.');
      accept.disabled=true;await apply(result);draft=null;baseStamp='';card.append(el('p','Sugestão aplicada. Você pode editar o código manualmente.'));input.value='';
     }catch(err){card.append(el('p',err.message));accept.disabled=false}
    };card.append(accept);log.append(card)
   }catch(err){log.append(el('p',err.message||'Falha na geração.'))}
   finally{send.disabled=false;send.textContent='Solicitar ajuste'}
  }
 }
 window.NolvyaAI={generate,chat}
})();
