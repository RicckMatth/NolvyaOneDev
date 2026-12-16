(()=>{
 'use strict';
 const items=[];
 const add=(group,id,label,html)=>items.push({group,id,label,html});
 const groups=[
  ['Estrutura',[
   ['div','Div','<div style="min-height:48px"></div>'],
   ['section','Seção','<section style="padding:32px 16px"><h2>Nova seção</h2><p>Conteúdo da seção.</p></section>'],
   ['main','Conteúdo principal','<main><h1>Conteúdo principal</h1></main>'],
   ['article','Artigo','<article><h2>Título do artigo</h2><p>Escreva o conteúdo.</p></article>'],
   ['header','Cabeçalho','<header style="padding:16px"><h2>Nome do site</h2></header>'],
   ['footer','Rodapé','<footer style="padding:24px">Seu projeto</footer>'],
   ['aside','Barra lateral','<aside style="padding:16px">Conteúdo lateral</aside>'],
   ['nav','Navegação','<nav style="display:flex;gap:16px;padding:12px"><a href="#inicio">Início</a><a href="#contato">Contato</a></nav>'],
   ['container','Contêiner central','<div style="width:min(100% - 32px,1200px);margin-inline:auto;min-height:48px"></div>'],
   ['spacer','Espaçador','<div aria-hidden="true" style="height:32px"></div>']
  ]],
  ['Layout',[
   ['flex','Linha flexível','<div style="display:flex;flex-wrap:wrap;gap:16px"><div style="flex:1;min-height:48px">Item 1</div><div style="flex:1;min-height:48px">Item 2</div></div>'],
   ['columns','Duas colunas','<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:16px"><div>Coluna 1</div><div>Coluna 2</div></div>'],
   ['grid','Grade responsiva','<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));gap:16px"><div>Item 1</div><div>Item 2</div><div>Item 3</div></div>'],
   ['card','Cartão','<article style="padding:20px;border:1px solid #cbd5e1;border-radius:12px"><h3>Título do cartão</h3><p>Descrição do cartão.</p></article>'],
   ['hero','Seção de abertura','<section style="padding:64px 24px;background:#e8edff;color:#172235"><h1>Apresente seu projeto</h1><p>Explique sua proposta.</p><a href="#contato">Saiba mais</a></section>']
  ]],
  ['Texto',[
   ['h1','Título H1','<h1>Seu título principal</h1>'],['h2','Título H2','<h2>Seu título</h2>'],
   ['h3','Título H3','<h3>Subtítulo</h3>'],['h4','Título H4','<h4>Título de seção</h4>'],
   ['p','Parágrafo','<p>Escreva seu texto aqui.</p>'],['span','Texto em linha','<span>Texto</span>'],
   ['quote','Citação','<blockquote><p>Escreva a citação.</p><cite>Autor</cite></blockquote>'],
   ['list','Lista com marcadores','<ul><li>Primeiro item</li><li>Segundo item</li></ul>'],
   ['ordered','Lista numerada','<ol><li>Primeiro passo</li><li>Segundo passo</li></ol>'],
   ['code','Bloco de código','<pre><code>Seu código aqui</code></pre>'],
   ['divider','Divisor','<hr>']
  ]],
  ['Ações',[
   ['link','Link','<a href="#">Abrir link</a>'],['button','Botão','<button type="button" style="padding:12px 20px;border:0;border-radius:8px;background:#315cf5;color:white">Clique aqui</button>'],
   ['details','Acordeão','<details><summary>Saiba mais</summary><p>Conteúdo expandido.</p></details>'],
   ['faq','Perguntas frequentes','<section><h2>Perguntas frequentes</h2><details><summary>Como funciona?</summary><p>Escreva a resposta.</p></details></section>'],
   ['dialog','Janela de diálogo','<dialog open><h2>Nova janela</h2><p>Conteúdo da janela.</p><form method="dialog"><button>Fechar</button></form></dialog>']
  ]],
  ['Formulários',[
   ['form','Formulário','<form><label>Nome <input name="nome" required></label><button type="submit">Enviar</button></form>'],
   ['input','Campo de texto','<label>Nome <input type="text" name="nome" placeholder="Digite seu nome"></label>'],
   ['email','E-mail','<label>E-mail <input type="email" name="email" placeholder="nome@exemplo.com"></label>'],
   ['password','Senha','<label>Senha <input type="password" name="senha" autocomplete="current-password"></label>'],
   ['number','Número','<label>Número <input type="number" name="numero"></label>'],
   ['date','Data','<label>Data <input type="date" name="data"></label>'],
   ['textarea','Área de texto','<label>Mensagem <textarea name="mensagem" rows="4"></textarea></label>'],
   ['select','Lista de seleção','<label>Escolha <select name="opcao"><option>Opção 1</option><option>Opção 2</option></select></label>'],
   ['checkbox','Caixa de seleção','<label><input type="checkbox" name="aceite"> Aceito</label>'],
   ['radio','Opções de rádio','<fieldset><legend>Escolha uma opção</legend><label><input type="radio" name="escolha" value="1"> Opção 1</label><label><input type="radio" name="escolha" value="2"> Opção 2</label></fieldset>'],
   ['file','Envio de arquivo','<label>Arquivo <input type="file" name="arquivo"></label>']
  ]],
  ['Mídia e dados',[
   ['image','Imagem','<img src="" alt="Descreva a imagem" style="display:block;max-width:100%;min-height:48px">'],
   ['figure','Imagem com legenda','<figure><img src="" alt="Descreva a imagem" style="max-width:100%;min-height:48px"><figcaption>Legenda da imagem</figcaption></figure>'],
   ['video','Vídeo','<video controls style="width:100%;min-height:120px;background:#172235"></video>'],
   ['audio','Áudio','<audio controls></audio>'],
   ['table','Tabela','<table style="width:100%;border-collapse:collapse"><thead><tr><th>Nome</th><th>Valor</th></tr></thead><tbody><tr><td>Item</td><td>0</td></tr></tbody></table>'],
   ['progress','Progresso','<label>Progresso <progress value="60" max="100">60%</progress></label>']
  ]]
 ];
 groups.forEach(([group,rows])=>rows.forEach(([id,label,html])=>add(group,id,label,html)));
 window.NolvyaElements=items;
 document.addEventListener('DOMContentLoaded',()=>{
  const search=document.querySelector('#engineBlockSearch'),box=document.querySelector('#engineBlocks');
  if(!search||!box)return;
  const filter=()=>{
   const q=search.value.trim().toLocaleLowerCase('pt-BR');
   [...box.querySelectorAll('button')].forEach((b,i)=>{
    const item=items[i],haystack=(b.textContent+' '+(item?.id||'')+' '+(item?.group||'')).toLocaleLowerCase('pt-BR');
    b.hidden=!!q&&!haystack.includes(q);
   });
  };
  search.addEventListener('input',filter);
  new MutationObserver(filter).observe(box,{childList:true});
 });
})();
