/* Os pontos usam as coordenadas do próprio layout que será revelado. */
(function(){
  'use strict';
  const reduced=matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)');
  const cv=document.getElementById('cv');
  const canvas=document.createElement('canvas');
  canvas.id='layout-particles';canvas.setAttribute('aria-hidden','true');
  document.body.appendChild(canvas);
  const ctx=canvas.getContext('2d',{alpha:true});
  if(!ctx||!cv)return;
  const count=innerWidth<700?1450:3400;
  const from=new Float32Array(count*2),to=new Float32Array(count*2),pos=new Float32Array(count*2);
  const hudTargets=new Float32Array(count*2);
  const rand=(i,s)=>{const x=Math.sin((i+1)*78.233+s*19.19)*43758.5453;return x-Math.floor(x)};
  const seed=Float32Array.from({length:count},(_,i)=>rand(i,0));
  const clamp=x=>Math.max(0,Math.min(1,x));
  const ease=x=>x*x*x*(x*(x*6-15)+10);
  const protectedSelector='h1,h2,h3,h4,h5,h6,p,a,button,input,textarea,select,pre,code,svg,img,video,header,nav,.hero-badge,.hero-stats,.hero-actions,.form-wrap,.word-chips,#site-dock,.modal-card';
  let active=false,mode='intro',raf=0,dirty=true,clock=0,lastFrame=0,hooks=null;
  const timing={hudFormed:850,hudVisible:1100,progressEnd:2700,dissolve:3100,merge:3900,revealEnd:4700};
  let width=0,height=0,ratio=1,palette=[],sprites=[],paths=[],maskKey='',lastMask=0,refreshUntil=0;
  const defaults=['#5b2bff','#00c2b2','#ff2e7e','#ff9d00'];
  function resize(){
    width=Math.max(1,innerWidth);height=Math.max(1,innerHeight);ratio=Math.min(devicePixelRatio||1,2);
    canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
    canvas.style.width=width+'px';canvas.style.height=height+'px';
    ctx.setTransform(ratio,0,0,ratio,0,0);dirty=true;maskKey='';
  }
  function rectVisible(r){return r.width>0&&r.height>0&&r.right>0&&r.bottom>0&&r.left<width&&r.top<height}
  function halo(){
    for(let i=0;i<count;i++){
      const side=i%4,u=rand(i,1),j=(rand(i,2)-.5)*20,inset=Math.min(34,width*.04);
      pos[i*2]=side<2?inset+u*(width-2*inset):(side===2?inset:width-inset)+j;
      pos[i*2+1]=side>=2?inset+u*(height-2*inset):(side===0?inset:height-inset)+j;
    }
  }
  function spritesFor(colors){
    palette=(colors||defaults).map(c=>/^#[0-9a-f]{6}$/i.test(c)?c:'#ffffff');
    sprites=palette.map(color=>{
      const c=document.createElement('canvas');c.width=c.height=32;
      const g=c.getContext('2d'),r=g.createRadialGradient(16,16,0,16,16,16);
      r.addColorStop(0,'#ffffff');r.addColorStop(.13,color);r.addColorStop(.34,color+'a0');r.addColorStop(1,color+'00');
      g.fillStyle=r;g.fillRect(0,0,32,32);return c;
    });
  }
  // A transformação acumulada preserva as inclinações reais dos cartões.
  function matrixFor(el,cache){
    if(!el||el===document.documentElement)return new DOMMatrix();
    if(cache.has(el))return cache.get(el);
    const css=getComputedStyle(el).transform;
    const own=css&&css!=='none'?new DOMMatrix(css):new DOMMatrix();
    const m=matrixFor(el.parentElement,cache).multiply(own);
    cache.set(el,m);return m;
  }
  function borderPath(el,cache){
    const r=el.getBoundingClientRect(),s=getComputedStyle(el);
    if(!rectVisible(r)||s.display==='none')return null;
    const w=el.offsetWidth,h=el.offsetHeight;
    if(!w||!h)return null;
    const m=matrixFor(el,cache),a=m.a,b=m.b,c=m.c,d=m.d;
    const minX=Math.min(0,a*w,c*h,a*w+c*h),minY=Math.min(0,b*w,d*h,b*w+d*h);
    const tx=r.left-minX,ty=r.top-minY;
    const transform=(x,y)=>[tx+a*x+c*y,ty+b*x+d*y];
    const clip=s.clipPath&&s.clipPath.match(/^polygon\((.*)\)$/);
    let points=[];
    if(clip){
      const parts=clip[1].split(',').map(v=>v.trim().split(/\s+/));
      const value=(v,n)=>v?.endsWith('%')?parseFloat(v)*n/100:parseFloat(v);
      points=parts.map(([x,y])=>transform(value(x,w),value(y,h))).filter(p=>p.every(Number.isFinite));
    }else{
      const radius=v=>{
        const q=String(v||'0').split(/\s+/);
        const n=(t,dim)=>t.endsWith('%')?parseFloat(t)*dim/100:parseFloat(t)||0;
        return [n(q[0],w),n(q[1]||q[0],h)];
      };
      const rs=[s.borderTopLeftRadius,s.borderTopRightRadius,s.borderBottomRightRadius,s.borderBottomLeftRadius].map(radius);
      const scale=Math.min(1,w/(rs[0][0]+rs[1][0]||1),w/(rs[3][0]+rs[2][0]||1),h/(rs[0][1]+rs[3][1]||1),h/(rs[1][1]+rs[2][1]||1));
      rs.forEach(q=>{q[0]*=scale;q[1]*=scale});
      const centers=[[rs[0][0],rs[0][1]],[w-rs[1][0],rs[1][1]],[w-rs[2][0],h-rs[2][1]],[rs[3][0],h-rs[3][1]]];
      for(let corner=0;corner<4;corner++){
        const [rx,ry]=rs[corner],[cx,cy]=centers[corner],angle=[Math.PI,Math.PI*1.5,0,Math.PI*.5][corner];
        for(let j=0;j<=8;j++){
          const t=angle+j*Math.PI/16;
          points.push(transform(cx+rx*Math.cos(t),cy+ry*Math.sin(t)));
        }
      }
    }
    return points.length>2?points:null;
  }
  function textPoints(cache,roots='#hero-main,#hero-showcase,#hdr'){
    const sheet=document.createElement('canvas');sheet.width=width;sheet.height=height;
    const c=sheet.getContext('2d',{willReadFrequently:true});
    if(!c)return [];
    c.fillStyle='#fff';c.textBaseline='alphabetic';
    const range=document.createRange();
    // Usa as caixas de cada caractere na árvore final, inclusive nos cartões inclinados.
    document.querySelectorAll(roots).forEach(root=>{
      const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
      let node;
      while((node=walker.nextNode())){
        const el=node.parentElement;
        if(!el||el.closest('svg,script,style,[aria-hidden="true"]'))continue;
        const s=getComputedStyle(el);
        if(s.display==='none')continue;
        c.font=[s.fontStyle,s.fontWeight,s.fontSize,s.fontFamily].join(' ');
        const metrics=c.measureText('Mg');
        const ascent=metrics.fontBoundingBoxAscent||parseFloat(s.fontSize)*.8;
        const descent=metrics.fontBoundingBoxDescent||parseFloat(s.fontSize)*.2;
        const m=matrixFor(el,cache),a=m.a,b=m.b,mc=m.c,d=m.d;
        const aa=Math.abs(a),ab=Math.abs(b),ac=Math.abs(mc),ad=Math.abs(d);
        const det=aa*ad-ab*ac;
        const value=node.nodeValue||'';
        for(let i=0;i<value.length;i++){
          const char=String.fromCodePoint(value.codePointAt(i)),len=char.length;
          if(/\s/.test(char)){i+=len-1;continue}
          range.setStart(node,i);range.setEnd(node,i+len);i+=len-1;
          const r=range.getBoundingClientRect();
          if(!rectVisible(r))continue;
          const h=Math.max(1,Math.abs(det)>.08?(aa*r.height-ab*r.width)/det:ascent+descent);
          const w=Math.max(1,Math.abs(det)>.08?(ad*r.width-ac*r.height)/det:c.measureText(char).width);
          const x=r.left-Math.min(0,a*w,mc*h,a*w+mc*h);
          const y=r.top-Math.min(0,b*w,d*h,b*w+d*h);
          const glyph=s.textTransform==='uppercase'?char.toLocaleUpperCase():s.textTransform==='lowercase'?char.toLocaleLowerCase():char;
          c.save();c.setTransform(a,b,mc,d,x,y);
          c.fillText(glyph,0,(h-ascent-descent)/2+ascent);c.restore();
        }
      }
    });
    range.detach?.();
    const pixels=c.getImageData(0,0,width,height).data,out=[],step=width<700?2:3;
    for(let y=0;y<height;y+=step)for(let x=0;x<width;x+=step){
      if(pixels[(y*width+x)*4+3]>120)out.push([x,y]);
    }
    return out;
  }
  function capture(){
    const cache=new WeakMap();
    paths=[];
    const selector='#hdr,.hero-badge,.hero-actions a,.stat-pill,.hero-showcase .sc-card,.hero-showcase *';
    document.querySelectorAll(selector).forEach(el=>{
      if(el.closest('svg')||!el.offsetWidth||!el.offsetHeight)return;
      const s=getComputedStyle(el);
      const border=['Top','Right','Bottom','Left'].some(side=>parseFloat(s['border'+side+'Width'])>0&&s['border'+side+'Style']!=='none');
      if(el.id!=='hdr'&&!border&&!s.clipPath?.startsWith('polygon('))return;
      const p=borderPath(el,cache);if(p)paths.push(p);
    });
    const text=textPoints(cache),segments=[];
    let total=0;
    paths.forEach(path=>{
      for(let i=0;i<path.length;i++){
        const p=path[i],q=path[(i+1)%path.length],len=Math.hypot(q[0]-p[0],q[1]-p[1]);
        if(len>0){segments.push({p,q,len});total+=len}
      }
    });
    const nText=text.length?Math.floor(count*.46):0;
    for(let i=0;i<count;i++){
      const j=i*2;
      if(i<nText||!total&&text.length){
        const k=Math.min(text.length-1,Math.floor((i+seed[i])/Math.max(1,total?nText:count)*text.length));
        to[j]=text[k][0]+(rand(i,3)-.5)*1.8;to[j+1]=text[k][1]+(rand(i,4)-.5)*1.8;
      }else if(total){
        let d=(i-nText+seed[i])/Math.max(1,count-nText)*total,seg=segments[segments.length-1];
        for(const part of segments){if(d<=part.len){seg=part;break}d-=part.len}
        const t=clamp(d/seg.len);
        to[j]=seg.p[0]+(seg.q[0]-seg.p[0])*t+(rand(i,3)-.5)*2;
        to[j+1]=seg.p[1]+(seg.q[1]-seg.p[1])*t+(rand(i,4)-.5)*2;
      }else{to[j]=pos[j];to[j+1]=pos[j+1]}
    }
  }
  function captureHud(){
    const el=document.querySelector('.build-hud');
    if(!el)return;
    const cache=new WeakMap(),path=borderPath(el,cache)||[],text=textPoints(cache,'.build-hud');
    const bar=el.querySelector('.hud-bar')?.getBoundingClientRect();
    const lengths=[];let total=0;
    for(let i=0;i<path.length;i++){
      const p=path[i],q=path[(i+1)%path.length],len=Math.hypot(q[0]-p[0],q[1]-p[1]);
      if(len){lengths.push({p,q,len});total+=len}
    }
    const n=Math.ceil(count/5);
    for(let k=0;k<n;k++){
      const i=k*5,j=i*2,u=(k+rand(i,8))/n;
      let x,y;
      if(text.length&&u<.48){
        [x,y]=text[Math.min(text.length-1,Math.floor(u/.48*text.length))];
      }else if(bar&&u>=.88){
        x=bar.left+rand(i,9)*bar.width;y=bar.top+rand(i,10)*bar.height;
      }else if(total){
        let d=clamp((u-(text.length ? .48 : 0))/(text.length ? .40 : .88))*total,seg=lengths[lengths.length-1];
        for(const part of lengths){if(d<=part.len){seg=part;break}d-=part.len}
        const t=clamp(d/seg.len);
        x=seg.p[0]+(seg.q[0]-seg.p[0])*t;y=seg.p[1]+(seg.q[1]-seg.p[1])*t;
      }else{ x=innerWidth/2;y=innerHeight-70 }
      hudTargets[j]=x+(rand(i,11)-.5)*2;
      hudTargets[j+1]=y+(rand(i,12)-.5)*2;
    }
  }
  function introMask(){
    const rects=[];
    document.querySelectorAll(protectedSelector).forEach(el=>{
      const r=el.getBoundingClientRect();
      if(!rectVisible(r))return;
      const s=getComputedStyle(el);if(s.display==='none'||s.visibility==='hidden'||Number(s.opacity)===0)return;
      const x=Math.max(0,r.left-10),y=Math.max(0,r.top-10),w=Math.min(width,r.right+10)-x,h=Math.min(height,r.bottom+10)-y;
      if(w>0&&h>0)rects.push([x,y,w,h].map(Math.round));
    });
    const key=width+'x'+height+':'+rects.map(r=>r.join(',')).join(';');
    if(key===maskKey)return;maskKey=key;
    const holes=rects.map(([x,y,w,h])=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="5" fill="black"/>').join('');
    const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'"><defs><mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="'+width+'" height="'+height+'"><rect width="100%" height="100%" fill="white"/>'+holes+'</mask></defs><rect width="100%" height="100%" fill="white" mask="url(#m)"/></svg>';
    const url='url("data:image/svg+xml,'+encodeURIComponent(svg)+'")';
    cv.style.maskImage=url;cv.style.webkitMaskImage=url;cv.style.maskSize='100% 100%';cv.style.webkitMaskSize='100% 100%';
  }
  function schedule(){if(!raf)raf=requestAnimationFrame(draw)}
  function draw(now){
    raf=0;
    if(!active){
      if(dirty||now-lastMask>90&&now<refreshUntil){introMask();dirty=false;lastMask=now}
      if(now<refreshUntil)schedule();
      return;
    }
    if(reduced.matches||mode==='settled'){ctx.clearRect(0,0,width,height);return}
    if(mode==='preparing'){
      ctx.clearRect(0,0,width,height);
      for(let i=0;i<count;i++){
        const j=i*2,x=from[j]+Math.sin(now*.001+seed[i]*15)*5,y=from[j+1]+Math.cos(now*.0012+seed[i]*19)*5;
        pos[j]=x;pos[j+1]=y;ctx.globalAlpha=.65;
        if(i%6===0)ctx.drawImage(sprites[i%palette.length],x-5,y-5,10,10);
        else{ctx.fillStyle=palette[i%palette.length];ctx.fillRect(x,y,2,2)}
      }
      ctx.globalAlpha=1;schedule();return;
    }
    // O relógio avança junto com os quadros exibidos, inclusive em dispositivos lentos.
    if(lastFrame)clock+=Math.min(40,Math.max(0,now-lastFrame));
    lastFrame=now;
    const smooth=(a,b)=>ease(clamp((clock-a)/(b-a)));
    const hudIn=smooth(timing.hudFormed,timing.hudVisible);
    const hudOut=smooth(timing.dissolve,timing.dissolve+220);
    const hudOpacity=hudIn*(1-hudOut);
    const revealProgress=smooth(timing.merge,timing.revealEnd);
    const progress=Math.round(100*clamp((clock-timing.hudVisible)/(timing.progressEnd-timing.hudVisible)));
    let stage=clock<timing.hudVisible?'assembling':clock<timing.progressEnd?'working':clock<timing.dissolve?'complete':clock<timing.merge?'dissolving':'revealing';
    if(clock>=timing.dissolve&&!hudSnapshotReady){
      // O texto de 100% já foi exibido antes de medir o painel para a saída.
      try{captureHud()}catch(error){/* conserva a geometria anterior */}
      hudSnapshotReady=true;
    }
    if(clock>=timing.merge&&mode==='building'){
      mode='revealing';
      hooks?.onReveal?.();
    }
    hooks?.onFrame?.({stage,progress,hudOpacity,revealProgress});
    ctx.clearRect(0,0,width,height);
    function paint(i,x,y,alpha){
      const j=i*2;
      pos[j]=x;pos[j+1]=y;
      const color=i%palette.length;
      ctx.globalAlpha=alpha*(.66+.30*Math.sin(now*.002+seed[i]*19)**2);
      if(i%6===0){const size=clock<timing.hudFormed?12:8;ctx.drawImage(sprites[color],pos[j]-size/2,pos[j+1]-size/2,size,size)}
      else{ctx.fillStyle=palette[color];const size=1.15+seed[i]*1.45;ctx.fillRect(pos[j],pos[j+1],size,size)}
    }
    const layoutT=clamp(clock/timing.merge),fade=1-revealProgress;
    for(let i=0;i<count;i++){
      if(i%5===0)continue;
      const j=i*2,k=ease(clamp((layoutT-seed[i]*.18)/.82));
      const dx=to[j]-from[j],dy=to[j+1]-from[j+1],len=Math.hypot(dx,dy)||1;
      const bend=Math.sin(k*Math.PI)*(rand(i,5)-.5)*Math.min(150,len*.32);
      paint(i,from[j]+dx*k-dy/len*bend,from[j+1]+dy*k+dx/len*bend,fade);
    }
    // O painel real fica livre das partículas do restante do layout.
    if(hudOpacity>0){
      const r=document.querySelector('.build-hud')?.getBoundingClientRect();
      if(r){
        ctx.globalAlpha=1;ctx.globalCompositeOperation='destination-out';ctx.beginPath();
        if(ctx.roundRect)ctx.roundRect(r.left-4,r.top-4,r.width+8,r.height+8,24);
        else ctx.rect(r.left-4,r.top-4,r.width+8,r.height+8);
        ctx.fill();ctx.globalCompositeOperation='source-over';
      }
    }
    for(let i=0;i<count;i+=5){
      const j=i*2;
      if(clock<timing.dissolve){
        const k=ease(clamp((clock-35*seed[i])/(timing.hudFormed-35)));
        const alpha=1-hudIn;
        if(alpha<=0)continue;
        const dx=hudTargets[j]-from[j],dy=hudTargets[j+1]-from[j+1];
        const arc=Math.sin(k*Math.PI)*(rand(i,13)-.5)*100;
        paint(i,from[j]+dx*k+arc,from[j+1]+dy*k,alpha);
      }else{
        const k=ease(clamp((clock-timing.dissolve-seed[i]*60)/(timing.merge-timing.dissolve-60)));
        const dx=to[j]-hudTargets[j],dy=to[j+1]-hudTargets[j+1],len=Math.hypot(dx,dy)||1;
        const arc=Math.sin(k*Math.PI)*(rand(i,14)-.5)*Math.min(120,len*.3);
        const alpha=ease(clamp((clock-timing.dissolve)/120))*fade;
        paint(i,hudTargets[j]+dx*k-dy/len*arc,hudTargets[j+1]+dy*k+dx/len*arc,alpha);
      }
    }
    ctx.globalAlpha=1;
    if(clock>=timing.revealEnd){
      mode='settled';ctx.clearRect(0,0,width,height);
      const complete=hooks?.onComplete;hooks=null;complete?.();return;
    }
    schedule();
  }
  let hudSnapshotReady=false;
  function prepare(colors){
    document.body.classList.add('layout-particles-on');
    active=true;hooks=null;
    if(reduced.matches){mode='settled';return}
    spritesFor(colors);halo();from.set(pos);mode='preparing';schedule();
  }
  function begin(id,colors,callbacks={}){
    document.body.classList.add('layout-particles-on');
    active=true;hooks=callbacks;clock=0;lastFrame=0;hudSnapshotReady=false;
    if(reduced.matches){
      mode='settled';hooks.onReveal?.();
      hooks.onFrame?.({stage:'revealing',progress:100,hudOpacity:0,revealProgress:1});
      const complete=hooks.onComplete;hooks=null;complete?.();return;
    }
    if(mode!=='preparing'){spritesFor(colors);halo()}
    from.set(pos);capture();captureHud();
    mode='building';schedule();
  }
  function arrive(){
    active=true;mode='settled';hooks=null;document.body.classList.add('layout-particles-on');
    ctx.clearRect(0,0,width,height);
  }
  function reset(){
    active=false;mode='intro';paths=[];hooks=null;clock=0;lastFrame=0;
    document.body.classList.remove('layout-particles-on');
    ctx.clearRect(0,0,width,height);dirty=true;refreshUntil=performance.now()+1800;schedule();
  }
  function onResize(){
    const oldWidth=width,oldHeight=height;
    resize();
    if(active&&mode==='preparing'){
      halo();from.set(pos);schedule();
    }else if(active&&(mode==='building'||mode==='revealing')){
      for(let i=0;i<count;i++){
        const j=i*2;
        from[j]*=width/oldWidth;from[j+1]*=height/oldHeight;
      }
      capture();captureHud();schedule();
    }else if(!active)schedule();
  }
  resize();
  addEventListener('resize',onResize,{passive:true});
  addEventListener('scroll',()=>{if(!active){dirty=true;schedule()}},{passive:true});
  addEventListener('load',()=>{refreshUntil=performance.now()+1500;dirty=true;schedule()},{once:true});
  reduced.addEventListener?.('change',()=>{
    if(reduced.matches&&active&&hooks){
      hooks.onReveal?.();
      hooks.onFrame?.({stage:'revealing',progress:100,hudOpacity:0,revealProgress:1});
      const complete=hooks.onComplete;hooks=null;mode='settled';
      ctx.clearRect(0,0,width,height);complete?.();
    }
  });
  refreshUntil=performance.now()+1800;schedule();
  window.NolvyaLayoutParticles=Object.freeze({prepare,begin,arrive,reset,get active(){return active}});
})();
