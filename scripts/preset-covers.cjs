const {esc,coffeeArt}=require('./preset-kit.cjs');
const rect=(x,y,w,h,r,fill,extra='')=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+fill+'" '+extra+'/>';
const label=(x,y,s,size,color='#eaf0ff',weight=600)=>'<text x="'+x+'" y="'+y+'" fill="'+color+'" font-family="system-ui,sans-serif" font-size="'+size+'" font-weight="'+weight+'">'+esc(s)+'</text>';
function cover(c,category){
  const a=c.accent,b=c.second;
  let scene='';
  if(category==='saas'){
    scene=rect(22,22,276,157,12,'#141d32','stroke="#ffffff" stroke-opacity=".2"')+rect(22,22,62,157,12,'#202b43')+
      rect(31,34,14,14,4,a)+rect(49,38,25,5,2,'#9eacc8')+
      [62,75,88,101].map((y,i)=>rect(31,y,5,5,2,i?a:b)+rect(40,y,28-i*3,4,2,'#64738f')).join('')+
      label(96,43,c.title.length>22?c.title.slice(0,21)+'…':c.title,11)+
      [96,158,220].map((x,i)=>rect(x,52,54,32,6,'#27334d')+rect(x+6,59,19,3,2,'#98a7c2')+rect(x+6,68,30-i*4,7,2,i?b:a)).join('');
    if(c.layout==='board')scene+=[96,158,220].map((x,i)=>rect(x,92,54,74,6,'#202b43')+[0,1].map(j=>rect(x+4,101+j*26,46,21,4,'#35415a')+rect(x+8,106+j*26,23,3,2,'#b8c4db')+rect(x+8,112+j*26,13,4,2,i?b:a)).join('')).join('');
    else if(c.layout==='monitor'||c.layout==='flow')scene+=[0,1,2].map(i=>rect(96,92+i*24,178,19,5,'#27334d')+rect(102,97+i*24,8,8,4,i===1?b:a)+rect(116,99+i*24,52,4,2,'#9eacc8')+rect(227,98+i*24,36,5,2,b)).join('');
    else scene+=rect(96,92,178,73,6,'#202b43')+[14,23,16,34,26,39,32,49,40,55].map((h,i)=>rect(104+i*16,159-h,10,h,3,i%3?a:b)).join('');
  }else if(category==='cafe'){
    scene=rect(18,22,284,158,16,'#f3dfbd')+
      '<ellipse cx="223" cy="98" rx="72" ry="62" fill="'+a+'" opacity=".25"/>'+
      label(32,43,'●  '+c.name,11,'#513323',750)+
      label(32,75,'Café de',19,'#513323',750)+label(32,96,'origem.',19,'#513323',750)+
      rect(32,111,67,17,8,a)+rect(32,142,70,4,2,'#a57d5e')+rect(32,150,53,4,2,'#a57d5e')+
      '<g transform="translate(115 36) scale(.57)">'+coffeeArt(0,'cover')+'</g>';
  }else{
    scene=rect(20,20,280,160,13,'#141d32','stroke="#ffffff" stroke-opacity=".2"')+
      label(33,40,'✦  '+c.name,11)+rect(247,30,40,11,5,a);
    if(['cards','cross','mines','numbers','lights','slider'].includes(c.art)){
      const n=c.art==='cross'?3:c.art==='mines'?7:c.art==='lights'?2:4,sz=Math.min(27,112/n),start=160-(n*sz+(n-1)*3)/2;
      for(let y=0;y<n;y++)for(let x=0;x<n;x++){
        let on=(x+y*3)%5===0,txt=c.art==='cards'?(on?'✦':'?'):c.art==='cross'?(x===y?'×':x===2-y?'○':''):c.art==='mines'?(on?'✹':''):c.art==='numbers'?([2,4,8,16][(x+y)%4]):c.art==='lights'?'●':y*n+x+1;
        scene+=rect(start+x*(sz+3),48+y*(sz+3),sz,sz,4,on?a:'#303c5a');
        if(sz>13)scene+=label(start+x*(sz+3)+sz*.24,48+y*(sz+3)+sz*.68,txt,sz*.46,'#fff',750);
      }
    }else if(c.art==='snake'){
      scene+=Array.from({length:12},(_,i)=>rect(69+i*13,80+(i>7?13:0),11,11,3,i<5?b:a)).join('')+'<circle cx="253" cy="113" r="6" fill="'+b+'"/>';
    }else if(c.art==='pong'){
      scene+=rect(44,66,8,63,4,a)+rect(266,87,8,63,4,b)+'<circle cx="166" cy="96" r="7" fill="#fff"/>'+rect(158,50,2,111,1,'#53627f');
    }else if(c.art==='bricks'){
      for(let y=0;y<3;y++)for(let x=0;x<8;x++)scene+=rect(46+x*29,53+y*13,25,9,3,y===1?b:a);
      scene+=rect(112,153,91,7,4,a)+'<circle cx="175" cy="121" r="5" fill="#fff"/>';
    }else{
      scene+=rect(54,62,212,73,13,'#293752')+label(80,105,c.art==='type'?'A  B  C  ›':'✦  GO!',22,a,800)+rect(70,145,180,6,3,'#34415d')+rect(70,145,113,6,3,b);
    }
  }
  const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200"><defs><linearGradient id="bg" x2="1" y2="1"><stop stop-color="'+a+'"/><stop offset="1" stop-color="#18213a"/></linearGradient><pattern id="dots" width="10" height="10" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".7" fill="#fff" opacity=".23"/></pattern></defs>'+rect(0,0,320,200,0,'url(#bg)')+rect(0,0,320,200,0,'url(#dots)')+scene+'</svg>';
  return 'data:image/svg+xml;base64,'+Buffer.from(svg).toString('base64');
}
module.exports=cover;
