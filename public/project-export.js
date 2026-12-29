(()=>{
 'use strict';
 const table=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0});
 function crc(bytes){let c=0xffffffff;for(const b of bytes)c=table[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0}
 function pack(files){
  const enc=new TextEncoder(),parts=[],central=[];let offset=0,centralSize=0,count=0;
  const header=n=>{const bytes=new Uint8Array(n);return [bytes,new DataView(bytes.buffer)]};
  for(const [name,content] of Object.entries(files)){
   const filename=enc.encode(name),data=content instanceof Uint8Array?content:enc.encode(content),sum=crc(data);
   const [local,l]=header(30);l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(6,0x800,true);l.setUint16(12,33,true);l.setUint32(14,sum,true);l.setUint32(18,data.length,true);l.setUint32(22,data.length,true);l.setUint16(26,filename.length,true);
   const [entry,e]=header(46);e.setUint32(0,0x02014b50,true);e.setUint16(4,20,true);e.setUint16(6,20,true);e.setUint16(8,0x800,true);e.setUint16(14,33,true);e.setUint32(16,sum,true);e.setUint32(20,data.length,true);e.setUint32(24,data.length,true);e.setUint16(28,filename.length,true);e.setUint32(42,offset,true);
   parts.push(local,filename,data);central.push(entry,filename);offset+=local.length+filename.length+data.length;centralSize+=entry.length+filename.length;count++;
  }
  const [end,e]=header(22);e.setUint32(0,0x06054b50,true);e.setUint16(8,count,true);e.setUint16(10,count,true);e.setUint32(12,centralSize,true);e.setUint32(16,offset,true);
  return new Blob([...parts,...central,end],{type:'application/zip'});
 }
 window.NolvyaZip={pack};
})();
