/* Read stored/deflated ZIP archives without executing their contents. Bounds are checked before extraction. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./studio-files.js'));else root.NolvyaZipImport=factory(root.NolvyaFiles)})(globalThis,function(F){
'use strict';
const limit=F.maxBytes,max=F.maxFiles,td=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
const crcTable=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0});
function crc(b){let c=0xffffffff;for(const v of b)c=crcTable[(c^v)&255]^(c>>>8);return (c^0xffffffff)>>>0}
function b64(b){let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s)}
async function inflate(raw,expected){
 const stream=new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')),reader=stream.getReader(),out=new Uint8Array(expected);let pos=0;
 try{while(true){const {value,done}=await reader.read();if(done)break;if(pos+value.length>expected){await reader.cancel();throw Error('Arquivo descompactado excede o tamanho declarado.')}out.set(value,pos);pos+=value.length}}finally{reader.releaseLock()}
 if(pos!==expected)throw Error('Tamanho descompactado incorreto.');return out
}
async function read(data){
 const b=data instanceof Uint8Array?data:new Uint8Array(data);if(b.length>limit+65536||b.length<22)throw Error('ZIP inválido ou maior que 2 MiB.');
 const v=new DataView(b.buffer,b.byteOffset,b.byteLength),u16=i=>v.getUint16(i,true),u32=i=>v.getUint32(i,true);let end=-1;
 for(let i=b.length-22;i>=Math.max(0,b.length-65557);i--){if(u32(i)===0x06054b50&&i+22+u16(i+20)===b.length){end=i;break}}
 if(end<0||u16(end+4)||u16(end+6)||u16(end+8)!==u16(end+10))throw Error('ZIP inválido, dividido ou não suportado.');
 const count=u16(end+10),size=u32(end+12),start=u32(end+16);if(count>max||start+size!==end)throw Error('Limite de arquivos ou diretório ZIP inválido.');
 let pos=start,total=0;const rows=[],seen=new Set(),used=[];
 for(let i=0;i<count;i++){
  if(pos+46>end||u32(pos)!==0x02014b50)throw Error('Diretório ZIP inválido.');
  const flags=u16(pos+8),method=u16(pos+10),sum=u32(pos+16),compressed=u32(pos+20),length=u32(pos+24),n=u16(pos+28),x=u16(pos+30),comment=u16(pos+32),attr=u32(pos+38),offset=u32(pos+42);
  if(pos+46+n+x+comment>end||u16(pos+34)||flags&1||flags&64||![0,8].includes(method)||offset+30>start||u32(offset)!==0x04034b50)throw Error('ZIP criptografado, formato ou cabeçalho não aceito.');
  const raw=td.decode(b.subarray(pos+46,pos+46+n)),dir=raw.endsWith('/'),path=F.clean(raw,dir),key=path.toLowerCase(),mode=(attr>>>16)&0xf000;
  if(mode===0xa000||mode&&mode!==0x8000&&mode!==0x4000||seen.has(key))throw Error('Link simbólico ou caminho duplicado: '+path);
  seen.add(key);
  if(u16(offset+6)!==flags||u16(offset+8)!==method)throw Error('Cabeçalhos ZIP inconsistentes.');
  const localN=u16(offset+26),localX=u16(offset+28),from=offset+30+localN+localX;
  if(from+compressed>start||td.decode(b.subarray(offset+30,offset+30+localN))!==raw||used.some(([a,z])=>offset<z&&from+compressed>a))throw Error('Entrada ZIP inválida ou sobreposta.');
  used.push([offset,from+compressed]);total+=length;if(total>limit||dir&&length!==0||method===0&&compressed!==length)throw Error('Limite de 2 MiB descompactados ou tamanho inválido.');
  rows.push({path,dir,method,sum,length,from,compressed});pos+=46+n+x+comment
 }
 if(pos!==end)throw Error('Diretório ZIP incompleto.');
 const files=[],dirs=[];
 for(const r of rows){const encoded=b.subarray(r.from,r.from+r.compressed),content=r.method===0?encoded:await inflate(encoded,r.length);if(crc(content)!==r.sum)throw Error('Arquivo corrompido: '+r.path);if(r.dir){dirs.push(r.path);continue}
  let value,kind='text';try{value=td.decode(content);if(content.includes(0))throw Error()}catch{kind='binary';value=b64(content)}
  files.push({path:r.path,kind,content:value})
 }
 F.importProject('validação',files,dirs);return {files,dirs}
}
return {read,b64};
});

