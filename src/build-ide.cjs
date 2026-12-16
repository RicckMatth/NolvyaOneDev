const esbuild=require('esbuild'),fs=require('node:fs'),path=require('node:path');
const result=esbuild.buildSync({entryPoints:['src/pro-ide-entry.js'],bundle:true,minify:true,format:'iife',target:['es2022'],outfile:'public/pro-ide.js',legalComments:'linked',metafile:true});
const packages=new Map();
for(const input of Object.keys(result.metafile.inputs)){
 const m=input.match(/(?:^|\/)node_modules\/((?:@[^/]+\/)?[^/]+)/);if(!m)continue;
 const name=m[1],dir=path.resolve('node_modules',name);
 if(packages.has(name)||!fs.existsSync(path.join(dir,'package.json')))continue;
 const meta=JSON.parse(fs.readFileSync(path.join(dir,'package.json'),'utf8'));
 const license=fs.readdirSync(dir).find(f=>/^licen[cs]e(?:\.|$)/i.test(f));
 packages.set(name, name+' '+meta.version+' ('+(meta.license||'licença no pacote')+')\n'+(license?fs.readFileSync(path.join(dir,license),'utf8'):'Consulte o pacote original.'));
}
fs.writeFileSync('public/pro-ide.LICENSES.txt',[...packages.values()].join('\n\n'+'='.repeat(60)+'\n\n')+'\n');
