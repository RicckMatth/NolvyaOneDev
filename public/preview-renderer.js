(()=>{
 'use strict';
 const active=new WeakMap();
 function boot(config){
  const send=(type,data)=>parent.postMessage({type,id:config.token,...data},'*');let errors=0,reported=0;
  function report(level,message,file,line,column){
   if(++reported>200)return;
   const fileName=String(file||'');const entry=config.map.find(x=>fileName===x.url)||config.map.find(x=>Number(line)>=x.start&&Number(line)<=x.end&&(!fileName||fileName==='about:srcdoc'));
   let n=Number(line)||null;
   if(entry&&n){if(fileName===entry.url)n=Math.max(1,n-1+(entry.originalStart||1)-1);else if(n>=entry.start&&n<=entry.end)n=n-entry.start+(entry.originalStart||1)}
    send('nolvya-preview-console',{level,message:String(message).slice(0,1500),file:entry?.path||fileName.slice(0,480)||config.html,line:n,column:Number(column)||null});
  }
  const blocked=new Set();
  function reportBlocked(raw,directive){
   if(!config.imported||typeof raw!=='string'||!raw)return false;
   let url;try{url=new URL(raw,document.baseURI)}catch{return false}
   if(!/^(https?|wss?|ftp):$/.test(url.protocol))return false;
   const label=(url.origin+url.pathname).slice(0,480);
   if(blocked.size<200&&!blocked.has(label)){blocked.add(label);send('nolvya-preview-external-blocked',{url:label,directive:String(directive||'recurso de rede').slice(0,80),file:config.html})}
   return true
  }
  addEventListener('securitypolicyviolation',e=>{reportBlocked(e.blockedURI,e.effectiveDirective||e.violatedDirective)});
  addEventListener('error',e=>{if(e instanceof ErrorEvent){errors++;report('error',e.message,e.filename,e.lineno,e.colno)}else{const target=e.target,ref=target?.getAttribute?.('src')||target?.getAttribute?.('href')||target?.getAttribute?.('poster');if(!reportBlocked(ref,'recurso de rede')){errors++;report('error','Falha ao carregar recurso: '+(ref||target?.tagName||'recurso'),config.html,null,null)}}},true);
  addEventListener('unhandledrejection',e=>{errors++;const value=e.reason,stack=String(value?.stack||''),m=stack.match(/(nolvya-preview:\/\/[^\s():]+):(\d+):(\d+)/);
   report('error',value?.message||String(value),m?.[1],m?.[2],m?.[3])});
  for(const level of ['log','info','warn','error']){const original=console[level].bind(console);console[level]=(...args)=>{original(...args);const stack=String(new Error().stack||''),m=stack.match(/(nolvya-preview:\/\/[^\s():]+):(\d+):(\d+)/);report(level,args.map(v=>{try{return typeof v==='string'?v:JSON.stringify(v)??String(v)}catch{return String(v)}}).join(' '),m?.[1],m?.[2],m?.[3])}}
  addEventListener('DOMContentLoaded',()=>{const nodes=[...document.body.querySelectorAll('*')].filter(e=>!['SCRIPT','STYLE','LINK','META'].includes(e.tagName)&&e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0);send('nolvya-preview-ready',{visible:nodes.length,errors})});
 }
 function documentFor(project,token,hash='',root=project,path='index.html'){
  const F=window.NolvyaFiles,files=F?F.entries(root):[],isMain=project===root,tree=root.fileTree,imported=!!tree?.imported;
  const doc=new DOMParser().parseFromString(project.code||'','text/html'),map=[];
  const local=(ref,from=path)=>F?.resolve(from,ref);
  const get=(ref,from=path)=>files.find(f=>f.path===local(ref,from));
  const escapeStyle=s=>String(s).replace(/<\/style/gi,'<\\/style'),escapeScript=s=>String(s).replace(/<\/script/gi,'<\\/script');
  function data(f){let mime=({png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif',svg:'image/svg+xml',woff:'font/woff',woff2:'font/woff2',ico:'image/x-icon',mp3:'audio/mpeg',mp4:'video/mp4',json:'application/json'})[f.path.split('.').at(-1).toLowerCase()]||'application/octet-stream';return f.kind==='binary'?'data:'+mime+';base64,'+f.content:'data:'+mime+';charset=utf-8,'+encodeURIComponent(f.content)}
  function css(source,from){return escapeStyle(source.replace(/url\(\s*(['"]?)([^)'"]+)\1\s*\)/gi,(whole,q,url)=>{const f=get(url.trim(),from);return f?'url("'+data(f)+'")':whole}))}
  const base=doc.createElement('base');base.href=location.origin+'/';if(!doc.querySelector('base'))doc.head.prepend(base);
  const viewport=doc.querySelector('meta[name=viewport]')||doc.createElement('meta');viewport.name='viewport';viewport.content='width=device-width,initial-scale=1';if(!viewport.parentNode)doc.head.append(viewport);
  // A sourceURL plus the serialized document offset permits source/line attribution for inline classic scripts.
  const mark=(node,source,file,originalStart=1)=>{const url='nolvya-preview://'+encodeURIComponent(file)+'?script='+map.length,marker='/* NV_SOURCE_'+token+'_'+map.length+' */';map.push({url,path:file,marker,originalStart,start:0,end:0,lines:String(source).split('\n').length});node.textContent=marker+'\n'+escapeScript(source)+'\n//# sourceURL='+url;return node};
  let hadCss=false,hadJs=false;
  for(const node of doc.querySelectorAll('link[rel=stylesheet]')){
   const ref=node.getAttribute('href')||'',f=get(ref);
   if(!imported&&f?.slot==='css'){node.remove()}else if(f?.kind==='text'&&/\.css$/i.test(f.path)){const style=doc.createElement('style');style.textContent=css(f.content,f.path);node.replaceWith(style);if(f.slot==='css')hadCss=true}
   else if(!imported&&/(^|\/)styles\.css(?:[?#]|$)/.test(ref)){node.remove()}
  }
  for(const node of Array.from(doc.querySelectorAll('script'))){
   const ref=node.getAttribute('src')||'',f=ref&&get(ref),type=(node.getAttribute('type')||'').toLowerCase();
   if(type&&type!=='text/javascript'&&type!=='application/javascript'&&type!=='module')continue;
   if(!imported&&f?.slot==='js'){node.remove()}else if(f?.kind==='text'&&/\.[cm]?js$/i.test(f.path)&&type!=='module'){
    const inline=doc.createElement('script');mark(inline,f.content,f.path);node.replaceWith(inline);if(f.slot==='js')hadJs=true
   }else if(!imported&&ref&&/(^|\/)app\.js(?:[?#]|$)/.test(ref))node.remove();
   else if(!ref&&node.textContent&&type!=='module'){/* Keep inline HTML scripts in place. Their source attribution is approximate after DOM normalization. */mark(node,node.textContent,path,Math.max(1,String(project.code).slice(0,Math.max(0,String(project.code).indexOf(node.textContent))).split('\n').length))}
  }
  for(const node of doc.querySelectorAll('img[src],audio[src],video[src],source[src],video[poster]'))for(const attr of ['src','poster'])if(node.hasAttribute(attr)){const f=get(node.getAttribute(attr));if(f)node.setAttribute(attr,data(f))}
  if(!imported&&!hadCss&&project.css){const style=doc.createElement('style');style.textContent=css(project.css,tree?.slots?.css||'styles.css');doc.head.append(style)}
  if(!imported&&!hadJs&&project.js){const script=doc.createElement('script');mark(script,project.js,isMain?(tree?.slots?.js||'app.js'):path+' (JavaScript)');doc.body.append(script)}
  window.NolvyaPreviewNav?.install(doc,token,hash);
  if(imported){doc.querySelectorAll('meta[http-equiv=\"Content-Security-Policy\" i],base').forEach(n=>n.remove());const policy=doc.createElement('meta');policy.httpEquiv='Content-Security-Policy';policy.content="default-src 'none'; script-src 'unsafe-inline' data:; style-src 'unsafe-inline' data:; img-src data:; font-src data:; media-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'";doc.head.prepend(policy)}
  const logger=doc.createElement('script');const placeholder='NV_BOOT_'+token;logger.textContent=placeholder;if(imported){const policy=doc.head.querySelector('meta[http-equiv=\"Content-Security-Policy\" i]');policy.after(logger)}else doc.head.prepend(logger);
  const initial='<!doctype html>'+doc.documentElement.outerHTML;
  // The bootstrap is a single physical line so substituting it does not change offsets.
  for(const row of map){const idx=initial.indexOf(row.marker);row.start=idx<0?0:initial.slice(0,idx).split('\n').length+1;row.end=row.start+row.lines-1}
  const config=JSON.stringify({token,html:path,map,imported}).replace(/</g,'\\u003c');return initial.replace(placeholder,() => '('+boot.toString().replace(/\n/g,' ')+')('+config+');')
 }
 function warningNode(frame){return frame.id==='liveFrame'?document.getElementById('previewExternalWarning'):null}
 function resetWarning(frame){const node=warningNode(frame);if(node){node.textContent='';node.hidden=true}}
 function stop(frame){
  resetWarning(frame);
  const old=active.get(frame);if(old){clearTimeout(old.timer);old.controller?.abort();if(old.listener)removeEventListener('message',old.listener);active.delete(frame)}
  frame.removeAttribute('srcdoc');frame.removeAttribute('src');
 }
 function consoleNode(frame){return frame.id==='liveFrame'?document.getElementById('previewConsoleLog'):null}
 function appendConsole(frame,data){const box=consoleNode(frame);if(!box||box.children.length>=200||!['log','info','warn','error'].includes(data.level)||typeof data.message!=='string'||typeof data.file!=='string')return;
  const row=document.createElement('li');row.dataset.level=data.level;const location=document.createElement('small');location.textContent=data.file.slice(0,480)+(Number.isFinite(data.line)?':'+Math.max(1,Math.trunc(data.line)):'')+(Number.isFinite(data.column)?':'+Math.max(1,Math.trunc(data.column)):'');
  const text=document.createElement('span');text.textContent=data.level.toUpperCase()+' · '+data.message.slice(0,1500);row.append(text,location);box.append(row);if(data.level==='error'){const d=box.closest('details');if(d)d.open=true}
  const c=document.getElementById('previewConsoleCount');if(c)c.textContent=String(box.children.length)
 }
 function show(frame,project,status,root=project,id='main',hash='',explicitPath=''){
  stop(frame);const box=consoleNode(frame);if(box){box.replaceChildren();const c=document.getElementById('previewConsoleCount');if(c)c.textContent='0'}
  if(!project||!String(project.code||'').trim()){status('O projeto está sem HTML. Crie ou edite uma página HTML.','error');return}
  const token=globalThis.crypto?.randomUUID?.()||String(Date.now())+Math.random();
  const F=window.NolvyaFiles,path=explicitPath||(id==='main'?(root.fileTree?.slots?.code||'index.html'):(root.fileTree?.pages?.[id]||id+'.html'));
  let source;try{source=documentFor(project,token,hash,root,path)}catch{status('Não foi possível preparar a prévia. Confira o HTML em Código.','error');return}
  const entry={timer:null,listener:null,blocked:new Set()};active.set(frame,entry);
  entry.listener=e=>{
   if(e.source!==frame.contentWindow||e.origin!=='null'||e.data?.id!==token)return;
   if(e.data.type==='nolvya-preview-console')appendConsole(frame,e.data);
   if(e.data.type==='nolvya-preview-external-blocked'&&root.fileTree?.imported&&typeof e.data.url==='string'&&typeof e.data.directive==='string'){
    const url=e.data.url.slice(0,480);if(!/^(?:https?|wss?|ftp):\/\//i.test(url)||entry.blocked.has(url)||entry.blocked.size>=200)return;
    entry.blocked.add(url);const label=entry.blocked.size===1?'1 recurso externo bloqueado':'Recursos externos bloqueados: '+entry.blocked.size;
    const warning=warningNode(frame);if(warning){warning.textContent=label+' · a prévia ZIP não permite conexões externas. Veja o console.';warning.hidden=false}
    appendConsole(frame,{level:'warn',message:'Recurso externo bloqueado pela política de segurança da prévia importada: '+url+' ('+e.data.directive.slice(0,80)+'). Inclua o recurso no ZIP para usar localmente.',file:path,line:null,column:null});
    const details=consoleNode(frame)?.closest('details');if(details)details.open=true
   }
   if(e.data.type==='nolvya-preview-ready'){
    clearTimeout(entry.timer);status(!e.data.visible?'O HTML não contém elementos visíveis.':e.data.errors?'Página carregada com avisos de JavaScript.':'Prévia carregada.',!e.data.visible?'error':'ok');
   }
   if(e.data.type==='nolvya-preview-navigation'){
    if(e.data.kind==='form'){status('Envio de formulário desativado na prévia.','info');return}
    const f=F?.find(root,F.resolve(path,e.data.href)||'');
    if(f?.kind==='text'&&/\.html?$/i.test(f.path)){
     const next=f.slot==='code'?root:f.pageId?root.visualPages.find(p=>p.id===f.pageId):{code:f.content,css:'',js:''};
     if(next){let h='';try{h=new URL(e.data.href,'https://project.invalid/'+path).hash}catch{}return show(frame,next,status,root,f.pageId||'main',h,f.path)}
    }
    const target=window.NolvyaPreviewNav?.resolve(e.data.href,id),next=target?.id==='main'?root:root.visualPages?.find(p=>p.id===target?.id);
    if(!target||!next){status('Este link não pertence às páginas do projeto.','info');return}
    show(frame,next,status,root,target.id,target.hash||'');
   }
  };
  addEventListener('message',entry.listener);status('Carregando prévia…','loading');
  frame.srcdoc=source;entry.timer=setTimeout(()=>{if(active.get(frame)===entry)status('A prévia não respondeu. Tente recarregar.','error')},8000);
 }
 function showStatic(frame,id,status){
  if(!/^[a-z0-9-]+$/.test(id||'')){status('Modelo inválido.','error');return}
  stop(frame);const controller=new AbortController(),entry={controller};active.set(frame,entry);status('Carregando modelo…','loading');
  (async()=>{let project=null;const response=await fetch('/preset-data/'+encodeURIComponent(id)+'.json',{signal:controller.signal});
   if(response.ok){const data=await response.json();if(data.previewMode==='source')project=data}
   if(!project){const legacy=await fetch('/previews/'+encodeURIComponent(id)+'.html',{signal:controller.signal});if(!legacy.ok)throw Error();project={code:await legacy.text(),css:'',js:''}}
   if(active.get(frame)===entry)show(frame,project,status)
  })().catch(e=>{if(e.name!=='AbortError'&&active.get(frame)===entry)status('Não foi possível carregar o modelo.','error')})
 }
 window.NolvyaPreview={show,showStatic,stop,documentFor};
})();

