// Cloudflare Pages Function. Keep Workers account on Free (hard quota); never enable paid billing.
const MODEL='@cf/google/gemma-4-26b-a4b-it';
const SUBJECTS={maths:'maths',science:'science',social:'social-science',gujarati:'gujarati',english:'english',sanskrit:'sanskrit'};
const HEADERS={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const fail=(status,message)=>Response.json({message},{status,headers:HEADERS});
const rulesCache=new Map(); // Only public master prompts, never student questions.
async function prompt(env,origin,name){
 if(!rulesCache.has(name)){
  const res=await env.ASSETS.fetch(new URL('/master-prompts/'+name+'.txt',origin));
  if(!res.ok)throw Error('Master Prompt missing');
  const value=await res.text();
  if(!value.startsWith('GyanSetu V10')||value.length>14000)throw Error('Invalid master prompt');
  rulesCache.set(name,value);
 }
 return rulesCache.get(name);
}
// Best-effort per-isolate throttling; Cloudflare Free quota is the actual account-wide hard limit.
// No IP, question, or answer is written to persistent storage.
const recent=new Map();
function allowed(ip){
 const now=Date.now();
 for(const [k,v] of recent)if(now-v.start>=60000)recent.delete(k);
 if(!recent.has(ip)&&recent.size>=5000)return false;
 const entry=recent.get(ip)||{start:now,count:0};if(entry.count>=4)return false;
 entry.count++;recent.set(ip,entry);return true;
}
export async function onRequest({request,env}){
 const origin=new URL(request.url).origin;
 if(request.method!=='POST')return fail(405,'માત્ર POST વિનંતી માન્ય છે.');
 if(request.headers.get('Origin')!==origin||request.headers.get('Sec-Fetch-Site')==='cross-site')return fail(403,'આ વિનંતી જ્ઞાનસેતુના પેજ પરથી કરો.');
 if(env.AI_ENABLED!=='1'||!env.AI||!env.ASSETS)return fail(503,'Cloudflare AI હજી સક્ષમ કરાયેલું નથી.');
 if(!request.headers.get('Content-Type')?.startsWith('application/json'))return fail(415,'માન્ય JSON વિનંતી જરૂરી છે.');
 if(Number(request.headers.get('Content-Length')||0)>32000)return fail(413,'પ્રશ્ન ખૂબ લાંબો છે.');
 let data;
 try{
  const reader=request.body.getReader();let size=0,txt='',decoder=new TextDecoder();
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>32000){await reader.cancel();return fail(413,'પ્રશ્ન ખૂબ લાંબો છે.');}txt+=decoder.decode(value,{stream:true});}
  data=JSON.parse(txt+decoder.decode());
 }catch{return fail(400,'પ્રશ્ન વાંચી શકાયો નથી.');}
 if(!data||typeof data!=='object'||!Object.hasOwn(SUBJECTS,data.subject)||typeof data.question!=='string'||!data.question.trim()||data.question.length>2000)return fail(400,'વિષય અને એક સ્પષ્ટ પ્રશ્ન આપો (2000 અક્ષર સુધી).');
 const context=typeof data.context==='string'?data.context.slice(0,5000):'';
 const chapter=typeof data.chapter==='string'?data.chapter.slice(0,120):'';
 const marks=typeof data.marks==='string'&&/^\d{1,2}$/.test(data.marks)?data.marks:'અનિર્દિષ્ટ';
 if(!allowed(request.headers.get('CF-Connecting-IP')||'unknown'))return fail(429,'થોડી વાર પછી ફરી પ્રયાસ કરો.');
 try{
  const base=await prompt(env,origin,'common'),special=await prompt(env,origin,SUBJECTS[data.subject]);
  const messages=[{role:'system',content:base+'\n\n'+special+'\n\nFormatting: Use clean unescaped Markdown for headings, bold text and complete tables (do not escape asterisks). Prefer Unicode notation; if a fraction or complex equation requires LaTeX, use standard $...$ inline or $$...$$ on its own line, with balanced delimiters. Do not invent example values when the actual question is missing numerical data; ask for the missing data instead.'},{role:'user',content:JSON.stringify({question:data.question.trim(),chapter,marks,reference_excerpts:context||'No matching reference material supplied.'})}];
  const output=await env.AI.run(MODEL,{messages,temperature:0.15,max_completion_tokens:3000,chat_template_kwargs:{enable_thinking:false},stream:true,store:false});
  if(output instanceof ReadableStream)return new Response(output,{headers:{...HEADERS,'Content-Type':'text/event-stream; charset=utf-8'}});
  if(output instanceof Response){if(!output.ok)return fail(output.status===429?429:502,'AI અત્યારે જવાબ આપી શકતું નથી.');return new Response(output.body,{headers:{...HEADERS,'Content-Type':output.headers.get('Content-Type')||'text/event-stream'}});}
  if(output&&typeof output==='object')return Response.json(output,{headers:HEADERS});
  return fail(502,'AI પાસેથી માન્ય જવાબ મળ્યો નથી.');
 }catch(e){
  const message=String(e?.message||'');
  const quota=e?.status===429||/3036|429|quota|rate limit|neurons|daily free/i.test(message);
  return fail(quota?429:503,quota?'AIની મફત મર્યાદા અથવા વિનંતી મર્યાદા પહોંચી ગઈ છે. તૈયાર ઉકેલો અને પાઠ્યપુસ્તક શોધ ચાલુ છે.':'AI સેવા ઉપલબ્ધ નથી. થોડા સમય પછી પ્રયાસ કરો; હાલ તૈયાર ઉકેલો અને પાઠ્યપુસ્તક શોધ વાપરો.');
 }
}
