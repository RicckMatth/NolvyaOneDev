(()=>{
'use strict';
const F=window.NolvyaFiles,$=s=>document.querySelector(s),bridge=()=>window.NolvyaBridge;
const dlg=$('#fsDialog'),body=$('#fsDialogBody'),tree=$('#fsTree'),error=$('#fsDialogError');let chosen='',owner='',treeSig='',inputOwner=null;
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const button=(label,fn)=>{const b=el('button',label);b.type='button';b.onclick=fn;return b};
function inform(e){error.textContent=e?.message||String(e);bridge().toast(error.textContent)}
function open(title){const menu=$('.desk-more');if(menu)menu.open=false;$('#fsDialogTitle').textContent=title;body.replaceChildren();error.textContent='';if(!dlg.open)dlg.showModal();$('#fsDialogTitle').focus()}
function close(){dlg.close()}
$('#fsClose').onclick=close;
function get(){return bridge().get()}
function showFile(path){bridge().selectFile(path);if(matchMedia('(max-width:900px)').matches)document.querySelector('.editor-tab[data-editor-tab=code]').click()}
function selected(p,path){return F.find(p,path)||F.folders(p).includes(path)}
function render(p,current){
 if(!p||p.repoWorkspace)return;
 if(owner!==p.id){owner=p.id;chosen=current;treeSig=''}
 if(!selected(p,chosen))chosen=current;
 const fs=F.entries(p),dirs=F.folders(p),sig=JSON.stringify([fs.map(f=>[f.path,f.kind]),dirs,current,chosen]);
 if(sig===treeSig)return;treeSig=sig;
 const picker=$('#files');picker.replaceChildren(...fs.map(f=>{const o=el('option',f.path);o.value=f.path;return o}));picker.value=current;
 tree.replaceChildren();
 const items=[...dirs.map(path=>({path,folder:true})),...fs].sort((a,b)=>a.path.localeCompare(b.path));
 const groups=new Map();items.forEach(f=>{const parent=f.path.includes('/')?f.path.slice(0,f.path.lastIndexOf('/')):'';if(!groups.has(parent))groups.set(parent,[]);groups.get(parent).push(f)});
 function group(parent,host){for(const f of (groups.get(parent)||[]).sort((a,b)=>Number(!!b.folder)-Number(!!a.folder)||a.path.localeCompare(b.path))){
  const n=button(f.path.split('/').at(-1),()=>{chosen=f.path;treeSig='';if(!f.folder){bridge().selectFile(f.path);return}render(p,bridge().currentFile());tree.querySelectorAll('button').forEach(x=>{if(x.dataset.path===chosen)x.focus()})});
  const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');const line=document.createElementNS('http://www.w3.org/2000/svg','path');line.setAttribute('d',f.folder?'M3 6h7l2 3h9v11H3z':f.kind==='binary'?'M4 4h16v16H4zM5 16l5-5 4 4 5-5':/\.html?$/i.test(f.path)?'m9 6-6 6 6 6m6-12 6 6-6 6':'M5 3h10l4 4v14H5zM15 3v5h4');icon.append(line);n.prepend(icon);
  n.className='file-item '+(chosen===f.path?'active':'');n.title=f.path;n.dataset.path=f.path;n.setAttribute('aria-label',(f.folder?'Pasta ':'Arquivo ')+f.path);n.setAttribute('aria-current',String(chosen===f.path));if(!f.folder)n.dataset.file=f.path;
  host.append(n);if(f.folder){const branch=el('div',undefined,'fs-branch');host.append(branch);group(f.path,branch)}
 }}
 group('',tree);if(!items.length)tree.append(el('p','Nenhum arquivo. Crie um para começar.'));
 $('#fsMove').disabled=$('#fsDelete').disabled=!selected(p,chosen);
}
function promptForm(title,label,value,submitText,fn){
 open(title);const form=el('form'),id='fsValue',lab=el('label',label),input=el('input');input.id=id;lab.htmlFor=id;input.value=value||'';input.required=true;input.maxLength=480;const b=el('button',submitText,'btn btn-primary');b.type='submit';form.append(lab,input,b);body.append(form);
 form.onsubmit=async e=>{e.preventDefault();b.disabled=true;try{await fn(input.value);close()}catch(err){inform(err)}finally{b.disabled=false}};input.focus();input.select()
}
async function transaction(label,op){const p=get();bridge().flush();F.recordOperation(p,op,label);treeSig='';bridge().refreshFiles();const ok=await bridge().saveFiles();if(!ok)throw Error('A operação e seu desfazer estão na memória, mas a gravação falhou. Baixe uma cópia antes de fechar.');return ok}
function pathPrefix(){const p=get();if(F.folders(p).includes(chosen))return chosen+'/';return chosen.includes('/')?chosen.slice(0,chosen.lastIndexOf('/')+1):''}
$('#fsNewFile').onclick=()=>promptForm('Criar arquivo','Caminho relativo (ex.: src/script.js)',pathPrefix(),'Criar',async path=>{await transaction('Arquivo criado',{type:'create',path});showFile(path)});
$('#fsNewFolder').onclick=()=>promptForm('Criar pasta','Caminho relativo',pathPrefix(),'Criar',path=>transaction('Pasta criada',{type:'create',path,folder:true}));
$('#fsMove').onclick=()=>{if(!selected(get(),chosen))return;const from=chosen;promptForm('Mover ou renomear','Novo caminho relativo. Referências a arquivos no código precisam ser revisadas.',from,'Mover',async to=>{await transaction('Caminho alterado',{type:'move',from,to});chosen=to;if(F.find(get(),to))showFile(to);else render(get(),bridge().currentFile())})};
$('#fsDelete').onclick=()=>{if(!selected(get(),chosen))return;const path=chosen;open('Confirmar exclusão');body.append(el('p','Excluir '+path+' e seu conteúdo? A operação poderá ser desfeita no histórico.'));const actions=el('div',undefined,'fs-row');actions.append(button('Cancelar',close),button('Excluir',async()=>{try{await transaction('Exclusão de '+path,{type:'remove',path});chosen='';render(get(),bridge().currentFile());close()}catch(e){inform(e)}}));body.append(actions)};
$('#fsRenameProject').onclick=()=>promptForm('Renomear projeto','Novo nome',get().name,'Salvar',name=>transaction('Projeto renomeado',{type:'renameProject',name}));
$('#fsSearch').onclick=()=>{open('Buscar em todos os arquivos');const input=el('input');input.type='search';input.placeholder='Nome de arquivo ou conteúdo';input.setAttribute('aria-label','Buscar em todos os arquivos');const results=el('div',undefined,'fs-results');body.append(input,results);input.oninput=()=>{results.replaceChildren();const matches=F.search(get(),input.value);results.append(el('p',matches.length+' resultados (até 400)'));for(const hit of matches){const n=button(hit.path+(hit.line?':'+hit.line:'')+' · '+hit.text,()=>{close();showFile(hit.path);const field=$('#codeEditor');if(hit.line&&field.offsetWidth){const pos=field.value.split('\n').slice(0,hit.line-1).reduce((n,l)=>n+l.length+1,0);field.focus();field.setSelectionRange(pos,pos)}});results.append(n)}};input.focus()};
function history(){
 open('Histórico de versões');const p=get(),rows=el('div',undefined,'fs-results');
 body.append(el('p','Desfazer e refazer armazenam apenas o conteúdo afetado e os caminhos. Até 12 operações por pilha; o limite total é 3 MiB, preservando a operação mais recente. Funciona sem exigir uma cópia completa do projeto. As operações mais antigas podem ser removidas ao atingir o limite.'));
 const ops=el('div',undefined,'fs-row');
 for(const [redo,label] of [[false,'Desfazer última operação'],[true,'Refazer última operação']]){
  const entry=p[redo?'fileRedo':'fileUndo']?.[0],b=button(label,()=>confirmOperation(redo,entry));b.disabled=!entry;ops.append(b)
 }
 body.append(ops);
 if(p.fileUndo?.length)body.append(el('p','Última operação: '+p.fileUndo[0].label+' · '+p.fileUndo.length+' disponível(is)'));
 body.append(el('p','Versões completas: até 12, com 1 MiB total. Em projetos maiores, use o histórico de operações acima e exporte o ZIP para backups integrais.'));
 const checkpoint=button('Criar versão agora',async()=>{try{bridge().flush();F.remember(p,'Versão manual');await bridge().saveFiles();history()}catch(e){inform(e)}});checkpoint.disabled=!F.snapshotFits(p);body.append(checkpoint);if(checkpoint.disabled)body.append(el('p','Snapshot integral indisponível neste tamanho. As operações continuam reversíveis pelo diário acima; exporte ZIP para um backup integral.'));body.append(rows);
 for(const v of p.fileHistory||[]){rows.append(button(new Date(v.when).toLocaleString('pt-BR')+' · '+v.label,()=>compare(v)))}
 if(!p.fileHistory?.length)rows.append(el('p','Nenhuma versão salva.'))
}
function confirmOperation(redo,entry){
 if(!entry)return;open(redo?'Refazer operação':'Desfazer operação');
 body.append(el('p',(redo?'Refazer: ':'Desfazer: ')+entry.label+'. O conteúdo afetado será preservado na operação inversa. Se houver conflito no caminho, nada será alterado.'));
 body.append(button('Cancelar',history),button('Confirmar',async()=>{try{const p=get();bridge().flush();F.undoOperation(p,redo);treeSig='';bridge().refreshFiles();const ok=await bridge().saveFiles();if(!ok)throw Error('Não foi possível gravar a alteração; baixe uma cópia antes de fechar.');history()}catch(e){inform(e)}}))
}
function compare(v){
 open('Comparar versão');const p=get(),changes=F.compare(p,v);body.append(el('p','Nome anterior: '+v.data.name+' · Atual: '+p.name),el('p',changes.length+' arquivo(s) diferente(s).'));
 for(const c of changes){const details=el('details'),summary=el('summary',c.path+' — '+(!c.before?'criado':!c.after?'excluído':'alterado'));details.append(summary);const columns=el('div',undefined,'fs-compare');
  for(const [label,f] of [['Versão',c.before],['Atual',c.after]]){const col=el('div');col.append(el('b',label),el('pre',f?.kind==='binary'?'Arquivo binário ('+f.content.length+' caracteres base64)':f?.content??'Ausente'));columns.append(col)}
  details.append(columns);body.append(details)}
 body.append(button('Voltar ao histórico',history),button('Restaurar versão',()=>{open('Confirmar restauração');body.append(el('p','A versão atual será preservada antes de restaurar.'));body.append(button('Cancelar',()=>compare(v)),button('Confirmar restauração',async()=>{try{bridge().flush();F.restore(p,v.id);treeSig='';bridge().refreshFiles();await bridge().saveFiles();history()}catch(e){inform(e)}}))}))
}
$('#fsHistory').onclick=history;
const zipInput=$('#fsZipInput');function pick(){const menu=$('.desk-more');if(menu)menu.open=false;zipInput.value='';zipInput.click()}
$('#fsImportHome').onclick=pick;$('#fsImport').onclick=pick;
zipInput.onchange=async()=>{const file=zipInput.files[0];if(!file)return;open('Importar ZIP');body.append(el('p','Validando '+file.name+'…'));try{if(file.size>F.maxBytes+65536)throw Error('ZIP maior que 2 MiB.');const parsed=await window.NolvyaZipImport.read(await file.arrayBuffer());promptForm('Importar como novo projeto',parsed.files.length+' arquivos e '+parsed.dirs.length+' pastas. Os demais projetos não serão alterados.',file.name.replace(/\.zip$/i,''),'Importar',async name=>{if(!name.trim()||name.length>80)throw Error('Informe um nome de até 80 caracteres.');await bridge().importFiles(name.trim(),parsed)})}catch(e){inform(e)}};
$('#fsExportZip').onclick=()=>{try{bridge().flush();const p=get(),files=Object.create(null);for(const f of F.entries(p)){files[f.path]=f.kind==='binary'?Uint8Array.from(atob(f.content),c=>c.charCodeAt(0)):f.content}for(const dir of F.folders(p))if(!Object.keys(files).some(x=>x.startsWith(dir+'/')))files[dir+'/']='';const a=el('a');a.href=URL.createObjectURL(window.NolvyaZip.pack(files));a.download=p.name.replace(/[\\/:*?"<>|]/g,'_')+'.zip';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}catch(e){bridge().toast(e.message)}};
window.NolvyaStudioFiles={render,refreshTree:render};
})();

