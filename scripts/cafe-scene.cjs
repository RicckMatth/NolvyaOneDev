const coffeeArt=require('./coffee-art.cjs');
function cafeScene(layout){
  if(layout==='menu')return coffeeArt(0,'hero');
  const defs='<defs><linearGradient id="sceneMetal" x1="0" x2=".9" y2="1"><stop stop-color="#f3e3c3"/><stop offset=".45" stop-color="#bd9164"/><stop offset="1" stop-color="#6d4933"/></linearGradient><linearGradient id="sceneAccent" x2="1" y2="1"><stop stop-color="var(--second)"/><stop offset="1" stop-color="var(--accent)"/></linearGradient><radialGradient id="sceneShade"><stop stop-color="#4b2718" stop-opacity=".32"/><stop offset="1" stop-color="#4b2718" stop-opacity="0"/></radialGradient></defs>';
  let art='<ellipse cx="190" cy="239" rx="155" ry="28" fill="url(#sceneShade)"/>';
  if(layout==='club'){
    art+='<g transform="rotate(-9 113 143)"><path d="M63 59L151 59 163 220Q120 237 54 219Z" fill="url(#sceneMetal)" stroke="#805a3e" stroke-width="2"/><path d="M63 59L151 59 155 75 60 75Z" fill="#825936"/><path d="M72 84L148 84 155 207Q113 219 64 207Z" fill="url(#sceneAccent)"/><rect x="78" y="110" width="62" height="65" rx="4" fill="#f4e4c5"/><circle cx="109" cy="134" r="12" fill="#72472e"/><path d="M103 141Q115 130 115 126" fill="none" stroke="#ecd2a7" stroke-width="2"/><path d="M88 155H130M94 163H124" stroke="#8a6546" stroke-width="3"/></g>'+
      '<g transform="rotate(9 242 150)"><path d="M192 74L279 74 295 230Q243 242 183 227Z" fill="url(#sceneMetal)" stroke="#805a3e" stroke-width="2"/><path d="M192 74H279L283 90H189Z" fill="#745035"/><path d="M198 97H275L286 218Q236 229 191 217Z" fill="url(#sceneAccent)"/><rect x="205" y="122" width="64" height="65" rx="4" fill="#f4e4c5"/><circle cx="237" cy="145" r="12" fill="#72472e"/><path d="M231 152Q243 140 243 137" fill="none" stroke="#ecd2a7" stroke-width="2"/><path d="M216 166H258M222 174H252" stroke="#8a6546" stroke-width="3"/></g>';
  }else if(layout==='reserve'){
    art+='<g fill="none" stroke="#73503a" stroke-width="8" stroke-linecap="round"><path d="M96 174L82 230M274 174L288 230M190 192V242"/><path d="M62 115L71 177M72 167L111 178M316 115L307 177M306 167L268 178"/></g>'+
      '<g fill="url(#sceneMetal)" stroke="#78563d" stroke-width="2"><path d="M56 110Q77 103 97 114L103 144 64 143Z"/><path d="M324 110Q303 103 283 114L277 144 316 143Z"/><ellipse cx="190" cy="177" rx="108" ry="36"/><ellipse cx="190" cy="169" rx="108" ry="36" fill="url(#sceneAccent)"/></g>'+
      '<g transform="translate(113 114) scale(.32)">'+coffeeArt(0,'table1')+'</g><g transform="translate(183 121) scale(.32)">'+coffeeArt(1,'table2')+'</g>';
  }else if(layout==='events'){
    art+='<ellipse cx="190" cy="202" rx="154" ry="40" fill="url(#sceneAccent)" opacity=".55"/><g transform="translate(13 30) scale(.75)">'+coffeeArt(0,'event1')+'</g><g transform="translate(157 82) scale(.65)">'+coffeeArt(2,'event2')+'</g>';
  }else{
    art+='<g stroke="#684634" stroke-width="2"><rect x="70" y="41" width="234" height="133" rx="18" fill="url(#sceneMetal)"/><rect x="78" y="49" width="218" height="43" rx="10" fill="url(#sceneAccent)"/><rect x="82" y="104" width="208" height="62" rx="8" fill="#49382f"/><rect x="68" y="167" width="239" height="18" rx="7" fill="url(#sceneMetal)"/><circle cx="260" cy="70" r="9" fill="#f2d7a3"/><circle cx="232" cy="70" r="6" fill="#83dfc2"/><path d="M157 98H204V112H157Z" fill="#ad865c"/><path d="M203 104L244 113" stroke="#6f4c32" stroke-width="9" stroke-linecap="round"/></g>'+
      '<g transform="translate(111 111) scale(.48)">'+coffeeArt(0,'pickup')+'</g>';
  }
  return '<svg viewBox="0 0 380 280" role="img" aria-label="Ilustração da experiência de café">'+defs+art+'</svg>';
}
module.exports=cafeScene;
