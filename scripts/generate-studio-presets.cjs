// Execute com node scripts/generate-studio-presets.cjs na raiz do repositório.
const fs=require('node:fs'),path=require('node:path');
const {saas,cafes,gameData,business,cafe,game}=require('./preset-kit.cjs'),cover=require('./preset-covers.cjs');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..')),pub=path.join(root,'public'),data=path.join(pub,'preset-data');
fs.mkdirSync(data,{recursive:true});
const manifest=path.join(pub,'presets.json'),existing=fs.existsSync(manifest)?JSON.parse(fs.readFileSync(manifest,'utf8')):[];
const original=existing.filter(p=>p.collection!=='studio-motion-v1');
const definitions=[
  ...saas.map(c=>({c,category:'saas',source:business(c)})),
  ...cafes.map((c,i)=>({c,category:'cafe',source:cafe(c,i)})),
  ...gameData.map(c=>({c,category:'game',source:game(c)}))
];
const added=definitions.map(({c,category,source})=>{
  fs.writeFileSync(path.join(data,c.id+'.json'),JSON.stringify(source));
  return {id:c.id,name:c.name,title:c.title||c.name,type:category==='saas'?'SaaS':category==='cafe'?'Cafeteria':'Jogos',category,kind:category==='cafe'?'site':'app',collection:'studio-motion-v1',label:'Original Nolvya',theme:c.dark||category==='game'?'dark':'cool',tech:'HTML, CSS e JavaScript',desc:c.intro||c.tag+' · '+c.title,warnings:[],thumbnail:cover(c,category)};
});
const ids=new Set(original.map(p=>p.id));for(const p of added){if(ids.has(p.id))throw Error('ID duplicado: '+p.id);ids.add(p.id)}
fs.writeFileSync(manifest,JSON.stringify([...original,...added]));
console.log('Gerados '+added.length+' presets ('+saas.length+' SaaS, '+cafes.length+' cafés, '+gameData.length+' jogos).');
