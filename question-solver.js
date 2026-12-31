/* GyanSetu deterministic solver v1. All calculations run locally; no eval or remote API. */
(function(root){
'use strict';
const num='[+-]?(?:\\d+(?:\\.\\d+)?|\\.\\d+)';
const fmt=x=>Number.isFinite(x)?Number(x.toPrecision(10)).toString():'';
function clean(q){return String(q||'').replace(/[૦-૯]/g,x=>'૦૧૨૩૪૫૬૭૮૯'.indexOf(x)).replace(/[०-९]/g,x=>'०१२३४५६७८९'.indexOf(x)).replace(/²/g,'^2').replace(/³/g,'^3').replace(/[−–—]/g,'-').replace(/[×✕]/g,'*').replace(/÷/g,'/').replace(/\u200c|\u200d/g,'').normalize('NFKC').trim();}
const safe=x=>Number.isFinite(x)&&Math.abs(x)<=1e15;
const eq=(a,b)=>Math.abs(a-b)<=1e-8*Math.max(1,Math.abs(a),Math.abs(b));
const nums=s=>[...s.matchAll(new RegExp(num,'g'))].map(x=>Number(x[0]));
function output(title,steps,answer,table,diagram){if(!answer||/NaN|Infinity/.test(answer)||steps.some(s=>/NaN|Infinity/.test(s)))return null;return {title,steps,answer,table,diagram};}
function assign(q,keys){const a=[];for(const key of keys){const re=new RegExp('(?:^|[^A-Za-z0-9_])(?:'+key+')\\s*[:=]\\s*('+num+')(?![.\\d])','giu');for(const m of q.matchAll(re))a.push(Number(m[1]));}return a.length&&a.every(v=>eq(v,a[0]))&&safe(a[0])?a[0]:null;}
const has=(q,re)=>re.test(q);
function gcd(a,b){a=Math.abs(a);b=Math.abs(b);while(b){[a,b]=[b,a%b];}return a;}
function listAfter(q,re){const m=q.match(re);if(!m)return null;const s=m[1].trim();if(!new RegExp('^'+num+'(?:\\s*[,;\\s]\\s*'+num+')*$').test(s))return null;const a=nums(s);return a.length>=2&&a.length<=100&&a.every(safe)?a:null;}
function polynomial(s){s=s.replace(/\s+/g,'').replace(/\*/g,'');if(!s||!/^[\d.x^+\-]+$/i.test(s))return null;
 const t=s.match(/[+-]?[^+-]+/g)||[];if(t.join('')!==s)return null;const c=[0,0,0];for(const x of t){const m=x.match(/^([+-]?)(\d*(?:\.\d+)?)(x(?:\^2)?)?$/i);if(!m||(!m[2]&&!m[3]))return null;const k=m[3]?(m[3].includes('^')?2:1):0;c[k]+=(m[1]==='-'?-1:1)*(m[2]?Number(m[2]):1);}return c.every(safe)?c:null;}
function solveEquation(q){if(/x\s*\^\s*[3-9]|\by\b/i.test(q))return null;if(!/(?:x\s*(?:\^2)?|[0-9]x)/i.test(q)||!/સમીકરણ|ઉકેલ|મૂળ|solve|roots|^\s*[-+\d.x]/i.test(q)||/બે સમીકરણ|સમીકરણયુગ્મ|[0-9]y/i.test(q))return null;
 const hits=[...q.matchAll(/(?<![A-Za-z\d])([+\-\d.x^* \t]+)=([+\-\d.x^* \t]+)(?![A-Za-z\d])/gi)].filter(m=>m[1].includes('x')||m[2].includes('x'));if(hits.length!==1)return null;const m=hits[0],L=polynomial(m[1]),R=polynomial(m[2]);if(!L||!R)return null;const [c,b,a]=L.map((x,i)=>x-R[i]);
 if(a===0){if(!b)return null;const x=-c/b;return output('એકચલ સુરેખ સમીકરણ',['સમીકરણને એક બાજુ લાવતાં: '+fmt(b)+'x + ('+fmt(c)+') = 0','x = −c/b = '+fmt(-c)+' / '+fmt(b)],'x = '+fmt(x));}
 const D=b*b-4*a*c;if(!safe(D))return null;const steps=['પ્રમાણિત સ્વરૂપ: ax² + bx + c = 0','a = '+fmt(a)+', b = '+fmt(b)+', c = '+fmt(c),'વિવેચક D = b² − 4ac = '+fmt(b*b)+' − ('+fmt(4*a*c)+') = '+fmt(D)];
 if(D<0)return output('દ્વિઘાત સમીકરણ',steps.concat('D < 0 હોવાથી વાસ્તવિક મૂળ નથી.'),'કોઈ વાસ્તવિક મૂળ નથી.');
 const x1=(-b+Math.sqrt(D))/(2*a),x2=(-b-Math.sqrt(D))/(2*a);steps.push('x = (−b ± √D)/(2a) = ('+fmt(-b)+' ± √'+fmt(D)+') / '+fmt(2*a));
 return output('દ્વિઘાત સમીકરણ',steps,'x = '+fmt(x1)+(eq(x1,x2)?' (સમાન મૂળ)':' અથવા '+fmt(x2)));
}

function linearPair(q){
 if(!/x/i.test(q)||!/y/i.test(q)||!/સમીકરણ|ઉકેલ|solve|^\s*[-+\d.x]/i.test(q))return null;
 function part(s){s=s.replace(/\s+/g,'').replace(/\*/g,'');if(!s||!/^[\d.xy+\-]+$/i.test(s))return null;const terms=s.match(/[+-]?[^+-]+/g)||[],out=[0,0,0];if(terms.join('')!==s)return null;for(const t of terms){const m=t.match(/^([+-]?)(\d*(?:\.\d+)?)([xy])?$/i);if(!m||(!m[2]&&!m[3]))return null;const k=m[3]?.toLowerCase()==='x'?0:m[3]?.toLowerCase()==='y'?1:2;out[k]+=(m[1]==='-'?-1:1)*(m[2]?+m[2]:1);}return out.every(safe)?out:null;}
 const hits=[...q.matchAll(/(?<![A-Za-z\d])([+\-\d.xy* \t]+)=([+\-\d.xy* \t]+)(?![A-Za-z\d])/gi)];
 if(hits.length!==2||hits.some(m=>!/[xy]/i.test(m[1]+m[2])))return null;
 const rows=hits.map(m=>{const a=part(m[1]),b=part(m[2]);return a&&b?[a[0]-b[0],a[1]-b[1],b[2]-a[2]]:null;});if(rows.some(x=>!x))return null;
 const [[a,b,c],[d,e,f]]=rows,det=a*e-b*d,dx=c*e-b*f,dy=a*f-c*d;
 const steps=['પ્રથમ સમીકરણ: '+fmt(a)+'x + ('+fmt(b)+')y = '+fmt(c),'બીજું સમીકરણ: '+fmt(d)+'x + ('+fmt(e)+')y = '+fmt(f),'ક્રેમર/વજાબાકી પદ્ધતિ: D = a₁b₂ − a₂b₁ = '+fmt(det),'Dₓ = c₁b₂ − c₂b₁ = '+fmt(dx)+', Dᵧ = a₁c₂ − a₂c₁ = '+fmt(dy)];
 // Degenerate zero coefficient rows require individual analysis; avoid claiming infinitely many incorrectly.
 if(eq(det,0)){if(eq(dx,0)&&eq(dy,0)&&rows.every(r=>!eq(r[0],0)||!eq(r[1],0)))return output('દ્વિચલ સુરેખ સમીકરણયુગ્મ',steps.concat('બંને સમીકરણો પરસ્પર આધારિત છે.'),'અનંત ઉકેલ');if(!eq(dx,0)||!eq(dy,0))return output('દ્વિચલ સુરેખ સમીકરણયુગ્મ',steps.concat('સમીકરણો અસંગત છે.'),'કોઈ ઉકેલ નથી');return null;}
 return output('દ્વિચલ સુરેખ સમીકરણયુગ્મ',steps.concat('x = Dₓ/D, y = Dᵧ/D'),'x = '+fmt(dx/det)+', y = '+fmt(dy/det));
}

function grouped(q){const target=/મધ્યસ્થ|median/i.test(q)?'median':/બહુલક|mode/i.test(q)?'mode':/મધ્યક|સરેરાશ|mean/i.test(q)?'mean':null;if(!target)return null;
 const spans=[...q.matchAll(/(?<![\d.])(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)(?![\d.])/g)];if(spans.length<2||spans.length>40)return null;
 const bins=spans.map(m=>[+m[1],+m[2]]);if(bins.some(([a,b],i)=>!safe(a)||!safe(b)||b<=a||(i&&a!==bins[i-1][1])))return null;
 let f=null;const last=spans[spans.length-1],tail=q.slice(last.index+last[0].length);
 const lead=tail.match(/^\s*(?:પરિવારોની સંખ્યા|પરિવારની સંખ્યા|આવૃત્તિ(?:ઓ)?|વિદ્યાર્થીઓની સંખ્યા|frequency|frequencies|f\s*[:=])\s*[:=]?\s*([\d.,\s;]+)/iu);
 if(lead)f=nums(lead[1]);else{const line=tail.match(/^\s*\n\s*([\d.,; \t]+)(?:\n|$)/);if(line)f=nums(line[1]);}
 // Require exactly one frequency per interval. Never infer missing OCR values.
 if(!f||f.length!==bins.length||f.some(x=>!Number.isSafeInteger(x)||x<0))return null;
 const sum=f.reduce((a,b)=>a+b,0);if(sum<=0||!safe(sum))return null;const declared=q.slice(0,spans[0].index).match(/(\d+)\s*(?:પરિવાર|વિદ્યાર્થી|families|students)/i);if(declared&&+declared[1]!==sum)return null;let cf=0,fx=0;
 const rows=bins.map(([a,b],i)=>{const mid=(a+b)/2;cf+=f[i];fx+=f[i]*mid;return [fmt(a)+'–'+fmt(b),fmt(f[i]),fmt(mid),fmt(f[i]*mid),fmt(cf)]});
 const table={headers:['વર્ગ','આવૃત્તિ f','વર્ગમધ્ય x','fx','સંચયી આવૃત્તિ'],rows};
 const steps=['કુલ આવૃત્તિ Σf = '+fmt(sum)];if(target==='mean'){steps.push('વર્ગમધ્ય x = (નીચલી સીમા + ઉપલી સીમા)/2','Σfx = '+fmt(fx),'મધ્યક = Σfx / Σf = '+fmt(fx)+' / '+fmt(sum));return output('વર્ગીકૃત માહિતીનો મધ્યક',steps,fmt(fx/sum),table);}
 if(target==='median'){let i=0,prev=0;while(i<f.length&&prev+f[i]<sum/2){prev+=f[i++];}if(!f[i])return null;const [l,u]=bins[i];steps.push('N/2 = '+fmt(sum/2),'મધ્યસ્થ વર્ગ '+l+'–'+u,'l = '+l+', cf = '+prev+', f = '+f[i]+', h = '+fmt(u-l),'મધ્યસ્થ = l + ((N/2 − cf)/f)h');return output('વર્ગીકૃત માહિતીનો મધ્યસ્થ',steps,fmt(l+(sum/2-prev)/f[i]*(u-l)),table);}
 const max=Math.max(...f),i=f.indexOf(max);if(f.filter(x=>x===max).length!==1||i===0||i===f.length-1||!bins.every(([a,b])=>eq(b-a,bins[i][1]-bins[i][0])))return null;
 const [l,u]=bins[i],den=2*f[i]-f[i-1]-f[i+1];if(!den)return null;steps.push('બહુલક વર્ગ '+l+'–'+u,'l = '+l+', f₁ = '+f[i]+', f₀ = '+f[i-1]+', f₂ = '+f[i+1]+', h = '+fmt(u-l),'બહુલક = l + ((f₁ − f₀)/(2f₁ − f₀ − f₂))h');return output('વર્ગીકૃત માહિતીનો બહુલક',steps,fmt(l+(f[i]-f[i-1])/den*(u-l)),table);
}
function math(q){
 const g=grouped(q);if(g)return g;
 const pair=linearPair(q);if(pair)return pair;const e=solveEquation(q);if(e)return e;
 const pts=[...q.matchAll(new RegExp('\\(\\s*('+num+')\\s*,\\s*('+num+')\\s*\\)','g'))].map(m=>[+m[1],+m[2]]);
 if(pts.length===2&&pts.flat().every(safe)){
 const [A,B]=pts,[x,y]=A,[u,v]=B;const base=['A = ('+A.join(', ')+'), B = ('+B.join(', ')+')'];
 if(/મધ્યબિંદુ|midpoint/i.test(q))return output('મધ્યબિંદુ',base.concat('M = ((x₁+x₂)/2, (y₁+y₂)/2)','M = (('+x+' + '+u+')/2, ('+y+' + '+v+')/2)'),'('+fmt((x+u)/2)+', '+fmt((y+v)/2)+')',null,{A,B,P:[(x+u)/2,(y+v)/2]});
 if(/અંતર|distance/i.test(q))return output('બે બિંદુ વચ્ચેનું અંતર',base.concat('AB = √((x₂−x₁)² + (y₂−y₁)²)','AB = √('+fmt((u-x)**2)+' + '+fmt((v-y)**2)+')'),fmt(Math.hypot(u-x,v-y))+' એકમ',null,{A,B});
 if(/વિભાજન|ગુણોત્તર|section|ratio/i.test(q)&&!/બાહ્ય|external/i.test(q)){const m=q.match(/(\d+(?:\.\d+)?)\s*:\s*(\d+(?:\.\d+)?)/);if(m&&+m[1]>0&&+m[2]>0){const k=+m[1],l=+m[2],P=[(k*u+l*x)/(k+l),(k*v+l*y)/(k+l)];return output('આંતરિક વિભાજન સૂત્ર',base.concat('AP : PB = '+k+' : '+l,'P = ((mx₂+nx₁)/(m+n), (my₂+ny₁)/(m+n))','P = (('+fmt(k*u)+' + '+fmt(l*x)+')/'+fmt(k+l)+', ('+fmt(k*v)+' + '+fmt(l*y)+')/'+fmt(k+l)+')'),'('+P.map(fmt).join(', ')+')',null,{A,B,P});}}
 }
 const gcdReq=/ગુસાઅ|ગુ\.\s*સા\.\s*અ|મ\.\s*સા\.\s*અ|HCF|GCD/i.test(q),lcmReq=/લસાઅ|લ\.\s*સા\.\s*અ|LCM/i.test(q);
 if(gcdReq||lcmReq){const n=nums(q);if(n.length>=2&&n.length<=8&&n.every(x=>Number.isSafeInteger(x)&&x>0&&x<=1e9)){const g=n.reduce(gcd),l=n.reduce((a,b)=>a/gcd(a,b)*b,1);if(!safe(l))return null;const st=['આપેલી સંખ્યાઓ: '+n.join(', ')];let a=n[0];for(const b of n.slice(1)){let x=a,y=b;while(y){st.push(x+' = '+Math.floor(x/y)+' × '+y+' + '+x%y);[x,y]=[y,x%y];}a=x;}st.push('મહત્તમ સામાન્ય અવયવ = '+g);if(lcmReq)st.push('લ.સા.અ. માટે દરેક જોડી પર LCM(a,b)=a×b/HCF(a,b) લાગુ કરીએ.');return output('ગુ.સા.અ. / લ.સા.અ.',st,[gcdReq?'ગુ.સા.અ. = '+g:'',lcmReq?'લ.સા.અ. = '+l:''].filter(Boolean).join('; '));}}
 const ap=/સમાંતર શ્રેણી|arithmetic progression|\bAP\b/i.test(q);if(ap){const a=assign(q,['a']),d=assign(q,['d']),n=assign(q,['n']);if(a!==null&&d!==null&&n!==null&&Number.isSafeInteger(n)&&n>0&&n<=1e8){const steps=['a = '+fmt(a)+', d = '+fmt(d)+', n = '+n];const sum=/સરવાળો|sum|S\s*_?n/i.test(q),term=/પદ|term|a\s*_?n/i.test(q);if(sum)steps.push('Sₙ = n/2 [2a+(n−1)d] = '+n+'/2 [2('+fmt(a)+')+('+n+'−1)('+fmt(d)+')]');if(term||!sum)steps.push('aₙ = a+(n−1)d = '+fmt(a)+'+('+n+'−1)('+fmt(d)+')');return output('સમાંતર શ્રેણી',steps,[term||!sum?'aₙ = '+fmt(a+(n-1)*d):'',sum?'Sₙ = '+fmt(n*(2*a+(n-1)*d)/2):''].filter(Boolean).join('; '));}}
 if(/મધ્યક|સરેરાશ|મધ્યસ્થ|બહુલક|mean|median|mode/i.test(q)){const a=listAfter(q,/(?:માહિતી|સંખ્યાઓ|data|values)\s*[:=]\s*([\d+.,;\s-]+)(?=\D|$)/i);if(a){const sorted=[...a].sort((x,y)=>x-y),total=a.reduce((x,y)=>x+y,0),n=a.length;
 if(/મધ્યસ્થ|median/i.test(q)){const m=Math.floor(n/2);return output('મધ્યસ્થ',['ચડતા ક્રમમાં: '+sorted.join(', '),'n = '+n,n%2?'વચ્ચેનું પદ':'વચ્ચેનાં બે પદોની સરેરાશ'],fmt(n%2?sorted[m]:(sorted[m-1]+sorted[m])/2));}
 if(/બહુલક|mode/i.test(q)){const count=new Map;for(const x of a)count.set(x,(count.get(x)||0)+1);const max=Math.max(...count.values());return output('બહુલક',['માહિતી: '+a.join(', '),'સૌથી મોટી આવૃત્તિ = '+max],max===1?'બહુલક નથી':[...count].filter(x=>x[1]===max).map(x=>fmt(x[0])).join(', '));}
 return output('મધ્યક / સરેરાશ',['સંખ્યાઓ: '+a.join(', '),'કુલ = '+fmt(total)+', સંખ્યા = '+n,'મધ્યક = '+fmt(total)+' / '+n],fmt(total/n));}}
 if(/વર્તુળ|circle/i.test(q)&&!/અર્ધ|ત્રિજ્યખંડ|sector|arc|ચાપ|વલય/i.test(q)){let r=assign(q,['r']);if(r===null){const m=q.match(new RegExp('ત્રિજ્યા\\s*(?:=|:)?\\s*('+num+')','i'));if(m)r=+m[1];}if(r!==null&&r>0){const area=/ક્ષેત્રફળ|area/i.test(q),peri=/પરિઘ|circumference/i.test(q);if(area||peri)return output('વર્તુળ',['ત્રિજ્યા r = '+fmt(r),...(area?['ક્ષેત્રફળ A = πr² = '+fmt(r*r)+'π']:[]),...(peri?['પરિઘ C = 2πr = '+fmt(2*r)+'π']:[])],[area?'A = '+fmt(r*r)+'π ≈ '+fmt(Math.PI*r*r)+' ચોરસ એકમ':'',peri?'C = '+fmt(2*r)+'π ≈ '+fmt(2*Math.PI*r)+' એકમ':''].filter(Boolean).join('; '));}}
 return null;
}
function physical(q,variable,units){
 const v=assign(q,[variable]);const values=[];if(v!==null)values.push(v);
 if(units){const re=new RegExp('(?<![\\d.])('+num+')\\s*(?:'+units+')(?![A-Za-z\\p{L}])','giu');for(const m of q.matchAll(re))values.push(+m[1]);}
 return values.length&&values.every(x=>safe(x)&&eq(x,values[0]))?values[0]:null;
}
function timeSec(q){
 const hits=[...q.matchAll(new RegExp('(?<![\\d.])('+num+')\\s*(સેકન્ડ|સેકંડ|મિનિટ|કલાક|seconds?|minutes?|hours?|sec|min|hr|s|h)(?![A-Za-z\\p{L}])','giu'))].map(m=>+m[1]*(/મિનિટ|min/i.test(m[2])?60:/કલાક|hour|hr|^h$/i.test(m[2])?3600:1));
 if(hits.length)return hits.every(x=>safe(x)&&eq(x,hits[0]))?hits[0]:null;
 return assign(q,['t']);
}
function coeffGcd(a){return a.reduce((x,y)=>gcd(x,y),0)||1;}
function molecule(s){
 if(!/^[A-Z][A-Za-z0-9()]*$/.test(s)||s.length>80)return null;const tokens=s.match(/[A-Z][a-z]?|\d+|[()]/g)||[];if(tokens.join('')!==s)return null;
 const stack=[{}];for(let i=0;i<tokens.length;i++){const t=tokens[i];if(t==='(')stack.push({});else if(t===')'){if(stack.length<2)return null;const cur=stack.pop(),m=/^\d+$/.test(tokens[i+1]||'')?+tokens[++i]:1;if(m<1||m>100)return null;for(const [k,v] of Object.entries(cur))stack.at(-1)[k]=(stack.at(-1)[k]||0)+v*m;}else if(/^[A-Z]/.test(t)){const m=/^\d+$/.test(tokens[i+1]||'')?+tokens[++i]:1;if(m<1||m>100)return null;stack.at(-1)[t]=(stack.at(-1)[t]||0)+m;}else return null;}
 return stack.length===1?stack[0]:null;
}
function balance(q){
 if(!/સંતુલિત|સંતુલન|balance/i.test(q))return null;
 const m=q.replace(/^(?:balance(?: the equation)?\s*:?\s*)/i,'').match(/([A-Za-z0-9() +]+)\s*(?:→|->|⟶|⇒|=)\s*([A-Za-z0-9() +]+)/);if(!m)return null;
 function side(s){return s.trim().split(/\s*\+\s*/).map(x=>x.trim().replace(/^(?:\d+\s*)/,'').replace(/\((?:s|l|g|aq)\)$/,''));}
 const left=side(m[1]),right=side(m[2]),all=[...left,...right];if(left.length<1||right.length<1||all.length>8)return null;
 const atoms=all.map(molecule);if(atoms.some(x=>!x))return null;const elements=[...new Set(atoms.flatMap(Object.keys))],N=all.length;
 const matrix=elements.map(k=>atoms.map((a,i)=>(a[k]||0)*(i<left.length?1:-1)));
 const A=matrix.map(r=>r.slice());let row=0;const piv=[];for(let col=0;col<N;col++){let k=row;while(k<A.length&&Math.abs(A[k][col])<1e-10)k++;if(k===A.length)continue;[A[row],A[k]]=[A[k],A[row]];const b=A[row][col];A[row]=A[row].map(x=>x/b);for(let j=0;j<A.length;j++)if(j!==row){const t=A[j][col];A[j]=A[j].map((x,i)=>x-t*A[row][i]);}piv.push(col);row++;if(row===A.length)break;}
 const free=[...Array(N).keys()].filter(i=>!piv.includes(i));if(free.length!==1)return null;const solution=Array(N).fill(0);solution[free[0]]=1;piv.forEach((p,i)=>solution[p]=-A[i][free[0]]);
 let c=null;for(let k=1;k<=1000;k++){const v=solution.map(x=>Math.round(x*k));if(v.every((x,i)=>x>0&&Math.abs(x-solution[i]*k)<1e-6)&&matrix.every(r=>r.reduce((s,x,i)=>s+x*v[i],0)===0)){const g=coeffGcd(v);c=v.map(x=>x/g);break;}}
 if(!c)return null;
 const text=(xs,offset)=>xs.map((x,i)=>(c[i+offset]===1?'':c[i+offset])+x).join(' + ');
 const table={headers:['તત્ત્વ','પ્રક્રિયક તરફ પરમાણુ','નીપજ તરફ પરમાણુ'],rows:elements.map(k=>[k,fmt(left.reduce((t,x,i)=>t+(atoms[i][k]||0)*c[i],0)),fmt(right.reduce((t,x,i)=>t+(atoms[i+left.length][k]||0)*c[i+left.length],0))])};
 return output('રાસાયણિક સમીકરણ સંતુલન',['પ્રક્રિયક અને નીપજમાં દરેક તત્ત્વના પરમાણુની ગણતરી કરી.','પરમાણુ સંરક્ષણ મુજબ બંને બાજુ સંખ્યા સમાન રાખી.','લઘુત્તમ પૂર્ણાંક ગુણાંકો: '+c.join(', '),'નીચેના કોષ્ટકમાં બંને બાજુના પરમાણુ સરખાવો.'],text(left,0)+' → '+text(right,left.length),table);
}
function science(q){
 const b=balance(q);if(b)return b;
 // Avoid treating a scaled unit as its SI base unit. Requested SI conversion is not yet supported.
 if(/\d\s*(?:mA|kA|mV|kV|kΩ|MΩ|kW|mW|MW|mC|μC|µC|કિલોવોલ્ટ|મિલિએમ્પિયર|કિલોઓહમ|કિલોવોટ)(?![A-Za-z\p{L}])/u.test(q))return null;
 const v=physical(q,'V','V|volts?|વોલ્ટ'),i=physical(q,'I','A|amps?|ampere|એમ્પિયર'),r=physical(q,'R','Ω|ohms?|ઓહ્મ|ઓહમ'),p=physical(q,'P','W|watts?|વૉટ|વોટ'),t=timeSec(q),charge=physical(q,'Q','C|coulombs?|કૂલંબ|કુલંબ');
 const pos=x=>x!==null&&x>0,nn=x=>x!==null&&x>=0;
 const ask=(pattern)=>new RegExp('(?:'+pattern+')[^।?.\\n]{0,35}(?:શોધો|ગણો|કેટલ[ુંોી]|calculate|find)|(?:find|calculate)\\s+(?:the\\s+)?(?:'+pattern+')','iu').test(q);
 const calc=(title,known,formula,sub,value,unit)=>safe(value)?output(title,[known,formula,sub],fmt(value)+' '+unit):null;
 if(/શ્રેણી|સમાંતર|series|parallel/i.test(q)&&/અવરોધ|resistan|Ω|ohm|ઓહમ|ઓહ્મ/i.test(q)){
 const values=[...q.matchAll(new RegExp('(?<![\\d.])('+num+')\\s*(?:Ω|ohms?|ઓહ્મ|ઓહમ)(?![\\p{L}])','giu'))].map(m=>+m[1]);
 const series=/શ્રેણી|series/i.test(q),parallel=/સમાંતર|parallel/i.test(q);
 if(series!==parallel&&values.length>=2&&values.length<=12&&values.every(x=>x>0&&safe(x))&&(ask('અવરોધ|resistance')||/સમકક્ષ|કુલ|equivalent/i.test(q))){const a=series?values.reduce((x,y)=>x+y,0):1/values.reduce((x,y)=>x+1/y,0);return output('સમકક્ષ અવરોધ',['આપેલા અવરોધ: '+values.join(', ')+' Ω',series?'R = R₁ + R₂ + …':'1/R = 1/R₁ + 1/R₂ + …',series?'R = '+values.join(' + '):'R = 1 / ('+values.map(x=>'1/'+x).join(' + ')+')'],fmt(a)+' Ω');}}
 if((ask('વિદ્યુત શક્તિ|શક્તિ|power')||/\bP\s*=\s*\?/i.test(q))&&!/ઊર્જા|energy|ઉષ્મા|heat/i.test(q)){
 if(nn(v)&&nn(i))return calc('વિદ્યુત શક્તિ','V = '+v+' V, I = '+i+' A','P = VI',v+' × '+i,v*i,'W');
 if(nn(i)&&pos(r))return calc('વિદ્યુત શક્તિ','I = '+i+' A, R = '+r+' Ω','P = I²R',i+'² × '+r,i*i*r,'W');
 if(nn(v)&&pos(r))return calc('વિદ્યુત શક્તિ','V = '+v+' V, R = '+r+' Ω','P = V²/R',v+'² / '+r,v*v/r,'W');}
 if((ask('ઊર્જા|energy|ખર્ચાતી વીજળી')||/\bE\s*=\s*\?/i.test(q))&&pos(t)){
 const watts=p!==null?p:(v!==null&&i!==null?v*i:null);if(nn(watts))return output('વિદ્યુત ઊર્જા',['P = '+fmt(watts)+' W, t = '+fmt(t)+' s','E = Pt = '+fmt(watts)+' × '+fmt(t)],fmt(watts*t)+' J = '+fmt(watts*t/3600000)+' kWh');}
 if((ask('ઉષ્મા|heat')||/\bH\s*=\s*\?/i.test(q))&&nn(i)&&pos(r)&&pos(t))return calc('જૂલનો ઉષ્મીય નિયમ','I = '+i+' A, R = '+r+' Ω, t = '+t+' s','H = I²Rt',i+'² × '+r+' × '+t,i*i*r*t,'J');
 if((ask('વિદ્યુતભાર|વિદ્યુત ભાર|charge')||/\bQ\s*=\s*\?/i.test(q))&&nn(i)&&pos(t))return calc('વિદ્યુતભાર','I = '+i+' A, t = '+t+' s','Q = It',i+' × '+t,i*t,'C');
 if((ask('પ્રવાહ|current')||/\bI\s*=\s*\?/i.test(q))&&nn(charge)&&pos(t))return calc('વિદ્યુત પ્રવાહ','Q = '+charge+' C, t = '+t+' s','I = Q/t',charge+' / '+t,charge/t,'A');
 const ohm=/ઓહ્મ|ઓહમ|ohm|અવરોધ|resistance|વિદ્યુત|પ્રવાહ|current|voltage|વોલ્ટ|Ω|\b[IVR]\s*=/i.test(q);
 if(ohm){if((ask('પ્રવાહ|current')||/\bI\s*=\s*\?/i.test(q))&&nn(v)&&pos(r)&&i===null)return calc('ઓહમનો નિયમ','V = '+v+' V, R = '+r+' Ω','I = V/R',v+' / '+r,v/r,'A');
 if((ask('અવરોધ|resistance')||/\bR\s*=\s*\?/i.test(q))&&nn(v)&&pos(i)&&r===null)return calc('ઓહમનો નિયમ','V = '+v+' V, I = '+i+' A','R = V/I',v+' / '+i,v/i,'Ω');
 if((ask('વિદ્યુતસ્થિતિમાનનો તફાવત|સ્થિતિમાનનો તફાવત|વિભવાંતર|વોલ્ટેજ|voltage|potential difference')||/\bV\s*=\s*\?/i.test(q))&&nn(i)&&pos(r)&&v===null)return calc('ઓહમનો નિયમ','I = '+i+' A, R = '+r+' Ω','V = IR',i+' × '+r,i*r,'V');}
 if(/લેન્સ|દર્પણ|અરીસો|lens|mirror/i.test(q)&&/ચિહ્ન|sign|\bu\s*=|\bf\s*=/i.test(q)){const lens=/લેન્સ|lens/i.test(q),mirror=/દર્પણ|અરીસો|mirror/i.test(q);const f=assign(q,['f']),u=assign(q,['u']),vv=assign(q,['v']);if(lens!==mirror&&f!==null&&u!==null&&f!==0&&u!==0&&vv===null&&(/પ્રતિબિંબનું અંતર|image distance|\bv\s*=\s*\?/i.test(q))){const den=1/f+(lens?1/u:-1/u);if(Math.abs(den)<1e-12)return output('પ્રકાશનું સૂત્ર',['f = '+f+', u = '+u,lens?'1/v = 1/f + 1/u':'1/v = 1/f − 1/u','1/v = 0'],'પ્રતિબિંબ અનંત અંતરે.');return calc(lens?'લેન્સનું સૂત્ર':'દર્પણનું સૂત્ર','ચિહ્ન સહિત આપેલ f = '+f+', u = '+u,lens?'1/v = 1/f + 1/u':'1/v = 1/f − 1/u','v = 1 / (1/('+f+') '+(lens?'+':'−')+' 1/('+u+'))',1/den,'(આપેલ લંબાઈના એકમમાં)');}}
 return null;
}
function solve(subject,input){const q=clean(input);if(!q||q.length>2000)return null;try{return subject==='maths'?math(q):subject==='science'?science(q):null;}catch{return null;}}
const api={solve,clean};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.GyanSolver=api;
})(typeof globalThis!=='undefined'?globalThis:this);
