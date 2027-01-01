'use strict';
(function(){
const $=id=>document.getElementById('gs-'+id);
const stop=new Set('શું છે હતા હતી હતું માટે કેવી રીતે કયા કયું કઈ અને કે નો ની નું ના ને માં પર થી તે જે આપો લખો સમજાવો જણાવો કરો એક the a an is are was were of to in on and for from what why how did does do give write explain state'.split(' '));
function norm(s){return String(s||'').normalize('NFKC').toLowerCase().replace(/[૦-૯]/g,x=>String('૦૧૨૩૪૫૬૭૮૯'.indexOf(x))).replace(/[०-९]/g,x=>String('०१२३४५६७८९'.indexOf(x))).replace(/[\u200c\u200d]/g,'').replace(/ઓહ્મ/g,'ઓહમ').replace(/ઓહમના/g,'ઓહમનો').replace(/નિયમનું/g,'નિયમ').replace(/નિયમની/g,'નિયમ').replace(/ઍ/g,'એ').replace(/ૅ/g,'ે').replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim();}
function tokens(s){return [...new Set(norm(s).split(/ +/).filter(x=>x&&!stop.has(x)))];}
function rank(rows,query,chapter){
 const eligible=rows.filter(r=>!chapter||r.c.includes(chapter));if(!query.trim())return eligible;
 const n=norm(query), ts=tokens(query);if(!n||!ts.length)return [];
 const numeric=ts.filter(t=>/^\d+$/u.test(t));
 const specific=ts.filter(t=>!/^\d+$/u.test(t));
 const words=specific.length?specific:ts;
 return eligible.map((r,i)=>{
  const q=norm(r.q), a=norm((r.a||'')+' '+(r.o||'')+' '+(r.ref||'')), qset=new Set(q.split(' ')), aset=new Set(a.split(' '));
  const qm=words.filter(t=>qset.has(t)), am=words.filter(t=>aset.has(t));
  const combined=words.filter(t=>qset.has(t)||aset.has(t));const num=numeric.filter(t=>qset.has(t)).length;
  const exact=q===n, contains=n.length>=5&&q.includes(n);
  const phrase=n.length>=6&&a.includes(n);
  let score=exact?120:contains?85:phrase?55:qm.length/words.length*40+am.length/words.length*12+combined.length/words.length*7+num*2;
  if(!exact&&!contains&&!phrase&&(combined.length<Math.ceil(words.length*.6)||(!qm.length&&am.length<Math.ceil(words.length*.8))))score=0;
  return {r,score,i};
 }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.i-b.i).map(x=>x.r);
}
if(typeof module!=='undefined'&&module.exports){module.exports={norm,tokens,rank};return;}
const form=$('form'),sub=$('subject'),ch=$('chapter'),question=$('question'),results=$('results'),status=$('status'),label=$('file-label'),submit=$('submit');
const cache=new Map();let seq=0,busy=false,recognition=null,stream=null,ocrWorker=null,ocrLang='',matches=[],shown=0,loadScript=null,activeFileSeq=0;
const say=s=>status.textContent=s;
function selectOption(value,label){const o=document.createElement('option');o.value=value;o.textContent=label;return o;}
async function getData(s){
 if(!cache.has(s)){
  let d=null;try{const res=await fetch('study-data/'+s+'.json');if(!res.ok)throw Error('data');d=await res.json();if(!Array.isArray(d.chapters)||!Array.isArray(d.rows))throw Error('data');}catch(e){if(!['gujarati','english','sanskrit'].includes(s))throw e;d=null;}
  if(['gujarati','english','sanskrit'].includes(s)){
   try{const b=await getBook(s),existing=d?.chapters||[],textbook=b.chapters.map(c=>({id:c.id,label:c.label})),known=new Set(textbook.map(c=>c.id));d={...(d||{}),chapters:[...textbook,...existing.filter(c=>!known.has(c.id)),...(s==='english'&&!existing.some(c=>c.id==='other')?[{id:'other',label:'Grammar / Writing'}]:[])],rows:d?.rows||[],paperIndexReady:!!d};}
   catch(e){if(!d)throw e;}
  }
  cache.set(s,d);
 }
 return cache.get(s);
}
async function subjectChange(){const id=++seq;ch.replaceChildren(selectOption('','બધાં પ્રકરણો'));ch.disabled=true;results.replaceChildren();if(!sub.value){ch.replaceChildren(selectOption('','પ્રથમ વિષય પસંદ કરો'));submit.disabled=false;say('');return;}say('પ્રકરણોની યાદી તૈયાર થઈ રહી છે…');submit.disabled=true;try{const d=await getData(sub.value);if(id!==seq)return;d.chapters.forEach(c=>ch.append(selectOption(c.id,c.label)));if(sub.value==='maths'){for(const c of [{id:'A1',label:'A1 · ગણિતમાં સાબિતીઓ'},{id:'A2',label:'A2 · ગાણિતિક મોડેલિંગ'},{id:'answers',label:'જવાબો અને સૂચનો'}])if(!d.chapters.some(x=>x.id===c.id))ch.append(selectOption(c.id,c.label));}ch.disabled=false;say('');}catch{if(id===seq)say('પ્રકરણોની ફાઇલ વાંચી શકાઈ નથી. પેજ ફરી ખોલો.');}finally{if(id===seq)submit.disabled=false;}}
sub.addEventListener('change',()=>{stopAI();subjectChange();});ch.addEventListener('change',()=>{stopAI();++seq;results.replaceChildren();});
function el(tag,cls,txt){const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e;}
// Textbook search: static, local topic index plus optional one-time Gujarati OCR.
const bookCache=new Map();
const bookLabels={science:'વિજ્ઞાન',maths:'ગણિત',social:'સામાજિક વિજ્ઞાન',gujarati:'ગુજરાતી (પ્રથમ ભાષા)',english:'અંગ્રેજી (દ્વિતીય ભાષા)',sanskrit:'સંસ્કૃત'};
function getBook(subject){if(!Object.hasOwn(bookLabels,subject))return Promise.reject(Error('subject'));if(!bookCache.has(subject))bookCache.set(subject,fetch('textbook-data/'+subject+'.json').then(r=>{if(!r.ok)throw Error('book data');return r.json();}).then(d=>{if(d.subject!==subject||!Array.isArray(d.pages)||!Array.isArray(d.topics))throw Error('book data');return d;}).catch(e=>{bookCache.delete(subject);throw e;}));return bookCache.get(subject);}
const bookStop=new Set('ઉત્તર જવાબ પ્રશ્ન વ્યાખ્યા આપો જણાવો સમજાવો લખો વર્ણવો તફાવત વચ્ચે ઉદાહરણ શું કયો કયા છે થી નો ની નું ના ને માં માટે કેમ કેવી રીતે મુજબ આ આપેલ નીચે મુજબ વિષે વિશે માહિતી શોધો સમજુતી ટૂંકમાં તથા અને અથવા એક બે ત્રણ'.split(' '));
function bookWords(s){return tokens(s).filter(t=>!bookStop.has(t)&&t.length>=2).map(t=>t.replace(/(માંથી|નું|ની|નો|ના|માં|થી|ને)$/u,''));}
function bookScore(query,hay,heading){
 const terms=[...new Set(bookWords(query))];if(!terms.length)return 0;
 const h=norm(hay),head=norm(heading),phrase=norm(query);
 const matches=terms.filter(t=>t.length>=2&&h.includes(t));const heads=terms.filter(t=>t.length>=2&&head.includes(t));
 if(!matches.length)return 0;
 if(terms.length>2&&matches.length<2&&heads.length===0)return 0;
 if(matches.length/terms.length<.25&&heads.length===0)return 0;
 return matches.length/terms.length*45+heads.length/terms.length*45+(phrase.length>=5&&h.includes(phrase)?25:0)+matches.length*2;
}
function bookChapterAllowed(book,chapter,id){
 if(!chapter)return true;
 if(book.subject==='sanskrit'&&chapter==='0')return /^G[1-6]$/.test(id);
 if(book.subject==='english'&&chapter==='other')return /^\d+$/.test(id);
 if(book.subject==='gujarati'){
  if(chapter==='G-other')return /^G[1-5]$|^SPELL$/.test(id);
  if(chapter==='L')return id==='G6';
  if(chapter==='V')return /^\d+$|^P[1-5]$/.test(id);
 }
 return String(chapter)===String(id);
}
function searchBook(book,query,chapter){
 const currentChapter=String(chapter||'');const eligible=x=>bookChapterAllowed(book,currentChapter,x.chapter);
 const pages=new Map(book.pages.map(p=>[p.page,p]));let found=[];
 for(const t of book.topics.filter(t=>eligible(t)&&(book.subject!=='english'||currentChapter!=='other'||['grammar','writing'].includes(t.kind)))){
  const p=pages.get(t.page);if(!p)continue;
  const score=(!query.trim()&&currentChapter)?100:bookScore(query,t.title+' '+t.keywords,t.title);
  if(score)found.push({...p,topic:t.title,end:t.end,score,kind:'topic'});
 }
 for(const p of book.pages.filter(eligible)){if(!p.text?.trim())continue;const score=bookScore(query,p.text,p.topic);if(score)found.push({...p,end:p.page,score:score+5,kind:'ocr'});}
 if(query.trim()){
  const ranked=contextRank(book,query,chapter),byPage=new Map(ranked.map((r,i)=>[r.p.page,{...r,order:i}]));
  if(ranked.length){
   const keep=found.filter(x=>byPage.has(x.page));
   const extra=ranked.filter(r=>!keep.some(x=>x.page===r.p.page)).map(r=>({...r.p,end:r.p.page,score:r.score,kind:r.p.text?.trim()?'ocr':'topic'}));
   found=[...keep,...extra].sort((a,b)=>byPage.get(a.page).order-byPage.get(b.page).order||b.score-a.score);
  }else found=[];
 }else found.sort((a,b)=>b.score-a.score||a.page-b.page);
 // The original section formula diagrams are on printed p.91, before the formula on p.92.
 if(book.subject==='maths'&&(!currentChapter||currentChapter==='7')&&/(વિભાજન|ત્રિભાગ|મધ્યબિંદુ|section formula)/iu.test(query)){
  const t=book.topics.find(t=>t.chapter==='7'&&t.page===91),p=pages.get(91);
  if(t&&p)found.unshift({...p,topic:t.title,end:Math.max(92,t.end),score:1000,kind:'topic'});
 }
 const seen=new Set();return found.filter(x=>{if(seen.has(x.page))return false;seen.add(x.page);return true;}).slice(0,8);
}
function bookSource(p){const valid=p.subject==='maths'?/^textbooks\/maths\/(?:chapter-(?:0[1-9]|1[0-4]|A[12])|answers)\.pdf$/:p.subject==='science'?/^textbooks\/science\/chapter-\d{2}\.pdf$/:p.subject==='social'?/^textbooks\/social\/chapter-(?:0[1-9]|1[0-9]|2[0-3])\.pdf$/:p.subject==='gujarati'?/^textbooks\/gujarati\/chapter-(?:0[1-9]|1[0-9]|2[0-6]|G[1-6]|P[1-5]|SPELL)\.pdf$/:p.subject==='english'?/^textbooks\/english\/chapter-(?:0[1-9]|10|P[1-4])\.pdf$/:p.subject==='sanskrit'?/^textbooks\/sanskrit\/chapter-(?:0[1-9]|1[0-9]|20|G[1-6])\.pdf$/:null;if(!valid?.test(p.pdf)||!Number.isInteger(p.chapterPage)||p.chapterPage<1)throw Error('source');return p.pdf;}
async function showBookPage(p,zone,pageNo){
 const token=String((Number(zone.dataset.seq)||0)+1);zone.dataset.seq=token;
 zone.replaceChildren(el('p','gs-original-status','પાઠ્યપુસ્તકનું પાનું ખોલી રહ્યા છીએ…'));
 let doc=null;
 try{
  const pdf=await import('./study-assets/pdf.min.mjs');pdf.GlobalWorkerOptions.workerSrc=new URL('study-assets/pdf.worker.min.mjs',document.baseURI).href;
  doc=await pdf.getDocument({url:bookSource(p),isEvalSupported:false}).promise;
  if(pageNo<1||pageNo>doc.numPages)throw Error('page');
  const pg=await doc.getPage(pageNo);const vp=pg.getViewport({scale:1.7});const canvas=document.createElement('canvas');canvas.width=Math.ceil(vp.width);canvas.height=Math.ceil(vp.height);canvas.className='gs-book-canvas';canvas.setAttribute('role','img');canvas.setAttribute('aria-label',bookLabels[p.subject]+' પાઠ્યપુસ્તકનું મૂળ પાનું');
  await pg.render({canvasContext:canvas.getContext('2d'),viewport:vp,canvas}).promise;
  if(zone.dataset.seq===token&&zone.isConnected)zone.replaceChildren(canvas);
 }catch{if(zone.dataset.seq===token&&zone.isConnected)zone.replaceChildren(el('p','gs-original-status','પાનું અહીં દેખાડી શકાયું નથી. નીચેની PDF લિંક ખોલો.'));}
 finally{if(doc)await doc.destroy();}
}
// Known references checked against both the exercise and printed answer key.
const verifiedBookRefs={
 'papers/maths-2024-03-basic.html#q51':{exercise:'13.1',number:6,questionPage:160,answerPage:227,questionUrl:'textbooks/maths/chapter-13.pdf#page=11',answerUrl:'textbooks/maths/answers.pdf#page=8',answer:'₹211'},
 'papers/maths-2023-03-basic-expanded.html#q32':{exercise:'13.1',number:6,questionPage:160,answerPage:227,questionUrl:'textbooks/maths/chapter-13.pdf#page=11',answerUrl:'textbooks/maths/answers.pdf#page=8',answer:'₹211'}
};
function addVerifiedBookRef(box,r){
 const ref=verifiedBookRefs[r.url];if(!ref)return false;
 const section=el('div','gs-result-book-source');
 section.append(el('p','gs-book-note','પાઠ્યપુસ્તક સંદર્ભ: સ્વાધ્યાય '+ref.exercise+', પ્રશ્ન '+ref.number+' · ઉત્તરવહીમાં ચકાસેલ અંતિમ ઉત્તર: '+ref.answer));
 const q=el('a','gs-link','મૂળ પ્રશ્ન — છાપેલું પાનું '+ref.questionPage+' ↗');
 const a=el('a','gs-link','જવાબો અને સૂચનો — છાપેલું પાનું '+ref.answerPage+' ↗');
 for(const [link,url] of [[q,ref.questionUrl],[a,ref.answerUrl]]){link.href=url;link.target='_blank';link.rel='noopener';section.append(link);}
 box.append(section);return true;
}
function bookCard(p){
 const details=el('details','gs-match gs-book-result'),summary=el('summary','',p.topic);
 summary.append(el('span','gs-meta',bookLabels[p.subject]+' પાઠ્યપુસ્તક · '+(['gujarati','english','sanskrit'].includes(p.subject)?(p.chapterLabel||p.chapterTitle):p.chapter==='answers'?'જવાબો':'પ્રકરણ '+p.chapter)+' · છાપેલું પૃષ્ઠ '+p.page+(p.end>p.page?'–'+p.end:'')+' · '+(p.kind==='ocr'?'OCR લખાણમાં મેળ':'વિષયસૂચિમાં મેળ')));
 details.append(summary);const body=el('div','gs-book-body');body.append(el('p','gs-book-note','આ મૂળ પાઠ્યપુસ્તકનો સંદર્ભ છે. તેમાં પ્રશ્ન, ઉદાહરણ, સમજ અથવા અંતિમ ઉત્તર હોઈ શકે છે; માત્ર પ્રશ્ન ધરાવતું પાનું સંપૂર્ણ ઉકેલ નથી.'));
 if(p.kind==='ocr'&&p.text){const textDetails=el('details','gs-book-text');textDetails.append(el('summary','','OCRથી વાંચેલું લખાણ (ચકાસવું)'),el('div','gs-answer',p.text));body.append(textDetails);}
 const row=el('div','gs-book-nav'),prev=el('button','gs-icon','← અગાઉનું પાનું'),next=el('button','gs-icon','આગળનું પાનું →'),counter=el('span','gs-meta','');prev.type=next.type='button';const view=el('div','gs-book-view');const link=el('a','gs-link','મૂળ PDFમાં પાનું જુઓ ↗');link.target='_blank';link.rel='noopener';
 const chapterEnd=p.chapterEnd??p.chapterPage+(p.end-p.page);let current=p.chapterPage;
 function page(){counter.textContent='છાપેલું પાનું '+(p.page+current-p.chapterPage);prev.disabled=current<=1;next.disabled=current>=chapterEnd;link.href=bookSource(p)+'#page='+current;showBookPage(p,view,current);}
 prev.onclick=()=>{if(current>1){current--;page();}};next.onclick=()=>{if(current<chapterEnd){current++;page();}};
 row.append(prev,counter,next);body.append(row,view,link);details.append(body);let loaded=false;details.addEventListener('toggle',()=>{if(details.open&&!loaded){loaded=true;page();}});
 return details;
}
async function appendBookResults(subject,query,chapter,id,section,auto){
 section.replaceChildren(el('h3','gs-results-head','પાઠ્યપુસ્તકમાં શોધ'),el('p','gs-original-status',bookLabels[subject]+' પાઠ્યપુસ્તકની સૂચિ વાંચી રહ્યા છીએ…'));
 try{
  const book=await getBook(subject);if(id!==seq||!section.isConnected)return;const found=searchBook(book,query,chapter);
  section.replaceChildren(el('h3','gs-results-head','પાઠ્યપુસ્તકમાં શોધ'));
  if(subject==='gujarati'&&book.missingPrintedPages?.length){
   section.append(el('p','gs-book-note','પાઠ 1 વૈષ્ણવજનનાં છાપેલાં પાનાં 1–3 હજી ઉપલબ્ધ નથી.'));
   if(chapter==='1')return;
  }
  if(!book.fullTextReady&&book.ocrPages<book.pages.length)section.append(el('p','gs-book-note',book.ocrPages?'અંશતઃ લખાણ અને ઉપવિષય સૂચિ પરથી શોધ: બાકી પાનાંનું લખાણ હજી તૈયાર નથી.':'હાલ પ્રકરણ અને '+book.topics.length+' વિષયોની પૃષ્ઠસૂચિ પરથી શોધ થાય છે. સંપૂર્ણ લખાણની સૂચિ જોડાયા પછી દરેક પાનાનાં લખાણમાં પણ શોધ થશે.'));
  if(!found.length){section.append(el('p','gs-original-status','સંબંધિત ઉપવિષય અથવા લખાણ મળ્યું નથી. બીજા શબ્દો અજમાવો અથવા પ્રકરણની પસંદગી તપાસો.'));return;}
  for(const p of found){const c=book.chapters.find(x=>x.id===p.chapter);if(c)section.append(bookCard({...p,subject,chapterEnd:c.end-c.start+1,chapterLabel:c.label}));}
  if(auto&&!['english','sanskrit'].includes(subject)){const first=section.querySelector('details.gs-book-result');if(first)first.open=true;}
 }catch{if(id===seq)section.replaceChildren(el('p','gs-original-status','પાઠ્યપુસ્તકની સૂચિ ખોલી શકાઈ નથી. textbook-data અને textbooks ફોલ્ડર તપાસો.'));}
}

// Original, already-published solution content. No generated diagrams or new AI answers.
const paperCache=new Map();
const escapeHTML=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function mathText(s){return escapeHTML(s).replace(/&lt;span class=&quot;frac&quot;&gt;/g,'<span class="frac">').replace(/&lt;span&gt;/g,'<span>').replace(/&lt;\/span&gt;/g,'</span>');}
function mathSteps(steps){return (steps||[]).map((s,i)=>{const t=String(s??'');return '<div class="gs-original-step"><b>'+(i+1)+'. </b>'+(/<(?:table|figure|svg|img|math)\b|^\s*<div class="tablewrap"(?=[\s>])/i.test(t)?t:mathText(t))+'</div>';}).join('');}
// Additional coordinate plots only for individually verified question/answer pairs.
// These are explanatory plots, not figures copied from the source paper.
const divisionPlots={
 'maths-2026-03-basic-expanded.html#q42':{check:'AP : PB = 2 : 7',points:[['A',-6,10,'(−6, 10)'],['P',-4,6,'(−4, 6)'],['B',3,-8,'(3, −8)']],caption:'AP : PB = 2 : 7'},
 'maths-2025-06-standard-expanded.html#q31':{check:'(7, 3)',points:[['A',4,-3,'(4, −3)'],['P',7,3,'(7, 3)'],['B',8,5,'(8, 5)']],caption:'AP : PB = 3 : 1'},
 'maths-2024-03-basic.html#q42':{check:'ત્રિભાગ બિંદુઓ',points:[['A',4,-1,'(4, −1)'],['P',2,-5/3,'(2, −5/3)'],['Q',0,-7/3,'(0, −7/3)'],['B',-2,-3,'(−2, −3)']],caption:'AP = PQ = QB'}
};
function extraDivisionPlot(q,r){
 if(!r||q.fig||q.solutionFig||/<(?:svg|img|figure|canvas)\b/i.test(JSON.stringify([q.text,q.qtable,q.steps,q.methods])))return '';
 const key=String(r.url||'').split('/').pop(),d=divisionPlots[key];if(!d||!String(q.final||'').includes(d.check))return '';
 const pts=d.points, boundX=[0,...pts.map(p=>p[1])],boundY=[0,...pts.map(p=>p[2])];
 const loX=Math.floor(Math.min(...boundX))-1,hiX=Math.ceil(Math.max(...boundX))+1,loY=Math.floor(Math.min(...boundY))-1,hiY=Math.ceil(Math.max(...boundY))+1;
 const scale=Math.min(310/(hiX-loX),230/(hiY-loY)),W=480,H=320;
 const x=v=>W/2+(v-(loX+hiX)/2)*scale,y=v=>H/2-(v-(loY+hiY)/2)*scale;
 const line=(a,b,c,e,stroke,width)=>'<line x1="'+a+'" y1="'+b+'" x2="'+c+'" y2="'+e+'" stroke="'+stroke+'" stroke-width="'+width+'"/>';
 const tx=(a,b,t,anchor='start',size=13)=>'<text x="'+a+'" y="'+b+'" text-anchor="'+anchor+'" font-size="'+size+'" fill="#193f3a" font-family="system-ui,sans-serif">'+escapeHTML(t)+'</text>';
 let svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 320" role="img" aria-label="યામ ભૂમિતિની પૂરક આકૃતિ"><rect width="480" height="320" rx="10" fill="#f5faf8"/>';
 for(let v=loX;v<=hiX;v++)svg+=line(x(v),y(loY),x(v),y(hiY),'#dbe9e3',.7);
 for(let v=loY;v<=hiY;v++)svg+=line(x(loX),y(v),x(hiX),y(v),'#dbe9e3',.7);
 svg+=line(x(loX),y(0),x(hiX),y(0),'#647b75',1.5)+line(x(0),y(loY),x(0),y(hiY),'#647b75',1.5)+tx(x(hiX)+7,y(0)+4,'X')+tx(x(0)+6,y(hiY)-5,'Y')+tx(x(0)-7,y(0)+15,'O','end');
 svg+=line(x(pts[0][1]),y(pts[0][2]),x(pts.at(-1)[1]),y(pts.at(-1)[2]),'#166b5e',3);
 pts.forEach((p,i)=>{const px=x(p[1]),py=y(p[2]);svg+='<circle cx="'+px+'" cy="'+py+'" r="5" fill="#db872a" stroke="#fff" stroke-width="1.5"/>';const anchor=i===0?'end':'start'; const dx=i===0?-8:8;const dy=(i%2===0)?-10:17;svg+=tx(px+dx,py+dy,p[0]+' '+p[3],anchor,12);});
 return '<figure class="diagram gs-extra-diagram">'+svg+'</svg><figcaption>પૂરક આકૃતિ — પ્રશ્નના આપેલા યામ અને ચકાસેલા ઉત્તર પરથી દોરેલ. '+escapeHTML(d.caption)+'</figcaption></figure>';
}
function mathMarkup(q,r){
 const options=(q.opts||[]).map(o=>'<li>'+o+'</li>').join('');
 const main='<div class="gs-original-question">'+(q.text||'')+(options?'<ol class="gs-original-options">'+options+'</ol>':'')+(q.qtable||'')+(q.after?'<p>'+q.after+'</p>':'')+'</div>';
 const refs=[q.chapterLabel,q.ref].filter(Boolean).map(escapeHTML).join(' · ');
 const methods=(q.methods||[]).map((m,i)=>'<details class="gs-original-method" open><summary>રીત '+(i+2)+' — '+escapeHTML(m.title)+'</summary>'+(m.ref?'<p class="reference">'+escapeHTML(m.ref)+'</p>':'')+mathSteps(m.steps)+(m.fig||'')+(m.solutionFig||'')+(m.final?'<p class="final">'+mathText(m.final)+'</p>':'')+'</details>').join('');
 const answer='<div class="gs-original-answer">'+(q.fig||'')+(q.solutionFig||'')+extraDivisionPlot(q,r)+mathSteps(q.steps)+(q.final?'<div class="final"><b>અંતિમ ઉત્તર: </b>'+mathText(q.final)+'</div>':'')+(refs?'<p class="reference">'+refs+'</p>':'')+(q.note?'<p class="note">'+escapeHTML(q.note)+'</p>':'')+methods+'</div>';
 return {question:main,answer};
}
function sourceURL(r){
 const url=new URL(r.url,document.baseURI),dir=new URL('papers/',document.baseURI);
 if(url.origin!==dir.origin||!url.pathname.startsWith(dir.pathname)||!url.hash)throw Error('invalid source');
 return url;
}
async function getPaper(url){
 const key=url.href.split('#')[0];
 if(!paperCache.has(key)){
  const p=fetch(key).then(r=>{if(!r.ok)throw Error('source');return r.text();}).catch(e=>{paperCache.delete(key);throw e;});
  paperCache.set(key,p);if(paperCache.size>3)paperCache.delete(paperCache.keys().next().value);
 }
 return new DOMParser().parseFromString(await paperCache.get(key),'text/html');
}
function originalMarkup(doc,r,url){
 const data=doc.querySelector('script#data[type="application/json"]');
 if(data){
  const rows=JSON.parse(data.textContent);
  const entry=Array.isArray(rows)&&rows.find(q=>String(q.n)===String(r.n));
  if(entry)return mathMarkup(entry,r);
 }
 const article=doc.getElementById(decodeURIComponent(url.hash.slice(1)));
 if(!article)throw Error('missing question');
 const q=article.querySelector('.question-text,.q-content,.qtext,.questiontext');
 const a=article.querySelector('.answer');
 if(!q||!a)throw Error('missing answer');
 // Some social science maps sit next to (not inside) the question text.
 const extras=Array.from(article.querySelectorAll('figure,svg,img,table,math,canvas')).filter(n=>{
  if(q.contains(n)||a.contains(n))return false;
  if(n.closest('figure')&&n.tagName.toLowerCase()!=='figure')return false;
  return !n.parentElement?.closest('table,svg,math');
 }).map(n=>n.outerHTML).join('');
 // Gujarati matching questions share a group heading and option table outside the article.
 const isGujarati=doc.querySelector('meta[name="subject"]')?.content?.toLowerCase()==='gujarati';
 const group=isGujarati?article.closest('.group'):null;
 const groupContext=group?Array.from(group.children).filter(n=>n.matches('h3,table.matching')).map(n=>n.outerHTML).join(''):'';
 return {question:groupContext+q.outerHTML+extras,answer:a.outerHTML};
}
function cleanOriginal(markup,url){
 const doc=new DOMParser().parseFromString('<section id="gs-clean">'+markup+'</section>','text/html'),root=doc.getElementById('gs-clean');
 // Original maps are sometimes enclosed in a button for zoom; retain the map itself.
 root.querySelectorAll('button').forEach(b=>{
  if(b.querySelector('svg,img,table,math,figure')){const wrapper=doc.createElement('div');wrapper.className=b.className;while(b.firstChild)wrapper.append(b.firstChild);b.replaceWith(wrapper);}
  else b.remove();
 });
 root.querySelectorAll('script,iframe,object,embed,form,input,select,textarea,link,meta,base,source,.answer-controls,.choose,.selectq,.select-print,.pick,.chevron').forEach(n=>n.remove());
 root.querySelectorAll('.no-print').forEach(n=>{if(n.matches('figure,svg,img,table,math')||n.querySelector('figure,svg,img,table,math'))n.classList.remove('no-print');else n.remove();});
 root.querySelectorAll('*').forEach(n=>{
  n.removeAttribute('hidden');
  if(n.tagName.toLowerCase()==='details')n.setAttribute('open','');
  for(const attr of Array.from(n.attributes)){
   if(/^on/i.test(attr.name)||['srcdoc','formaction','autofocus','contenteditable','tabindex','aria-controls','aria-expanded'].includes(attr.name.toLowerCase()))n.removeAttribute(attr.name);
   if(['src','href','xlink:href','poster'].includes(attr.name.toLowerCase())){
    const v=attr.value.trim();
    if(v.startsWith('#'))continue; // SVG markers, gradients and local references
    if(/^data:image\/(png|jpeg|jpg|gif|webp|svg\+xml);/i.test(v))continue;
    try{const u=new URL(v,url);if(u.origin===url.origin&&['http:','https:','file:'].includes(u.protocol))n.setAttribute(attr.name,u.href);else n.removeAttribute(attr.name);}catch{n.removeAttribute(attr.name);}
   }
  }
 });
 return root.innerHTML;
}
const richStyle=`
html,body{margin:0!important;padding:0!important;min-height:0!important;height:auto!important;background:#fff!important;color:#173d34!important;font-family:"Noto Sans Gujarati","Nirmala UI","Shruti",system-ui,sans-serif!important;font-size:16px!important;line-height:1.65!important;overflow-wrap:anywhere}
#gs-rich-root{display:flow-root!important;width:100%!important;max-width:100%!important;padding:14px 16px 10px!important;box-sizing:border-box!important;background:#fff!important}
#gs-rich-root *,#gs-rich-root *::before,#gs-rich-root *::after{box-sizing:border-box}
#gs-rich-root .gs-original-heading{font-size:15px;color:#17675a;font-weight:700;margin:6px 0 10px;padding:0 0 5px;border-bottom:1px solid #dcebe4}
#gs-rich-root .gs-original-question,#gs-rich-root .question-text,#gs-rich-root .q-content,#gs-rich-root .qtext,#gs-rich-root .questiontext{display:block!important;position:static!important;max-width:100%!important;margin:0 0 12px!important;white-space:normal!important;line-height:1.65!important;color:#173d34!important}
#gs-rich-root .answer,#gs-rich-root .gs-original-answer,#gs-rich-root .methodbody{display:block!important;visibility:visible!important;opacity:1!important;max-height:none!important;height:auto!important;overflow:visible!important;position:static!important;max-width:100%!important;background:white!important;color:#173d34!important;padding:0!important;margin:0!important}
#gs-rich-root .answerlabel,#gs-rich-root .answer-heading{display:none!important}
#gs-rich-root .gs-original-step{margin:.55rem 0;line-height:1.75}
#gs-rich-root .gs-original-options{padding-left:1.6em}
#gs-rich-root figure,#gs-rich-root .diagram,#gs-rich-root .svgbox,#gs-rich-root .mapfigure{display:block!important;max-width:100%!important;margin:14px auto!important;padding:8px!important;text-align:center!important;background:#fff!important;overflow:auto!important}
#gs-rich-root svg,#gs-rich-root img{max-width:100%!important;height:auto!important;display:block!important;margin:8px auto!important;overflow:visible!important}
#gs-rich-root svg[viewBox]{width:100%;max-width:680px!important}
#gs-rich-root figcaption{font-size:.88em;color:#526c62;margin-top:6px}
#gs-rich-root table{border-collapse:collapse!important;max-width:100%!important;width:auto!important;margin:10px auto!important;font-size:.94em!important}
#gs-rich-root th,#gs-rich-root td{border:1px solid #c7dcd2!important;padding:7px 9px!important;vertical-align:top!important}
#gs-rich-root th{background:#edf6f1!important;color:#173d34!important}
#gs-rich-root .tablewrap,#gs-rich-root .table-wrap,#gs-rich-root .gs-table-scroll{max-width:100%!important;overflow-x:auto!important}
#gs-rich-root .frac{display:inline-flex!important;flex-direction:column!important;vertical-align:middle!important;text-align:center!important;line-height:1.15!important;margin:0 2px}
#gs-rich-root .frac>span:first-child{border-bottom:1px solid currentColor!important;padding:0 3px 2px}
#gs-rich-root .frac>span:last-child{padding:2px 3px 0}
#gs-rich-root .reference,#gs-rich-root .reference-text,#gs-rich-root .ref{font-size:.85em;color:#476b5c}
#gs-rich-root .final{padding:8px 10px;background:#eaf6ef;border-left:3px solid #368369;margin:10px 0}
#gs-rich-root .mapopen{border:0!important;padding:0!important;background:none!important;display:block!important;width:100%!important}
#gs-rich-root details{display:block!important;max-width:100%!important}
#gs-rich-root details>summary{cursor:pointer}
@media(max-width:480px){#gs-rich-root{padding:10px!important}#gs-rich-root th,#gs-rich-root td{padding:5px!important}}
`;
function richDocument(doc,markup,url){
 const styles=Array.from(doc.querySelectorAll('style')).map(s=>s.textContent).join('\n').replace(/<\/style/gi,'<\\/style');
 // No original scripts or interactive page UI run in this isolated preview.
 const question=cleanOriginal(markup.question,url),answer=cleanOriginal(markup.answer,url);
 const csp="default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none'";
 return '<!doctype html><html lang="gu"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="'+csp+'"><style>'+styles+'\n'+richStyle+'</style></head><body><main id="gs-rich-root"><h3 class="gs-original-heading">મૂળ પ્રશ્ન</h3><div class="gs-original-question">'+question+'</div><h3 class="gs-original-heading">મૂળ સંપૂર્ણ ઉકેલ</h3><div class="gs-original-answer">'+answer+'</div></main></body></html>';
}
async function showOriginal(r,host,fallback,notice){
 if(host.dataset.state==='loading'||host.dataset.state==='done')return;
 host.dataset.state='loading';notice.textContent='મૂળ પ્રશ્ન, આકૃતિ અને સંપૂર્ણ ઉકેલ વાંચી રહ્યા છીએ…';
 try{
  const url=sourceURL(r),doc=await getPaper(url),markup=originalMarkup(doc,r,url);
  if(!host.isConnected)return;
  const frame=document.createElement('iframe');frame.className='gs-original-frame';frame.title='પ્રશ્ન '+r.n+' – મૂળ સંપૂર્ણ ઉકેલ અને આકૃતિ';frame.setAttribute('sandbox','allow-same-origin');frame.referrerPolicy='no-referrer';
  frame.addEventListener('load',()=>{
   try{
    const root=frame.contentDocument?.getElementById('gs-rich-root');if(!root)return;
    const size=()=>{if(frame.isConnected)frame.style.height=Math.max(180,Math.ceil(root.getBoundingClientRect().height)+4)+'px';};
    root.querySelectorAll('table').forEach(table=>{if(!table.parentElement?.classList.contains('gs-table-scroll')){const wrap=frame.contentDocument.createElement('div');wrap.className='gs-table-scroll';table.before(wrap);wrap.append(table);}});
    size();root.querySelectorAll('img').forEach(x=>x.addEventListener('load',size,{once:true}));
    if(typeof ResizeObserver!=='undefined'){const ob=new ResizeObserver(()=>{if(!frame.isConnected){ob.disconnect();return;}size();});ob.observe(root);}
    root.addEventListener('toggle',size,true);
   }catch{/* sandbox keeps a scrollable preview if auto-sizing is unavailable */}
   fallback.hidden=true;notice.hidden=true;
  },{once:true});
  frame.srcdoc=richDocument(doc,markup,url);
  host.replaceChildren(frame);host.dataset.state='done';
 }catch{
  host.dataset.state='failed';notice.textContent='મૂળ HTML વાંચી શકાઈ નથી. નીચે ઉપલબ્ધ લખાણનો ઉકેલ છે; આકૃતિ, કોષ્ટક અને સૂત્ર માટે મૂળ પ્રશ્નપત્રની લિંક ખોલો.';
 }
}

// New independent solutions (not a retrieved old answer).
let autoPrepared=false,activeAI=null;
function stopAI(){if(activeAI)activeAI.abort();activeAI=null;}
function drawSolverPlot(spec){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),W=360,H=280,pad=36;
 const all=Object.entries(spec).filter(([,v])=>Array.isArray(v)&&v.length===2),xs=[0,...all.map(([,v])=>v[0])],ys=[0,...all.map(([,v])=>v[1])];
 const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys),span=Math.max(maxX-minX,maxY-minY,1),scale=Math.min((W-2*pad)/span,(H-2*pad)/span);
 const x=v=>W/2+(v-(maxX+minX)/2)*scale,y=v=>H/2-(v-(maxY+minY)/2)*scale;
 const shape=(tag,attrs,content)=>{const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));if(content)n.textContent=content;svg.append(n);return n;};
 svg.setAttribute('viewBox','0 0 '+W+' '+H);svg.setAttribute('role','img');svg.setAttribute('aria-label','યામ ભૂમિતિનો આલેખ: '+all.map(([k,v])=>k+' ('+v.join(', ')+')').join('; '));svg.classList.add('gs-solver-plot');
 shape('rect',{x:1,y:1,width:W-2,height:H-2,rx:8,fill:'#fff',stroke:'#ccdcd4'});
 shape('path',{d:'M '+pad+' '+y(0)+' H '+(W-pad)+' M '+x(0)+' '+pad+' V '+(H-pad),stroke:'#607b70','stroke-width':1.2,fill:'none'});shape('text',{x:W-pad+10,y:y(0)-5,fill:'#354e45','font-size':12},'x');shape('text',{x:x(0)+6,y:pad-8,fill:'#354e45','font-size':12},'y');
 const A=spec.A,B=spec.B;if(A&&B)shape('line',{x1:x(A[0]),y1:y(A[1]),x2:x(B[0]),y2:y(B[1]),stroke:'#0b7869','stroke-width':2.5});
 for(const [name,[a,b]] of all){shape('circle',{cx:x(a),cy:y(b),r:4,fill:'#0b7869'});shape('text',{x:x(a)+(x(a)>W-90?-8:8),y:y(b)-8,'text-anchor':x(a)>W-90?'end':'start',fill:'#163b32','font-size':12},name+' ('+Number(a.toFixed(3))+', '+Number(b.toFixed(3))+')');}
 return svg;
}
function calculatedCard(data){
 const box=el('section','gs-solver-card');box.append(el('div','gs-solver-kicker','નવો ગણતરી આધારિત ઉકેલ'),el('h3','',data.title));
 const steps=el('ol','gs-solver-steps');for(const step of data.steps)steps.append(el('li','',step));box.append(steps);
 if(data.table){const wrap=el('div','gs-solver-table-wrap'),table=el('table','gs-solver-table'),head=el('thead'),row=el('tr');for(const h of data.table.headers){const cell=el('th','',h);cell.scope='col';row.append(cell);}head.append(row);table.append(head);const body=el('tbody');for(const rr of data.table.rows){const tr=el('tr');for(const cell of rr)tr.append(el('td','',String(cell)));body.append(tr);}table.append(body);wrap.append(table);box.append(wrap);}
 if(data.diagram)box.append(drawSolverPlot(data.diagram));
 box.append(el('p','gs-solver-final','અંતિમ ઉત્તર: '+data.answer),el('small','gs-solver-note','તમે આપેલી માહિતી પરથી બ્રાઉઝરમાં ગણતરી કરવામાં આવી છે. OCRથી વાંચેલી સંખ્યાઓ અને પ્રશ્ન તપાસો.'));
 return box;
}
// Distinct subject keywords outrank generic instructions such as "explain the process".
function contextTerms(query){
 const generic=new Set('પ્રક્રિયા ક્રિયા મહત્ત્વ મહત્વ સમજાવો જણાવો વર્ણવો સમજુતી કાર્ય કાર્યો ઉપયોગ ઉપયોગો લાભ લાભો કારણ કારણો પરિણામ પરિણામો પ્રકાર પ્રકારો વિશે વિગતવાર મુદ્દા ઉકેલો ઉકેલ ગણતરી દાખલો શોધો સાબિત કરો અર્થ વ્યાખ્યા માહિતી આપો write describe explain importance process define'.split(' '));
 const all=[...new Set(bookWords(query).filter(t=>t.length>=2))];
 const specific=all.filter(t=>!generic.has(t)&&!stop.has(t)&&!bookStop.has(t));return specific.length?specific:all.filter(t=>!stop.has(t)&&!bookStop.has(t));
}
function englishTerms(query){
 const generic=new Set('please answer answers question questions following given correct choose select fill blanks sentence sentences passage read write explain describe give state what when where who whom why how which did does do can could would should shall will may might must this that these those it its he she they them we you your our their about into with not have has had been being be use using find make marks mark words word meaning short long according textbook lesson unit poem grammar writing paragraph essay letter report email dialogue story'.split(' '));
 return [...new Set(tokens(query).filter(t=>t.length>=2&&!generic.has(t)&&!/^\d+$/.test(t)))];
}
function englishRank(book,query,chapter){
 const terms=englishTerms(query);
 if(!terms.length)return [];
 const wordset=s=>new Set(norm(s).split(' '));
 const match=(set,w)=>set.has(w)||set.has(w+'s')||set.has(w+'es')||(w.endsWith('s')&&set.has(w.slice(0,-1)));
 const grammar=/\b(active|passive|voice|tense|adverbs?|pronouns?|prepositions?|reported speech|direct speech|indirect speech|question tags?|frequency|manner|present perfect|process description|greetings|niceties)\b/i.test(query);
 const pages=book.pages.filter(p=>bookChapterAllowed(book,chapter,p.chapter)&&(chapter!=='other'||book.topics.some(t=>['grammar','writing'].includes(t.kind)&&t.chapter===p.chapter&&p.page>=t.page&&p.page<=t.end)));
 const corpus=pages.map(p=>({p,body:wordset(p.text),heading:wordset(p.topic),phrase:norm(p.text)}));
 const weights=terms.map(t=>[t,1+Math.log((corpus.length+1)/(1+corpus.filter(x=>match(x.body,t)).length))]);
 const phrase=terms.join(' ');
 return corpus.map(({p,body,heading,phrase:bodyPhrase})=>{
  const hits=weights.filter(([w])=>match(body,w));
  const inHeading=weights.filter(([w])=>match(heading,w));
  const topic=book.topics.find(t=>t.chapter===p.chapter&&p.page>=t.page&&p.page<=t.end&&t.kind==='grammar');
  const g=grammar&&topic?weights.filter(([w])=>match(wordset(topic.title+' '+topic.keywords),w)).length:0;
  const score=hits.reduce((v,[w,n])=>v+n,0)+inHeading.reduce((v,[w,n])=>v+n*.3,0)+g*3+(g&&topic.page===p.page?2:0)+(terms.length>1&&bodyPhrase.includes(phrase)?4:0);
  return {p,score,hits:hits.length,topicMatch:g>0};
 }).filter(x=>(x.hits>0||x.topicMatch)&&(terms.length<3||x.hits>=2||x.topicMatch)).sort((a,b)=>b.score-a.score||a.p.page-b.p.page);
}
// Grammar exercises in the textbook are separate from the older pooled grammar archive.
const sanGrammarRules={
 G1:/क्रियापद|धातु|लकार|वर्तमानकाल|भविष्यकाल|आज्ञार्थ|विध्यर्थ|नामरूप|समानार्थ|विरुद्धार्थ|स्म.{0,10}प्रयोग|विभक्ते|ક્રિયાપદ|ધાતુ|લકાર|સમાનાર્થી|વિરુદ્ધાર્થી|વર્તમાનકાળ|ભવિષ્યકાળ|વિધ્યર્થ|આજ્ઞાર્થ|નામરૂપ/u,
 G2:/विशेषण|विशेष्य|संख्यापद|વિશેષણ|વિશેષ્ય|સંખ્યાપદ/u,
 G3:/उपपद|ઉપપદ/u,
 G4:/कृदन्त|कृदंत|कृत्|क्त्वा|कृदन्तप्रकार|કૃદંત|કૃદન્ત/u,
 G5:/समास|विग्रह|સમાસ|વિગ્રહ/u,
 G6:/सन्धि|संधि|विसर्ग|સંધિ|સન્ધિ|વિસર્ગ/u
};
function rankForSubject(rows,query,chapter,subject){
 if(subject==='sanskrit'&&sanGrammarRules[chapter]){
 const filtered=rows.filter(r=>r.c.includes('0')&&sanGrammarRules[chapter].test(r.q+' '+(r.o||'')+' '+(r.a||''))&&(chapter!=='G1'||!/उपपद|ઉપપદ/.test(r.q)));
 return rank(filtered,query,'0');
 }
 return rank(rows,query,chapter);
}
function sanskritTerms(query){
 const ignore=new Set('अधोदत्तेभ्यः अधोदत्तस्य अधोदत्तम् अधोदत्तानां अधोदत्तानि अधोलिखित अधोलिखितस्य चित्वा लिखत कुरुत पूरयत वदत उत्तरम् उत्तरं प्रश्न प्रश्नस्य प्रश्नानाम् विकल्पेभ्यः दत्तेभ्यः पदस्य पाठ पाठस्य अर्थ अर्थः अनुवाद भावार्थ भावार्थः श्लोक श्लोकस्य वाक्य वाक्यम् वाक्यं शब्द शब्दस्य किम् किं कः का के कथम् कथं कुत्र कदा केन कस्य कया तत् सः सा ते च एव अपि कृपया संस्कृत સંસ્કૃત પાઠ પાઠનો પાઠમાં શ્લોક શ્લોકનો શ્લોકનું ભાવાર્થ અનુવાદ અર્થ આપો સમજાવો લખો જણાવો પ્રશ્ન ઉત્તર જવાબ નીચે આપેલ પસંદ યોગ્ય કરો કયો કઈ'.split(' '));
 return [...new Set(bookWords(query).filter(t=>t.length>=2&&!ignore.has(t)&&!/^d+$/.test(t)))];
}
function sanskritRank(book,query,chapter){
 const grammarIds=Object.keys(sanGrammarRules).filter(id=>sanGrammarRules[id].test(query));
 if(grammarIds.includes('G3')&&grammarIds.includes('G1'))grammarIds.splice(grammarIds.indexOf('G1'),1);
 const eligible=p=>bookChapterAllowed(book,chapter,p.chapter)&&((chapter&&chapter!=='0')||!grammarIds.length||grammarIds.includes(p.chapter)),pages=book.pages.filter(eligible);
 const terms=sanskritTerms(query);if(!terms.length&&!grammarIds.length)return [];
 // Treat visarga and common OCR colon substitutions consistently; keep matras.
 const canonical=t=>norm(String(t).replace(/(?<=[ऀ-ॿ]):/g,'ः'));
 const corpus=pages.map(p=>({p,body:canonical(p.text),heading:canonical(p.topic)}));
 const weights=terms.map(t=>[canonical(t),1+Math.log((corpus.length+1)/(1+corpus.filter(x=>x.body.includes(canonical(t))).length))]).filter(([t])=>t);
 const phrase=canonical(query);
 const topics=book.topics.filter(eligible).map(t=>({t,score:weights.reduce((v,[w,n])=>v+(canonical(t.title+' '+t.keywords).includes(w)?n:0),0)+(grammarIds.includes(t.chapter)?4:0)})).filter(x=>x.score>0);
 const max=Math.max(0,...topics.map(x=>x.score));
 return corpus.map(({p,body,heading})=>{
  const hits=weights.filter(([w])=>body.includes(w));
  const top=topics.find(x=>x.t.chapter===p.chapter&&x.score>=max*.65);
  const h=hits.reduce((v,[w,n])=>v+n,0);
  const score=h+(top?top.score*(p.page===top.t.page?2.5:1.2):0)+(phrase.length>=5&&body.includes(phrase)?6:0);
  return {p,score,hits:hits.length,topicMatch:!!top};
 }).filter(x=>x.score>0&&(x.topicMatch||x.hits>=Math.min(2,weights.length))).sort((a,b)=>b.score-a.score||a.p.page-b.p.page);
}
function contextRank(book,query,chapter){
 if(book.subject==='sanskrit')return sanskritRank(book,query,chapter);
 if(book.subject==='english')return englishRank(book,query,chapter);
 const terms=contextTerms(query),eligible=p=>bookChapterAllowed(book,chapter,p.chapter);
 const pages=book.pages.filter(eligible),topics=book.topics.filter(eligible);
 if(!terms.length)return [];
 const corpus=pages.map(p=>({p,body:norm(p.text),heading:norm(p.topic)}));
 const weight=t=>1+Math.log((corpus.length+1)/(1+corpus.filter(x=>x.body.includes(t)||x.heading.includes(t)).length));
 const weighted=terms.map(t=>[t,weight(t)]);
 const topicScores=topics.map(t=>({t,score:weighted.reduce((sum,[w,v])=>sum+(norm(t.title+' '+t.keywords).includes(w)?v:0),0)})).filter(x=>x.score>0);
 const maxTopic=Math.max(0,...topicScores.map(x=>x.score));
 const strong=topicScores.filter(x=>x.score>=maxTopic*.7);
 const result=corpus.map(({p,body,heading})=>{
  const hits=weighted.filter(([w])=>body.includes(w)||heading.includes(w));
  const inTopics=strong.filter(({t})=>String(t.chapter)===String(p.chapter)&&p.page>=t.page&&p.page<=(t.end||t.page));
  const specific=hits.reduce((sum,[w,v])=>sum+v*(heading.includes(w)?3:1),0);
  const boost=inTopics.reduce((m,x)=>Math.max(m,x.score),0)*5;
  return {p,score:specific+boost,topicMatch:boost>0,hits:hits.length};
 }).filter(x=>x.score>0);
 // If a subject topic is located, prioritize its explanatory page range.
 // Additional pages are only considered when no matching topic text exists.
 const inTopic=result.filter(x=>x.topicMatch&&x.p.text?.trim());
 const ranked=(inTopic.length?inTopic:result).sort((a,b)=>b.score-a.score||a.p.page-b.p.page);
 return ranked;
}
function relevantContext(book,query,chapter){
 const terms=book.subject==='english'?englishTerms(query):book.subject==='sanskrit'?sanskritTerms(query):contextTerms(query);
 const unseen=book.subject==='sanskrit'&&chapter==='-1';
 const freeWriting=unseen||book.subject==='english'&&/\b(?:write|draft|compose|prepare)\b.{0,45}\b(?:essay|letter|email|paragraph|report|notice|dialogue|story|speech)\b/i.test(query)&&! /\b(?:passage|textbook|lesson|poem|based on|given table)\b/i.test(query);
 let picked=(freeWriting?[]:contextRank(book,query,chapter)).filter(x=>x.p.text?.trim()).slice(0,3);
 if((book.subject==='gujarati'||(book.subject==='sanskrit'&&/^([1-9]|1[0-9]|20)$/.test(chapter)))&&!picked.length&&chapter){
  const available=book.pages.filter(p=>p.text?.trim()&&bookChapterAllowed(book,chapter,p.chapter));
  if(available.length){const ids=book.subject==='sanskrit'?[0,Math.min(1,available.length-1),Math.min(2,available.length-1)]:[0,Math.floor(available.length/2),available.length-1];picked=[...new Set(ids)].map(i=>({p:available[i]}));}
 }
 let budget=4300;const out=[],refs=[];
 for(const {p} of picked){
  if(budget<140)break;const raw=(book.subject==='sanskrit'?p.text.replace(/[^\S\n]+/g,' '):p.text.replace(/\s+/g,' ')).trim();
  const lower=raw.toLowerCase();let best=0,score=-1;
  const grammarStart=book.subject==='english'?lower.search(/language practice|function\s*:/):-1;
  const candidates=[...(grammarStart>=0?[grammarStart]:[]),0,...terms.flatMap(t=>{const i=lower.indexOf(t.toLowerCase());return i<0?[]:[Math.max(0,i-160)];})];
  for(const start of candidates){const sample=norm(raw.slice(start,start+950)),v=terms.filter(t=>sample.includes(t)).length;if(v>score){score=v;best=start;}}
  const n=Math.min(1350,budget-50),sample=raw.slice(best,best+n);
  if(!sample.trim())continue;
  // Put an explanatory topic before unrelated exercise/similar pages.
  out.push('[છાપેલું પાનું '+p.page+' · '+(p.topic||'')+'] '+sample);refs.push(p);budget-=sample.length+50;
 }
 let metadata='';
 if(['gujarati','english','sanskrit'].includes(book.subject)){
  const selected=book.chapters.filter(c=>chapter&&!(book.subject==='english'&&chapter==='other')&&!(book.subject==='sanskrit'&&chapter==='0')&&bookChapterAllowed(book,chapter,c.id));
  const ranked=(freeWriting?[]:contextRank(book,query,chapter)).slice(0,8);
  const ids=[...new Set([...selected.map(c=>c.id),...ranked.map(x=>x.p.chapter)])].slice(0,4);
  metadata=ids.map(id=>{const c=book.chapters.find(x=>x.id===id);return c?c.label+(c.kind?' · '+c.kind:'')+(c.author?' · '+c.author:'')+(c.function?' · '+c.function:'')+' · છાપેલા પાનાં '+c.start+'–'+c.end+(c.available===false?' (મૂળ પાનાં ઉપલબ્ધ નથી)':''):'';}).filter(Boolean).join('\n');
 }
 return {text:out.join('\n\n'),refs,metadata};
}
// Render only safe text, simple Markdown tables and a constrained process flowchart.
function flowDiagram(labels){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),width=320,height=labels.length*66;
 svg.setAttribute('viewBox','0 0 '+width+' '+height);svg.setAttribute('role','img');svg.setAttribute('aria-label',labels.join(' → '));svg.classList.add('gs-ai-flow');
 function shape(tag,attrs,txt){const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(txt)e.textContent=txt;svg.append(e);}
 labels.forEach((label,i)=>{const y=i*66+3;shape('rect',{x:8,y,width:304,height:50,rx:8,fill:'#e9f7ef',stroke:'#157868'});shape('text',{x:160,y:y+30,'text-anchor':'middle','font-size':label.length>26?11:14,fill:'#183e35'},label);if(i<labels.length-1)shape('path',{d:'M160 '+(y+50)+' v12 m-4 -5 l4 5 4 -5',stroke:'#157868',fill:'none','stroke-width':1.7});});
 return svg;
}
// Safe native MathML; no external scripts or untrusted HTML.
const mathNS='http://www.w3.org/1998/Math/MathML';
const mathSymbols={times:'×',cdot:'·',div:'÷',pm:'±',mp:'∓',le:'≤',leq:'≤',ge:'≥',geq:'≥',ne:'≠',neq:'≠',approx:'≈',equiv:'≡',infty:'∞',pi:'π',theta:'θ',alpha:'α',beta:'β',gamma:'γ',delta:'δ',Delta:'Δ',lambda:'λ',mu:'μ',sigma:'σ',Sigma:'Σ',phi:'φ',omega:'ω',Omega:'Ω',rho:'ρ',angle:'∠',triangle:'△',circ:'°',degree:'°',sum:'∑',prod:'∏',int:'∫',rightarrow:'→',to:'→',leftarrow:'←',Rightarrow:'⇒',leftrightarrow:'↔',implies:'⇒',parallel:'∥',perp:'⊥',propto:'∝',in:'∈',notin:'∉',cup:'∪',cap:'∩',emptyset:'∅',ldots:'…',cdots:'⋯',therefore:'∴',because:'∵',prime:'′',ell:'ℓ',epsilon:'ε',varepsilon:'ε',kappa:'κ',xi:'ξ',nabla:'∇',forall:'∀',exists:'∃',langle:'⟨',rangle:'⟩',lvert:'|',rvert:'|',lbrace:'{',rbrace:'}',bullet:'•',ast:'∗',longrightarrow:'⟶',uparrow:'↑',downarrow:'↓'};
function mathNode(tag,children=[],txt){const e=document.createElementNS(mathNS,tag);if(txt!=null)e.textContent=txt;if(children.length)e.append(...children);return e;}
function mathMarkup(source,display){
 let s=String(source).slice(0,12000),p=0,depth=0;
 const row=items=>mathNode('mrow',items), token=(tag,t)=>mathNode(tag,[],t);
 const skip=()=>{while(p<s.length&&/\s/.test(s[p]))p++;};
 function rawGroup(){
  skip();if(s[p]!=='{')return s[p++]||'';p++;const start=p;let count=1;
  while(p<s.length&&count){if(s[p]==='\\'){p+=Math.min(2,s.length-p);continue;}if(s[p]==='{')count++;if(s[p]==='}')count--;p++;}
  return s.slice(start,count?p:p-1);
 }
 function arg(){skip();if(p>=s.length)return row([]);if(s[p]==='{'){p++;return sequence('}');}return atom();}
 function command(){
  p++;const m=s.slice(p).match(/^[A-Za-z]+|^[^\n]/);if(!m)return token('mtext','');const c=m[0];p+=c.length;
  if(['left','right','middle','big','Big','bigg','Bigg','bigl','bigr','Bigl','Bigr'].includes(c)){skip();if(s[p]==='.') {p++;return row([]);}return atom();}
  if(['frac','dfrac','tfrac'].includes(c))return mathNode('mfrac',[arg(),arg()]);
  if(c==='sqrt'){skip();let degree=null;if(s[p]==='['){p++;degree=sequence(']');}const body=arg();return degree?mathNode('mroot',[body,degree]):mathNode('msqrt',[body]);}
  if(['text','textnormal','textrm','textbf','textit','operatorname','mbox','ce','pu'].includes(c)){const t=rawGroup().replace(/\\([{}%_$&#])/g,'$1');const n=token('mtext',t);if(c==='textbf')n.setAttribute('mathvariant','bold');return n;}
  if(['mathrm','mathbf','mathit','mathsf','mathbb','mathcal','boldsymbol','mathnormal','mathord','mathop','mathrel'].includes(c)){const a=arg();const style={mathrm:'normal',mathbf:'bold',mathit:'italic',mathsf:'sans-serif',mathbb:'double-struck',mathcal:'script',boldsymbol:'bold-italic'}[c];if(style)a.setAttribute('mathvariant',style);return a;}
  if(['overline','bar','vec','hat','widehat','tilde','dot','ddot'].includes(c)){const n=mathNode('mover',[arg(),token('mo',{overline:'¯',bar:'¯',vec:'→',hat:'^',widehat:'^',tilde:'~',dot:'˙',ddot:'¨'}[c])]);n.setAttribute('accent','true');return n;}
  if(c==='underline')return mathNode('munder',[arg(),token('mo','_')]);
  if(['overset','stackrel','underset'].includes(c)){const a=arg(),b=arg();return mathNode(c==='underset'?'munder':'mover',[b,a]);}
  if(['binom','dbinom','tbinom'].includes(c)){const f=mathNode('mfrac',[arg(),arg()]);f.setAttribute('linethickness','0');return row([token('mo','('),f,token('mo',')')]);}
  if(['quad','qquad',',',';',':','!',' '].includes(c)){const n=mathNode('mspace');n.setAttribute('width',c==='qquad'?'2em':c==='quad'?'1em':c==='!'?'0em':'.2em');return n;}
  if(['displaystyle','textstyle','scriptstyle','limits','nolimits'].includes(c))return row([]);
  if(c==='begin'||c==='end'){rawGroup();return row([]);}
  if(['sin','cos','tan','cot','sec','csc','log','ln','lim','max','min','det','exp','gcd'].includes(c)){const n=token('mi',c);n.setAttribute('mathvariant','normal');return n;}
  if(Object.hasOwn(mathSymbols,c))return token(/^\p{L}$/u.test(mathSymbols[c])?'mi':'mo',mathSymbols[c]);
  if(c==='\\')return token('mtext','  ');
  if(/^[{}%_$&#|]$/.test(c))return token('mo',c);
  return token('mtext',c);
 }
 function atom(){
  skip();if(p>=s.length)return row([]);const c=s[p++];
  if(c==='\\'){p--;return command();}
  if(c==='{')return sequence('}');
  if(c==='}'||c==='&')return token('mtext',' ');
  if(/[0-9૦-૯]/.test(c)){let n=c;while(p<s.length&&/[0-9૦-૯.]/.test(s[p]))n+=s[p++];return token('mn',n);}
  if(/[\u0a80-\u0aff\u0900-\u097f]/u.test(c)){let t=c;while(p<s.length&&/[\u0a80-\u0aff\u0900-\u097f]/u.test(s[p]))t+=s[p++];return token('mtext',t);}
  if(/\p{L}/u.test(c))return token('mi',c);
  return token('mo',c==='-'?'−':c);
 }
 function sequence(end){
  if(++depth>48)throw new Error('math depth');const items=[];
  while(p<s.length){skip();if(p>=s.length)break;if(end&&s[p]===end){p++;break;}
   const before=p;let base=atom();let sub=null,sup=null;skip();
   while(s[p]==='_'||s[p]==='^'){const type=s[p++];if(type==='_')sub=arg();else sup=arg();skip();}
   if(sub&&sup)base=mathNode('msubsup',[base,sub,sup]);else if(sub)base=mathNode('msub',[base,sub]);else if(sup)base=mathNode('msup',[base,sup]);items.push(base);if(p<=before)p++;
  }
  depth--;return row(items);
 }
 const root=mathNode('math');root.setAttribute('display',display?'block':'inline');
 try{
  if(/\\begin\{(?:aligned|align\*?|gathered|array|[pbvBV]?matrix|cases)\}/.test(s)){
   const type=s.match(/\\begin\{([^}]+)\}/)?.[1]||'';s=s.replace(/\\begin\{[^}]+\}(?:\{[lcr|]+\})?|\\end\{[^}]+\}/g,'');const lines=s.split(/\\\\(?:\[[^\]]*\])?/);const tab=mathNode('mtable');
   for(const line of lines.slice(0,30)){const tr=mathNode('mtr');for(const part of line.split('&').slice(0,20)){s=part;p=0;depth=0;tr.append(mathNode('mtd',[sequence()]));}tab.append(tr);}
   const bounds={pmatrix:['(',')'],bmatrix:['[',']'],Bmatrix:['{','}'],vmatrix:['|','|'],Vmatrix:['‖','‖'],cases:['{','']}[type];
   root.append(bounds?row([token('mo',bounds[0]),tab,token('mo',bounds[1])]):tab);
  }else root.append(sequence());
 }catch{root.replaceChildren(token('mtext',source.replace(/\\([A-Za-z]+)/g,(_,c)=>mathSymbols[c]||c).replace(/[{}]/g,'')));}
 return root;
}
function renderAIText(host,text){
 host.replaceChildren();
 const clean=String(text||'').replace(/\\([*\x60])/g,'$1').replace(/\r\n?/g,'\n');
 const lines=clean.split('\n');let pending=[];
 const inline=(node,value,level=0)=>{
  if(level>8){node.append(document.createTextNode(value));return;}
  const re=/\$\$([^$]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$([^$\n]+?)\$|\*\*([^*]+?)\*\*|__([^_]+?)__|(?<![\w*])\*([^*\n]+?)\*(?![\w*])|\x60([^\x60]+?)\x60/g;
  let last=0,m;
  while((m=re.exec(value))){
   if(m.index>last)node.append(document.createTextNode(value.slice(last,m.index)));
   if(m[1]!=null||m[2]!=null||m[3]!=null||m[4]!=null)node.append(mathMarkup(m[1]??m[2]??m[3]??m[4],false));
   else if(m[5]!=null||m[6]!=null||m[7]!=null){const b=el(m[7]!=null?'em':'strong');inline(b,m[5]??m[6]??m[7],level+1);node.append(b);}
   else node.append(el('code','',m[8]));
   last=re.lastIndex;
  }
  if(last<value.length)node.append(document.createTextNode(value.slice(last)));
 };
 const flush=()=>{
  if(!pending.length)return;const block=el('div','gs-ai-text');
  for(const line of pending){
   if(!line.trim()){block.append(el('div','gs-ai-space'));continue;}
   if(/^\s*\x60{3}(?:[\w-]+)?\s*$/.test(line)||/^\s*[-*_]{3,}\s*$/.test(line))continue;
   const heading=line.match(/^\s*#{1,6}\s+(.+)$/);
   const r=el(heading?'h4':'div',heading?'gs-ai-heading':'gs-ai-line');
   if(!heading&&/^\s*[^$]*?=(?=[^$]*\\(?:frac|dfrac|sqrt|times|left|text|sum|cdot)\b)/.test(line))r.append(mathMarkup(line.trim(),false));
   else inline(r,heading?heading[1]:line.replace(/^\s*[-*]\s+/,'• '));
   block.append(r);
  }
  host.append(block);pending=[];
 };
 const cells=l=>l.trim().replace(/^\||\|$/g,'').split(/(?<!\\)\|/).map(x=>x.trim().replace(/\\\|/g,'|'));
 const separator=l=>cells(l).every(c=>/^:?-{2,}:?$/.test(c));
 for(let i=0;i<lines.length;i++){
  const l=lines[i],trim=l.trim(),flow=trim.match(/^\[\[FLOW:\s*(.+)\]\]$/);
  if(flow){const labels=flow[1].split(/\s*->\s*/);if(labels.length>=2&&labels.length<=6&&labels.every(x=>x.length>0&&x.length<=40)){flush();host.append(flowDiagram(labels));continue;}}
  const opening=trim.startsWith('$$')?'$$':trim.startsWith('\\[')?'\\[':null;
  if(opening){
   const close=opening==='$$'?'$$':'\\]';let expression=trim.slice(opening.length);let end=expression.indexOf(close);
   if(end<0){
    // An unfinished stream or malformed delimiter must not swallow the rest of the answer.
    let j=i+1,combined=expression;
    while(j<lines.length&&j-i<=40){if(j>i+1&&!lines[j].trim())break;combined+='\n'+lines[j];const k=combined.indexOf(close);if(k>=0){expression=combined;end=k;i=j;break;}j++;}
   }
   flush();const block=el('div','gs-ai-math');block.append(mathMarkup(end>=0?expression.slice(0,end):expression,true));host.append(block);
   if(end>=0&&expression.slice(end+close.length).trim())pending.push(expression.slice(end+close.length));continue;
  }
  if(trim.startsWith('|')&&lines[i+1]?.trim().startsWith('|')&&separator(lines[i+1])){
   const head=cells(l);if(head.length>=2&&head.length<=20&&cells(lines[i+1]).length===head.length){
    flush();const wrap=el('div','gs-solver-table-wrap'),table=el('table','gs-solver-table'),thead=el('thead'),tr=el('tr');
    head.forEach(c=>{const th=el('th');th.scope='col';inline(th,c);tr.append(th);});thead.append(tr);table.append(thead);const body=el('tbody');i+=2;
    for(;i<lines.length&&lines[i].trim().startsWith('|');i++){const cs=cells(lines[i]);if(cs.length!==head.length||separator(lines[i]))break;const r=el('tr');cs.forEach(c=>{const td=el('td');inline(td,c);r.append(td);});body.append(r);}
    i--;table.append(body);wrap.append(table);host.append(wrap);continue;
   }
  }
  pending.push(l);
 }flush();
}
function cloudAIBox(subject,query,chapter,id,related=[]){
 const box=el('section','gs-solver-card gs-ai-card');
 box.append(el('h3','','ઉકેલ'));
 const button=el('button','gs-icon','ફરી પ્રયાસ કરો'),cancel=el('button','gs-icon','રોકો');button.type=cancel.type='button';button.hidden=true;cancel.hidden=true;
 const info=el('p','gs-original-status','');info.setAttribute('role','status');const content=el('div','gs-answer','');box.append(button,cancel,info,content);
 let running=false;
 async function run(){
  if(running||id!==seq||!box.isConnected)return;
  if(query.length>2000){info.textContent='એક વખતમાં એક સ્પષ્ટ પ્રશ્ન, 2000 અક્ષર સુધી આપો.';return;}
  stopAI();const controller=new AbortController();activeAI=controller;running=true;button.disabled=true;button.hidden=true;cancel.hidden=false;content.replaceChildren();info.textContent='સંબંધિત પાઠ્યપુસ્તક અંશ શોધી રહ્યા છીએ…';
  cancel.onclick=()=>controller.abort();
  const valid=()=>id===seq&&box.isConnected&&!controller.signal.aborted;
  try{
   let ctx={text:'',refs:[]};if(Object.hasOwn(bookLabels,subject))try{ctx=relevantContext(await getBook(subject),query,chapter);}catch{}
   if(!valid())return;
   // Only selected excerpts; related archived questions are not treated as the exact answer.
   let referenceText=ctx.text?'પાઠ્યપુસ્તક OCR અંશો (સંપૂર્ણ પુસ્તક નહીં):\n'+ctx.text:'પાઠ્યપુસ્તકનો સંબંધિત OCR અંશ મળ્યો નથી.';
   if(ctx.metadata)referenceText+='\n\nપાઠ્યપુસ્તકની ચકાસેલી અનુક્રમણિકા (માત્ર શીર્ષક/લેખક/પાનાં; મૂળ પાઠનું લખાણ નથી):\n'+ctx.metadata;
   if(!ctx.text&&related.length){const old=related.slice(0,2).map(r=>'જૂનો સંબંધિત પ્રશ્ન (અલગ હોઈ શકે): '+String(r.q||'').slice(0,300)+'\nઉકેલનો અંશ: '+String(r.a||'').slice(0,500)).join('\n');referenceText+='\n'+old;}
   const model=await import('./cloud-ai.mjs?v=10.1');
   if(!valid())return;
   info.textContent='ઉકેલ તૈયાર થઈ રહ્યો છે…';
   const live=el('div','gs-ai-live','');content.append(live);let lastPaint=0;
   const chapterName=cache.get(subject)?.chapters?.find(c=>c.id===chapter)?.label||chapter;
   const answer=await model.generate({subject,question:query,chapter:chapterName,marks:query.match(/(\d+)\s*(?:ગુણ|marks?|अङ्क|अंक)/i)?.[1]||'',context:referenceText.slice(0,5000)},text=>{if(valid()){if(Date.now()-lastPaint>=250){const complete=text.lastIndexOf('\n');if(complete>=0)renderAIText(live,text.slice(0,complete));lastPaint=Date.now();}info.textContent='જવાબ લખાઈ રહ્યો છે…';}},controller.signal);
   if(!valid())return;
   renderAIText(content,answer.text);
   info.textContent=answer.truncated?'જવાબ અધૂરો હોઈ શકે. ફરી પ્રયાસ કરો અથવા પાઠ્યપુસ્તક તપાસો.':'';button.hidden=!answer.truncated;
   if(ctx.refs.length){const details=el('details','gs-result-book-source');details.append(el('summary','','પાઠ્યપુસ્તક સંદર્ભો (ચકાસો)'));for(const p of ctx.refs){const a=el('a','gs-link','છાપેલું પાનું '+p.page+' ↗');a.href=bookSource({...p,subject})+'#page='+p.chapterPage;a.target='_blank';a.rel='noopener';details.append(a);}content.append(details);}
   else content.append(el('p','gs-solver-note','આ જવાબ માટે પાઠ્યપુસ્તકનો સંદર્ભ મળ્યો નથી; મૂળ પુસ્તકથી ચકાસવો.'));
  }catch(e){if(id===seq&&box.isConnected){button.hidden=false;info.textContent=controller.signal.aborted?'પ્રક્રિયા રોકી છે. અધૂરો જવાબ ચકાસ્યા વિના ન વાપરો.':String(e?.message||'ઉકેલ સેવા ઉપલબ્ધ નથી.').replace(/Cloudflare AI|AI સેવા|AI/g,'ઉકેલ સેવા').slice(0,220)+' તૈયાર ઉકેલો નીચે શોધી શકો છો.';}}
  finally{running=false;if(activeAI===controller)activeAI=null;button.disabled=false;cancel.hidden=true;if(controller.signal.aborted&&id===seq&&box.isConnected){button.hidden=false;info.textContent='પ્રક્રિયા રોકી છે. અધૂરો જવાબ ચકાસ્યા વિના ન વાપરો.';}}
 }
 button.onclick=run;
 return {box,run};
}
function insertCloudAI(subject,query,chapter,id,related=[]){
 const item=cloudAIBox(subject,query,chapter,id,related);results.append(item.box);
 item.run();
}

function renderMore(){
 const end=Math.min(shown+8,matches.length),d=cache.get(sub.value),old=results.querySelector('.gs-more');if(old)old.remove();
 for(;shown<end;shown++){
  const r=matches[shown],box=el('details','gs-match'),summary=el('summary','',r.q);
  const names=r.c.map(x=>d.chapters.find(c=>c.id===x)?.label).filter(Boolean).join(' / ');
  summary.append(el('span','gs-meta',r.src+' • પ્રશ્ન '+r.n+(names?' • '+names:'')));box.append(summary);
  const notice=el('div','gs-original-status',''),host=el('div','gs-original-host','');
  notice.setAttribute('role','status');
  const answer=(r.o?'વિકલ્પો:\n'+r.o+'\n\n':'')+'ઉકેલ:\n'+r.a+(r.ref?'\n\nસંદર્ભ: '+r.ref:'');
  const fallback=el('div','gs-answer',answer);
  box.append(notice,host,fallback);
  const a=el('a','gs-link','મૂળ પ્રશ્નપત્રમાં ઉકેલ જુઓ ↗');a.href=r.url;a.target='_blank';a.rel='noopener';box.append(a);
  const subject=sub.value,bookChapter=ch.value||(r.c.length===1?r.c[0]:'');
  if(Object.hasOwn(bookLabels,subject)){
   addVerifiedBookRef(box,r);
   const btn=el('button','gs-icon','અન્ય સંબંધિત પાઠ્યપુસ્તક સંદર્ભ જુઓ');btn.type='button';
   const local=el('section','gs-result-book-source');btn.onclick=()=>{const id=seq;const q=r.q+' '+(r.ref||'');appendBookResults(subject,q,bookChapter,id,local,false);};box.append(btn,local);
  }
  const load=()=>{if(box.open)showOriginal(r,host,fallback,notice);};box.addEventListener('toggle',load);
  results.insertBefore(box,results.querySelector('.gs-book-section'));if(shown===0&&question.value.trim()&&autoPrepared){box.open=true;load();}
 }
 if(shown<matches.length){const b=el('button','gs-icon gs-more','વધુ પરિણામો જુઓ');b.type='button';b.onclick=renderMore;results.insertBefore(b,results.querySelector('.gs-book-section'));}
}
form.addEventListener('submit',async e=>{
 e.preventDefault();if(busy)return;if(!sub.value){sub.focus();say('વિષય પસંદ કરો.');return;}
 if(!question.value.trim()&&!ch.value){say('પ્રશ્ન લખો અથવા પ્રકરણ પસંદ કરો.');question.focus();return;}
 stopAI();const id=++seq,query=question.value,chapter=ch.value,subject=sub.value;results.replaceChildren();say('ઉકેલ અને સંદર્ભ શોધી રહ્યા છીએ…');
 const calculated=window.GyanSolver?.solve(subject,query)||null;autoPrepared=false;
 if(calculated)results.append(calculatedCard(calculated));
 try{
  const d=await getData(subject);if(id!==seq)return;matches=rankForSubject(d.rows,query,chapter,subject);shown=0;say('');
  const strictText=t=>String(window.GyanSolver?.clean(t)||t).replace(/\s+/g,' ').trim().toLowerCase();
  const exact=!!(query.trim()&&matches.length&&(/\d|[૦-૯]|[+−=]/.test(query)?strictText(matches[0].q)===strictText(query):norm(matches[0].q)===norm(query)));
  autoPrepared=!calculated&&exact;
  if(query.trim()&&!calculated&&!exact)insertCloudAI(subject,query,chapter,id,matches);
  if(['gujarati','english','sanskrit'].includes(subject)&&d.paperIndexReady===false)results.append(el('p','gs-book-note','જૂનાં પ્રશ્નપત્રોની સૂચિ અત્યારે ઉપલબ્ધ નથી; પાઠ્યપુસ્તક અને નવો ઉકેલ ચાલુ છે.'));
  if(matches.length){results.append(el('div','gs-results-head',query.trim()?(exact?'જૂના પ્રશ્નપત્રમાં ચોક્કસ લખાણનો મેળ':'સંબંધિત જૂના ઉકેલો (આ પ્રશ્નનો જવાબ હોવાની ખાતરી નથી)'):'પ્રકરણના પ્રશ્નો અને ઉકેલો'));renderMore();}
  else results.append(el('p','gs-results-head','જૂનાં પ્રશ્નપત્રોમાં ચોક્કસ મેળ મળ્યો નથી.'));

  if(Object.hasOwn(bookLabels,subject)&&(query.trim()||chapter)){
   const section=el('section','gs-book-section');results.append(section);
   // A complete prepared solution is the primary result, even when OCR mentions a table.
   // Keep concept-only section-formula lookups working as before.
   const terms=bookWords(query);
   const conceptQuery=subject==='maths'&&terms.length<=3&&/(વિભાજન|ત્રિભાગ|મધ્યબિંદુ|section formula)/iu.test(query);
   const strong=matches.some(r=>{const q=norm(r.q),n=norm(query);return q===n||(n.length>=8&&q.includes(n))||(terms.length>=3&&terms.filter(t=>q.includes(t)).length/terms.length>=.9);});
   if(!calculated&&(!matches.length||conceptQuery)){await appendBookResults(subject,query,chapter,id,section,true);}
   else if(!calculated&&(!query.trim()||(!strong&&!verifiedBookRefs[matches[0]?.url]))){await appendBookResults(subject,query,chapter,id,section,false);}
   else{
    const b=el('button','gs-icon','પાઠ્યપુસ્તકના અન્ય સંદર્ભો જુઓ (વૈકલ્પિક)');b.type='button';
    b.onclick=()=>appendBookResults(subject,query,chapter,id,section,false);section.append(b);
   }
  }else if(!matches.length){results.append(el('p','gs-original-status','બીજા શબ્દોથી શોધો અથવા પ્રકરણનો ફિલ્ટર દૂર કરો. આ વિષયની પાઠ્યપુસ્તક સૂચિ હજી જોડાઈ નથી.'));}
 }catch{if(id!==seq)return;say('પ્રશ્નપત્રની સૂચિ ખોલી શકાઈ નથી.');if(query.trim()&&!calculated&&!results.querySelector('.gs-ai-card'))insertCloudAI(subject,query,chapter,id);if(!calculated&&Object.hasOwn(bookLabels,subject)&&!results.querySelector('.gs-book-section')){const section=el('section','gs-book-section');results.append(section);await appendBookResults(subject,query,chapter,id,section,false);}}
});
function menu(open){$('attach-menu').hidden=!open;$('plus').setAttribute('aria-expanded',String(open));}
$('plus').onclick=()=>menu($('attach-menu').hidden);
document.addEventListener('click',e=>{if(!e.target.closest('.gs-attach-wrap'))menu(false);});
document.addEventListener('keydown',e=>{if(e.key==='Escape')menu(false);});
function ready(){if(!sub.value){say('ફાઇલ અથવા અવાજ વાપરતાં પહેલાં વિષય પસંદ કરો.');sub.focus();return false;}if(busy){say('ફાઇલ વાંચવાનું પૂરું થાય ત્યાં સુધી રાહ જુઓ.');return false;}return true;}
function choose(accept){menu(false);if(!ready())return;$('file').accept=accept;$('file').click();}
$('img-btn').onclick=()=>choose('image/*');$('pdf-btn').onclick=()=>choose('.pdf,application/pdf');
function appendText(t){t=t.trim();if(t)question.value=(question.value.trim()?question.value.trim()+'\n':'')+t.slice(0,Math.max(0,20000-question.value.length-1));}
function setBusy(v){busy=v;submit.disabled=v;sub.disabled=v;ch.disabled=v||!sub.value;$('plus').disabled=v;$('mic').disabled=v;}
function script(){if(!loadScript)loadScript=new Promise((resolve,reject)=>{if(window.Tesseract)return resolve();const sc=document.createElement('script');sc.src='study-assets/tesseract.min.js';sc.onload=resolve;sc.onerror=()=>{loadScript=null;reject(Error('OCR library'));};document.head.append(sc);});return loadScript;}
const asset=p=>new URL('study-assets/'+p,document.baseURI).href;
async function recognize(image,s){await script();const langs=s==='sanskrit'?['san','guj','eng']:s==='english'?['eng','guj']:['guj','eng'];const lang=langs.join('+');if(!ocrWorker||lang!==ocrLang){if(ocrWorker)await ocrWorker.terminate();ocrWorker=null;ocrWorker=await Tesseract.createWorker(langs,1,{workerPath:asset('worker.min.js'),corePath:'https://cdn.jsdelivr.net/npm/tesseract.js-core@7.0.0',cacheMethod:'none',logger:m=>{if(m.status==='recognizing text')say('ફોટામાંથી લખાણ વાંચી રહ્યા છીએ… '+Math.round(m.progress*100)+'%');}});ocrLang=lang;}return (await ocrWorker.recognize(image)).data.text;}
async function pdfText(f,s){const p=await import('./study-assets/pdf.min.mjs');p.GlobalWorkerOptions.workerSrc=asset('pdf.worker.min.mjs');const job=p.getDocument({data:new Uint8Array(await f.arrayBuffer()),isEvalSupported:false,stopAtErrors:false});let out=[];try{const doc=await job.promise;const limit=Math.min(doc.numPages,8);for(let i=1;i<=limit;i++){say('PDF પાનું '+i+' / '+limit+' વાંચી રહ્યા છીએ…');const pg=await doc.getPage(i), content=await pg.getTextContent();let t=content.items.map(x=>x.str||'').join(' ');if(t.replace(/\s/g,'').length<20||(!/[\p{L}]/u.test(t))){const vp=pg.getViewport({scale:1.8}),cv=document.createElement('canvas');cv.width=Math.ceil(vp.width);cv.height=Math.ceil(vp.height);await pg.render({canvas:cv,canvasContext:cv.getContext('2d'),viewport:vp}).promise;t=await recognize(cv,s);cv.width=cv.height=0;}out.push(t);pg.cleanup();}return {text:out.join('\n'),truncated:doc.numPages>limit};}finally{await job.destroy();}}
async function releaseOCR(){const w=ocrWorker;ocrWorker=null;ocrLang='';if(w)try{await w.terminate();}catch{}}
async function readFile(f){if(!f||!ready())return;if(f.size>12*1024*1024){say('મહત્તમ ફાઇલ 12 MB. નાની ફાઇલ પસંદ કરો.');return;}const id=++activeFileSeq,s=sub.value;setBusy(true);label.textContent='ફાઇલ વાંચી રહ્યા છીએ…';say('ફાઇલનું લખાણ વાંચી રહ્યા છીએ…');try{let r;if(f.type==='application/pdf'||/\.pdf$/i.test(f.name))r=await pdfText(f,s);else if(f.type.startsWith('image/'))r={text:await recognize(f,s)};else throw Error('unsupported');if(id!==activeFileSeq)return;if(r.text.trim()){appendText(r.text);say('લખાણ વાંચ્યું. જરૂરી સુધારો કરીને શોધો.'+(r.truncated?' PDFનાં પ્રથમ 8 પાનાં જ વાંચ્યાં.':''));label.textContent='લખાણ તૈયાર';question.focus();}else{label.textContent='';say('સ્પષ્ટ લખાણ મળ્યું નથી. વધુ સ્પષ્ટ ફોટો અથવા લખાણ આપો.');}}catch(e){if(id===activeFileSeq){label.textContent='';say('ફાઇલ વાંચી શકાઈ નથી. ઇન્ટરનેટ, ફાઇલ પ્રકાર અથવા ફોટાની સ્પષ્ટતા તપાસો; પ્રશ્ન ટાઇપ કરી શકો છો.');}}finally{await releaseOCR();if(id===activeFileSeq)setBusy(false);}}
for(const inp of [$('file'),$('capture')])inp.onchange=()=>{const f=inp.files?.[0];inp.value='';if(f)readFile(f);};
function closeCamera(){if(stream){stream.getTracks().forEach(x=>x.stop());stream=null;}$('video').srcObject=null;if($('camera').open)$('camera').close();}
$('cam-btn').onclick=async()=>{menu(false);if(!ready())return;if(/Android|iPhone|iPad/i.test(navigator.userAgent)||!navigator.mediaDevices?.getUserMedia||!$('camera').showModal){$('capture').click();return;}try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});$('video').srcObject=stream;$('camera').showModal();}catch{say('કેમેરાની મંજૂરી મળી નથી. ફોટો ફાઇલ પસંદ કરો.');$('capture').click();}};
$('cam-close').onclick=closeCamera;$('camera').addEventListener('cancel',closeCamera);$('camera').addEventListener('close',closeCamera);
$('snap').onclick=()=>{const v=$('video');if(!v.videoWidth){say('કેમેરો તૈયાર થવા દો.');return;}const cv=document.createElement('canvas');cv.width=v.videoWidth;cv.height=v.videoHeight;cv.getContext('2d').drawImage(v,0,0);cv.toBlob(b=>{closeCamera();if(b)readFile(new File([b],'camera.jpg',{type:'image/jpeg'}));cv.width=cv.height=0;},'image/jpeg',.9);};
$('mic').onclick=()=>{if(recognition){recognition.stop();return;}if(!ready())return;const SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR){say('આ બ્રાઉઝરમાં અવાજથી લખાણની સુવિધા નથી. પ્રશ્ન ટાઇપ કરો.');return;}if(!confirm('અવાજ ઓળખવા બહારની સેવાનો ઉપયોગ થઈ શકે છે. ચાલુ રાખવું છે?'))return;const r=new SR();recognition=r;r.lang=sub.value==='english'?'en-IN':sub.value==='sanskrit'?'hi-IN':'gu-IN';r.interimResults=false;r.continuous=false;r.onresult=e=>{appendText(Array.from(e.results).map(x=>x[0].transcript).join(' '));say('બોલેલું લખાણ તપાસો અને પછી શોધો.');};r.onerror=()=>say('અવાજ ઓળખી શકાયો નથી. ફરી પ્રયત્ન કરો અથવા ટાઇપ કરો.');r.onend=()=>{recognition=null;$('mic').setAttribute('aria-pressed','false');};try{r.start();$('mic').setAttribute('aria-pressed','true');say('હવે પ્રશ્ન બોલો…');}catch{recognition=null;say('માઇક્રોફોન શરૂ થઈ શક્યો નથી.');}};
$('clear').onclick=()=>{if(busy){say('ફાઇલ વાંચવાનું પૂરું થાય પછી નવી શોધ કરો.');return;}if(recognition)recognition.abort();closeCamera();stopAI();++seq;submit.disabled=false;question.value='';label.textContent='';sub.value='';ch.replaceChildren(selectOption('','પ્રથમ વિષય પસંદ કરો'));ch.disabled=true;results.replaceChildren();say('');sub.focus();};window.addEventListener('pagehide',()=>{if(recognition)recognition.abort();closeCamera();releaseOCR();});
})();


