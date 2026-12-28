function businessArt(layout){
  const base='<defs><linearGradient id="artGlow" x2="1" y2="1"><stop stop-color="var(--accent)"/><stop offset="1" stop-color="var(--second)"/></linearGradient><pattern id="artGrid" width="18" height="18" patternUnits="userSpaceOnUse"><path d="M18 0H0V18" fill="none" stroke="var(--accent)" stroke-opacity=".18"/></pattern></defs><rect width="280" height="126" rx="18" fill="url(#artGrid)"/>';
  let shape='';
  if(layout==='board'){
    shape=[0,1,2].map((n)=>'<g transform="translate('+(28+n*76)+' '+(15+n*6)+')"><rect width="64" height="90" rx="10" fill="var(--panel)" stroke="var(--accent)" stroke-opacity=".55"/><rect x="9" y="10" width="30" height="4" rx="2" fill="url(#artGlow)"/><rect x="8" y="24" width="48" height="23" rx="5" fill="var(--accent)" opacity=".22"/><rect x="8" y="54" width="48" height="25" rx="5" fill="var(--second)" opacity=".22"/></g>').join('');
  }else if(layout==='flow'){
    shape='<path class="art-line" d="M38 65H105Q123 65 137 37H171Q193 37 193 65H242" fill="none" stroke="url(#artGlow)" stroke-width="3"/>'+
      [[38,65],[137,37],[193,65],[242,65]].map(([x,y],i)=>'<g><circle cx="'+x+'" cy="'+y+'" r="15" fill="var(--panel)" stroke="url(#artGlow)" stroke-width="2"/><circle cx="'+x+'" cy="'+y+'" r="5" fill="'+(i%2?'var(--second)':'var(--accent)')+'"/></g>').join('');
  }else if(layout==='monitor'){
    shape='<circle cx="140" cy="63" r="49" fill="none" stroke="var(--accent)" stroke-opacity=".18" stroke-width="14"/><circle cx="140" cy="63" r="49" fill="none" stroke="url(#artGlow)" stroke-width="8" stroke-dasharray="235 73" transform="rotate(-90 140 63)"/><path class="art-line" d="M22 72H78L88 55 99 84 112 65H151L161 48 172 78 184 61H258" fill="none" stroke="url(#artGlow)" stroke-width="3" stroke-linejoin="round"/>';
  }else{
    shape='<path d="M20 103L45 85 69 92 93 62 117 72 143 44 165 56 188 31 210 41 254 17V110H20Z" fill="url(#artGlow)" opacity=".17"/><path class="art-line" d="M20 103L45 85 69 92 93 62 117 72 143 44 165 56 188 31 210 41 254 17" fill="none" stroke="url(#artGlow)" stroke-width="3" stroke-linejoin="round"/><circle cx="254" cy="17" r="5" fill="var(--second)"/>';
  }
  return '<svg class="hero-art" viewBox="0 0 280 126" aria-hidden="true">'+base+shape+'</svg>';
}
module.exports=businessArt;
