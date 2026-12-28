/* Aplica o tema escolhido antes de exibir o formulário. */
(function(){
  'use strict';
  const themes=window.NolvyaThemes;
  if(!themes)return;
  const requested=new URLSearchParams(location.search).get('theme');
  const id=themes.has(requested)?requested:themes.read();
  if(themes.has(requested))themes.save(id);
  const theme=themes.get(id);
  const root=document.documentElement;
  root.dataset.authTheme=id;
  Object.entries(theme.variables).forEach(([key,value])=>root.style.setProperty(key,value));
  document.addEventListener('DOMContentLoaded',()=>{
    const mark=document.querySelector('.auth-mark');
    if(mark&&theme.icon)mark.innerHTML=theme.icon;
    const color=document.querySelector('meta[name="theme-color"]');
    if(color)color.content=theme.variables['--bg'];
  });
})();
