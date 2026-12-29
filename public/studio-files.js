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
 const amount=list=>list.reduce((sum,f)=>sum+(f.kind==='binary'?Math.ceil(f.content.length*3/4):bytes(f.content)),0);
 if(amount(fs)>Math.max(maxBytes,previous?amount(entries(previous)):0))throw Error('Limite de 2 MiB de arquivos do workspace.');
}
function apply(p,next){check(next,p);for(const k of ['code','css','js','visualPages','fileTree'])if(Object.hasOwn(next,k))p[k]=next[k];if(!Object.hasOwn(next,'gjs'))delete p.gjs;return p}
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
function restore(p,id){
 const version=p.fileHistory?.find(v=>v.id===id);if(!version)throw Error('Versão não encontrada.');
 const next=clone(p);remember(next,'Antes da restauração');const backup=next.fileHistory[0].id,data=clone(version.data);check(data,p);Object.assign(next,data);if(!Object.hasOwn(data,'gjs'))delete next.gjs;
 remember(next,'Versão restaurada');if(!next.fileHistory.some(v=>v.id===backup))throw Error('Histórico sem espaço para preservar a versão atual. Exporte o projeto antes de restaurar.');
 Object.assign(p,next);if(!Object.hasOwn(next,'gjs'))delete p.gjs;return p
}
function compare(p,version){const older=new Map(entries(version.data).map(f=>[f.path,f])),now=new Map(entries(p).map(f=>[f.path,f]));return [...new Set([...older.keys(),...now.keys()])].sort().map(path=>({path,before:older.get(path),after:now.get(path)})).filter(x=>!x.before||!x.after||x.before.kind!==x.after.kind||x.before.content!==x.after.content)}
function importProject(name,files,dirs=[]){
 const p={name,code:'',css:'',js:'',visualPages:[],fileTree:{version:1,slots:{code:null,css:null,js:null},pages:{},files:[],folders:[...dirs],imported:true}};
 const first=files.find(f=>f.path==='index.html'&&f.kind==='text')||files.find(f=>/\.html?$/i.test(f.path)&&f.kind==='text');if(first){p.code=first.content;p.fileTree.slots.code=first.path}
 for(const f of files){if(f===first)continue;p.fileTree.files.push({...f})}
 check(p);return p
}
return {entries,folders,find,ensure,check,clean,create,edit,relocate,remove,search,resolve,snapshot,remember,restore,compare,importProject,maxFiles,maxBytes,defaults};
});

