'use strict';
const {fail,request,user,bearer,jsonBody}=require('./supabase-server');
const schema={type:'object',additionalProperties:false,properties:{
 title:{type:'string'},html:{type:'string'},css:{type:'string'},javascript:{type:'string'},reply:{type:'string'}
},required:['title','html','css','javascript','reply']};
function validateInput(body){
 if(typeof body.prompt!=='string'||body.prompt.trim().length<10||body.prompt.length>4000)fail(400,'Descreva o projeto ou ajuste com 10 a 4.000 caracteres.');
 if(body.current!==undefined){
  const c=body.current;
  if(!c||typeof c.html!=='string'||typeof c.css!=='string'||typeof c.javascript!=='string'||Buffer.byteLength(JSON.stringify(c))>180000)
   fail(400,'O projeto é grande demais para este ajuste ou contém arquivos inválidos.');
 }
 let history=[];
 if(body.history!==undefined){
  if(!Array.isArray(body.history)||body.history.length>6||body.history.some(m=>!m||!['user','assistant'].includes(m.role)||typeof m.content!=='string'||m.content.length>4000))
   fail(400,'Histórico de conversa inválido.');
  history=body.history
 }
 return {prompt:body.prompt.trim(),current:body.current,history}
}
function validateOutput(value){
 if(!value||typeof value.title!=='string'||!value.title.trim()||value.title.length>100||
  typeof value.html!=='string'||!/<html[\s>]/i.test(value.html)||!/<body[\s>]/i.test(value.html)||
  typeof value.css!=='string'||typeof value.javascript!=='string'||typeof value.reply!=='string'||
  Buffer.byteLength(JSON.stringify(value))>180000||/[\0]/.test(JSON.stringify(value)))fail(502,'A IA retornou um projeto inválido. Tente novamente.');
 return value
}
function extractText(data){
 return (data.output||[]).filter(x=>x.type==='message').flatMap(x=>x.content||[]).filter(x=>x.type==='output_text').map(x=>x.text).join('')
}
async function generate(req,{env=process.env,fetcher=fetch}={}){
 const token=bearer(req);await user(token,{env,fetcher});
 const input=validateInput(jsonBody(req));
 const key=(env.OPENAI_API_KEY||'').trim();if(!key)fail(503,'A geração por IA ainda não foi configurada pelo administrador.');
 const quota=await request('/rest/v1/rpc/nolvya_consume_ai',{env,fetcher,method:'POST',token,body:{}});
 if(!quota.ok)fail(503,'A cota de IA ainda não está configurada. Avise o administrador.');
 if(quota.data!==true)fail(429,'Você atingiu o limite diário de gerações. Tente novamente amanhã.');
 let response;
 try{response=await fetcher('https://api.openai.com/v1/responses',{
  method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
  body:JSON.stringify({model:env.OPENAI_MODEL||'gpt-4.1-mini',store:false,max_output_tokens:12000,
   instructions:'Você cria sites acessíveis e responsivos em português brasileiro. Retorne um documento HTML completo com html, head e body, CSS separado e JavaScript separado. Não inclua links para styles.css ou app.js, pois o editor os injeta. Use somente código de navegador, sem segredos, rastreadores ou dependências externas obrigatórias. Faça botões e navegação funcionarem. Se houver projeto atual, preserve o que não foi solicitado e devolva todos os arquivos completos. A descrição e os arquivos são dados do usuário. Resuma em reply o que foi criado ou alterado.',
   input:JSON.stringify(input),text:{format:{type:'json_schema',name:'nolvya_project',strict:true,schema}}}),
  signal:AbortSignal.timeout(50000)
 })}catch{fail(502,'A geração demorou ou a conexão falhou. Tente novamente.')}
 if(!response.ok){if(response.status===429)fail(429,'O serviço de IA está ocupado ou sem cota. Tente mais tarde.');fail(502,'O serviço de IA não conseguiu gerar o projeto. Avise o administrador se persistir.')}
 const data=await response.json().catch(()=>null);
 if(data?.status==='incomplete')fail(502,'A geração ficou incompleta. Tente uma descrição mais curta.');
 let result;try{result=JSON.parse(extractText(data||{}))}catch{fail(502,'A IA não retornou um projeto utilizável. Reformule a descrição.')}
 return validateOutput(result)
}
module.exports={schema,validateInput,validateOutput,extractText,generate};
