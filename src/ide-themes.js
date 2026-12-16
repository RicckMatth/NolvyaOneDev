export const themes=[
 {id:'dark-modern',name:'Dark Modern',light:false},
 {id:'one-dark',name:'One Dark',light:false},
 {id:'dracula',name:'Dracula',light:false},
 {id:'monokai',name:'Monokai',light:false},
 {id:'tokyo-night',name:'Tokyo Night',light:false},
 {id:'github-light',name:'GitHub Light',light:true},
 {id:'solarized-light',name:'Solarized Light',light:true}
];
const key='nolvya.ide.theme';
export function readTheme(){
 try{const id=localStorage.getItem(key);return themes.find(t=>t.id===id)||themes[0]}catch{return themes[0]}
}
export function applyTheme(root,id){
 const theme=themes.find(t=>t.id===id)||themes[0];
 root.dataset.theme=theme.id;root.dataset.light=String(theme.light);
 try{localStorage.setItem(key,theme.id)}catch{}
 return theme
}
export function setupThemes(root,onChange){
 const select=root.querySelector('#proTheme');
 for(const t of themes){const o=document.createElement('option');o.value=t.id;o.textContent=t.name;select.append(o)}
 const initial=readTheme();root.dataset.theme=initial.id;root.dataset.light=String(initial.light);select.value=initial.id;
 select.onchange=()=>onChange(applyTheme(root,select.value));
 return initial
}
