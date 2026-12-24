(()=> {
 'use strict';
 const core=window.NolvyaGuideCore;
 if(!core)return;
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
 const button=(text,fn,cls='nv-guide-button')=>{const b=el('button',text,cls);b.type='button';b.onclick=fn;return b};
 const field=(label,placeholder,max=100)=>{const wrap=el('label',label,'nv-guide-field'),input=el('input');input.placeholder=placeholder;input.maxLength=max;wrap.append(input);return [wrap,input]};
 let wizard=null;
 function openWizard(){
  if(wizard?.isConnected){wizard.focus();return}
  const d=el('dialog',undefined,'nv-guide-dialog');wizard=d;d.setAttribute('aria-label','Criar projeto com o guia');
  let step=0,goal='',subject='',name='',style='claro',busy=false;
  const head=el('header',undefined,'nv-guide-head'),title=el('strong','Guia de criação'),close=button('Fechar',()=>d.close(),'nv-guide-plain');
  head.append(title,close);const body=el('div',undefined,'nv-guide-body');d.append(head,body);
  const error=el('p','','nv-guide-error');error.setAttribute('role','alert');
  function render(){
   body.replaceChildren();const progress=el('p','Etapa '+(step+1)+' de 3','nv-guide-progress');body.append(progress);
   if(step===0){
    body.append(el('h2','O que você quer criar?'),el('p','Escolha um objetivo. Se ainda estiver em dúvida, explore as opções para descobrir por onde começar.'));
    const list=el('div',undefined,'nv-guide-choices');
    core.goals.forEach(g=>list.append(button(g.label+' · '+g.hint,()=>{goal=g.id;step=1;render()},'nv-guide-choice')));
    body.append(list);
    const [w,input]=field('Ou descreva sua ideia','Ex. uma loja de doces com pedidos pelo Instagram',300);
    const suggest=button('Encontrar um ponto de partida',()=>{
     const matches=core.infer(input.value);if(!matches.length){error.textContent='Não identifiquei um objetivo. Escolha uma opção acima ou use palavras como loja, serviço ou portfólio.';return}
     goal=matches[0].id;step=1;render()
    });body.append(w,suggest,error);
   }else if(step===1){
    const g=core.goals.find(x=>x.id===goal);body.append(el('h2','Personalize '+g.base.toLowerCase()),el('p','Você pode mudar estas escolhas depois no editor.'));
    const [nw,ni]=field('Nome do projeto','Ex. Doce da Vila',80);ni.value=name;
    const [sw,si]=field('Título principal (opcional)','Ex. Bolos e doces artesanais',100);si.value=subject;
    const label=el('label','Aparência','nv-guide-field'),select=el('select');
    [['claro','Claro'],['quente','Quente'],['escuro','Escuro']].forEach(([v,t])=>{const o=el('option',t);o.value=v;select.append(o)});select.value=style;label.append(select);
    const actions=el('div',undefined,'nv-guide-actions');
    actions.append(button('Voltar',()=>{name=ni.value;subject=si.value;style=select.value;step=0;render()},'nv-guide-plain'),
     button('Revisar',()=>{name=ni.value.trim();subject=si.value.trim();style=select.value;if(!name){error.textContent='Informe um nome para o projeto.';ni.focus();return}step=2;render()}));
    body.append(nw,sw,label,error,actions);
   }else{
    const g=core.goals.find(x=>x.id===goal);body.append(el('h2','Revise seu projeto'),el('p','O editor abrirá com uma estrutura que você poderá alterar.'));
    const summary=el('div',undefined,'nv-guide-summary');
    [ ['Nome',name],['Objetivo',g.label],['Título',subject||name],['Aparência',{claro:'Claro',quente:'Quente',escuro:'Escuro'}[style]],['Seções',g.sections.map(id=>core.sections[id].label).join(', ')] ].forEach(([k,v])=>{const row=el('div');row.append(el('span',k),el('strong',v));summary.append(row)});
    const actions=el('div',undefined,'nv-guide-actions'),back=button('Voltar',()=>{step=1;render()},'nv-guide-plain');
    const create=button('Criar e abrir editor',async()=>{
     if(busy)return;busy=true;create.disabled=back.disabled=close.disabled=true;create.textContent='Criando…';
     try{if(!window.NolvyaBridge?.createGuided)throw Error('O workspace ainda não está pronto.');
      await window.NolvyaBridge.createGuided({goal,name,subject,style});d.close();
     }catch(e){error.textContent=e.message||'Não foi possível criar o projeto.'}
     finally{busy=false;create.disabled=back.disabled=close.disabled=false;create.textContent='Criar e abrir editor'}
    });actions.append(back,create);body.append(summary,error,actions);
   }
  }
  d.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
  d.addEventListener('close',()=>{d.remove();wizard=null;document.querySelector('#openGuided')?.focus()},{once:true});
  document.body.append(d);render();d.showModal();
 }
 let panel=null,toggle=null,proposal=null,log=null,options=null,proposalBox=null;
 function appendMessage(who,message){if(!log)return;const row=el('p',undefined,'nv-guide-message');row.append(el('strong',who+' · '),document.createTextNode(message));log.append(row);log.scrollTop=log.scrollHeight}
 function context(){return window.NolvyaNative?.guideContext?.()||{}}
 function showProposal(item){
  if(!item||!proposalBox)return;proposal=item;proposalBox.replaceChildren();
  const box=el('div',undefined,'nv-guide-proposal');box.append(el('strong',item.label),el('p',item.detail));
  let input=null,description=null;
  if(item.id==='page'||item.id.startsWith('section:')){
   const [w,i]=field(item.id==='page'?'Nome da página':'Título da seção (opcional)',item.id==='page'?'Ex. Bolos personalizados':'Manter título padrão',80);input=i;box.append(w)
   if(item.id==='section:custom'){
    input.placeholder='Ex. Bolos personalizados';
    const [dw,di]=field('Descrição da seção','Descreva o conteúdo que aparecerá na página',1000);description=di;box.append(dw);
   }
  }else if(item.id==='link'){
   const [w,i]=field('Endereço HTTPS','https://instagram.com/sua_loja',500);input=i;box.append(w)
  }
  const error=el('p','','nv-guide-error');error.setAttribute('role','alert');
  const actions=el('div',undefined,'nv-guide-actions');
  actions.append(button('Cancelar',()=>{proposal=null;proposalBox.replaceChildren()},'nv-guide-plain'),button('Aplicar no projeto',()=>{
   try{window.NolvyaNative.guideApply(item.id,{title:input?.value.trim()||'',url:input?.value.trim()||'',description:description?.value.trim()||''});appendMessage('Guia','Alteração aplicada. Você pode desfazer.');proposal=null;proposalBox.replaceChildren();refresh()}
   catch(e){error.textContent=e.message||'Não foi possível aplicar.'}
  }));box.append(error,actions);proposalBox.append(box);input?.focus();
 }
 function refresh(){
  if(!panel?.isConnected)return;
  const ctx=context();options.replaceChildren();
  const label=el('p',ctx.tag&&ctx.tag!=='body'?'Selecionado · '+ctx.tag:'Página atual','nv-guide-context');options.append(label);
  const goal=core.infer(ctx.text||'')[0];
  const question=ctx.tag&&ctx.tag!=='body'?'Quer ajustar o elemento selecionado?':goal?.id==='vender'?'Quer adicionar uma categoria, seção ou página à loja?':'Quer acrescentar uma seção ou página ao projeto?';
  options.append(el('p',question,'nv-guide-question'));
  const all=core.suggestions(ctx),suggested=all.filter(x=>x.id==='page'||x.id==='section:custom'||!x.id.startsWith('section:')||['section:catalogo','section:servicos','section:sobre','section:contato'].includes(x.id));
  const details=el('details');details.append(el('summary','Mais ações disponíveis'));
  const extra=el('div',undefined,'nv-guide-options');
  const list=el('div',undefined,'nv-guide-options');
  suggested.forEach(a=>list.append(button(a.label,()=>showProposal(a),'nv-guide-option')));
  all.filter(a=>!suggested.includes(a)).forEach(a=>extra.append(button(a.label,()=>showProposal(a),'nv-guide-option')));
  if(extra.children.length){details.append(extra);options.append(list,details)}else options.append(list);
  if(proposal&&!all.some(a=>a.id===proposal.id)){proposal=null;proposalBox.replaceChildren();appendMessage('Guia','O contexto mudou. Escolha uma ação atual.')}
 }
 function mount(){
  const root=document.querySelector('#nvNativeCanvas');if(!root||root.querySelector('#nvGuideToggle'))return;
  function setOpen(open){panel.hidden=!open;root.classList.toggle('nv-native-guide-open',open);toggle.setAttribute('aria-expanded',String(open));if(open)refresh()}
  toggle=button('Guia do editor',()=>{setOpen(panel.hidden);if(!panel.hidden)input.focus()},'nv-guide-toggle');
  toggle.id='nvGuideToggle';toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-controls','nvGuidePanel');
  root.querySelector('.nv-toolbar-actions').append(toggle);
  panel=el('aside',undefined,'nv-guide-panel');panel.id='nvGuidePanel';panel.hidden=true;panel.setAttribute('aria-label','Guia do editor');
  const head=el('header',undefined,'nv-guide-head');head.append(el('strong','Guia do editor'),button('Fechar',()=>{setOpen(false);toggle.focus()},'nv-guide-plain'));
  const content=el('div',undefined,'nv-guide-panel-content');log=el('div',undefined,'nv-guide-log');log.setAttribute('aria-live','polite');
  log.append(el('p','Posso orientar você com ações disponíveis para a página ou o elemento selecionado.','nv-guide-message'));
  options=el('div');proposalBox=el('div');
  const form=el('form',undefined,'nv-guide-form'),label=el('label','O que você quer fazer?','nv-guide-field'),input=el('input');input.placeholder='Ex. adicionar uma página';input.maxLength=300;label.append(input);
  const send=el('button','Buscar ação','nv-guide-button');send.type='submit';form.append(label,send);
  form.onsubmit=e=>{e.preventDefault();const text=input.value.trim();if(!text)return;appendMessage('Você',text);input.value='';
   const match=core.interpret(text,context());if(match){appendMessage('Guia','Encontrei uma ação. Revise antes de aplicar.');showProposal(match);
    const title=proposalBox.querySelector('input');const m=text.match(/(?:página|pagina|seção|secao)\s+(?:de|sobre|para)\s+(.+)/i);
    if(title&&m)title.value=m[1].trim().slice(0,80);
   }
   else appendMessage('Guia','Não encontrei uma ação compatível. Selecione um elemento ou escolha uma das sugestões acima.')
  };
  const undo=button('Desfazer última alteração',()=>{if(window.NolvyaNative?.guideUndo?.()){appendMessage('Guia','Última alteração desfeita.');refresh()}else appendMessage('Guia','Não há alterações para desfazer.')},'nv-guide-plain');
  content.append(log,options,proposalBox,form,undo);panel.append(head,content);root.querySelector('.nv-native-grid').append(panel);setOpen(true);
 }
 document.addEventListener('nv-guide-mounted',mount);
 document.addEventListener('nv-guide-context',refresh);
 document.addEventListener('click',e=>{if(e.target.closest('#openGuided,#openExplore'))openWizard()});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&panel?.isConnected&&!panel.hidden){panel.hidden=true;panel.closest('#nvNativeCanvas')?.classList.remove('nv-native-guide-open');toggle?.setAttribute('aria-expanded','false');toggle?.focus()}});
})();
