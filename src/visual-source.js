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
