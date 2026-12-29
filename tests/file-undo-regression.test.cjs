const {test}=require('node:test'),assert=require('node:assert/strict'),F=require('../public/studio-files.js');
test('operações em 2 MiB exatos, incluindo binário, são reversíveis sem copiar projeto inteiro',()=>{
 const html='<h1>Grande</h1>',size=F.maxBytes-Buffer.byteLength(html),binary=Buffer.alloc(size,0xab).toString('base64');
 const p=F.importProject('Grande',[{path:'index.html',kind:'text',content:html},{path:'assets/photo.bin',kind:'binary',content:binary}]);assert.equal(F.entries(p).length,2);
 // Remova primeiro um arquivo para testar a criação em projeto já no limite.
 F.recordOperation(p,{type:'remove',path:'assets/photo.bin'},'Excluir binário');assert(!F.find(p,'assets/photo.bin'));
 assert.equal(p.fileUndo[0].op.files[0].file.content,binary);
 const reopened=JSON.parse(JSON.stringify(p));
 F.undoOperation(reopened);assert.equal(F.find(reopened,'assets/photo.bin').content,binary);
 F.undoOperation(reopened,true);assert(!F.find(reopened,'assets/photo.bin'));
 F.recordOperation(reopened,{type:'create',path:'src',folder:true},'Criar pasta');
 F.recordOperation(reopened,{type:'create',path:'src/app.js'},'Criar arquivo');
 F.recordOperation(reopened,{type:'move',from:'src',to:'lib'},'Mover pasta');
 F.recordOperation(reopened,{type:'renameProject',name:'Novo nome'},'Renomear projeto');
 F.editWithUndo(reopened,'lib/app.js','a','grp');F.editWithUndo(reopened,'lib/app.js','abc','grp');
 assert.equal(F.find(reopened,'lib/app.js').content,'abc');F.undoOperation(reopened);assert.equal(F.find(reopened,'lib/app.js').content,'');F.undoOperation(reopened);assert.equal(reopened.name,'Grande');
 F.undoOperation(reopened);assert(F.find(reopened,'src/app.js'));F.undoOperation(reopened);assert(!F.find(reopened,'src/app.js'));F.undoOperation(reopened);assert(!F.folders(reopened).includes('src'));
});
test('mover, renomear e editar 1,8 MiB usam deltas curtos; desfazer sobrevive após serialização',()=>{
 const data='x'.repeat(1800*1024),p=F.importProject('Grande',[{path:'index.html',kind:'text',content:'<h1>Grande</h1>'},{path:'src/data.txt',kind:'text',content:data}]);
 F.recordOperation(p,{type:'move',from:'src/data.txt',to:'src/novo.txt'},'Renomear');
 F.recordOperation(p,{type:'create',path:'nova',folder:true},'Criar pasta');
 F.recordOperation(p,{type:'move',from:'src/novo.txt',to:'nova/novo.txt'},'Mover');
 F.editWithUndo(p,'nova/novo.txt',data+'a','grupo');F.editWithUndo(p,'nova/novo.txt',data+'ab','grupo');
 assert(JSON.stringify(p.fileUndo).length<2500,'deltas não devem duplicar o arquivo grande');
 const r=JSON.parse(JSON.stringify(p));F.undoOperation(r);assert.equal(F.find(r,'nova/novo.txt').content,data);
 F.undoOperation(r);assert(F.find(r,'src/novo.txt'));F.undoOperation(r);assert(!F.folders(r).includes('nova'));F.undoOperation(r);assert.equal(F.find(r,'src/data.txt').content,data);
 F.undoOperation(r,true);assert(F.find(r,'src/novo.txt'));
});
test('colisão ao desfazer exclusão não sobrescreve arquivo recriado e preserva registro inverso',()=>{
 const p=F.importProject('Teste',[{path:'index.html',kind:'text',content:'<h1>Original</h1>'},{path:'src/a.txt',kind:'text',content:'antigo'}]);F.recordOperation(p,{type:'remove',path:'src/a.txt'},'Excluir');
 // Mutação de fluxo legado sem o diário de operações: não autoriza sobrescrever.
 F.create(p,'src/a.txt',false,'novo');const before=JSON.stringify(p);assert.throws(()=>F.undoOperation(p),/Já existe/);assert.equal(JSON.stringify(p),before);
});
test('restauração de versão completa preserva arquivo grande por meio do desfazer de operações',()=>{
 const p=F.importProject('Pequeno',[{path:'index.html',kind:'text',content:'<h1>Original</h1>'}]);F.remember(p,'Versão inicial');const id=p.fileHistory[0].id;
 const big='x'.repeat(1536*1024);F.create(p,'assets/data.txt',false,big);
 F.restore(p,id);assert(!F.find(p,'assets/data.txt'));F.undoOperation(p);assert.equal(F.find(p,'assets/data.txt').content,big);
});

test('refazer antigo não remove um arquivo diferente recriado no mesmo caminho',()=>{
 const p=F.importProject('Teste',[{path:'index.html',kind:'text',content:'<h1>Teste</h1>'}]);
 F.recordOperation(p,{type:'create',path:'arquivo.txt',content:'original'},'Criar');F.undoOperation(p);
 F.undoOperation(p,true);F.recordOperation(p,{type:'remove',path:'arquivo.txt'},'Excluir');F.undoOperation(p);
 F.remove(p,'arquivo.txt');F.create(p,'arquivo.txt',false,'outro arquivo');
 const before=JSON.stringify(p);assert.throws(()=>F.undoOperation(p,true),/mudou/);assert.equal(JSON.stringify(p),before);
});
test('edição agrupada e desfazer preservam estado visual legado invalidado',()=>{
 const p={id:'legacy',name:'Legado',code:'<h1>Original</h1>',css:'',js:'',gjs:{pages:[{id:'old',frames:[{component:'legado'}]}]}},original=JSON.parse(JSON.stringify(p.gjs));
 F.editWithUndo(p,'index.html','<h1>A</h1>','grupo');assert.equal(p.gjs,undefined);F.editWithUndo(p,'index.html','<h1>B</h1>','grupo');
 F.undoOperation(p);assert.equal(p.code,'<h1>Original</h1>');assert.deepEqual(p.gjs,original);
 F.undoOperation(p,true);assert.equal(p.code,'<h1>B</h1>');assert.equal(p.gjs,undefined);
});
