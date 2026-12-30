(() => {
  'use strict';
  const paths = {
    projects:'<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/>',
    presets:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M9 9v11"/>',
    integrations:'<circle cx="6" cy="5" r="2"/><circle cx="18" cy="7" r="2"/><circle cx="6" cy="19" r="2"/><path d="M6 7v10m12-8c0 5-12 2-12 8"/>',
    guide:'<path d="M12 6c-3-3-6-3-9-2v14c4-1 7 0 9 3 2-3 5-4 9-3V4c-3-1-6-1-9 2Zm0 0v15"/>',
    roadmap:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>',
    folder:'<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
    file:'<path d="M6 3h8l5 5v13H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm8 0v6h5"/>',
    html:'<path d="m8 7-5 5 5 5m8-10 5 5-5 5m-3-13-2 16"/>',
    css:'<path d="M9 4c-3 0-3 2-3 5 0 2-1 3-3 3 2 0 3 1 3 3 0 3 0 5 3 5m6-16c3 0 3 2 3 5 0 2 1 3 3 3-2 0-3 1-3 3 0 3 0 5-3 5"/>',
    js:'<path d="M9 5v11c0 3-4 4-6 1m17-9c-2-3-8-3-8 1 0 4 8 2 8 6 0 4-6 5-9 2"/>',
    settings:'<path d="m10 3 4 0 1 3 3 1 2-1 2 4-2 2 0 3 1 2-3 3-3-1-3 1-2 2-4-2 0-3-2-3-2-1 1-4 3-1 2-2Z"/><circle cx="12" cy="12" r="3"/>',
    panel:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
    left:'<path d="m14 7-5 5 5 5"/>',right:'<path d="m10 7 5 5-5 5"/>'
  };
  const svg = name => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+(paths[name]||paths.file)+'</svg>';
  const labels={home:['projects','Projetos'],presets:['presets','Biblioteca de presets'],integrations:['integrations','Integrações'],guide:['guide','Guia do workspace'],roadmap:['roadmap','Próximas etapas']};
  function read(key){try{return localStorage.getItem('nv-rail-'+key)==='1'}catch{return false}}
  function write(key,value){try{localStorage.setItem('nv-rail-'+key,value?'1':'0')}catch{}}
  function button(label, cls){const b=document.createElement('button');b.type='button';b.className=cls;b.setAttribute('aria-label',label);b.title=label;return b}
  function labelButton(el,icon,label){
    el.setAttribute('aria-label',label);el.title=label;
    const ico=document.createElement('span');ico.className='nv-rail-icon';ico.innerHTML=svg(icon);
    const name=document.createElement('span');name.className='nv-rail-label';name.textContent=label;
    el.replaceChildren(ico,name);
  }
  function togglePaint(b,closed,subject){
    const label=(closed?'Expandir ':'Recolher ')+subject;
    b.innerHTML=svg('panel')+'<span class="nv-toggle-arrow">'+svg(closed?'right':'left')+'</span>';
    b.title=label;b.setAttribute('aria-label',label);b.setAttribute('aria-expanded',String(!closed));
  }
  const sidebar=document.querySelector('#sidebar');
  if(sidebar?.classList.contains('sidebar')){
    sidebar.querySelectorAll('.nav-item[data-view]').forEach(el=>{
      const item=labels[el.dataset.view];if(!item)return;
      const count=el.querySelector('.nav-count');
      labelButton(el,...item);if(count)el.append(count);
      el.setAttribute('aria-label',item[1]);
    });
    const toggle=button('Recolher navegação','nv-main-rail-toggle');
    const crumbs=document.querySelector('.topbar .crumbs');
    if(crumbs)crumbs.before(toggle);else sidebar.querySelector('.brand').after(toggle);
    toggle.setAttribute('aria-controls',sidebar.id);
    let closed=read('main');
    function sync(){
      document.documentElement.classList.toggle('nv-main-compact',closed);
      const label=closed?'Expandir barra lateral':'Recolher barra lateral';
      toggle.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16"/><path d="'+(closed?'m13 9 3 3-3 3':'m16 9-3 3 3 3')+'"/></svg>';
      toggle.title=label;toggle.setAttribute('aria-label',label);toggle.setAttribute('aria-expanded',String(!closed));
    }
    toggle.onclick=()=>{closed=!closed;write('main',closed);sync()};sync();
    const workspace=sidebar.querySelector('.workspace-select');if(workspace){workspace.title='Workspace pessoal';workspace.setAttribute('aria-label','Workspace pessoal')}
  }
  const layout=document.querySelector('.editor-layout'), files=layout?.querySelector('.file-panel');
  if(files){
    files.id=files.id||'nvProjectFiles';
    files.querySelectorAll('.file-item').forEach(el=>{
      const raw=el.textContent.trim().replace(/^[⌄◇⚙⎇\s]+/u,'');
      const name=el.dataset.editorTab==='backend'?'Configuração':el.dataset.editorTab==='integrations'?'Integrações':raw;
      const icon=el.dataset.editorTab==='backend'?'settings':el.dataset.editorTab==='integrations'?'integrations':/^(src|server)$/i.test(name)?'folder':/\.html?$/i.test(name)?'html':/\.css$/i.test(name)?'css':/\.[cm]?js$/i.test(name)?'js':'file';
      labelButton(el,icon,name);el.dataset.railKind=icon;
    });
    const toggle=button('Recolher arquivos','nv-files-rail-toggle');
    toggle.setAttribute('aria-controls',files.id);files.prepend(toggle);
    let closed=read('files'), mobileOpen=false;
    const mq=matchMedia('(max-width: 900px)');
    const mobile=button('Mostrar arquivos','nv-files-mobile-toggle');
    mobile.innerHTML=svg('folder');mobile.setAttribute('aria-controls',files.id);
    layout.querySelector('.editor-toolbar')?.prepend(mobile);
    function sync(){
      layout.classList.toggle('nv-files-compact',closed);
      layout.classList.toggle('nv-files-open',mobileOpen);
      togglePaint(toggle,mq.matches?false:closed,'arquivos');
      mobile.title=mobileOpen?'Ocultar arquivos':'Mostrar arquivos';
      mobile.setAttribute('aria-label',mobile.title);mobile.setAttribute('aria-expanded',String(mobileOpen));
    }
    toggle.onclick=()=>{closed=!closed;write('files',closed);sync()};
    mobile.onclick=()=>{mobileOpen=!mobileOpen;sync()};
    files.addEventListener('click',e=>{if(mq.matches&&e.target.closest('.file-item')){mobileOpen=false;sync()}});
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&mobileOpen){mobileOpen=false;sync();mobile.focus()}});
    function syncAvailability(){
      const unavailable=files.style.display==='none';
      mobile.hidden=unavailable;
      if(unavailable&&mobileOpen){mobileOpen=false;sync()}
    }
    new MutationObserver(syncAvailability).observe(files,{attributes:true,attributeFilter:['style']});
    mq.addEventListener('change',()=>{mobileOpen=false;sync()});sync();syncAvailability();
  }
  function setupPro(root){
    const explorer=root.querySelector('.pro-explorer');if(!explorer||explorer.querySelector('.nv-pro-rail-toggle'))return;
    const toggle=button('Recolher explorador','nv-pro-rail-toggle');explorer.prepend(toggle);
    explorer.id=explorer.id||'nvProExplorer';toggle.setAttribute('aria-controls',explorer.id);
    explorer.querySelectorAll('.pro-files button').forEach(b=>{
      const name=b.textContent.trim().replace(/^(HTML|CSS|JS|TS)\s*/i,'');
      b.title=name;b.setAttribute('aria-label',name);
      const badge=b.querySelector('.pro-file-icon');
      if(badge){const kind=/\.html?$/i.test(name)?'html':/\.css$/i.test(name)?'css':'js';badge.innerHTML=svg(kind);badge.setAttribute('aria-hidden','true')}
    });
    let closed=read('pro');
    function sync(){root.classList.toggle('nv-pro-compact',closed);togglePaint(toggle,closed,'explorador')}
    toggle.onclick=()=>{closed=!closed;write('pro',closed);sync()};sync();
  }
  document.querySelectorAll('.nv-pro').forEach(setupPro);
  new MutationObserver(records=>records.forEach(r=>r.addedNodes.forEach(n=>{
    if(n.nodeType===1){if(n.matches('.nv-pro'))setupPro(n);n.querySelectorAll('.nv-pro').forEach(setupPro)}
  }))).observe(document.body,{childList:true});
})();

