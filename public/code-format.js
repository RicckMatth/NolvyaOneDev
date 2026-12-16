(()=>{
 'use strict';
 const base='/vendor/prettier/';
 const scripts=new Map(),images=new Map();
 let manifestPromise;
 function script(name){
  if(!scripts.has(name))scripts.set(name,new Promise((resolve,reject)=>{
   const el=document.createElement('script');el.src=base+name;
   el.onload=resolve;el.onerror=()=>{scripts.delete(name);el.remove();reject(Error('Formatador indisponível.'))};
   document.head.append(el);
  }));
  return scripts.get(name);
 }
 function manifest(){
  if(!manifestPromise)manifestPromise=fetch('/preset-assets/manifest.json').then(r=>{if(!r.ok)throw Error();return r.json()}).catch(e=>{manifestPromise=null;throw e});
  return manifestPromise;
 }
 async function externalize(css){
  const re=/data:image\/[a-z0-9.+-]+;base64,([a-z0-9+/=]+)/gi;
  const matches=[...css.matchAll(re)];
  if(!matches.length||!window.crypto?.subtle)return css;
  try{
   const known=await manifest();let result=css;
   for(const m of matches){
    const bytes=Uint8Array.from(atob(m[1]),c=>c.charCodeAt(0));
    const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join('');
    if(known[hash])result=result.replace(m[0],known[hash]);
   }
   return result;
  }catch{return css}
 }
 async function format(source,language){
  const parser={html:'html',css:'css',js:'babel'}[language];if(!parser)throw Error('Formato desconhecido.');
  if(language==='css')source=await externalize(source);
  await script('standalone.js');
  const plugins=language==='html'?['html']:language==='css'?['postcss']:['babel','estree'];
  await Promise.all(plugins.map(p=>script('plugins/'+p+'.js')));
  return window.prettier.format(source,{
   parser,plugins:plugins.map(p=>window.prettierPlugins[p]),
   printWidth:100,tabWidth:2,htmlWhitespaceSensitivity:'css',embeddedLanguageFormatting:'off'
  });
 }
 function image(path){
  if(!images.has(path))images.set(path,fetch(path).then(async r=>{
   if(!r.ok)throw Error('Não foi possível incluir a imagem '+path);
   const blob=await r.blob();
   if(!blob.type.startsWith('image/'))throw Error('Arquivo de imagem inválido.');
   return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob)});
  }).catch(e=>{images.delete(path);throw e}));
  return images.get(path);
 }
 async function inlineAssets(source){
  const matches=[...source.matchAll(/\/preset-assets\/[a-z0-9-]+\.(?:webp|png|jpe?g|gif|svg)(?![a-z0-9.-])/gi)];
  const paths=[...new Set(matches.map(m=>m[0]))];let result=source;
  for(const path of paths){const data=await image(path);result=result.split(path).join(data)}
  return result;
 }
 window.NolvyaFormat={format,inlineAssets};
})();
