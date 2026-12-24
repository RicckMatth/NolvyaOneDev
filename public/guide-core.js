/* Deterministic project planning and editor suggestions. No remote AI is required. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.NolvyaGuideCore=api})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const goals=[
  {id:'vender',label:'Vender produtos',hint:'Catálogo, ofertas e pedidos',base:'Loja',sections:['catalogo','contato'],terms:['loja','vender','venda','produto','doces','bolo','cardapio','cafe','roupa','catalogo']},
  {id:'mostrar',label:'Mostrar meu trabalho',hint:'Portfólio e projetos',base:'Portfólio',sections:['projetos','sobre','contato'],terms:['portfolio','trabalho','artista','design','arquitetura','fotografia']},
  {id:'servicos',label:'Oferecer serviços',hint:'Serviços e agendamento',base:'Serviços',sections:['servicos','sobre','contato'],terms:['servico','agendar','agenda','consultoria','clinica','atendimento']},
  {id:'divulgar',label:'Divulgar uma ideia',hint:'Apresentação e contatos',base:'Apresentação',sections:['sobre','beneficios','contato'],terms:['divulgar','evento','curso','landing','comunidade','apresentar']},
  {id:'app',label:'Prototipar um aplicativo',hint:'Telas e navegação visual',base:'Aplicativo',sections:['recursos','sobre','contato'],terms:['aplicativo','app','sistema','dashboard','painel']}
 ];
 const descriptions={
  'Produto em destaque':'Apresente o item principal da coleção e seus detalhes.',
  'Novidades':'Reúna os lançamentos e as opções que acabaram de chegar.',
  'Mais pedidos':'Mostre os favoritos e facilite o próximo pedido.',
  'Projeto 01':'Apresente o contexto e o resultado do primeiro trabalho.',
  'Projeto 02':'Mostre uma solução diferente e explique seu processo.',
  'Projeto 03':'Compartilhe outro exemplo do seu trabalho.',
  'Serviço principal':'Conheça a opção central do nosso atendimento.',
  'Atendimento personalizado':'Encontre uma solução adaptada à sua necessidade.',
  'Consultoria':'Converse sobre os próximos passos do seu projeto.',
  'Atendimento próximo':'Converse diretamente sobre o que você precisa.',
  'Processo simples':'Acompanhe cada etapa com clareza.',
  'Acompanhamento':'Mantenha contato durante o processo.',
  'Visão geral':'Acesse as informações principais em um só lugar.',
  'Atividade recente':'Consulte as últimas ações realizadas.',
  'Configurações':'Ajuste suas preferências de uso.'
 };
 const sections={
  catalogo:{label:'Catálogo',title:'Conheça nossos produtos',items:['Produto em destaque','Novidades','Mais pedidos']},
  projetos:{label:'Projetos',title:'Projetos selecionados',items:['Projeto 01','Projeto 02','Projeto 03']},
  servicos:{label:'Serviços',title:'Como podemos ajudar',items:['Serviço principal','Atendimento personalizado','Consultoria']},
  sobre:{label:'Sobre',title:'Sobre o projeto',text:'Conte aqui a história do seu projeto e o que torna seu trabalho especial.'},
  beneficios:{label:'Benefícios',title:'O que você encontra aqui',items:['Atendimento próximo','Processo simples','Acompanhamento']},
  recursos:{label:'Recursos',title:'Recursos principais',items:['Visão geral','Atividade recente','Configurações']},
  contato:{label:'Contato',title:'Entre em contato',text:'Escolha um canal para conversar sobre seu projeto.'}
 };
 const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
 function infer(text){const words=norm(text).match(/[a-z0-9]+/g)||[];return goals.map(g=>({goal:g,score:g.terms.reduce((n,t)=>n+(words.includes(t)?1:0),0)})).sort((a,b)=>b.score-a.score).filter(x=>x.score>0).map(x=>x.goal)}
 function sectionHTML(id,title){const s=sections[id];if(!s)return '';return '<section class="nv-section" data-nv-section="'+id+'"><h2>'+esc(title||s.title)+'</h2>'+(s.items?'<div class="nv-cards">'+s.items.map(x=>'<article><h3>'+esc(x)+'</h3><p>'+esc(descriptions[x]||'Conheça os detalhes desta opção.')+'</p></article>').join('')+'</div>':'<p>'+esc(s.text)+'</p>')+'</section>'}
 function build({goal='divulgar',name='',subject='',style='claro'}={}){
  const g=goals.find(x=>x.id===goal)||goals[3],n=String(name).trim().slice(0,80)||g.base,sub=String(subject).trim().slice(0,100);
  const title=sub||n,code='<!doctype html>\n<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(n)+'</title><link rel="stylesheet" href="styles.css"></head><body>\n<header class="nv-header"><strong>'+esc(n)+'</strong><nav aria-label="Navegação principal">'+g.sections.map(id=>'<a href="#'+id+'">'+esc(sections[id].label)+'</a>').join('')+'</nav></header>\n<main><section class="nv-hero"><p class="nv-kicker">'+esc(g.base)+'</p><h1>'+esc(title)+'</h1><p>Conheça '+esc(n)+' e explore o que preparamos para você.</p><a class="nv-action" href="#'+g.sections[0]+'">'+(g.id==='vender'?'Ver catálogo':'Explorar')+'</a></section>\n'+g.sections.map(id=>sectionHTML(id).replace('<section ','<section id="'+id+'" ')).join('\n')+'\n</main><footer class="nv-footer">'+esc(n)+'</footer><script src="app.js"></script></body></html>';
  const palette=style==='escuro'?['#111827','#f3f4f6','#72a7ff','#202b3e']:style==='quente'?['#faf3e9','#35291f','#9c4a20','#fffaf3']:['#f3f6fb','#18233a','#315cf5','#ffffff'];
  const [bg,ink,accent,surface]=palette;
  const css=':root{--bg:'+bg+';--ink:'+ink+';--accent:'+accent+';--surface:'+surface+'}*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 system-ui,sans-serif}.nv-header,.nv-footer{padding:20px max(6%,calc((100vw - 1100px)/2));background:var(--surface)}.nv-header{display:flex;align-items:center;justify-content:space-between;gap:20px;flex-wrap:wrap}.nv-header nav{display:flex;gap:16px;flex-wrap:wrap}a{color:inherit}.nv-hero,.nv-section{padding:clamp(28px,6vw,80px) max(6%,calc((100vw - 1100px)/2))}.nv-hero h1{font-size:clamp(36px,6vw,78px);line-height:1.06;letter-spacing:-.045em;max-width:18ch;margin:12px 0}.nv-kicker{font-weight:700;color:var(--accent)}.nv-action{display:inline-block;background:var(--accent);color:#fff;padding:12px 20px;border-radius:9px;text-decoration:none;font-weight:700}.nv-section{border-top:1px solid #8795aa44}.nv-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(210px,100%),1fr));gap:14px}.nv-cards article{background:var(--surface);border:1px solid #8795aa44;border-radius:12px;padding:18px}.nv-cards h3{margin:0}.nv-footer{margin-top:20px}@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}';
  return {name:n,code,css,js:''};
 }
 function suggestions(ctx={}){
  const tag=String(ctx.tag||'').toLowerCase(),list=[];
  if(tag&&!['body','html'].includes(tag)){
   list.push({id:'size',label:'Aumentar elemento',detail:'Ajusta o tamanho do texto selecionado.'},{id:'effect',label:'Adicionar efeito suave',detail:'Adiciona uma sombra e uma transição suave ao elemento.'});
   if(['a','button'].includes(tag))list.push({id:'link',label:'Configurar link',detail:'Define o destino de um link ou botão.'});
  }
  const existing=new Set(ctx.sections||[]);
  const ranked=[...new Set([...(infer(ctx.text||'').flatMap(g=>g.sections)), 'catalogo','servicos','projetos','sobre','contato','beneficios','recursos'])];
  for(const id of ranked)if(!existing.has(id))list.push({id:'section:'+id,label:'Adicionar '+sections[id].label.toLowerCase(),detail:'Insere uma seção editável no final da página.'});
  list.push({id:'section:custom',label:'Criar seção personalizada',detail:'Adiciona uma seção com o título e a descrição que você informar.'});
  list.push({id:'page',label:'Criar página',detail:'Cria uma página e adiciona um link na página atual.'});return list;
 }
 function interpret(text,ctx){const t=norm(text),s=suggestions(ctx);
  if(/efeito|animacao|animar|transicao/.test(t))return s.find(x=>x.id==='effect');
  if(/maior|aumentar|aumente/.test(t))return s.find(x=>x.id==='size');
  if(/link|url|whatsapp/.test(t))return s.find(x=>x.id==='link');
  if(/secao|secções|secoes/.test(t))return s.find(x=>x.id==='section:custom');
  if(/pagina/.test(t))return s.find(x=>x.id==='page');
  const matches=Object.entries(sections).filter(([id,v])=>t.includes(norm(v.label))||t.includes(id));
  return matches.length?s.find(x=>x.id==='section:'+matches[0][0]):null;
 }
 function safeURL(value){try{const u=new URL(String(value));return u.protocol==='https:'&&!u.username&&!u.password?u.href:null}catch{return null}}
 return {goals,sections,norm,esc,infer,sectionHTML,build,suggestions,interpret,safeURL};
});
