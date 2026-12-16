import {parser} from '@lezer/html';

// Offsets are UTF-16 offsets, as used by CodeMirror and the HTML parser.
export function mapHTML(source){
 const entries=[],inserts=[];
 const skip=new Set(['head','script','style','template','noscript','title','base','meta','link']);
 parser.parse(source).iterate({enter(node){
  if(node.name!=='Element')return;
  const open=node.node.getChild('OpenTag')||node.node.getChild('SelfClosingTag');
  const name=open?.getChild('TagName');if(!name)return false;
  const tag=source.slice(name.from,name.to).toLowerCase();
  if(skip.has(tag))return false;
  if(tag==='html'||tag==='body')return;
  const close=node.node.getChild('CloseTag'),children=node.node.getChildren('Element');
  const entry={tag,from:open.from,openTo:open.to,to:node.to,closeFrom:close?.from??null,leaf:!!close&&!children.length};
  entries.push(entry);inserts.push({at:name.to,id:String(open.from)});
 }});
 let marked=source;
 for(const i of inserts.sort((a,b)=>b.at-a.at))marked=marked.slice(0,i.at)+' data-nv-pro-source="'+i.id+'"'+marked.slice(i.at);
 return {source,entries,marked};
}

export function elementAt(map,position){
 let best=null;
 for(const item of map.entries){
  if(item.from<=position&&position<item.to&&(!best||item.to-item.from<best.to-best.from))best=item
 }
 return best
}

// Change only the opening tag (or remove the complete element), leaving the
// surrounding source and its formatting intact.
export function manipulateHTML(source,from,values=null){
 if(!Number.isSafeInteger(from))return null;
 const map=mapHTML(source),item=map.entries.find(x=>x.from===from);
 if(!item)return null;
 if(values===null)return source.slice(0,item.from)+source.slice(item.to);
 const allowed=new Set(['width','height','box-sizing','display','position','left','top','right','bottom','color','background-color','border-color']);
 if(!values||typeof values!=='object'||Array.isArray(values))return null;
 const doc=new DOMParser().parseFromString(map.marked,'text/html');
 const el=doc.querySelector('[data-nv-pro-source="'+from+'"]');if(!el)return null;
 el.removeAttribute('data-nv-pro-source');
 for(const [key,value] of Object.entries(values)){
  if(!allowed.has(key)||typeof value!=='string'||value.length>128||(value&&!CSS.supports(key,value)))return null;
  if(value)el.style.setProperty(key,value);else el.style.removeProperty(key);
 }
 const html=el.cloneNode(false).outerHTML;
 let quote='',end=-1;
 for(let i=0;i<html.length;i++){
  const c=html[i];if(quote){if(c===quote)quote=''}else if(c==='"'||c==="'")quote=c;else if(c==='>'){end=i+1;break}
 }
 if(end<0)return null;
 return source.slice(0,item.from)+html.slice(0,end)+source.slice(item.openTo);
}
