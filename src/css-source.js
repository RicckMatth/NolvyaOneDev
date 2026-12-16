import {parser} from '@lezer/css';

const transient=new Set(['hover','active','focus','focus-visible','focus-within','visited','link','target','checked','disabled','enabled','before','after','first-line','first-letter','selection','placeholder','marker','backdrop','file-selector-button']);
function previewSelector(selector){
 const edits=[];
 parser.parse(selector+'{}').iterate({enter(ref){
  if(ref.name!=='PseudoClassSelector')return;
  const name=ref.node.getChild('PseudoClassName');if(!name)return;
  const double=selector.slice(name.from-2,name.from)==='::';
  if(double||transient.has(selector.slice(name.from,name.to).toLowerCase()))
   edits.push({from:name.from-(double?2:1),to:ref.to});
 }});
 let result=selector;
 for(const e of edits.sort((a,b)=>b.from-a.from))result=result.slice(0,e.from)+result.slice(e.to);
 return result.trim()||'*';
}
// A regra mais interna sob o cursor fornece o seletor usado na prévia.
export function mapCSS(source){
 const rules=[];
 const tree=parser.parse(source);
 function selectorFor(node){
  const block=node.getChild('Block');if(!block)return null;
  const raw=source.slice(node.from,block.from).trim();
  if(!raw)return null;
  let parent=node.parent;
  while(parent&&parent.name!=='RuleSet')parent=parent.parent;
  if(!parent)return raw;
  const outer=selectorFor(parent);if(!outer)return null;
  // CSS nesting with selector lists is represented with :is().
  return raw.includes('&')?raw.replace(/&/g,':is('+outer+')'):':is('+outer+') '+raw;
 }
 tree.iterate({enter(ref){
  if(ref.name!=='RuleSet')return;
  let ancestor=ref.node.parent;
  while(ancestor){if(ancestor.name==='KeyframesStatement')return false;ancestor=ancestor.parent}
  const selector=selectorFor(ref.node);
  if(selector)rules.push({from:ref.from,to:ref.to,selector:previewSelector(selector)});
 }});
 return {source,rules};
}
export function ruleAt(map,position){
 let best=null;
 for(const rule of map.rules)if(rule.from<=position&&position<rule.to&&(!best||rule.to-rule.from<best.to-best.from))best=rule;
 return best;
}
