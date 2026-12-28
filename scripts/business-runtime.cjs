function businessRuntime(c) {
  const $=s=>document.querySelector(s), root=$('#records'), dialog=$('#editor'), form=$('#recordForm');
  const esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
  const format=v=>c.unit==='money'?new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL',maximumFractionDigits:0}).format(v):new Intl.NumberFormat('pt-BR').format(v)+(c.unit==='ms'?' ms':'');
  const key='nolvya-preset-'+c.id;let rows=c.rows.map((r,i)=>({id:i+1,name:r[0],group:r[1],value:r[2],state:r[3]})),editing=null,view='overview',query='',filter='all',deleteArmed=false;
  try{const saved=JSON.parse(localStorage.getItem(key));if(Array.isArray(saved)&&saved.every(r=>r&&typeof r.name==='string'&&c.states.includes(r.state)&&Number.isFinite(r.value)))rows=saved}catch{}
  const persist=()=>{try{localStorage.setItem(key,JSON.stringify(rows))}catch{}};
  const notify=t=>{const n=$('#notice');n.textContent=t;n.classList.add('visible');clearTimeout(notify.timer);notify.timer=setTimeout(()=>n.classList.remove('visible'),2400)};
  const filtered=()=>rows.filter(r=>(filter==='all'||r.state===filter)&&(!query||(r.name+' '+r.group).toLocaleLowerCase('pt-BR').includes(query)));
  const status=r=>'<span class="status" data-state="'+c.states.indexOf(r.state)+'"><i></i>'+esc(r.state)+'</span>';
  const card=r=>'<button class="record-card" data-edit="'+r.id+'"><span class="record-top">'+status(r)+'<b>↗</b></span><strong>'+esc(r.name)+'</strong><small>'+esc(r.group)+'</small><span class="record-value">'+format(r.value)+'</span></button>';
  function render(){
    const list=filtered(),sum=rows.reduce((a,r)=>a+r.value,0),active=rows.filter(r=>r.state===c.states[1]).length;
    $('#metricTotal').textContent=rows.length;
    $('#metricValue').textContent=format(c.unit==='ms'?(rows.length?Math.round(sum/rows.length):0):sum);
    $('#metricActive').textContent=active;
    $('#chartLabel').textContent='Distribuição por status';
    const counts=c.states.map(s=>rows.filter(r=>r.state===s).length),max=Math.max(1,...counts);
    $('#chart').innerHTML=counts.map((n,i)=>'<div class="chart-column"><span>'+n+'</span><div class="bar" style="--height:'+Math.max(3,n/max*100)+'%;--tone:'+i+'"></div><small>'+esc(c.states[i])+'</small></div>').join('');
    $('#resultCount').textContent=list.length+' registros';
    if(!list.length){root.innerHTML='<p class="empty">Nenhum registro encontrado.</p>';return}
    if(c.layout==='board'&&view==='overview'){
      root.innerHTML='<div class="kanban">'+c.states.map(s=>'<section class="lane"><h3>'+esc(s)+' <small>'+list.filter(r=>r.state===s).length+'</small></h3>'+list.filter(r=>r.state===s).map(card).join('')+'</section>').join('')+'</div>';
    }else if(c.layout==='monitor'&&view==='overview'){
      root.innerHTML='<div class="record-grid">'+list.map(card).join('')+'</div>';
    }else if(c.layout==='flow'&&view==='overview'){
      root.innerHTML='<div class="flow-list">'+list.map(r=>'<div class="flow-step"><span class="flow-node">◇</span>'+card(r)+'</div>').join('')+'</div>';
    }else{
      root.innerHTML='<div class="table-wrap"><table><thead><tr><th>'+esc(c.entity)+'</th><th>'+esc(c.group)+'</th><th>'+esc(c.value)+'</th><th>Status</th><th></th></tr></thead><tbody>'+list.map(r=>'<tr><td><strong>'+esc(r.name)+'</strong></td><td>'+esc(r.group)+'</td><td>'+format(r.value)+'</td><td>'+status(r)+'</td><td><button class="edit-link" data-edit="'+r.id+'">Editar</button></td></tr>').join('')+'</tbody></table></div>';
    }
  }
  function setView(v){view=v;document.querySelectorAll('[data-view]').forEach(b=>{b.classList.toggle('selected',b.dataset.view===v);b.setAttribute('aria-pressed',String(b.dataset.view===v))});$('#overview').hidden=v==='records';$('#recordTitle').textContent=v==='records'?'Todos os registros':c.title;render()}
  function edit(id){
    editing=rows.find(r=>r.id===id)||null;deleteArmed=false;
    $('#editTitle').textContent=(editing?'Editar ':'Novo ')+c.entity.toLocaleLowerCase('pt-BR');
    form.elements.name.value=editing?.name||'';form.elements.group.value=editing?.group||'';
    form.elements.value.value=editing?.value??0;form.elements.state.value=editing?.state||c.states[0];
    $('#deleteRecord').hidden=!editing;$('#deleteRecord').textContent='Excluir';dialog.showModal();form.elements.name.focus();
  }
  $('#newRecord').onclick=()=>edit(null);$('#closeEditor').onclick=()=>dialog.close();
  $('#deleteRecord').onclick=()=>{if(!editing)return;if(!deleteArmed){deleteArmed=true;$('#deleteRecord').textContent='Confirmar exclusão';return}rows=rows.filter(r=>r.id!==editing.id);persist();dialog.close();render();notify('Registro excluído.')};
  form.onsubmit=e=>{e.preventDefault();const name=form.elements.name.value.trim(),group=form.elements.group.value.trim(),value=Number(form.elements.value.value),state=form.elements.state.value;if(!name||!group||!Number.isFinite(value)||value<0||!c.states.includes(state))return;
    if(editing)Object.assign(editing,{name,group,value,state});else rows.push({id:Math.max(0,...rows.map(r=>r.id))+1,name,group,value,state});
    persist();dialog.close();render();notify('Alterações salvas.');
  };
  root.onclick=e=>{const b=e.target.closest('[data-edit]');if(b)edit(Number(b.dataset.edit))};
  document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>setView(b.dataset.view));
  $('#search').oninput=e=>{query=e.target.value.trim().toLocaleLowerCase('pt-BR');render()};
  $('#filter').onchange=e=>{filter=e.target.value;render()};
  $('#stateInput').innerHTML=c.states.map(s=>'<option>'+esc(s)+'</option>').join('');
  $('#filter').innerHTML='<option value="all">Todos os status</option>'+c.states.map(s=>'<option>'+esc(s)+'</option>').join('');
  setView('overview');
}
module.exports=businessRuntime;
