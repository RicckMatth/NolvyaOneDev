const {test}=require('node:test');
const assert=require('node:assert/strict');
const {freeze,thaw}=require('../public/visual-document.js');

class Element {
  constructor(tag,attrs={}){this.tag=tag;this.attrs=new Map(Object.entries(attrs));this.children=[]}
  get attributes(){return [...this.attrs].map(([name,value])=>({name,value}))}
  setAttribute(k,v){this.attrs.set(k,v)}
  removeAttribute(k){this.attrs.delete(k)}
  getAttribute(k){return this.attrs.get(k)??null}
  hasAttribute(k){return this.attrs.has(k)}
  querySelectorAll(selector){
    const all=this.children.flatMap(c=>[c,...c.querySelectorAll('*')]);
    if(selector==='*')return all;
    if(selector==='script')return all.filter(c=>c.tag==='script');
    const attrs=[...selector.matchAll(/\[([^\]]+)\]/g)].map(m=>m[1]);
    return all.filter(c=>attrs.some(a=>c.hasAttribute(a)));
  }
}
test('canvas mantém scripts e eventos inertes e restaura o código ao salvar',()=>{
  const doc=new Element('body'),button=new Element('button',{onclick:'salvar()',class:'btn'}),script=new Element('script',{src:'app.js',type:'module',defer:''});
  doc.children.push(button,script);
  freeze(doc);
  assert.equal(button.hasAttribute('onclick'),false);
  assert.equal(script.hasAttribute('src'),false);
  assert.equal(script.getAttribute('type'),'application/x-nolvya-inert');
  thaw(doc);
  assert.equal(button.getAttribute('onclick'),'salvar()');
  assert.equal(script.getAttribute('src'),'app.js');
  assert.equal(script.getAttribute('type'),'module');
  assert.equal(script.hasAttribute('data-nv-editor-script'),false);
});
test('canvas preserva eventos editados durante a edição',()=>{
  const doc=new Element('body'),button=new Element('button',{onclick:'antigo()'});doc.children.push(button);
  freeze(doc);button.setAttribute('onclick','novo()');thaw(doc);
  assert.equal(button.getAttribute('onclick'),'novo()');
});
