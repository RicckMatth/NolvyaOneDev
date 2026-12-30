/* Aparência e visualizações do workspace. Os dados dos projetos permanecem no app.js. */
(() => {
  'use strict';
  const themes = {
    aurora:{name:'Aurora',base:'#111027',surface:'#191632',raised:'#252044',ink:'#f5f2ff',muted:'#c4bddc',accent:'#c1a9ff',action:'#6744cc',line:'#665a8b',soft:'#2c2552',deep:'#100e21',accent2:'#b2a0ff',accent3:'#e9acd3'},
    light:{name:'Claro',base:'#f3f5f8',surface:'#ffffff',raised:'#ffffff',ink:'#182339',muted:'#4b5a70',accent:'#334dc0',action:'#3349a9',line:'#b8c2d1',soft:'#e8edf9',deep:'#14213b',accent2:'#3e589d',accent3:'#703b88'},
    dark:{name:'Escuro',base:'#111720',surface:'#19222d',raised:'#202c38',ink:'#eef3fc',muted:'#bac7da',accent:'#a5c6ff',action:'#3e58ae',line:'#68788c',soft:'#26354a',deep:'#101924',accent2:'#a1ccff',accent3:'#dcabf0'},
    contrast:{name:'Alto contraste',base:'#000000',surface:'#000000',raised:'#050505',ink:'#ffffff',muted:'#f0f0f0',accent:'#fff58a',action:'#293888',line:'#ffffff',soft:'#252525',deep:'#000000',accent2:'#ffe450',accent3:'#aaf5ff'}
  };
  const key='nolvya.workspace.appearance',root=document.body,picker=document.querySelector('#workspaceTheme'),field=document.querySelector('#workspaceField');
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  let previewObserver,sizeObserver,fieldObserver,fieldVisible=true,frame=0,lastPaint=0,colors=[];
  function readTheme(){try{return localStorage.getItem(key)||'aurora'}catch{return 'aurora'}}
  function applyTheme(id){
    if(!Object.hasOwn(themes,id))id='light';
    const {name,...values}=themes[id];
    for(const [k,v] of Object.entries(values))root.style.setProperty('--nv-'+k,v);
    root.dataset.workspaceTheme=id;root.dataset.scheme=id==='light'?'light':'dark';root.style.colorScheme=root.dataset.scheme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content',values.base);
    colors=[values.accent,values.accent2,values.accent3];
    if(picker)picker.value=id;
    const editor=document.querySelector('#deskTheme');if(editor)editor.value=id;
    paintField(0);
  }
  function paintField(now) {
    if(!field||!fieldVisible||!field.clientWidth||!field.clientHeight)return;
    const w=field.clientWidth,h=field.clientHeight,d=Math.min(devicePixelRatio||1,2);
    if(field.width!==Math.round(w*d)||field.height!==Math.round(h*d)){field.width=Math.round(w*d);field.height=Math.round(h*d)}
    const c=field.getContext('2d');if(!c)return;
    c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,w,h);
    const start=w*(w<700 ? .18 : .51), span=w-start, t=motion.matches?0:now*.00022;
    const nodes=Array.from({length:12},(_,i)=>[start+span*(.08+((i*37)%101)/115),h*(.12+((i*53)%89)/110)]);
    c.lineWidth=1;
    for(let i=0;i<nodes.length;i++){
      const [x,y]=nodes[i];
      for(let j=i+1;j<nodes.length;j++){
        const [xx,yy]=nodes[j],dist=Math.hypot(xx-x,yy-y);
        if(dist>Math.min(180,span*.34))continue;
        c.strokeStyle=colors[(i+j)%3]+'60';c.beginPath();c.moveTo(x,y);c.lineTo(xx,yy);c.stroke();
        const p=(t+i*.137+j*.09)%1;
        c.fillStyle=colors[(i+j)%3];c.beginPath();c.arc(x+(xx-x)*p,y+(yy-y)*p,2,0,Math.PI*2);c.fill();
      }
      c.shadowColor=colors[i%3];c.shadowBlur=12;c.fillStyle=colors[i%3];
      c.beginPath();c.arc(x,y,2.6,0,Math.PI*2);c.fill();c.shadowBlur=0;
    }
    for(let i=0;i<105;i++){
      const x=start+span*((i*73%211)/211),y=h*((i*43%109)/109);
      c.fillStyle='rgba(215,231,255,'+(.12+(i%4)*.045)+')';c.fillRect(x,y,1.2,1.2);
    }
  }
  function animate(now) {
    frame=0;
    if(!fieldVisible||document.hidden||motion.matches)return;
    if(now-lastPaint>32){paintField(now);lastPaint=now}
    frame=requestAnimationFrame(animate);
  }
  function resume(){if(!frame&&fieldVisible&&!document.hidden&&!motion.matches)frame=requestAnimationFrame(animate);else if(motion.matches)paintField(0)}
  function previewDocument(project,thumb=true) {
    // Sem scripts, navegação ou requisições externas nas miniaturas.
    const template=document.createElement('template');
    template.innerHTML=String(project.code||'');
    template.content.querySelectorAll('script,iframe,frame,object,embed,link,meta,base,svg,video,audio,source').forEach(el=>el.remove());
    template.content.querySelectorAll('*').forEach(el=>{
      for(const attr of [...el.attributes]){
        const n=attr.name.toLowerCase();
        if(n.startsWith('on')||['href','srcset','action','formaction','target','autofocus','poster'].includes(n)||(n==='src'&&!/^data:image\/(png|jpeg|gif|webp|avif);base64,/i.test(attr.value)))el.removeAttribute(attr.name);
      }
    });
    const css=String(project.css||'').replace(/</g,'\\3c ');
    const policy="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'";
    return '<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+policy+'"><style>'+(thumb?'html,body{margin:0;overflow:hidden}*{pointer-events:none!important}':'html{overflow:auto}')+'*{animation:none!important;transition:none!important}</style><style>'+css+'</style></head><body>'+template.innerHTML+'</body></html>';
  }
  function scalePreview(el) {
    const iframe=el.querySelector('iframe');
    if(iframe)iframe.style.transform='scale('+el.clientWidth/960+')';
  }
  function update(projects) {
    const set=(id,v)=>{const el=document.getElementById(id);if(el)el.textContent=v};
    set('workspaceTotal',projects.length);set('workspaceSites',projects.filter(p=>p.type==='site').length);
    set('workspaceApps',projects.filter(p=>p.type==='app').length);
    const activity=document.querySelector('#workspaceActivity');
    if(activity){
      activity.replaceChildren();
      const recent=[...projects].sort((a,b)=>(Number(b.updated)||0)-(Number(a.updated)||0)).slice(0,4);
      if(!recent.length){const p=document.createElement('p');p.className='workspace-activity-empty';p.textContent='Seus projetos recentes aparecerão aqui.';activity.append(p)}
      for(const p of recent){
        const b=document.createElement('button');b.type='button';
        const icon=document.createElement('span');icon.textContent=p.type==='app'?'⌘':'▤';
        const label=document.createElement('div'),name=document.createElement('strong'),date=document.createElement('small');
        name.textContent=p.name||'Projeto';const updated=new Date(Number(p.updated));date.textContent=p.updated&&Number.isFinite(updated.getTime())?new Intl.DateTimeFormat('pt-BR',{day:'2-digit',month:'short',year:'numeric'}).format(updated):'Sem data';
        label.append(name,date);b.append(icon,label);b.addEventListener('click',()=>document.dispatchEvent(new CustomEvent('nv-open-project',{detail:p.id})));activity.append(b);
      }
    }
    previewObserver?.disconnect();sizeObserver?.disconnect();
    const byId=new Map(projects.map(p=>[String(p.id),p]));
    const load=el=>{
      const p=byId.get(el.dataset.previewId);if(!p||el.querySelector('iframe'))return;
      const frame=document.createElement('iframe');frame.setAttribute('sandbox','');frame.setAttribute('aria-hidden','true');frame.tabIndex=-1;
      frame.title='Miniatura do projeto';frame.srcdoc=previewDocument(p);el.append(frame);scalePreview(el);
    };
    previewObserver='IntersectionObserver'in window?new IntersectionObserver(entries=>entries.forEach(e=>{if(e.isIntersecting){load(e.target);previewObserver.unobserve(e.target)}}),{rootMargin:'200px'}):null;
    sizeObserver='ResizeObserver'in window?new ResizeObserver(entries=>entries.forEach(e=>scalePreview(e.target))):null;
    document.querySelectorAll('#projectGrid [data-open]').forEach(card=>{
      const p=byId.get(card.dataset.open),cover=card.querySelector('.project-cover');
      if(!p?.code||p.repoWorkspace||!cover)return;
      cover.querySelector('.workspace-preview')?.remove();
      const el=document.createElement('div');el.className='workspace-preview';el.dataset.previewId=p.id;el.setAttribute('aria-hidden','true');
      cover.classList.add('has-workspace-preview');cover.prepend(el);
      sizeObserver?.observe(el);
      if(previewObserver)previewObserver.observe(el);else load(el);
    });
  }
  function init(){

    if(picker){
      Object.entries(themes).forEach(([id,t])=>{const o=document.createElement('option');o.value=id;o.textContent=t.name;picker.append(o)});
      picker.addEventListener('change',()=>{try{localStorage.setItem(key,picker.value)}catch{};applyTheme(picker.value)});
    }
    applyTheme(readTheme());
    document.querySelectorAll('[data-nv-action],[data-nv-view]').forEach(b=>b.addEventListener('click',()=>{
      const target=b.dataset.nvAction?document.getElementById(b.dataset.nvAction):document.querySelector('.nav-item[data-view="'+b.dataset.nvView+'"]');
      target?.click();
    }));
    if(field&&'ResizeObserver'in window)new ResizeObserver(()=>paintField(0)).observe(field);
    if(field&&'IntersectionObserver'in window){
      fieldObserver=new IntersectionObserver(entries=>{fieldVisible=entries[0].isIntersecting;if(!fieldVisible&&frame){cancelAnimationFrame(frame);frame=0}else resume()});
      fieldObserver.observe(field);
    }
    addEventListener('storage',e=>{if(e.key===key||e.key===null)applyTheme(readTheme())});
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&frame){cancelAnimationFrame(frame);frame=0}else resume()});
    motion.addEventListener?.('change',()=>{if(motion.matches&&frame){cancelAnimationFrame(frame);frame=0}paintField(0);resume()});
    resume();
  }
  window.NolvyaWorkspaceUI=Object.freeze({update,readingPreview:p=>previewDocument(p,false)});
  init();
})();
