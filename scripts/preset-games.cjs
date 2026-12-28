// Cada motor é incluído no JavaScript editável do respectivo preset.
const games = {
  memoria(ui) {
    const icons=['☀','◆','✿','◈','☾','✦','♠','♣'];
    let deck=[...icons,...icons], open=[],matched=new Set(),locked=false,moves=0;
    for(let i=deck.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]]}
    const grid=ui.grid(4);
    const buttons=deck.map((symbol,i)=>ui.tile('?',()=>flip(i),grid));
    function flip(i){
      if(locked||matched.has(i)||open.includes(i))return;
      buttons[i].textContent=deck[i];buttons[i].classList.add('turned');open.push(i);
      if(open.length!==2)return;
      moves++;ui.score(matched.size/2,'pares');ui.detail(moves+' tentativas');
      const [a,b]=open;
      if(deck[a]===deck[b]){matched.add(a);matched.add(b);open=[];buttons[a].disabled=buttons[b].disabled=true;ui.score(matched.size/2,'pares');if(matched.size===deck.length)ui.message('Todos os pares encontrados!')}
      else{locked=true;ui.later(()=>{for(const n of open){buttons[n].textContent='?';buttons[n].classList.remove('turned')}open=[];locked=false},700)}
    }
    ui.message('Abra duas cartas e encontre os pares.');ui.score(0,'pares');
  },
  velha(ui) {
    let cells=Array(9).fill(''),turn='X',finished=false;
    const wins=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]],grid=ui.grid(3);
    const buttons=cells.map((_,i)=>ui.tile('',()=>play(i),grid));
    const winner=()=>wins.find(([a,b,c])=>cells[a]&&cells[a]===cells[b]&&cells[b]===cells[c]);
    function play(i){
      if(cells[i]||finished)return;
      cells[i]=turn;buttons[i].textContent=turn;buttons[i].classList.add('turned');
      let line=winner();
      if(!line&&turn==='X'&&cells.includes('')){
        const free=cells.map((v,j)=>v?-1:j).filter(j=>j>=0);
        const pick=free.find(j=>{cells[j]='O';const w=winner();cells[j]='';return w}) ??
          free.find(j=>{cells[j]='X';const w=winner();cells[j]='';return w}) ??
          (free.includes(4)?4:free[Math.floor(Math.random()*free.length)]);
        cells[pick]='O';buttons[pick].textContent='O';buttons[pick].classList.add('turned');line=winner();
      }
      ui.score(cells.filter(x=>x==='X').length,'jogadas');
      if(line){finished=true;line.forEach(n=>buttons[n].classList.add('win'));ui.message(cells[line[0]]==='X'?'Você venceu!':'O computador venceu.')}
      else if(!cells.includes('')){finished=true;ui.message('Empate!')}
      else ui.message('Sua vez · X');
    }
    ui.message('Você joga com X. O computador joga com O.');
  },
  minas(ui) {
    const n=9,total=10,grid=ui.grid(n);let mines=new Set(),opened=new Set(),flags=new Set(),ready=false,over=false,flagMode=false;
    const cells=Array.from({length:n*n},(_,i)=>ui.tile('',()=>act(i),grid));
    const flag=ui.tool('Modo bandeira',()=>{flagMode=!flagMode;flag.textContent=flagMode?'Bandeira ativa':'Modo bandeira';flag.classList.toggle('turned',flagMode)});
    function near(i){const a=[];for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){let r=Math.floor(i/n)+y,c=i%n+x;if((x||y)&&r>=0&&r<n&&c>=0&&c<n)a.push(r*n+c)}return a}
    function act(i){
      if(over||opened.has(i))return;
      if(flagMode){flags.has(i)?flags.delete(i):flags.add(i);cells[i].textContent=flags.has(i)?'⚑':'';ui.detail(flags.size+' / '+total+' bandeiras');return}
      if(flags.has(i))return;
      if(!ready){const safe=new Set([i,...near(i)]);while(mines.size<total){let j=Math.floor(Math.random()*n*n);if(!safe.has(j))mines.add(j)}ready=true}
      if(mines.has(i)){over=true;mines.forEach(j=>{cells[j].textContent='✹';cells[j].classList.add('win')});ui.message('Uma mina foi acionada.');return}
      const queue=[i];
      while(queue.length){let j=queue.pop();if(opened.has(j)||flags.has(j)||mines.has(j))continue;opened.add(j);
        let count=near(j).filter(k=>mines.has(k)).length;cells[j].textContent=count||'·';cells[j].classList.add('turned');
        if(!count)queue.push(...near(j));
      }
      ui.score(opened.size,'casas');if(opened.size===n*n-total){over=true;ui.message('Campo limpo!')}
    }
    ui.message('Abra as casas. Use o modo bandeira para marcar minas.');ui.detail('0 / '+total+' bandeiras');
  },
  blocos(ui) {
    let board=Array(16).fill(0),moves=0;const grid=ui.grid(4),cells=board.map(()=>ui.tile('',()=>{},grid));
    function add(){let empty=board.map((v,i)=>v?-1:i).filter(i=>i>=0);if(empty.length)board[empty[Math.floor(Math.random()*empty.length)]]=Math.random()<.9?2:4}
    function render(){cells.forEach((b,i)=>{b.textContent=board[i]||'';b.classList.toggle('turned',!!board[i])});ui.score(board.reduce((a,b)=>a+b,0),'pontos');ui.detail(moves+' movimentos')}
    function move(dir){
      const before=board.join(',');
      for(let row=0;row<4;row++){
        let ids=Array.from({length:4},(_,k)=>dir==='left'?row*4+k:dir==='right'?row*4+3-k:dir==='up'?k*4+row:(3-k)*4+row);
        let values=ids.map(i=>board[i]).filter(Boolean),out=[];
        for(let j=0;j<values.length;j++){if(values[j]===values[j+1]){out.push(values[j]*2);j++}else out.push(values[j])}
        ids.forEach((id,k)=>board[id]=out[k]||0);
      }
      if(before===board.join(','))return;
      moves++;add();render();
      if(board.includes(2048))ui.message('Você alcançou 2048!');
      else if(!board.includes(0)&&!board.some((v,i)=>(i%4<3&&v===board[i+1])||(i<12&&v===board[i+4])))ui.message('Sem movimentos disponíveis.');
    }
    ui.keys({ArrowLeft:()=>move('left'),ArrowRight:()=>move('right'),ArrowUp:()=>move('up'),ArrowDown:()=>move('down')});
    ui.swipes(move);ui.directions(move);add();add();render();ui.message('Deslize ou use as setas para combinar os blocos.');
  },
  memoriaLuz(ui) {
    let sequence=[],index=0,playing=false,round=0;
    const grid=ui.grid(2),colors=['Coral','Oceano','Lima','Violeta'];
    const buttons=colors.map((c,i)=>{const b=ui.tile(c,()=>press(i),grid);b.style.setProperty('--tile-hue',String([12,200,95,275][i]));return b});
    function flash(i){buttons[i].classList.add('flash');ui.later(()=>buttons[i].classList.remove('flash'),320)}
    function next(){
      playing=true;index=0;sequence.push(Math.floor(Math.random()*4));round=sequence.length;ui.score(round,'rodadas');ui.message('Observe a sequência.');
      sequence.forEach((n,k)=>ui.later(()=>flash(n),k*560+250));
      ui.later(()=>{playing=false;ui.message('Repita a sequência.')},sequence.length*560+220);
    }
    function press(i){if(playing||!sequence.length)return;flash(i);if(i!==sequence[index]){playing=true;ui.message('Sequência incorreta. Reiniciando.');ui.later(()=>{sequence=[];next()},1100);return}index++;if(index===sequence.length){playing=true;ui.later(next,650)}}
    ui.tool('Iniciar sequência',()=>{if(!sequence.length&&!playing)next()});ui.message('Inicie e memorize as luzes.');
  },
  reflexo(ui) {
    let state='idle',start=0,best=Infinity,cancel=null;
    const b=ui.tile('Clique para começar',()=>click(),ui.board);b.classList.add('reaction-pad');
    function click(){
      if(state==='idle'){state='wait';b.textContent='Espere o sinal…';b.classList.remove('turned','win');cancel=ui.later(()=>{state='go';start=performance.now();b.textContent='AGORA!';b.classList.add('win')},1500+Math.random()*2500)}
      else if(state==='wait'){cancel();state='idle';b.textContent='Cedo demais. Tente de novo.';ui.message('Espere o sinal verde.')}
      else{const ms=Math.round(performance.now()-start);best=Math.min(best,ms);ui.score(ms,'ms');ui.detail('Melhor: '+best+' ms');state='idle';b.classList.remove('win');b.textContent=ms+' ms · tentar novamente'}
    }
    ui.message('Teste seu tempo de reação.');
  },
  digitacao(ui) {
    const phrases=['O café chega quente à mesa.','Cada projeto começa com uma ideia.','As estrelas iluminam o caminho.','Um código claro facilita a manutenção.','A cidade desperta ao nascer do sol.'];
    let index=0,correct=0,started=0,seconds=30,timer=null,running=false;
    const prompt=document.createElement('p');prompt.className='typing-prompt';ui.board.append(prompt);
    const input=document.createElement('textarea');input.placeholder='Digite a frase aqui';input.setAttribute('aria-label','Digite a frase');input.disabled=true;ui.board.append(input);
    function show(){prompt.textContent=phrases[index%phrases.length];input.value=''}
    ui.tool('Iniciar 30 segundos',()=>{
      if(running)return;running=true;started=performance.now();correct=0;seconds=30;index=0;show();input.disabled=false;input.focus();ui.message('Digite as frases com precisão.');
      timer=ui.every(()=>{seconds=Math.max(0,30-Math.floor((performance.now()-started)/1000));ui.detail(seconds+' s');if(!seconds){running=false;timer();input.disabled=true;ui.message('Tempo encerrado.')}},200);
    });
    ui.listen(input,'input',()=>{if(!running)return;if(input.value.trim()===phrases[index%phrases.length]){correct++;index++;ui.score(correct,'frases');show()}});
    show();ui.message('Inicie o cronômetro para digitar.');
  },
  cobra(ui) {
    const {ctx,w,h,canvas}=ui.canvas(480,480);let snake=[[8,10],[7,10],[6,10]],dir=[1,0],next=[1,0],food=[14,10],points=0,over=false;
    const size=24,N=20;
    function place(){let p;do{p=[Math.floor(Math.random()*N),Math.floor(Math.random()*N)]}while(snake.some(([x,y])=>x===p[0]&&y===p[1]));return p}
    function turn(d){let v=({left:[-1,0],right:[1,0],up:[0,-1],down:[0,1]})[d];if(v[0]!==-dir[0]||v[1]!==-dir[1])next=v}
    function draw(){ui.clear(ctx,w,h);ctx.fillStyle=ui.accent;snake.forEach(([x,y],i)=>{ctx.globalAlpha=1-i/snake.length*.5;ctx.fillRect(x*size+2,y*size+2,size-4,size-4)});ctx.globalAlpha=1;ctx.fillStyle='#ff8866';ctx.beginPath();ctx.arc(food[0]*size+12,food[1]*size+12,8,0,Math.PI*2);ctx.fill()}
    ui.every(()=>{if(over)return;dir=next;let p=[snake[0][0]+dir[0],snake[0][1]+dir[1]],eat=p[0]===food[0]&&p[1]===food[1];let body=eat?snake:snake.slice(0,-1);
      if(p.some(v=>v<0||v>=N)||body.some(([x,y])=>x===p[0]&&y===p[1])){over=true;ui.message('Fim de jogo. Reinicie para jogar novamente.');return}
      snake.unshift(p);if(eat){points++;ui.score(points,'frutas');if(snake.length===N*N){over=true;ui.message('Tabuleiro completo!')}else food=place()}else snake.pop();draw();
    },130);
    ui.keys({ArrowLeft:()=>turn('left'),ArrowRight:()=>turn('right'),ArrowUp:()=>turn('up'),ArrowDown:()=>turn('down')});ui.swipes(turn);ui.directions(turn);draw();ui.message('Use as setas ou os controles para mover a cobra.');
  },
  pong(ui) {
    const {ctx,w,h,canvas}=ui.canvas(640,400);let y=h/2,ai=h/2,ball={x:w/2,y:h/2,vx:-250,vy:120},a=0,b=0,dir=0,over=false;
    function reset(sign){ball={x:w/2,y:h/2,vx:sign*250,vy:(Math.random()-.5)*230}}
    function move(e){let r=canvas.getBoundingClientRect();y=Math.max(42,Math.min(h-42,(e.clientY-r.top)*h/r.height))}
    ui.listen(canvas,'pointermove',move);ui.listen(canvas,'pointerdown',move);
    ui.keys({ArrowUp:()=>{y=Math.max(42,y-28)},ArrowDown:()=>{y=Math.min(h-42,y+28)}});
    ui.loop(dt=>{
      if(!over){ball.x+=ball.vx*dt;ball.y+=ball.vy*dt;if(ball.y<8||ball.y>h-8)ball.vy*=-1;
        ai+=Math.max(-140*dt,Math.min(140*dt,ball.y-ai));ai=Math.max(42,Math.min(h-42,ai));
        if(ball.vx<0&&ball.x<34&&ball.x>16&&Math.abs(ball.y-y)<48){ball.vx=Math.abs(ball.vx)*1.04;ball.vy+=(ball.y-y)*3}
        if(ball.vx>0&&ball.x>w-34&&ball.x<w-16&&Math.abs(ball.y-ai)<48){ball.vx=-Math.abs(ball.vx)*1.04;ball.vy+=(ball.y-ai)*3}
        if(ball.x<0||ball.x>w){if(ball.x<0)b++;else a++;ui.score(a,'pontos');ui.detail('CPU '+b);if(a===5||b===5){over=true;ui.message(a===5?'Você venceu!':'CPU venceu.')}else reset(ball.x<0?-1:1)}
      }
      ui.clear(ctx,w,h);ctx.fillStyle=ui.accent;ctx.fillRect(20,y-40,12,80);ctx.fillRect(w-32,ai-40,12,80);ctx.beginPath();ctx.arc(ball.x,ball.y,8,0,Math.PI*2);ctx.fill();
    });ui.detail('CPU 0');ui.message('Mova a raquete com o ponteiro ou as setas.');
  },
  quebra(ui) {
    const {ctx,w,h,canvas}=ui.canvas(640,420);let paddle=w/2,ball={x:w/2,y:h-44,vx:145,vy:-230},bricks=[],lives=3,points=0,over=false;
    for(let r=0;r<5;r++)for(let c=0;c<9;c++)bricks.push({x:16+c*68,y:22+r*23,alive:true});
    function move(e){const r=canvas.getBoundingClientRect();paddle=Math.max(48,Math.min(w-48,(e.clientX-r.left)*w/r.width))}
    ui.listen(canvas,'pointermove',move);ui.listen(canvas,'pointerdown',move);
    ui.keys({ArrowLeft:()=>paddle=Math.max(48,paddle-35),ArrowRight:()=>paddle=Math.min(w-48,paddle+35)});
    ui.loop(dt=>{
      if(!over){ball.x+=ball.vx*dt;ball.y+=ball.vy*dt;if(ball.x<7||ball.x>w-7)ball.vx*=-1;if(ball.y<7)ball.vy=Math.abs(ball.vy);
        if(ball.vy>0&&ball.y>h-28&&ball.y<h-10&&Math.abs(ball.x-paddle)<54){ball.vy=-Math.abs(ball.vy);ball.vx+=(ball.x-paddle)*3}
        for(const b of bricks)if(b.alive&&ball.x>b.x-7&&ball.x<b.x+62&&ball.y>b.y-7&&ball.y<b.y+25){b.alive=false;ball.vy*=-1;points++;ui.score(points,'blocos');break}
        if(ball.y>h){lives--;ui.detail(lives+' vidas');if(!lives){over=true;ui.message('Fim de jogo.')}else ball={x:paddle,y:h-45,vx:145,vy:-230}}
        if(!bricks.some(b=>b.alive)){over=true;ui.message('Todos os blocos destruídos!')}
      }
      ui.clear(ctx,w,h);ctx.fillStyle=ui.accent;bricks.forEach(b=>{if(b.alive)ctx.fillRect(b.x,b.y,61,17)});ctx.fillRect(paddle-48,h-22,96,12);ctx.beginPath();ctx.arc(ball.x,ball.y,7,0,Math.PI*2);ctx.fill();
    });ui.detail('3 vidas');ui.message('Quebre todos os blocos com a bola.');
  },
  deslizante(ui) {
    let a=[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,0],moves=0;
    const neighbors=i=>[i>=4?i-4:-1,i<12?i+4:-1,i%4?i-1:-1,i%4<3?i+1:-1].filter(n=>n>=0);
    for(let i=0;i<160;i++){let z=a.indexOf(0),n=neighbors(z),j=n[Math.floor(Math.random()*n.length)];[a[z],a[j]]=[a[j],a[z]]}
    const grid=ui.grid(4);
    const buttons=a.map((_,i)=>ui.tile('',()=>move(i),grid));
    function render(){buttons.forEach((b,i)=>{b.textContent=a[i]||'';b.classList.toggle('turned',!!a[i]);b.disabled=!a[i]});ui.score(moves,'movimentos')}
    function move(i){let z=a.indexOf(0);if(!neighbors(z).includes(i))return;[a[z],a[i]]=[a[i],a[z]];moves++;render();if(a.every((v,k)=>v===(k+1)%16))ui.message('Quebra-cabeça resolvido!')}
    render();ui.message('Deslize os números até ordenar de 1 a 15.');
  }
};
module.exports=games;
