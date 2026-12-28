function cafeRuntime(c){
  const $=s=>document.querySelector(s),dialog=$('#orderDialog'),form=$('#orderForm');
  const esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
  const money=n=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(n);
  let bag=[],selected=0,mode='select',confirmation='';
  const key='nolvya-cafe-'+c.id;
  try{const s=JSON.parse(localStorage.getItem(key));if(Array.isArray(s))bag=s.filter(r=>Number.isInteger(r.index)&&c.items[r.index]&&Number.isInteger(r.qty)&&r.qty>0)}catch{}
  const save=()=>{try{localStorage.setItem(key,JSON.stringify(bag))}catch{}};
  const total=()=>bag.reduce((a,r)=>a+c.items[r.index][1]*r.qty,0);
  const count=()=>bag.reduce((a,r)=>a+r.qty,0);
  const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
  function update(){document.querySelectorAll('[data-count]').forEach(n=>n.textContent=count());$('#bagTotal').textContent=money(total())}
  function open(i){selected=i;mode='select';form.hidden=false;$('#bagPanel').hidden=true;$('#dialogTitle').textContent=c.items[i][0];$('#selectedInfo').textContent=c.items[i][2]+(c.items[i][1]?' · '+money(c.items[i][1]):'');$('#quantity').value=1;$('#dateFields').hidden=c.layout!=='reserve'&&c.layout!=='events';$('#dateInput').required=!$('#dateFields').hidden;$('#timeInput').required=c.layout==='reserve';$('#dateInput').min=today();$('#dateInput').value=today();$('#submitOrder').textContent=c.layout==='reserve'||c.layout==='events'?'Confirmar solicitação':'Adicionar';dialog.showModal()}
  function showBag(){
    mode='bag';form.hidden=true;$('#bagPanel').hidden=false;$('#dialogTitle').textContent=c.layout==='reserve'||c.layout==='events'?'Solicitações':'Seu pedido';
    $('#bagItems').innerHTML=bag.length?bag.map((r,i)=>'<div class="bag-row"><span><b>'+esc(c.items[r.index][0])+'</b><small>'+r.qty+' × '+money(c.items[r.index][1])+(r.when?' · '+esc(r.when):'')+'</small></span><button type="button" data-remove="'+i+'">Remover</button></div>').join(''):'<p>Seu pedido está vazio.</p>';
    $('#checkout').hidden=!bag.length;dialog.showModal();
  }
  $('#menuGrid').innerHTML=c.items.map((item,i)=>'<article class="menu-card"><div class="menu-art art-'+i%4+'">'+window.NolvyaCoffeeArt(i%4)+'</div><div class="menu-body"><span class="menu-index">0'+(i+1)+' / SELEÇÃO</span><h3>'+esc(item[0])+'</h3><p>'+esc(item[2])+'</p><div class="menu-foot"><b>'+(item[1]?money(item[1]):'Reserva')+'</b><button type="button" data-item="'+i+'">Escolher ↗</button></div></div></article>').join('');
  $('#menuGrid').onclick=e=>{const b=e.target.closest('[data-item]');if(b)open(Number(b.dataset.item))};
  $('#primaryAction').onclick=()=>{document.querySelector('#menu').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})};
  document.querySelectorAll('[data-bag]').forEach(b=>b.onclick=showBag);
  $('#closeOrder').onclick=()=>dialog.close();
  form.onsubmit=e=>{e.preventDefault();const qty=Number($('#quantity').value);if(!Number.isInteger(qty)||qty<1||qty>20)return;
    const when=$('#dateFields').hidden?'':$('#dateInput').value+(c.layout==='reserve'?' '+$('#timeInput').value:'');
    bag.push({index:selected,qty,when});save();update();dialog.close();$('#toast').textContent=c.layout==='reserve'||c.layout==='events'?'Solicitação registrada neste exemplo.':'Adicionado ao pedido.';$('#toast').classList.add('visible');clearTimeout(confirmation);confirmation=setTimeout(()=>$('#toast').classList.remove('visible'),2600);
  };
  $('#bagItems').onclick=e=>{const b=e.target.closest('[data-remove]');if(!b)return;bag.splice(Number(b.dataset.remove),1);save();update();dialog.close();showBag()};
  $('#checkout').onclick=()=>{bag=[];save();update();dialog.close();$('#toast').textContent='Pedido de demonstração concluído.';$('#toast').classList.add('visible');clearTimeout(confirmation);confirmation=setTimeout(()=>$('#toast').classList.remove('visible'),2600)};
  update();
}
module.exports=cafeRuntime;
