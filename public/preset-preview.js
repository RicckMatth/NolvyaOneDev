(()=>{
 'use strict';
 const $=s=>document.querySelector(s),frame=$('#presetFrame'),status=(m,k)=>{const el=$('#presetStatus');el.textContent=m;el.dataset.kind=k};
 const id=new URLSearchParams(location.search).get('id');
 let data=null;
 async function load(){
  status('Carregando modelo…','loading');
  try{
   const r=await fetch('/presets.json');if(!r.ok)throw Error();
   const catalog=await r.json(),item=catalog.find(p=>p.id===id);if(!item)throw Error();
   const s=await fetch('/preset-data/'+encodeURIComponent(item.id)+'.json');if(!s.ok)throw Error();
   data=await s.json();$('#presetName').textContent=item.name;window.NolvyaPreview.show(frame,data,status);
  }catch{status('Não foi possível carregar este modelo.','error')}
 }
 $('#presetDevice').onchange=e=>{frame.dataset.device=e.target.value};
 $('#presetReload').onclick=()=>data?window.NolvyaPreview.show(frame,data,status):load();
 load();
})();
