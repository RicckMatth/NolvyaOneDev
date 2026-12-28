/* Partículas guiadas pela geometria visível da página. */
(function(){
  'use strict';
  const reduced=matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)');
  const cv=document.getElementById('cv');
  const canvas=document.createElement('canvas');
  canvas.id='layout-particles';
  canvas.setAttribute('aria-hidden','true');
  document.body.appendChild(canvas);
  const ctx=canvas.getContext('2d',{alpha:true});
  if(!ctx||!cv)return;
  const count=innerWidth<700?1450:3400;
  const from=new Float32Array(count*2),to=new Float32Array(count*2),pos=new Float32Array(count*2);
  const seed=Float32Array.from({length:count},(_,i)=>{
    const x=Math.sin((i+1)*127.1)*43758.5453;
    return x-Math.floor(x);
  });
  const rand=(i,s)=>{const x=Math.sin((i+1)*78.233+s*19.19)*43758.5453;return x-Math.floor(x)};
  const clamp=x=>Math.max(0,Math.min(1,x));
  const ease=x=>x*x*x*(x*(x*6-15)+10);
  const protectedSelector=[
    'h1,h2,h3,h4,h5,h6,p,a,button,input,textarea,select,pre,code,svg,img,video',
    'header,nav,.hero-badge,.hero-stats,.hero-actions,.form-wrap,.word-chips',
    '.build-hud,.bp-layout-stamp,#site-dock,.modal-card,#live-toast',
    'body.is-live .hero-main,[role="dialog"],[role="toolbar"]'
  ].join(',');
  const shapeSelector='.sc-card,.sc-tile,.sc-metric,.sc-fit-stat,.arch-step,.lab-shell,#site,#row > article';
  let active=false, mode='intro', started=0, duration=0, palette=[], sprites=[];
  let dirty=true, measureAt=0, refreshUntil=0, masks=[], raf=0, lastDraw=0;
  let width=0,height=0,ratio=1, maskKey='', lastTheme='', planBoxes=[], planStart=0, fadeStart=0;
  const defaults=['#5b2bff','#00c2b2','#ff2e7e','#ff9d00'];

  function resize(){
    width=Math.max(1,innerWidth);height=Math.max(1,innerHeight);
    ratio=Math.min(devicePixelRatio||1,2);
    canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
    canvas.style.width=width+'px';canvas.style.height=height+'px';
    ctx.setTransform(ratio,0,0,ratio,0,0);
    dirty=true;maskKey='';
  }
  function visibleRect(el,pad=0){
    const r=el.getBoundingClientRect();
    if(r.width<1||r.height<1||r.right < -pad||r.bottom < -pad||r.left>width+pad||r.top>height+pad)return null;
    const style=getComputedStyle(el);
    if(style.display==='none'||style.visibility==='hidden'||Number(style.opacity)===0)return null;
    const x=Math.max(0,r.left-pad),y=Math.max(0,r.top-pad);
    const right=Math.min(width,r.right+pad),bottom=Math.min(height,r.bottom+pad);
    return right>x&&bottom>y?{x,y,w:right-x,h:bottom-y}:null;
  }
  function measureMasks(now=performance.now()){
    masks=[];
    // A planta cobre a página durante a construção. Na revelação, protegemos o conteúdo real.
    const selector=mode==='plan'&&now-started>420?'.build-hud,.bp-layout-stamp':protectedSelector;
    document.querySelectorAll(selector).forEach(el=>{
      const r=visibleRect(el,el.matches('.hero-main')?20:10);
      if(r)masks.push(r);
    });
    if(!active){
      const key=width+'x'+height+':'+masks.map(r=>[r.x,r.y,r.w,r.h].map(Math.round).join(',')).join(';');
      if(key!==maskKey){
        maskKey=key;
        const rects=masks.map(r=>'<rect x="'+Math.round(r.x)+'" y="'+Math.round(r.y)+'" width="'+Math.round(r.w)+'" height="'+Math.round(r.h)+'" rx="5" fill="black"/>').join('');
        const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'" viewBox="0 0 '+width+' '+height+'"><defs><mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="'+width+'" height="'+height+'"><rect width="100%" height="100%" fill="white"/>'+rects+'</mask></defs><rect width="100%" height="100%" fill="white" mask="url(#m)"/></svg>';
        const url='url("data:image/svg+xml,'+encodeURIComponent(svg)+'")';
        cv.style.maskImage=url;cv.style.webkitMaskImage=url;
        cv.style.maskSize='100% 100%';cv.style.webkitMaskSize='100% 100%';
      }
    }
  }
  function makeSprites(colors){
    palette=colors.map(c=>/^#[0-9a-f]{6}$/i.test(c)?c:'#ffffff');
    sprites=palette.map(color=>{
      const s=document.createElement('canvas');s.width=s.height=32;
      const c=s.getContext('2d'),g=c.createRadialGradient(16,16,0,16,16,16);
      g.addColorStop(0,'#ffffff');g.addColorStop(.13,color);g.addColorStop(.34,color+'a0');g.addColorStop(1,color+'00');
      c.fillStyle=g;c.fillRect(0,0,32,32);return s;
    });
  }
  const box=(x,y,w,h,r=14)=>({x,y,w,h,r});
  function plan(id){
    const W=width,H=height,mobile=W<700;
    const norm=(x,y,w,h,r=14)=>box(x*W,y*H,w*W,h*H,Math.min(r,W*w/3,H*h/3));
    const shapes=[norm(.05,.045,.90,.065,id==='food'?14:24)];
    const bar=(x,y,w)=>norm(x,y,w,.006,5);
    const lines=(x,y,w)=>shapes.push(bar(x,y,w),bar(x,y+.025,w*.78),bar(x,y+.050,w*.53));
    if(mobile){
      shapes.push(norm(.08,.16,.84,.25,id==='fashion'?2:20));
      lines(.16,.20,.62);
      shapes.push(norm(.10,.45,.80,.31,id==='pet'?28:14));
      lines(.17,.49,.55);
      return shapes;
    }
    if(id==='fashion'||id==='pet'){
      shapes.push(norm(.07,.19,.39,.55,id==='pet'?30:2),norm(.53,.22,.40,.43,id==='pet'?24:2));
      shapes.push(norm(.09,.22,.35,.24,10),norm(.09,.48,.35,.23,10));
      lines(.57,.29,.30);
      shapes.push(norm(.57,.49,.14,.045,18),norm(.73,.49,.14,.045,18));
      if(id==='pet')shapes.push(norm(.12,.26,.12,.12,80));
    }else if(id==='studio'||id==='games'){
      shapes.push(norm(.06,.23,.40,.42,id==='games'?2:8),norm(.52,.18,.42,.56,id==='games'?2:12));
      lines(.10,.30,.30);
      shapes.push(norm(.10,.51,.15,.04,12),norm(.27,.51,.15,.04,12));
      shapes.push(norm(.54,.21,.17,.20,8),norm(.73,.21,.18,.20,8),norm(.54,.44,.37,.25,8));
      for(let i=0;i<5;i++)shapes.push(norm(.57+i*.061,.64-i*.025,.035,.04+i*.025,4));
    }else{
      shapes.push(norm(.15,.17,.70,.27,id==='fitness'?3:24));
      lines(.31,.21,.38);
      shapes.push(norm(.39,.34,.10,.035,18),norm(.51,.34,.10,.035,18));
      shapes.push(norm(.14,.48,.72,.28,16));
      const cols=id==='food'?3:id==='edu'?4:2,gap=.018,cw=(.68-(cols-1)*gap)/cols;
      for(let i=0;i<cols;i++){
        const x=.16+i*(cw+gap);
        shapes.push(norm(x,.51,cw,.21,id==='fitness'?2:12));
        if(id==='tech'){
          for(let j=0;j<5;j++)shapes.push(norm(x+cw*.12+j*cw*.15,.67-j*.012,cw*.085,.025+j*.012,4));
        }else{
          shapes.push(bar(x+cw*.12,.57,cw*.58),bar(x+cw*.12,.60,cw*.42));
        }
      }
    }
    return shapes;
  }
  function halo(){
    const a=[];
    const inset=Math.min(36,width*.04);
    for(let i=0;i<count;i++){
      const side=i%4,u=rand(i,1),j=(rand(i,2)-.5)*22;
      a[i*2]=side<2?inset+u*(width-2*inset):(side===2?inset:width-inset)+j;
      a[i*2+1]=side>=2?inset+u*(height-2*inset):(side===0?inset:height-inset)+j;
    }
    return a;
  }
  // Segmentos e arcos dos contornos arredondados.
  function outline(b){
    const {x,y,w,h}=b,r=Math.max(0,Math.min(b.r||0,w/2,h/2));
    const pieces=[];
    const line=(x1,y1,x2,y2)=>{const len=Math.hypot(x2-x1,y2-y1);if(len>0)pieces.push({len,at:t=>[x1+(x2-x1)*t,y1+(y2-y1)*t]})};
    const arc=(cx,cy,a)=>{if(r>0)pieces.push({len:r*Math.PI/2,at:t=>[cx+r*Math.cos(a+t*Math.PI/2),cy+r*Math.sin(a+t*Math.PI/2)]})};
    line(x+r,y,x+w-r,y);arc(x+w-r,y+r,-Math.PI/2);
    line(x+w,y+r,x+w,y+h-r);arc(x+w-r,y+h-r,0);
    line(x+w-r,y+h,x+r,y+h);arc(x+r,y+h-r,Math.PI/2);
    line(x,y+h-r,x,y+r);arc(x+r,y+r,Math.PI);
    const total=pieces.reduce((n,p)=>n+p.len,0);
    return {pieces,total};
  }
  function sample(boxes){
    if(!boxes.length)return halo();
    const paths=boxes.map(outline).filter(p=>p.total>0);
    const total=paths.reduce((n,p)=>n+p.total,0),out=new Float32Array(count*2);
    if(!total)return halo();
    for(let i=0;i<count;i++){
      let d=((i+seed[i])/count)*total, path=paths[paths.length-1];
      for(const p of paths){if(d<=p.total){path=p;break}d-=p.total}
      let point=[0,0];
      for(const part of path.pieces){if(d<=part.len){point=part.at(clamp(d/part.len));break}d-=part.len}
      out[i*2]=point[0]+(rand(i,3)-.5)*3;
      out[i*2+1]=point[1]+(rand(i,4)-.5)*3;
    }
    return out;
  }
  function actual(){
    const boxes=[];
    document.querySelectorAll(shapeSelector).forEach(el=>{
      const r=el.getBoundingClientRect();
      if(r.width<20||r.height<16||r.bottom<0||r.top>height||r.right<0||r.left>width)return;
      const style=getComputedStyle(el);
      if(style.display==='none'||style.visibility==='hidden')return;
      const rad=parseFloat(style.borderTopLeftRadius)||12;
      boxes.push(box(r.left-6,r.top-6,r.width+12,r.height+12,rad+6));
    });
    // A moldura acompanha as margens da página em qualquer largura.
    boxes.push(box(12,12,Math.max(1,width-24),Math.max(1,height-24),22));
    return boxes;
  }
  function target(points,ms,now=performance.now()){
    from.set(pos);to.set(points);started=now;duration=ms;
  }
  function updatePosition(now){
    const t=duration?clamp((now-started)/duration):1;
    for(let i=0;i<count;i++){
      const j=i*2, k=ease(clamp((t-seed[i]*.20)/.80));
      const dx=to[j]-from[j],dy=to[j+1]-from[j+1],len=Math.hypot(dx,dy)||1;
      const bend=Math.sin(k*Math.PI)*(rand(i,5)-.5)*Math.min(150,len*.32);
      pos[j]=from[j]+dx*k-dy/len*bend;
      pos[j+1]=from[j+1]+dy*k+dx/len*bend;
    }
  }
  function paintPlan(now){
    if(!planBoxes.length)return;
    const fading=mode!=='plan';
    const fade=fading?clamp(1-(now-fadeStart)/420):1;
    if(fade<=0){planBoxes=[];return}
    const progress=clamp((now-planStart)/1250);
    const g=ctx.createLinearGradient(0,0,width,height);
    g.addColorStop(0,palette[0]);g.addColorStop(.45,palette[1]);g.addColorStop(.75,palette[2]);g.addColorStop(1,palette[3]);
    ctx.save();
    ctx.strokeStyle=g;
    for(let i=0;i<planBoxes.length;i++){
      const b=planBoxes[i], p=clamp((progress-i*.012)/.78);
      if(p<=0)continue;
      const len=2*(b.w+b.h);
      ctx.beginPath();
      if(ctx.roundRect)ctx.roundRect(b.x,b.y,b.w,b.h,b.r);
      else ctx.rect(b.x,b.y,b.w,b.h);
      ctx.setLineDash([Math.max(.1,len*p),len*2]);
      ctx.lineDashOffset=0;
      ctx.globalAlpha=.10*fade;ctx.lineWidth=5;ctx.stroke();
      ctx.globalAlpha=.55*fade;ctx.lineWidth=1.25;ctx.stroke();
      if(p>.98){
        ctx.setLineDash([14,Math.max(30,len/5)]);
        ctx.lineDashOffset=-now*.085-i*23;
        ctx.globalAlpha=.9*fade;ctx.lineWidth=2.2;ctx.stroke();
      }
    }
    ctx.restore();
  }
  function paintTrails(now){
    if(!duration||now-started>=duration)return;
    const life=Math.sin(clamp((now-started)/duration)*Math.PI);
    ctx.save();ctx.lineWidth=.85;ctx.globalAlpha=.42*life;
    for(let color=0;color<palette.length;color++){
      ctx.strokeStyle=palette[color];ctx.beginPath();
      for(let i=color;i<count;i+=palette.length){
        const j=i*2,dx=to[j]-from[j],dy=to[j+1]-from[j+1],len=Math.hypot(dx,dy)||1;
        const tail=Math.min(15,len*.08)*life;
        ctx.moveTo(pos[j]-dx/len*tail,pos[j+1]-dy/len*tail);
        ctx.lineTo(pos[j],pos[j+1]);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
  function draw(now){
    raf=0;
    if(!active){
      if(dirty||now<refreshUntil&&now-measureAt>90){measureMasks(now);measureAt=now;dirty=false}
      if(now<refreshUntil)raf=requestAnimationFrame(draw);
      return;
    }
    if(reduced.matches){ctx.clearRect(0,0,width,height);return}
    if(dirty||now<refreshUntil&&now-measureAt>(mode==='layout'?24:90)){
      measureMasks(now);measureAt=now;dirty=false;
      if(mode==='layout'){
        const points=sample(actual());
        if(now-started>=duration){to.set(points);from.set(points);pos.set(points);duration=0}
        else to.set(points);
      }
    }
    updatePosition(now);
    // Limita o custo em telas de alta frequência.
    if(now-lastDraw>=15){
      lastDraw=now;
      ctx.clearRect(0,0,width,height);
      const moving=duration>0&&now-started<duration;
      const strength=mode==='plan'?.98:.66;
      ctx.globalCompositeOperation='source-over';
      if(mode==='plan'||planBoxes.length)paintPlan(now);
      paintTrails(now);
      for(let i=0;i<count;i++){
        const j=i*2, x=pos[j]+Math.sin(now*.0015+seed[i]*31)*.7;
        const y=pos[j+1]+Math.cos(now*.0012+seed[i]*43)*.7;
        const color=i%palette.length;
        ctx.globalAlpha=strength*(.60+.35*Math.sin(now*.002+seed[i]*19)**2);
        if(i%6===0){
          const size=moving?12:8;
          ctx.drawImage(sprites[color],x-size/2,y-size/2,size,size);
        }else{
          ctx.fillStyle=palette[color];
          const size=1.15+seed[i]*1.45;
          ctx.fillRect(x,y,size,size);
        }
      }
      ctx.globalAlpha=1;
      ctx.globalCompositeOperation='destination-out';
      for(const r of masks)ctx.fillRect(r.x,r.y,r.w,r.h);
      ctx.globalCompositeOperation='source-over';
    }
    raf=requestAnimationFrame(draw);
  }
  function schedule(){
    dirty=true;
    if(!raf)raf=requestAnimationFrame(draw);
  }
  function begin(id,colors){
    if(reduced.matches)return;
    if(!active){pos.set(halo());active=true}
    document.body.classList.add('layout-particles-on');
    lastTheme=id;mode='plan';makeSprites(colors||defaults);
    planBoxes=plan(id);planStart=performance.now();fadeStart=0;
    target(sample(planBoxes),1350);
    refreshUntil=performance.now()+4000;
    schedule();
  }
  function arrive(id,colors){
    if(reduced.matches){document.body.classList.add('layout-particles-on');return}
    if(!active){pos.set(halo());from.set(pos);to.set(pos);active=true;makeSprites(colors||defaults)}
    document.body.classList.add('layout-particles-on');
    lastTheme=id;mode='arriving';fadeStart=performance.now();dirty=true;schedule();
    // A geometria é medida depois que o navegador aplica a nova grade.
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      if(!active||mode!=='arriving')return;
      mode='layout';
      target(sample(actual()),950);
      refreshUntil=performance.now()+1450;schedule();
    }));
  }
  function reset(){
    active=false;mode='intro';lastTheme='';planBoxes=[];
    document.body.classList.remove('layout-particles-on');
    ctx.clearRect(0,0,width,height);
    dirty=true;maskKey='';refreshUntil=performance.now()+1800;schedule();
  }
  function onResize(){
    resize();
    if(active&&!reduced.matches){
      if(mode==='plan'){planBoxes=plan(lastTheme);planStart=performance.now();target(sample(planBoxes),600)}
      else{const p=sample(actual());from.set(p);to.set(p);pos.set(p);duration=0}
    }
    schedule();
  }
  resize();
  addEventListener('resize',onResize,{passive:true});
  addEventListener('scroll',schedule,{passive:true});
  addEventListener('load',()=>{refreshUntil=performance.now()+1500;schedule()},{once:true});
  reduced.addEventListener?.('change',()=>{
    if(reduced.matches){if(raf)cancelAnimationFrame(raf);raf=0;ctx.clearRect(0,0,width,height)}
    else schedule();
  });
  addEventListener('animationstart',e=>{
    if(e.target instanceof Element&&e.target.closest('.hero,.modal-card')){
      refreshUntil=performance.now()+1100;schedule();
    }
  },true);
  // Atualiza máscaras e contornos quando um exemplo interativo muda.
  let mutationTimer=0;
  new MutationObserver(()=>{
    clearTimeout(mutationTimer);
    mutationTimer=setTimeout(()=>{schedule()},120);
  }).observe(document.body,{childList:true,subtree:true,characterData:true});
  refreshUntil=performance.now()+1800;schedule();
  window.NolvyaLayoutParticles=Object.freeze({
    begin,arrive,reset,get active(){return active||document.body.classList.contains('layout-particles-on')}
  });
})();
