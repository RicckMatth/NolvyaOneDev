function gameRuntime(c,engine){
  const $=s=>document.querySelector(s),board=$('#gameBoard'),shell=$('#gameShell');
  let controller,cleanups=[];
  function stop(){controller?.abort();cleanups.forEach(f=>f());cleanups=[]}
  function start(){
    stop();controller=new AbortController();board.replaceChildren();$('#gameTools').replaceChildren();$('#directionPad').replaceChildren();
    $('#gameScore').textContent='0';$('#gameScoreLabel').textContent='pontos';$('#gameDetail').textContent='';$('#gameMessage').textContent='';
    const listen=(el,event,fn)=>el.addEventListener(event,fn,{signal:controller.signal});
    const later=(fn,ms)=>{let id=setTimeout(fn,ms);const cancel=()=>clearTimeout(id);cleanups.push(cancel);return cancel};
    const every=(fn,ms)=>{let id=setInterval(fn,ms);const cancel=()=>clearInterval(id);cleanups.push(cancel);return cancel};
    const grid=n=>{const g=document.createElement('div');g.className='game-grid';g.style.setProperty('--cols',n);board.append(g);return g};
    const tile=(t,fn,parent)=>{const b=document.createElement('button');b.type='button';b.className='game-tile';b.textContent=t;if(!t)b.setAttribute('aria-label','Casa '+(parent.children.length+1));listen(b,'click',fn);parent.append(b);return b};
    const tool=(t,fn)=>{const b=document.createElement('button');b.className='secondary';b.type='button';b.textContent=t;listen(b,'click',fn);$('#gameTools').append(b);return b};
    const keys=map=>listen(shell,'keydown',e=>{if(e.target.matches('input,textarea,select'))return;if(map[e.key]){e.preventDefault();map[e.key]()}});
    const swipes=fn=>{let x,y;board.classList.add('swipe-board');listen(board,'pointerdown',e=>{x=e.clientX;y=e.clientY});listen(board,'pointerup',e=>{if(x==null)return;let dx=e.clientX-x,dy=e.clientY-y;x=null;if(Math.max(Math.abs(dx),Math.abs(dy))<24)return;fn(Math.abs(dx)>Math.abs(dy)?dx>0?'right':'left':dy>0?'down':'up')});listen(board,'pointercancel',()=>x=null)};
    const directions=fn=>{const pad=$('#directionPad');[['up','↑'],['left','←'],['down','↓'],['right','→']].forEach(([d,s])=>{const b=document.createElement('button');b.className='secondary dir-'+d;b.textContent=s;b.setAttribute('aria-label',d);listen(b,'click',()=>fn(d));pad.append(b)})};
    const canvas=(w,h)=>{const el=document.createElement('canvas');el.width=w;el.height=h;el.className='play-canvas';el.setAttribute('aria-label','Área de jogo');board.append(el);return {ctx:el.getContext('2d'),w,h,canvas:el}};
    const loop=fn=>{let last=0,id,live=true;const frame=t=>{if(!live)return;let dt=last?Math.min(.035,(t-last)/1000):0;last=t;fn(dt);id=requestAnimationFrame(frame)};id=requestAnimationFrame(frame);cleanups.push(()=>{live=false;cancelAnimationFrame(id)})};
    const ui={board,accent:c.accent,listen,later,every,grid,tile,tool,keys,swipes,directions,canvas,loop,
      clear:(ctx,w,h)=>{ctx.clearRect(0,0,w,h);ctx.shadowColor=c.accent;ctx.shadowBlur=8},
      score:(v,label)=>{$('#gameScore').textContent=v;$('#gameScoreLabel').textContent=label},
      detail:t=>$('#gameDetail').textContent=t,message:t=>$('#gameMessage').textContent=t};
    engine(ui);
  }
  $('#restart').onclick=()=>{start();shell.focus()};
  window.addEventListener('pagehide',stop,{once:true});
  if(['cobra','pong','quebra'].includes(c.engine)){
    const startButton=document.createElement('button');startButton.className='primary';startButton.textContent='▶ Iniciar partida';board.append(startButton);
    $('#gameMessage').textContent='Inicie quando estiver pronto.';
    startButton.onclick=()=>{start();shell.focus()};
  }else start();
}
module.exports=gameRuntime;
