/* Compatible virtual file system stored inside each existing project JSON. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.NolvyaFiles=factory()})(globalThis,function(){
'use strict';
const defaults={code:'index.html',css:'styles.css',js:'app.js'},clone=x=>JSON.parse(JSON.stringify(x)),maxFiles=300,maxBytes=2*1024*1024,historyBytes=1024*1024;
const bytes=x=>new TextEncoder().encode(x).length;
function clean(path,folder=false){
 if(typeof path!=='string'||!path||path!==path.trim()||bytes(path)>480||/[\\\x00-\x1f\x7f]/.test(path)||path.startsWith('/')||/^[a-z]:/i.test(path))throw Error('Caminho inválido.');
 if(folder)path=path.replace(/\/$/,'');
 if(path.split('/').some(v=>!v||v==='.'||v==='..'||v.toLowerCase()==='.git'||/[<>:"|?*]/.test(v)))throw Error('Caminho inválido: '+path);
 return path;
}
function layout(p){
 const t=p.fileTree||{version:1,slots:{...defaults},pages:{},files:[],folders:[],imported:false};
 // Older visual/pro editors may recreate a previously removed stylesheet or script.
 // Preserve such actual content and expose it, without resurrecting empty deleted files.
 if(!p.fileTree)return t;
 const slots={...t.slots},occupied=new Set([...Object.values(slots).filter(Boolean),...t.files.map(f=>f.path),...(p.visualPages||[]).map(pg=>t.pages[pg.id]||pg.id+'.html')].map(x=>x.toLowerCase()));
 for(const slot of Object.keys(defaults)){if(slots[slot]===null&&p[slot]){let name=defaults[slot],i=1;while(occupied.has(name.toLowerCase())||[...occupied].some(x=>x.startsWith(name.toLowerCase()+'/')))name='recuperado-'+i+++'-'+defaults[slot];slots[slot]=name;occupied.add(name.toLowerCase())}}
 return {...t,slots};
}
function entries(p){
 const t=layout(p),out=[];
 for(const [slot,path] of Object.entries(t.slots))if(path!==null&&path!==undefined&&Object.hasOwn(defaults,slot))out.push({path,slot,content:p[slot]||'',kind:'text'});
 for(const page of p.visualPages||[]){const path=t.pages[page.id]||page.id+'.html';out.push({path,pageId:page.id,content:page.code||'',kind:'text'})}
 for(const f of t.files)out.push({...f});
 return out.sort((a,b)=>a.path.localeCompare(b.path));
}
function folders(p){const out=new Set(layout(p).folders);for(const path of [...out,...entries(p).map(e=>e.path)]){let parts=path.split('/');while(parts.length>1){parts.pop();out.add(parts.join('/'))}}return [...out].sort()}
function find(p,path){return entries(p).find(f=>f.path===path)}
function ensure(p){p.fileTree=layout(p);return p.fileTree}
function check(p,previous=null){
 const fs=entries(p),dirs=folders(p),all=new Set();
 if(fs.length>Math.max(maxFiles,previous?entries(previous).length:0)||dirs.length>Math.max(maxFiles,previous?folders(previous).length:0))throw Error('Limite de 300 arquivos e 300 pastas por projeto.');
 for(const f of fs){clean(f.path);if(all.has(f.path.toLowerCase()))throw Error('Arquivo em conflito: '+f.path);all.add(f.path.toLowerCase())}
 const seen=new Set();for(const dir of dirs){clean(dir,true);const k=dir.toLowerCase();if(all.has(k)||seen.has(k))throw Error('Pasta em conflito: '+dir);seen.add(k)}
 const amount=list=>list.reduce((sum,f)=>sum+(f.kind==='binary'?Math.floor(f.content.length*3/4)-(f.content.endsWith('==')?2:f.content.endsWith('=')?1:0):bytes(f.content)),0);
 if(amount(fs)>Math.max(maxBytes,previous?amount(entries(previous)):0))throw Error('Limite de 2 MiB de arquivos do workspace.');
}
function apply(p,next){check(next,p);for(const k of ['code','css','js','visualPages','fileTree'])if(Object.hasOwn(next,k))p[k]=next[k];if(Object.hasOwn(next,'gjs'))p.gjs=next.gjs;else delete p.gjs;return p}
function edit(p,path,content){const f=find(p,path);if(!f||f.kind!=='text')throw Error('Arquivo não editável.');const next={...p,fileTree:clone(layout(p)),visualPages:clone(p.visualPages||[])},t=ensure(next);
 if(f.slot){next[f.slot]=content;delete next.gjs}else if(f.pageId){next.visualPages.find(x=>x.id===f.pageId).code=content;delete next.gjs}else t.files.find(x=>x.path===path).content=content;
 return apply(p,next)
}
function create(p,path,folder=false,content='',kind='text'){
 path=clean(path,folder);const next=clone(p),t=ensure(next);
 if(find(next,path)||folders(next).includes(path))throw Error('Já existe: '+path);
 if(folder)t.folders.push(path);else if(kind==='text'&&path==='index.html'&&t.slots.code===null){t.slots.code=path;next.code=content}
 else if(kind==='text'&&path==='styles.css'&&t.slots.css===null){t.slots.css=path;next.css=content}
 else if(kind==='text'&&path==='app.js'&&t.slots.js===null){t.slots.js=path;next.js=content}
 else t.files.push({path,content,kind});
 return apply(p,next)
}
function relocate(p,from,to){to=clean(to);const next=clone(p),t=ensure(next);const dir=folders(next).includes(from);
 if(!dir&&!find(next,from))throw Error('Arquivo ou pasta não existe.');
 if(from===to)return p;if(dir&&to.startsWith(from+'/'))throw Error('Uma pasta não pode conter a si mesma.');
 if(find(next,to)||folders(next).includes(to))throw Error('Destino já existe.');
 const mv=x=>x===from||x.startsWith(from+'/')?to+x.slice(from.length):x;
 for(const f of entries(next)){const dest=mv(f.path);if(dest===f.path)continue;if(f.slot)t.slots[f.slot]=dest;else if(f.pageId)t.pages[f.pageId]=dest;else t.files.find(x=>x.path===f.path).path=dest}
 t.folders=t.folders.map(mv);return apply(p,next)
}
function remove(p,path){
 const next=clone(p),t=ensure(next),match=x=>x===path||x.startsWith(path+'/');
 if(!find(next,path)&&!folders(next).includes(path))throw Error('Arquivo ou pasta não existe.');
 const list=entries(next).filter(f=>match(f.path));for(const f of list){if(f.slot){t.slots[f.slot]=null;next[f.slot]='';delete next.gjs}else if(f.pageId){delete next.gjs;next.visualPages=next.visualPages.filter(x=>x.id!==f.pageId);delete t.pages[f.pageId]}}
 t.files=t.files.filter(f=>!match(f.path));t.folders=t.folders.filter(f=>!match(f));return apply(p,next)
}
function search(p,q){q=q.trim().toLowerCase();if(!q)return [];const matches=[];for(const f of entries(p)){
 if(f.path.toLowerCase().includes(q))matches.push({path:f.path,line:0,text:f.path});
 if(f.kind==='text')f.content.split('\n').forEach((line,i)=>{if(matches.length<400&&line.toLowerCase().includes(q))matches.push({path:f.path,line:i+1,text:line.slice(0,240)})});
 if(matches.length>=400)break
 }return matches.slice(0,400)}
function resolve(path,ref){if(typeof ref!=='string'||!ref||/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(ref))return null;try{const u=new URL(ref,'https://project.invalid/'+path);return u.origin==='https://project.invalid'?decodeURIComponent(u.pathname.slice(1)):null}catch{return null}}
function snapshot(p){const s={name:p.name,code:p.code||'',css:p.css||'',js:p.js||'',visualPages:clone(p.visualPages||[]),visualAssets:clone(p.visualAssets||[]),fileTree:clone(layout(p))};if(p.gjs!==undefined)s.gjs=clone(p.gjs);return s}
function remember(p,label='Versão salva'){
 const data=snapshot(p),raw=JSON.stringify(data);if(bytes(raw)>historyBytes)throw Error('Projeto acima de 1 MiB: exporte ZIP para manter uma versão completa.');
 const history=Array.isArray(p.fileHistory)?p.fileHistory:[];if(history[0]&&JSON.stringify(history[0].data)===raw)return false;
 const versions=[{id:globalThis.crypto?.randomUUID?.()||String(Date.now())+Math.random(),when:Date.now(),label,data},...history].slice(0,12);
 while(versions.length>1&&bytes(JSON.stringify(versions))>historyBytes)versions.pop();p.fileHistory=versions;return true
}
// File operations need not copy an entire project. Persist inverse operations, storing
// bytes only when an operation would otherwise remove them. Snapshots remain readable.
const operationBudget=3*1024*1024,operationLimit=12;
function snapshotFits(p){return bytes(JSON.stringify(snapshot(p)))<=historyBytes}
function commitOperation(p,next){check(next,p);Object.assign(p,next);if(!Object.hasOwn(next,'gjs'))delete p.gjs;return p}
function captureRemoved(p,path){
 const t=layout(p),matches=x=>x===path||x.startsWith(path+'/'),out={type:'restoreRemoved',path,slots:[],pages:[],files:[],folders:t.folders.filter(matches)};
 for(const f of entries(p).filter(f=>matches(f.path))){
  if(f.slot)out.slots.push({slot:f.slot,path:f.path,content:f.content});
  else if(f.pageId){const index=(p.visualPages||[]).findIndex(pg=>pg.id===f.pageId);out.pages.push({index,path:f.path,page:clone(p.visualPages[index])})}
  else out.files.push({index:t.files.findIndex(v=>v.path===f.path),file:clone(f)});
 }
 if((out.slots.length||out.pages.length)&&Object.hasOwn(p,'gjs'))out.gjs=clone(p.gjs);
 return out
}
function restoreRemoved(p,op){
 const next=clone(p),t=ensure(next);
 const checkFree=path=>{if(find(next,path)||folders(next).includes(path))throw Error('Já existe conteúdo em '+path+'. Mova ou renomeie a seleção antes de desfazer.')};
 for(const f of op.slots){checkFree(f.path);if(t.slots[f.slot]!=null||next[f.slot])throw Error('O arquivo-base '+f.slot+' foi recriado. Renomeie ou mova a versão atual antes de restaurar.');t.slots[f.slot]=f.path;next[f.slot]=f.content}
 next.visualPages??=[];
 for(const f of [...op.pages].sort((a,b)=>a.index-b.index)){checkFree(f.path);if(next.visualPages.some(pg=>pg.id===f.page.id))throw Error('Identificador de página já em uso.');next.visualPages.splice(Math.min(f.index,next.visualPages.length),0,clone(f.page));t.pages[f.page.id]=f.path}
 for(const f of [...op.files].sort((a,b)=>a.index-b.index)){checkFree(f.file.path);t.files.splice(Math.min(f.index,t.files.length),0,clone(f.file))}
 for(const f of op.folders){if(find(next,f))throw Error('Existe um arquivo em '+f+'.');if(!t.folders.includes(f))t.folders.push(f)}
 if(Object.hasOwn(op,'gjs')){
  if(Object.hasOwn(next,'gjs')&&JSON.stringify(next.gjs)!==JSON.stringify(op.gjs))throw Error('Existe um estado visual mais recente. Exporte-o antes de restaurar esta operação.');
  next.gjs=clone(op.gjs)
 }
 return apply(p,next)
}
function fingerprint(s){let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return (h>>>0).toString(16)+':'+s.length}
function scopeFingerprint(p,path){
 const within=x=>x===path||x.startsWith(path+'/');
 return fingerprint(JSON.stringify([entries(p).filter(f=>within(f.path)).map(f=>[f.path,f.kind,f.slot||'',f.pageId||'',fingerprint(f.content)]),folders(p).filter(within)]))
}
function requireScope(p,path,expected){if(expected!==undefined&&scopeFingerprint(p,path)!==expected)throw Error('O conteúdo ou caminho mudou desde a operação. Nada foi alterado.')}
function textPatch(path,current,target){
 let start=0,tail=0;while(start<current.length&&start<target.length&&current[start]===target[start])start++;
 while(current.length-tail>start&&target.length-tail>start&&current[current.length-tail-1]===target[target.length-tail-1])tail++;
 return {type:'textPatch',path,start,remove:current.length-start-tail,insert:target.slice(start,target.length-tail),expected:fingerprint(current)}
}
function unpatch(current,op){
 if(fingerprint(current)!==op.expected||op.start<0||op.remove<0||op.start+op.remove>current.length)throw Error('O arquivo mudou depois desta operação. Nenhum conteúdo foi descartado.');
 return current.slice(0,op.start)+op.insert+current.slice(op.start+op.remove)
}
function executeOperation(p,op){
 if(op.type==='create'){const path=clean(op.path,!!op.folder);create(p,path,!!op.folder,op.content||'',op.kind||'text');return {type:'remove',path,expected:scopeFingerprint(p,path)}}
 if(op.type==='move'){if(op.from===op.to)return null;requireScope(p,op.from,op.expected);relocate(p,op.from,op.to);return {type:'move',from:op.to,to:op.from,expected:scopeFingerprint(p,op.to)}}
 if(op.type==='remove'){requireScope(p,op.path,op.expected);const inverse=captureRemoved(p,op.path);remove(p,op.path);return inverse}
 if(op.type==='restoreRemoved'){restoreRemoved(p,op);return {type:'remove',path:op.path,expected:scopeFingerprint(p,op.path)}}
 if(op.type==='renameProject'){const name=String(op.name||'').trim();if(!name||name.length>80)throw Error('Informe de 1 a 80 caracteres.');if(op.expected!==undefined&&p.name!==op.expected)throw Error('O nome do projeto mudou desde a operação.');const inverse={type:'renameProject',name:p.name,expected:name};if(name===p.name)return null;p.name=name;return inverse}
 if(op.type==='restoreSnapshot'){const inverse={type:'restoreSnapshot',data:snapshot(p)},data=clone(op.data);check(data,p);Object.assign(p,data);if(!Object.hasOwn(data,'gjs'))delete p.gjs;return inverse}
 if(op.type==='textPatch'){const f=find(p,op.path);if(!f||f.kind!=='text')throw Error('Arquivo não editável.');const target=unpatch(f.content,op),inverse=textPatch(op.path,target,f.content),had=Object.hasOwn(p,'gjs'),legacy=had?clone(p.gjs):null;
  edit(p,op.path,target);if(Object.hasOwn(op,'restoreGjs'))p.gjs=clone(op.restoreGjs);else if(op.removeGjs)delete p.gjs;
  const has=Object.hasOwn(p,'gjs');if(had&&(!has||JSON.stringify(legacy)!==JSON.stringify(p.gjs)))inverse.restoreGjs=legacy;else if(!had&&has)inverse.removeGjs=true;return inverse}
 throw Error('Operação desconhecida.')
}
function historyStack(p,name){return Array.isArray(p[name])?p[name]:[]}
function pruneOperations(p,protectedEntry){
 const stacks=['fileUndo','fileRedo'];for(const name of stacks)p[name]=historyStack(p,name).slice(0,operationLimit);
 function allBytes(){return bytes(JSON.stringify([p.fileUndo,p.fileRedo]))}
 // Always retain the newest inverse, even when it contains a complete removed 2 MiB file.
 while(allBytes()>operationBudget){
  const candidates=stacks.map(name=>({name,entry:p[name].at(-1)})).filter(x=>x.entry&&x.entry!==protectedEntry);
  if(!candidates.length)break;
  candidates.sort((a,b)=>a.entry.when-b.entry.when);p[candidates[0].name].pop()
 }
}
function recordOperation(p,op,label){
 const next=clone(p),canBefore=snapshotFits(next);
 if(canBefore)remember(next,'Antes: '+label);
 const inverse=executeOperation(next,op);if(!inverse)return false;
 const record={label,when:Date.now(),op:inverse};next.fileUndo=[record,...historyStack(next,'fileUndo')];next.fileRedo=historyStack(next,'fileRedo');
 pruneOperations(next,record);
 if(snapshotFits(next))remember(next,label);commitOperation(p,next);return true
}
function editWithUndo(p,path,content,group=''){
 const f=find(p,path);if(!f||f.kind!=='text')throw Error('Arquivo não editável.');if(f.content===content)return false;
 const next={...p,fileTree:clone(layout(p)),visualPages:clone(p.visualPages||[]),fileUndo:clone(historyStack(p,'fileUndo')),fileRedo:clone(historyStack(p,'fileRedo'))};
 let original=f.content,originalGjs=Object.hasOwn(p,'gjs')?p.gjs:undefined;const old=next.fileUndo[0];
 if(group&&old?.group===group&&old.op?.type==='textPatch'&&old.op.path===path){original=unpatch(f.content,old.op);if(Object.hasOwn(old.op,'restoreGjs'))originalGjs=old.op.restoreGjs;next.fileUndo.shift()}
 edit(next,path,content);const record={label:'Editar '+path,when:Date.now(),group,op:textPatch(path,content,original)};
 if(originalGjs!==undefined&&!Object.hasOwn(next,'gjs'))record.op.restoreGjs=clone(originalGjs);
 if(original!==content)next.fileUndo.unshift(record);else if(Object.hasOwn(record.op,'restoreGjs'))next.gjs=clone(record.op.restoreGjs);
 pruneOperations(next,record);commitOperation(p,next);return true
}
function undoOperation(p,redo=false){
 const from=redo?'fileRedo':'fileUndo',to=redo?'fileUndo':'fileRedo',next=clone(p),item=historyStack(next,from)[0];
 if(!item)throw Error('Nenhuma operação disponível.');
 const inverse=executeOperation(next,item.op);if(!inverse)throw Error('A operação não pode ser aplicada no estado atual.');
 next[from]=historyStack(next,from).slice(1);const record={label:item.label,when:Date.now(),op:inverse};next[to]=[record,...historyStack(next,to)];
 pruneOperations(next,record);
 commitOperation(p,next);return item.label
}
function restore(p,id){
 const version=p.fileHistory?.find(v=>v.id===id);if(!version)throw Error('Versão não encontrada.');
 const next=clone(p);
 if(snapshotFits(next))remember(next,'Antes da restauração');
 const inverse=executeOperation(next,{type:'restoreSnapshot',data:clone(version.data)});
 const record={label:'Restaurar versão '+version.label,when:Date.now(),op:inverse};next.fileUndo=[record,...historyStack(next,'fileUndo')];next.fileRedo=historyStack(next,'fileRedo');
 pruneOperations(next,record);if(snapshotFits(next))remember(next,'Versão restaurada');
 commitOperation(p,next);return p
}
function compare(p,version){const older=new Map(entries(version.data).map(f=>[f.path,f])),now=new Map(entries(p).map(f=>[f.path,f]));return [...new Set([...older.keys(),...now.keys()])].sort().map(path=>({path,before:older.get(path),after:now.get(path)})).filter(x=>!x.before||!x.after||x.before.kind!==x.after.kind||x.before.content!==x.after.content)}
function importProject(name,files,dirs=[]){
 const p={name,code:'',css:'',js:'',visualPages:[],fileTree:{version:1,slots:{code:null,css:null,js:null},pages:{},files:[],folders:[...dirs],imported:true}};
 const first=files.find(f=>f.path==='index.html'&&f.kind==='text')||files.find(f=>/\.html?$/i.test(f.path)&&f.kind==='text');if(first){p.code=first.content;p.fileTree.slots.code=first.path}
 for(const f of files){if(f===first)continue;p.fileTree.files.push({...f})}
 check(p);return p
}
return {entries,folders,find,ensure,check,clean,create,edit,relocate,remove,search,resolve,snapshot,snapshotFits,remember,restore,compare,importProject,recordOperation,editWithUndo,undoOperation,maxFiles,maxBytes,defaults};
});

