(()=>{
 'use strict';
 const types={string:'TEXT',number:'REAL',boolean:'INTEGER'};
 const identifier=s=>typeof s==='string'&&/^[a-z][a-z0-9_]{0,39}$/.test(s);
 function config(resource,fields){
  if(!identifier(resource)||resource==='sqlite'||resource.startsWith('sqlite_')||!Array.isArray(fields)||!fields.length||fields.length>20)throw Error('Informe uma tabela válida e de 1 a 20 campos.');
  const names=new Set(['id']);
  for(const f of fields){if(!identifier(f.name)||names.has(f.name)||!Object.hasOwn(types,f.type))throw Error('Use nomes únicos em minúsculas, sem espaços. O nome id é reservado.');names.add(f.name)}
  const q=s=>'"'+s+'"',table=q(resource),cols=fields.map(f=>q(f.name)),definitions=fields.map(f=>q(f.name)+' '+types[f.type]+' NOT NULL');
  const create='CREATE TABLE IF NOT EXISTS '+table+' ("id" INTEGER PRIMARY KEY AUTOINCREMENT, '+definitions.join(', ')+')';
  return {resource,fields:fields.map(f=>({name:f.name,type:f.type})),queries:{
   create,list:'SELECT * FROM '+table+' ORDER BY "id" DESC LIMIT 100',
   get:'SELECT * FROM '+table+' WHERE "id" = ?',
   insert:'INSERT INTO '+table+' ('+cols.join(', ')+') VALUES ('+cols.map(()=>'?').join(', ')+')',
   update:'UPDATE '+table+' SET '+cols.map(c=>c+' = ?').join(', ')+' WHERE "id" = ?',
   delete:'DELETE FROM '+table+' WHERE "id" = ?'
  }}
 }
 function files(resource,fields,language,template,smoke){
  const c=config(resource,fields);
  const name={node:'server.cjs',python:'server.py',php:'router.php'}[language];
  if(!name||typeof template!=='string'||!template.trim())throw Error('Modelo de servidor indisponível.');
  const command={node:'node server.cjs',python:'python3 server.py',php:'php -S 127.0.0.1:3000 router.php'}[language];
  const out={'config.json':JSON.stringify(c,null,2)+'\n',[name]:template,'schema.sql':c.queries.create+';\n','.gitignore':'var/\n.env\n.env.*\n',
   'README.md':'# API local Nolvya\n\nRequisitos: '+{node:'Node.js 22.13 ou superior com node:sqlite',python:'Python 3 com sqlite3',php:'PHP 8.1+ com PDO SQLite'}[language]+'.\n\nConfigure NOLVYA_API_TOKEN no ambiente com um valor aleatório de pelo menos 32 bytes. Não inclua a chave no Git.\n\nExecute na pasta deste arquivo com `'+command+'`. O servidor local usa a porta 3000.\n\nGET /health não exige token. As rotas /api/'+resource+' e /api/'+resource+'/ID exigem Authorization: Bearer TOKEN. POST e PUT recebem JSON com todos os campos definidos em config.json. GET lista até 100 registros. DELETE remove pelo ID.\n\nO banco é criado em var/data.sqlite. Faça backup antes de mudar o esquema. Alterações no config.json não migram tabelas existentes.\n\nEste modelo é para desenvolvimento local. Antes de publicar, implemente autenticação por usuário e autorização, HTTPS, limites de requisição, migrações, backups e testes de segurança. O token compartilhado não oferece isolamento entre usuários.\n'};
  if(typeof smoke==='string'&&smoke.trim()){out['smoke_test.py']=smoke;out['README.md']+='\nCom o servidor ativo, execute `python3 smoke_test.py` no mesmo ambiente para testar a API local. O teste cria e remove um registro.\n'}
  if(language==='node')out['package.json']=JSON.stringify({name:'nolvya-api',private:true,version:'1.0.0',engines:{node:'>=22.13.0'},scripts:{start:'node server.cjs'}},null,2)+'\n';
  return out
 }
 const el=(tag,t)=>{const n=document.createElement(tag);if(t!==undefined)n.textContent=t;return n};
 function open({stage,existing}={}){
  const d=el('dialog');d.className='nv-repo-dialog nv-tools-dialog';d.setAttribute('aria-label','Criar back-end');document.body.append(d);
  const box=el('div');box.className='stack';d.append(box);
  const head=el('div');head.className='head';const close=el('button','Fechar');close.onclick=()=>d.close();head.append(el('h2','Criar API e tabela'),close);box.append(head);
  box.append(el('p','Defina os campos e escolha a linguagem. O gerador cria uma API local com SQLite e acesso por token.'));
  function input(label,value){const l=el('label',label),i=el('input');i.value=value;l.append(i);box.append(l);return i}
  const resource=input('Nome da tabela e da rota','produtos');
  const language=el('select');for(const [v,t] of [['node','Node.js'],['python','Python'],['php','PHP']]){const o=el('option',t);o.value=v;language.append(o)}
  const lab=el('label','Linguagem');lab.append(language);box.append(lab);
  const fieldBox=el('div');fieldBox.className='stack';box.append(fieldBox);
  function field(name='',type='string'){
   const line=el('div');line.className='row';const n=el('input');n.placeholder='Nome do campo';n.value=name;n.setAttribute('aria-label','Nome do campo');
   const t=el('select');t.setAttribute('aria-label','Tipo do campo');for(const [v,label] of [['string','Texto'],['number','Número'],['boolean','Sim ou não']]){const o=el('option',label);o.value=v;t.append(o)}t.value=type;
   const rm=el('button','Remover');rm.onclick=()=>line.remove();line.append(n,t,rm);fieldBox.append(line)
  }
  field('nome');field('preco','number');field('ativo','boolean');
  const add=el('button','Adicionar campo');add.onclick=()=>field();box.append(add);
  const generate=el('button','Gerar arquivos'),msg=el('p');msg.setAttribute('role','status');box.append(generate,msg);
  const output=el('section');output.className='stack';box.append(output);
  let result=null;
  generate.onclick=async()=>{
   generate.disabled=true;result=null;output.replaceChildren();
   try{
    const fields=[...fieldBox.children].map(n=>({name:n.querySelector('input').value.trim(),type:n.querySelector('select').value}));
    const r=resource.value.trim(),lang=language.value;config(r,fields);
    const response=await fetch('/backend-templates/'+lang+'.txt');if(!response.ok)throw Error('Não foi possível carregar o modelo.');
    const smoke=await fetch('/backend-templates/smoke.txt');if(!smoke.ok)throw Error('Não foi possível carregar o teste.');
    result=files(r,fields,lang,await response.text(),await smoke.text());
    msg.textContent='Arquivos gerados. Revise antes de adicionar ao projeto.';
    const picker=el('select');picker.setAttribute('aria-label','Arquivo gerado');
    for(const name of Object.keys(result)){const o=el('option',name);o.value=name;picker.append(o)}
    const editor=el('textarea');editor.rows=12;editor.spellcheck=false;editor.setAttribute('aria-label','Conteúdo do arquivo gerado');
    const show=()=>{editor.value=result[picker.value]};picker.onchange=show;editor.oninput=()=>{result[picker.value]=editor.value};show();
    const download=el('button','Baixar arquivos ZIP');download.onclick=()=>downloadZip(result);
    output.append(picker,editor,download);
    if(stage){const insert=el('button','Adicionar ao projeto');insert.onclick=async()=>{
     try{await stage({...result});msg.textContent='Arquivos adicionados. Revise e salve o projeto.';insert.disabled=true}
     catch(e){msg.textContent=e.message}
    };output.append(insert)}
   }catch(e){msg.textContent=e.message}finally{generate.disabled=false}
  };
  if(existing&&Object.keys(existing).length){
   const previous=el('button','Baixar back-end salvo');previous.onclick=()=>downloadZip(existing);box.insertBefore(previous,fieldBox);
   box.insertBefore(el('p','Já existe um back-end salvo. Baixe uma cópia antes de gerar outro.'),fieldBox);
  }
  d.addEventListener('close',()=>d.remove(),{once:true});d.showModal()
 }
 function zip(entries){
  const enc=new TextEncoder(),parts=[],central=[];let offset=0,centralSize=0,count=0;
  const crc=data=>{let c=0xffffffff;for(const b of data){c^=b;for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0)}return (c^0xffffffff)>>>0};
  function header(size){const b=new Uint8Array(size);return [b,new DataView(b.buffer)]}
  for(const [name,value] of Object.entries(entries)){
   if(!/^[a-zA-Z0-9_.\/-]+$/.test(name)||name.includes('..'))throw Error('Nome de arquivo inválido.');
   const n=enc.encode(name),data=enc.encode(value),sum=crc(data);
   const [h,v]=header(30);v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint32(14,sum,true);v.setUint32(18,data.length,true);v.setUint32(22,data.length,true);v.setUint16(26,n.length,true);
   const [c,w]=header(46);w.setUint32(0,0x02014b50,true);w.setUint16(4,20,true);w.setUint16(6,20,true);w.setUint16(8,0x800,true);w.setUint32(16,sum,true);w.setUint32(20,data.length,true);w.setUint32(24,data.length,true);w.setUint16(28,n.length,true);w.setUint32(42,offset,true);
   parts.push(h,n,data);central.push(c,n);offset+=h.length+n.length+data.length;centralSize+=c.length+n.length;count++
  }
  const [end,e]=header(22);e.setUint32(0,0x06054b50,true);e.setUint16(8,count,true);e.setUint16(10,count,true);e.setUint32(12,centralSize,true);e.setUint32(16,offset,true);
  return new Blob([...parts,...central,end],{type:'application/zip'})
 }
 function downloadZip(files){const url=URL.createObjectURL(zip(files)),a=el('a');a.href=url;a.download='nolvya-backend.zip';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
 const api={config,files,zip,open};if(typeof module!=='undefined'&&module.exports)module.exports=api;
 if(typeof window!=='undefined')window.NolvyaBackend=api;
})();
