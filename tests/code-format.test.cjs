const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {webcrypto}=require('node:crypto');
const dir=process.env.PUBLIC_DIR||path.join(__dirname,'..','public');
const read=p=>fs.readFileSync(path.join(dir,p));
function runtime(){
 const context={crypto:webcrypto,Uint8Array,Map,Set,Promise,JSON,atob,Blob,queueMicrotask};
 context.window=context;
 context.document={
  createElement:()=>({remove(){}}),
  head:{append(el){queueMicrotask(()=>{try{
   vm.runInContext(read('vendor/prettier/'+el.src.replace('/vendor/prettier/','')).toString(),ctx);
   el.onload();
  }catch(e){el.onerror(e)}})}}
 };
 context.fetch=async p=>({ok:true,json:async()=>JSON.parse(read(p.slice(1)).toString()),
  blob:async()=>new Blob([read(p.slice(1))],{type:'image/webp'})});
 context.FileReader=class{readAsDataURL(blob){blob.arrayBuffer().then(b=>{this.result='data:'+blob.type+';base64,'+Buffer.from(b).toString('base64');this.onload()})}};
 const ctx=vm.createContext(context);
 vm.runInContext(read('code-format.js').toString(),ctx);
 return context.NolvyaFormat;
}
test('formata HTML, CSS e JavaScript com os plugins locais',async()=>{
 const f=runtime();
 assert.match(await f.format('<div><p>Texto</p><p>Outro</p></div>','html'),/\n\s+<p>/);
 assert.match(await f.format('.a{color:red;margin:0}','css'),/\n\s+color: red;/);
 assert.match(await f.format('const x={a:1,b:2}','js'),/a: 1/);
});
test('externaliza imagens conhecidas e incorpora na exportação',async()=>{
 const f=runtime(),b64=read('preset-assets/traco.webp').toString('base64');
 const css=await f.format(':root{--photo:url("data:image/webp;base64,'+b64+'")}','css');
 assert.match(css,/\/preset-assets\/traco\.webp/);
 assert.ok((await f.inlineAssets(css)).includes('data:image/webp;base64,'+b64));
});
