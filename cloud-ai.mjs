// Browser client. Sends only question text and relevant excerpts, never the original file.
export async function generate(input,onChunk=()=>{},signal){
 const res=await fetch(new URL('api/solve',document.baseURI),{
  method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input),cache:'no-store',credentials:'same-origin',signal
 });
 if(!res.ok){let message='Cloudflare AI હાલ ઉપલબ્ધ નથી.';try{const j=await res.json();if(typeof j.message==='string')message=j.message;}catch{}throw Error(message);}
 let text='',truncated=false,completed=false;
 function accept(obj){
  if(obj?.error||obj?.success===false)throw Error('AI તરફથી અપૂર્ણ જવાબ મળ્યો.');
  const choice=obj?.choices?.[0]||obj?.result?.choices?.[0];
  const chunk=choice?.delta?.content??choice?.message?.content??obj?.response??obj?.result?.response;
  if(typeof chunk==='string'&&chunk){text+=chunk;onChunk(text);}
  if(choice?.finish_reason==='length'||obj?.finish_reason==='length')truncated=true;
  if(choice?.finish_reason||obj?.finish_reason)completed=true;
 }
 if((res.headers.get('content-type')||'').includes('application/json')){accept(await res.json());completed=true;}
 else{
  if(!res.body)throw Error('AI જવાબ વાંચી શકાયો નથી.');
  const reader=res.body.getReader(),decoder=new TextDecoder();let buf='';
  const event=s=>{
   const payload=s.split(/\r?\n/).filter(l=>l.startsWith('data:')).map(l=>l.slice(5).trimStart()).join('\n');
   if(!payload)return;
   if(payload.trim()==='[DONE]'){completed=true;return;}
   let j;try{j=JSON.parse(payload);}catch{throw Error('AI જવાબનો એક ભાગ વાંચી શકાયો નથી.');}accept(j);
  };
  try{
   while(true){const {done,value}=await reader.read();if(done)break;buf+=decoder.decode(value,{stream:true});let m;while((m=/\r?\n\r?\n/.exec(buf))){event(buf.slice(0,m.index));buf=buf.slice(m.index+m[0].length);}}
   buf+=decoder.decode();if(buf.trim())event(buf);
  }finally{await reader.cancel().catch(()=>{});}
 }
 if(!text.trim())throw Error('AI તરફથી ઉપયોગી જવાબ મળ્યો નથી.');
 return {text:text.trim(),truncated:truncated||!completed};
}
