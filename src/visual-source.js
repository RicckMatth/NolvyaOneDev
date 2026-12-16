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
export function atPosition(map,pos){
 return map.entries.filter(x=>x.from<=pos&&pos<x.to).sort((a,b)=>(a.to-a.from)-(b.to-b.from))[0]||null;
}
export function openingWithStyle(source,entry,key,value){
 const tpl=document.createElement('template');tpl.innerHTML=source.slice(entry.from,entry.openTo);
 const el=tpl.content.firstElementChild;if(!el)return null;
 if(value)el.style.setProperty(key,value);else el.style.removeProperty(key);
 const html=el.outerHTML,closing='</'+el.tagName.toLowerCase()+'>';
 return html.endsWith(closing)?html.slice(0,-closing.length):html;
}
export function escapeText(text){
 const el=document.createElement('span');el.textContent=text;return el.innerHTML;
}

const containers=new Set(['body','div','section','main','article','header','footer','aside','nav','form','fieldset','ul','ol','li','label','details','figure','figcaption','td','th','tr','tbody','thead','blockquote','span','p','a']);
export function insertionPoint(source,target,position='auto'){
 if(!target||position==='root'){
  const matches=[...source.matchAll(/<\/body\s*>/gi)];
  return matches.length?matches.at(-1).index:source.length;
 }
 if(position==='before')return target.from;
 if(position==='inside'||position==='auto'){
  if(containers.has(target.tag)&&target.closeFrom!==null)return target.closeFrom;
 }
 return target.to;
}
export function insertMarkup(source,target,position,markup){
 const at=insertionPoint(source,target,position),lineStart=source.lastIndexOf('\n',at-1)+1;
 const prefix=source.slice(lineStart,at),indent=(prefix.match(/^\s*/)||[''])[0].replace(/\n/g,'');
 const snippet=markup.trim().replace(/\n/g,'\n'+indent);
 const before='\n'+indent,after='\n'+indent;
 return {from:at,to:at,insert:before+snippet+after,elementFrom:at+before.length};
}
