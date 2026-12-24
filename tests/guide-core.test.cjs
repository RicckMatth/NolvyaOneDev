'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const g=require('../public/guide-core.js');
test('identifica objetivos em português e preserva uma saída para dúvidas',()=>{
 assert.equal(g.infer('Quero vender doces pelo Instagram')[0].id,'vender');
 assert.equal(g.infer('Portfólio de fotografia')[0].id,'mostrar');
 assert.deepEqual(g.infer('não sei ainda'),[]);
});
test('gera estrutura editável para todos os objetivos com conteúdo e links internos',()=>{
 for(const goal of g.goals){
  const p=g.build({goal:goal.id,name:'Teste <seguro>',subject:'Título & ideia',style:'quente'});
  assert.match(p.code,/&lt;seguro&gt;/);assert.match(p.code,/Título &amp; ideia/);
  for(const id of goal.sections){assert.ok(p.code.includes('href="#'+id+'"'));assert.ok(p.code.includes('id="'+id+'"'))}
  assert.match(p.css,/--accent:/);assert.equal(p.js,'');
 }
});
test('sugestões respeitam contexto e ações disponíveis',()=>{
 const a=g.suggestions({tag:'button',sections:['catalogo'],text:'Loja de doces'});
 assert.ok(a.some(x=>x.id==='link'));assert.ok(!a.some(x=>x.id==='section:catalogo'));
 assert.equal(g.interpret('deixa maior',{tag:'button'}).id,'size');
 assert.equal(g.interpret('deixa maior',{tag:''}),undefined);
 assert.equal(g.interpret('criar página',{}).id,'page');
 assert.equal(g.safeURL('javascript:alert(1)'),null);
 assert.equal(g.safeURL('https://user:pass@example.com'),null);
 assert.equal(g.safeURL('https://example.com'),'https://example.com/');
});
