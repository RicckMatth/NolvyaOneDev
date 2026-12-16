export const BLOCK_MIME='application/x-nolvya-element';

function formatBlock(html){
 const template=document.createElement('template');template.innerHTML=html.trim();
 const root=template.content.firstElementChild;if(!root)return html;
 function format(el,depth){
  const children=[...el.childNodes],elements=children.filter(n=>n.nodeType===1);
  const mixed=children.some(n=>n.nodeType!==1&&(n.nodeType!==3||n.textContent.trim()));
  if(!elements.length||mixed)return el.outerHTML;
  const shallow=el.cloneNode(false).outerHTML,close='</'+el.localName+'>';
  if(!shallow.endsWith(close))return el.outerHTML;
  const open=shallow.slice(0,-close.length),pad='  '.repeat(depth);
  return open+'\n'+elements.map(n=>pad+'  '+format(n,depth+1)).join('\n')+'\n'+pad+close;
 }
 return format(root,0);
}

export function createCodeBlocks(root,api){
 const button=root.querySelector('#proBlocksOpen'),box=root.querySelector('#proBlocksMenu');
 const search=box.querySelector('input'),list=box.querySelector('#proBlocksList');
 const catalog=()=>window.NolvyaElements||[];
 const abort=new AbortController(),options={signal:abort.signal};
 function close(restore=false){box.hidden=true;button.setAttribute('aria-expanded','false');if(restore)button.focus()}
 function render(){
  const query=search.value.trim().toLocaleLowerCase('pt-BR');
  const items=catalog().filter(x=>(x.label+' '+x.id+' '+x.group).toLocaleLowerCase('pt-BR').includes(query));
  list.replaceChildren();
  for(const group of new Set(items.map(x=>x.group))){
   const section=document.createElement('details');section.className='pro-block-group';section.open=!!query||!list.children.length;
   const title=document.createElement('summary');title.textContent=group;section.append(title);list.append(section);
   const grid=document.createElement('div');grid.className='pro-block-grid';section.append(grid);
   items.filter(x=>x.group===group).forEach(item=>{
    const el=document.createElement('button');el.type='button';el.textContent=item.label;el.draggable=true;
    el.title='Inserir '+item.label+' no cursor ou arrastar para o HTML';
    el.addEventListener('click',()=>api.insert(item.id));
    el.addEventListener('dragstart',e=>{
     e.dataTransfer.setData(BLOCK_MIME,item.id);e.dataTransfer.setData('text/plain',formatBlock(item.html));
     e.dataTransfer.effectAllowed='copy';el.classList.add('dragging');root.classList.add('pro-block-dragging')
    });
    el.addEventListener('dragend',()=>{el.classList.remove('dragging');root.classList.remove('pro-block-dragging')});
    grid.append(el)
   })
  }
  if(!items.length){const empty=document.createElement('p');empty.textContent='Nenhum elemento encontrado.';list.append(empty)}
 }
 button.addEventListener('click',()=>{
  if(!box.hidden){close();return}
  box.hidden=false;button.setAttribute('aria-expanded','true');render();search.focus()
 },options);
 search.addEventListener('input',render,options);
 root.addEventListener('keydown',e=>{if(e.key==='Escape'&&!box.hidden&&box.contains(e.target)){e.preventDefault();close(true)}},options);
 render();
 return {
  close,
  snippet(id){const item=catalog().find(x=>x.id===id);return item?formatBlock(item.html):null},
  destroy(){abort.abort()}
 };
}

export function blockDropHandlers(api){
 return {
  dragover(event){
   if(![...event.dataTransfer.types].includes(BLOCK_MIME))return false;
   event.preventDefault();event.dataTransfer.dropEffect='copy';return true
  },
  drop(event,view){
   const id=event.dataTransfer.getData(BLOCK_MIME);if(!id)return false;
   event.preventDefault();event.stopPropagation();
   const pos=view.posAtCoords({x:event.clientX,y:event.clientY},false);
   api.insert(id,typeof pos==='number'?pos:null);return true
  }
 }
}

export function insertCode(view,snippet,at=null){
 const selection=view.state.selection.main;
 const from=at??selection.from,to=at===null?selection.to:at;
 const line=view.state.doc.lineAt(from),indent=(line.text.match(/^\s*/)||[''])[0];
 const text=snippet.replace(/\n/g,'\n'+indent);
 view.dispatch({changes:{from,to,insert:text},selection:{anchor:from+text.length},scrollIntoView:true,userEvent:'input'});
 view.focus()
}
