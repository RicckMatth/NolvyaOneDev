(()=>{
 'use strict';
 const mq=matchMedia('(max-width:900px)'), $=s=>document.querySelector(s);
 const sidebar=$('#sidebar'), toggle=$('#menuToggle');
 if(sidebar?.classList.contains('sidebar')&&toggle){
 const backdrop=document.createElement('button');
 backdrop.className='nv-drawer-backdrop';backdrop.hidden=true;backdrop.setAttribute('aria-label','Fechar navegação');
 document.body.append(backdrop);
 const close=document.createElement('button');close.className='nv-drawer-close';close.textContent='×';close.setAttribute('aria-label','Fechar navegação');sidebar.append(close);
 toggle.setAttribute('aria-controls','sidebar');
 let wasOpen=false;
 function syncDrawer(){
  const open=mq.matches&&sidebar.classList.contains('open');
  backdrop.hidden=!open;document.body.classList.toggle('nv-drawer-open',open);
  toggle.setAttribute('aria-expanded',String(open));
  if(mq.matches){sidebar.inert=!open;sidebar.setAttribute('aria-hidden',String(!open))}
  else{sidebar.inert=false;sidebar.removeAttribute('aria-hidden')}
  if(open&&!wasOpen)close.focus();
  if(!open&&wasOpen&&mq.matches)toggle.focus();
  wasOpen=open;
 }
 function shut(){sidebar.classList.remove('open');syncDrawer()}
 close.onclick=backdrop.onclick=shut;
 new MutationObserver(syncDrawer).observe(sidebar,{attributes:true,attributeFilter:['class']});
 mq.addEventListener('change',()=>{if(!mq.matches)shut();syncDrawer()});
 document.addEventListener('keydown',e=>{
  if(!wasOpen)return;
  if(e.key==='Escape'){e.preventDefault();shut()}
  if(e.key==='Tab'){
   const items=[...sidebar.querySelectorAll('button:not([disabled]),a[href]')].filter(el=>el.getClientRects().length);
   if(!items.length)return;
   if(e.shiftKey&&document.activeElement===items[0]){e.preventDefault();items.at(-1).focus()}
   else if(!e.shiftKey&&document.activeElement===items.at(-1)){e.preventDefault();items[0].focus()}
  }
 });
 syncDrawer();
 }
 const bar=$('#engineStudio .engine-bar');
 if(bar){
  const tools=document.createElement('div');tools.className='nv-touch-tools';
  tools.innerHTML='<strong id="nvSelection" role="status">Toque em um elemento para selecioná-lo.</strong><button data-touch="select">Selecionar</button><button data-touch="parent">Pai ↑</button><button data-touch="before">Mover antes</button><button data-touch="after">Mover depois</button><button data-touch="duplicate">Duplicar</button><button data-touch="remove">Excluir</button>';
  bar.after(tools);
  tools.addEventListener('click',e=>{
   const b=e.target.closest('[data-touch]');if(!b)return;
   if(b.dataset.touch==='remove'&&!confirm('Excluir o elemento selecionado?'))return;
   const message=window.NolvyaTouch?.action(b.dataset.touch);
   if(message)$('#nvSelection').textContent=message;
  });
  document.addEventListener('nolvya:selection',e=>{$('#nvSelection').textContent=e.detail?'Selecionado: '+e.detail:'Toque em um elemento para selecioná-lo.'});
  const device=$('#engineDevice');
  if(device){device.options[0].textContent='Ajustar à tela';device.addEventListener('change',()=>window.NolvyaTouch?.fit(device.value))}
  const expand=$('#proFullscreen'), studio=$('#engineStudio');
  function collapse(){studio.classList.remove('nv-expanded');document.body.classList.remove('nv-expanded');expand.textContent='Expandir'}
  expand?.addEventListener('click',e=>{
   if(!mq.matches)return;
   e.preventDefault();e.stopImmediatePropagation();
   if(studio.classList.contains('nv-expanded'))collapse();
   else{studio.classList.add('nv-expanded');document.body.classList.add('nv-expanded');expand.textContent='Fechar expansão';studio.scrollTop=0}
   setTimeout(()=>window.NolvyaTouch?.fit(device?.value||'Desktop'),60);
  },true);
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&studio.classList.contains('nv-expanded'))collapse()});
  mq.addEventListener('change',()=>{if(!mq.matches)collapse()});
 }
 const code=$('#codeEditor');
 if(code){
  code.addEventListener('input',()=>window.NolvyaTouch?.invalidate());
  code.setAttribute('autocapitalize','off');code.setAttribute('autocorrect','off');code.setAttribute('autocomplete','off');
  const tools=document.createElement('div');tools.className='nv-code-tools';
  tools.innerHTML='<button type="button" id="nvIndent">Inserir 2 espaços</button><span class="notice">Edite diretamente no campo abaixo.</span>';
  code.before(tools);
  $('#nvIndent').onclick=()=>{code.focus();code.setRangeText('  ',code.selectionStart,code.selectionEnd,'end');code.dispatchEvent(new Event('input',{bubbles:true}))};
 }
})();
