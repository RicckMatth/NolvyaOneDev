/* Aparência e visualizações do workspace. Os dados dos projetos permanecem no app.js. */
(() => {
  'use strict';
  const ids = ['default','food','tech','fashion','fitness','studio','pet','games','edu'];
  const root = document.body;
  const picker = document.querySelector('#workspaceTheme');
  const field = document.querySelector('#workspaceField');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let previewObserver, sizeObserver, fieldObserver, fieldVisible = true, frame = 0, lastPaint = 0;
  let colors = ['#5b2bff','#00c2b2','#ff2e7e'];
  const rgb = hex => {
    const h = /^#[0-9a-f]{6}$/i.test(hex) ? hex.slice(1) : '101828';
    return [0,2,4].map(i => parseInt(h.slice(i,i+2),16));
  };
  const mix = (a,b,t) => '#' + rgb(a).map((v,i) => Math.round(v*(1-t)+rgb(b)[i]*t).toString(16).padStart(2,'0')).join('');
  const luminance = h => {
    const [r,g,b] = rgb(h).map(v => {v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});
    return .2126*r+.7152*g+.0722*b;
  };
  const contrast = (a,b) => (Math.max(luminance(a),luminance(b))+.05)/(Math.min(luminance(a),luminance(b))+.05);
  function readable(color,background,toward) {
    for(let i=0;i<24&&contrast(color,background)<4.6;i++) color=mix(color,toward,.1);
    return color;
  }
  function applyTheme(id) {
    if(!window.NolvyaThemes?.has(id)) id='default';
    const v=NolvyaThemes.get(id).variables, dark=luminance(v['--bg'])<.24;
    const base=dark?mix(v['--bg'],'#0b1020',.35):mix(v['--bg'],'#ffffff',.58);
    const surface=dark?mix(v['--surface'],'#151c30',.35):mix(v['--surface'],base,.12);
    const ink=readable(v['--tx'],surface,dark?'#ffffff':'#101526');
    const action=readable(v['--v'],'#ffffff','#12172b');
    const accent=readable(v['--v'],surface,dark?'#ffffff':'#101526');
    const values={
      base, surface, ink, action, accent,
      raised:dark?mix(surface,'#ffffff',.055):'#ffffff',
      muted:readable(mix(ink,surface,.28),surface,dark?'#ffffff':'#101526'),
      line:mix(surface,ink,dark ? .19 : .15),
      soft:mix(surface,v['--v'],dark ? .15 : .065),
      deep:mix('#101525',v['--v'],.12),
      'accent2':v['--c'], 'accent3':v['--r'],
      font:v['--font-body'], display:v['--font-display']
    };
    for(const [key,value] of Object.entries(values)) root.style.setProperty('--nv-'+key,value);
    root.dataset.workspaceTheme=id;root.dataset.scheme=dark?'dark':'light';
    root.style.colorScheme=dark?'dark':'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content',base);
    colors=[v['--v'],v['--c'],v['--r']];
    if(picker) picker.value=id;
    paintField(0);
  }
  function paintField(now) {
    if(!field||!fieldVisible||!field.clientWidth||!field.clientHeight)return;
    const w=field.clientWidth,h=field.clientHeight,d=Math.min(devicePixelRatio||1,2);
    if(field.width!==Math.round(w*d)||field.height!==Math.round(h*d)){field.width=Math.round(w*d);field.height=Math.round(h*d)}
    const c=field.getContext('2d');if(!c)return;
    c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,w,h);
    const start=w*(w<700 ? .18 : .51), span=w-start, t=motion.matches?0:now*.00022;
    const theme=root.dataset.workspaceTheme;
    const nodes=Array.from({length:12},(_,i)=>{
      const col=i%4,row=Math.floor(i/4),angle=i*Math.PI/6;
      if(theme==='food'||theme==='pet')return [start+span*(.52+.39*Math.cos(angle)),h*(.5+.36*Math.sin(angle))];
      if(theme==='tech'||theme==='games')return [start+span*(.12+col*.24),h*(.15+row*.34)];
      if(theme==='fitness')return [start+span*(.1+col*.22),h*(.12+row*.28+col*.045)];
      if(theme==='edu')return [start+span*(.1+col*.24),h*(.14+row*.25+col*.08)];
      return [start+span*(.08+((i*37)%101)/115),h*(.12+((i*53)%89)/110)];
    });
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
  function previewDocument(project) {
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
    return '<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+policy+'"><style>html,body{margin:0;overflow:hidden}*{pointer-events:none!important;animation:none!important;transition:none!important}</style><style>'+css+'</style></head><body>'+template.innerHTML+'</body></html>';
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
    if(!window.NolvyaThemes)return;
    if(picker){
      ids.forEach(id=>{const o=document.createElement('option');o.value=id;o.textContent=NolvyaThemes.get(id).name;picker.append(o)});
      picker.addEventListener('change',()=>{NolvyaThemes.save(picker.value);applyTheme(picker.value)});
    }
    applyTheme(NolvyaThemes.read());
    document.querySelectorAll('[data-nv-action],[data-nv-view]').forEach(b=>b.addEventListener('click',()=>{
      const target=b.dataset.nvAction?document.getElementById(b.dataset.nvAction):document.querySelector('.nav-item[data-view="'+b.dataset.nvView+'"]');
      target?.click();
    }));
    if(field&&'ResizeObserver'in window)new ResizeObserver(()=>paintField(0)).observe(field);
    if(field&&'IntersectionObserver'in window){
      fieldObserver=new IntersectionObserver(entries=>{fieldVisible=entries[0].isIntersecting;if(!fieldVisible&&frame){cancelAnimationFrame(frame);frame=0}else resume()});
      fieldObserver.observe(field);
    }
    addEventListener('storage',e=>{if(e.key==='nolvya.visual.theme'||e.key===null)applyTheme(NolvyaThemes.read())});
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&frame){cancelAnimationFrame(frame);frame=0}else resume()});
    motion.addEventListener?.('change',()=>{if(motion.matches&&frame){cancelAnimationFrame(frame);frame=0}paintField(0);resume()});
    resume();
  }
  window.NolvyaWorkspaceUI=Object.freeze({update});
  init();
})();
