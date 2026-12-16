const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const publicDir=path.join(__dirname,'..','public');
const read=name=>fs.readFileSync(path.join(publicDir,name),'utf8');
test('biblioteca contém elementos únicos em todas as categorias',()=>{
 const context={window:{},document:{addEventListener(){}}};
 vm.runInNewContext(read('element-library.js'),context);
 const items=context.window.NolvyaElements;
 assert.ok(items.length>=48);
 assert.equal(new Set(items.map(x=>x.id)).size,items.length);
 assert.equal(new Set(items.map(x=>x.group)).size,6);
 for(const id of ['div','section','grid','form','image','table','button'])assert.ok(items.some(x=>x.id===id),id);
 for(const item of items){assert.ok(item.label);assert.match(item.html,/^<[a-z]/i)}
});
test('scripts do editor são válidos e a biblioteca precede o motor',()=>{
 for(const name of ['element-library.js','native-canvas.js','engine.js'])new vm.Script(read(name),{filename:name});
 const studio=read('studio.html');
 assert.ok(studio.indexOf('/element-library.js')>=0);
 assert.ok(studio.indexOf('/element-library.js')<studio.indexOf('/engine.js'));
 assert.match(read('engine.js'),/NolvyaElements/);
});
