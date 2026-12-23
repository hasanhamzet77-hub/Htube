// BIBLIOTECA — decodorul de diacritice: repară literele românești care ies greșit din unele PDF-uri
// (fonturi vechi „ºi/þ/ã”, text stricat „È™/Äƒ”, sedilă în loc de virgulă „ş/ţ”, accente separate „s ¸i”, „˘a”).
// Pe lângă reparațiile automate, fiecare carte poate avea propria „cheie”: semnul ciudat → litera corectă.
(function(){
const e=s=>String(s??"").replace(/[&<>"]/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[m]));
const MOJI=[["È™","ș"],["È›","ț"],["Èš","Ț"],["È˜","Ș"],["Äƒ","ă"],["Ä‚","Ă"],["Ã®","î"],["ÃŽ","Î"],["Ã¢","â"],["Ã‚","Â"],["ÅŸ","ș"],["Å£","ț"],["Åž","Ș"],["Å¢","Ț"],["Ä\u0083","ă"],["Ã®","î"]];
const LEG={"º":"ș","ª":"Ș","þ":"ț","Þ":"Ț","ã":"ă","Ã":"Ă"};
const RO_WORDS=/(^|[^\p{L}])(s[ãa]|c[ãa]|pentru|este|care|într|dintr|ºi|şi|și|nu|mai|sunt|fost)(?=[^\p{L}]|$)/iu;
const OK=new Set([..."ăâîșțĂÂÎȘȚ„”“‘’«»–—…•·°§©®¹²³⁴⁵⁶⁷⁸⁹⁰₀₁₂₃éèêëàáâäöüçñíóúôõÉÈÀÁÖÜÇ×÷±€£$"]);

function auto(s){
  if(!s)return s;
  let t=String(s);
  if(/[ÃÄÅÈ]/.test(t))for(const [a,b] of MOJI)t=t.split(a).join(b);
  // accente puse separat (din PDF-uri făcute cu LaTeX): „s ¸i” → „și”, „˘a” / „a˘” → „ă”, „ˆı” → „î”
  if(/[¸˛˘ˆ̧̦̆̂]/.test(t)){
    t=t.replace(/([sStT])\s?[¸˛]/g,(m,c)=>({s:"ș",S:"Ș",t:"ț",T:"Ț"})[c]).replace(/[¸˛]\s?([sStT])/g,(m,c)=>({s:"ș",S:"Ș",t:"ț",T:"Ț"})[c])
       .replace(/˘\s?([aA])/g,(m,c)=>c==="a"?"ă":"Ă").replace(/([aA])\s?˘/g,(m,c)=>c==="a"?"ă":"Ă")
       .replace(/ˆ\s?([ıiIaA])/g,(m,c)=>({ı:"î",i:"î",I:"Î",a:"â",A:"Â"})[c]).replace(/([ıaA])\s?ˆ/g,(m,c)=>({ı:"î",a:"â",A:"Â"})[c])
       .replace(/([sStT])[̧̦]/g,(m,c)=>({s:"ș",S:"Ș",t:"ț",T:"Ț"})[c]);
  }
  // semne invizibile din PDF (cratimă moale, spații de lățime zero) care rup cuvintele
  if(/[\u00AD\u200B-\u200D\u2060\uFEFF]/.test(t))t=t.replace(/[\u00AD\u200B-\u200D\u2060\uFEFF]/g,"");
  if(/[\uFB00-\uFB06]/.test(t))t=t.replace(/[\uFB00-\uFB06]/g,c=>c.normalize("NFKC"));
  t=t.normalize("NFC");
  // fonturi românești vechi: „ºi”, „þ”, „sã” (numai când semnele stau lipite de litere, în text românesc)
  if(/[ºªþÞ]/.test(t)&&/\p{L}[ºªþÞ]|[ºªþÞ]\p{L}/u.test(t))t=t.replace(/[ºªþÞãÃ]/g,c=>LEG[c]);
  else if(/[ãÃ]/.test(t)&&RO_WORDS.test(t))t=t.replace(/[ãÃ]/g,c=>LEG[c]);
  // forma corectă românească: virgulă dedesubt, nu sedilă
  t=t.replace(/[şţŞŢ]/g,c=>({"ş":"ș","ţ":"ț","Ş":"Ș","Ţ":"Ț"})[c]);
  if(/ı/.test(t))t=t.replace(/ı/g,"i");
  return t;
}
function fix(s,map,wmap,wrep){
  let t=String(s??"");
  if(map)for(const k of Object.keys(map))if(map[k]!=null&&t.includes(k))t=t.split(k).join(map[k]);
  t=auto(t);
  if(wmap)t=words(t,wmap);
  // corecturile făcute de tine: exact bucata de text pe care ai atins-o (merge și când cuvântul are semne invizibile în el)
  if(wrep)for(const k of Object.keys(wrep))if(k&&t.includes(k)){const esc=k.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
    t=t.replace(new RegExp(`(?<![\\p{L}])${esc}(?![\\p{L}])`,"gu"),wrep[k])}
  return t;
}
// ── cuvinte cu litere lipsă (de ex. „ie” în loc de „fie”, „oarte” în loc de „foarte”) ──
// înlocuiri cuvânt cu cuvânt, păstrând literele mari
const caseAs=(tok,r)=>tok.length>1&&tok===tok.toUpperCase()?r.toUpperCase():tok[0]!==tok[0].toLowerCase()?r[0].toUpperCase()+r.slice(1):r;
// cuvintele scurte lipite cu cratimă („i-a”, „s-a”, „n-am”) nu se ating
const clitic=(t,i,len)=>t[i+len]==="-"||t[i-1]==="-";     // „dintr-o”, „spunându-și”, „i-a”: părți de cuvinte legate, nu se ating
function words(t,wmap){return t.replace(/\p{L}+/gu,(tok,i)=>{const r=wmap[tok.toLowerCase()];if(!r||clitic(t,i,tok.length))return tok;
  let o=caseAs(tok,r);const before=t.slice(0,i).trimEnd();if(o[0]===o[0].toLowerCase()&&(!before||/[.!?…„"»—]$/.test(before)))o=o[0].toUpperCase()+o.slice(1);return o})}
let DICT=null;
// lista de cuvinte românești, ordonate după cât de des apar (FrequencyWords, Hermit Dave, CC BY-SA 4.0)
async function dict(){
  if(DICT)return DICT;
  const r=await fetch("ro-words.txt");if(!r.ok)throw new Error("Nu am putut încărca dicționarul");
  const L=(await r.text()).split("\n"),m=new Map();L.forEach((w,i)=>{if(w&&!m.has(w))m.set(w,i)});
  DICT=m;return m;
}
// ligaturile tipografice care se pierd des din PDF-uri: fi, fl, ff, ti, tt, tf, ft…
// dicționarul are ~140.000 de forme; primele 45.000 (cele mai folosite) sunt „sigur corecte”,
// restul contează ca reale doar dacă nu există un cuvânt foarte apropiat de 20 de ori mai des întâlnit
const CORE=45000;
const ALPHA=[..."abcdefghijklmnopqrstuvwxyzăâîșț"],PAIRS=["fi","fl","ff","ft","ffi","ffl","ti","tt","tf","tti","tz","th","ct","st","fj","fb","fh","fk"],PSET=new Set(PAIRS);
// caută ce literă lipsește de obicei din cuvintele necunoscute ale cărții
function analyze(texts,D){
  const cnt=new Map();
  for(const t0 of texts){const t=String(t0);for(const m of t.matchAll(/\p{L}+/gu)){const w=m[0].toLowerCase();if(w.length>24||clitic(t,m.index,w.length))continue;cnt.set(w,(cnt.get(w)||0)+1)}}
  const total=[...cnt.values()].reduce((a,b)=>a+b,0);
  const unk=[...cnt.entries()].filter(([w])=>w.length>1&&(!D.has(w)||D.get(w)>=CORE)&&!/\d/.test(w));
  const by=new Map();         // literă → [{w,c,n}]
  for(const [w,n] of unk){
    const best=new Map(),rw=D.has(w)?D.get(w):1e9;
    for(const ins of [...ALPHA,...PAIRS])for(let i=0;i<=w.length;i++){const c=w.slice(0,i)+ins+w.slice(i),r=D.get(c);
      if(r!=null&&r*20<rw&&(!best.has(ins)||r<best.get(ins).r))best.set(ins,{c,r})}
    for(const [ins,{c,r}] of best){if(!by.has(ins))by.set(ins,[]);by.get(ins).push({w,c,n,r})}
  }
  const unkN=unk.reduce((a,[,n])=>a+n,0);
  const letters=[...by.entries()].map(([k,L])=>({k,n:L.reduce((a,x)=>a+x.n,0),types:L.length})).sort((a,b)=>b.n-a.n);
  return {cnt,by,letters,total,unkN};
}
// înlocuirile pentru literele alese: necunoscute + cuvinte rare care sunt aproape sigur forma stricată a unuia foarte des întâlnit
function plan(A,D,keys){
  const out=new Map();
  for(const k of keys)for(const x of A.by.get(k)||[]){const o=out.get(x.w);if(!o||x.r<o.r)out.set(x.w,{w:x.w,c:x.c,n:x.n,r:x.r,k})}
  // cuvinte care există, dar în cartea asta apar mult prea des față de forma întreagă („ie” de 200 de ori, „fie” niciodată)
  for(const [w,n] of A.cnt){if(out.has(w)||!D.has(w)||n<2)continue;const rw=D.get(w);
    for(const k of keys)for(let i=0;i<=w.length;i++){const c=w.slice(0,i)+k+w.slice(i),r=D.get(c);if(r==null||r>=rw)continue;
      const nc=A.cnt.get(c)||0,lang=(r+50)/(rw+50),obs=n/(nc+.5);
      if((obs>=6*lang&&nc<n)||(r<2500&&rw>40*(r+50)))if(!out.has(w)||r<out.get(w).r)out.set(w,{w,c,n,r,k,rare:1})}}
  return [...out.values()].sort((a,b)=>b.n-a.n);
}
// literele alese automat: doar cele care repară multe cuvinte des folosite (în cărțile curate sub 1‰, în cele stricate 1–20‰)
function choose(A){
  const C=[...A.by.entries()].map(([k,L])=>({k,c:L.filter(x=>x.r<2000).reduce((a,x)=>a+x.n,0)})).sort((a,b)=>b.c-a.c);
  if(!C.length)return [];const top=C[0].c;
  // ligaturile (două litere deodată) aproape niciodată nu repară din întâmplare, așa că le ajunge un prag mai mic
  return C.filter(x=>PSET.has(x.k)?(x.c>=5&&x.c/A.total>=.0002):(x.c>=12&&x.c/A.total>=.001&&x.c>=top*.3)).slice(0,6).map(x=>x.k);
}
// un semn ciudat (ex. o ligatură „fi” fără literă): încercăm înlocuiri și păstrăm pe cea care dă cuvinte din dicționar
const CANDS=["fi","fl","ff","ffi","ffl","ft","ti","tt","tf","f","ă","â","î","ș","ț","t","i","a","s","e",""];
function guessChar(ch,texts,D){
  const esc=ch.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"),re=new RegExp(`[\\p{L}${esc}]+`,"gu"),toks=new Map();
  for(const t of texts)for(const m of String(t).match(re)||[])if(m.includes(ch)&&m.length>1)toks.set(m.toLowerCase(),(toks.get(m.toLowerCase())||0)+1);
  const N=[...toks.values()].reduce((a,b)=>a+b,0);if(N<5)return null;
  const sc=CANDS.map(c=>({c,s:[...toks].reduce((a,[w,n])=>a+(D.has(w.split(ch).join(c))?n:0),0)})).sort((a,b)=>b.s-a.s);
  return sc[0].s>=N*.6&&sc[0].s>=1.5*(sc[1].s||0)+1?{to:sc[0].c,hit:sc[0].s/N}:null;
}
// ── SCANNERUL: găsește cuvintele fără sens și caută cele mai apropiate cuvinte românești ──
// tipuri de reparații, de la cele mai sigure la cele mai nesigure
const TPEN={dia:0,orto:.2,lig:.4,ins:1.6,del:2.2,tra:2.2,sub:2.6,ins2:3.2};
const OLD={"sînt":"sunt","sîntem":"suntem","sînteți":"sunteți","sîntеti":"sunteți"};
const DIA={a:["ă","â"],i:["î"],s:["ș"],t:["ț"]};
let SRT=null;const rev=x=>[...x].reverse().join("");
function near2(w,D,add){
  if(!SRT||SRT.D!==D){const a=[...D.keys()].sort((x,y)=>x<y?-1:1),b=[...D.keys()].map(rev).sort((x,y)=>x<y?-1:1);SRT={D,a,b}}
  const L=w.length,AS=new Set(ALPHA);
  const range=(A,pre,fn)=>{let lo=0,hi=A.length;while(lo<hi){const k=(lo+hi)>>1;A[k]<pre?lo=k+1:hi=k}for(;lo<A.length&&A[lo].startsWith(pre);lo++)if(A[lo].length===L+2)fn(A[lo])};
  const ok=c=>{for(let i=0;i<=L;i++)if(c.startsWith(w.slice(0,i))&&c.endsWith(w.slice(i))&&AS.has(c[i])&&AS.has(c[i+1])){add(c,"ins2");return}};
  const h=L>>1;range(SRT.a,w.slice(0,h),ok);range(SRT.b,rev(w.slice(h)),x=>ok(rev(x)));
}
function gen(w,D){
  const out=new Map(),add=(c,t)=>{if(c===w||!D.has(c))return;const r=D.get(c),o=out.get(c);if(!o||TPEN[t]<TPEN[o.t])out.set(c,{c,r,t})};
  // diacritice lipsă: sa → să, inca → încă, stiu → știu
  const pos=[...w].map((ch,i)=>DIA[ch]?i:-1).filter(i=>i>=0).slice(0,7);
  const rec=(i,cur)=>{if(i===pos.length){add(cur,"dia");return}const p=pos[i];rec(i+1,cur);for(const d of DIA[w[p]])rec(i+1,cur.slice(0,p)+d+cur.slice(p+1))};
  rec(0,w);
  // scrierea veche: î în interiorul cuvântului → â (vîntul → vântul), sînt → sunt
  if(OLD[w])add(OLD[w],"orto");else if(/.î./.test(w))add(w[0]+w.slice(1,-1).replace(/î/g,"â")+w.slice(-1),"orto");
  for(let i=0;i<=w.length;i++){
    for(const L of PAIRS)add(w.slice(0,i)+L+w.slice(i),"lig");
    for(const L of ALPHA)add(w.slice(0,i)+L+w.slice(i),"ins");
    if(i<w.length){add(w.slice(0,i)+w.slice(i+1),"del");for(const L of ALPHA)if(L!==w[i])add(w.slice(0,i)+L+w.slice(i+1),"sub");
      if(i<w.length-1)add(w.slice(0,i)+w[i+1]+w[i]+w.slice(i+2),"tra")}
  }
  // două litere lipsă una lângă alta (doar la cuvinte mai lungi, unde nu s-a găsit nimic aproape)
  if(!out.size&&w.length>=5)near2(w,D,add);
  return [...out.values()].map(x=>({...x,s:Math.log(x.r+50)+TPEN[x.t]*2})).sort((a,b)=>a.s-b.s||a.r-b.r);
}
const inWorker=typeof document==="undefined"||!document.body;
async function scan(texts,D,keep,onProg){
  const cnt=new Map(),cap=new Map(),ctx=new Map();
  texts.forEach((t0,k)=>{const t=String(t0);for(const m of t.matchAll(/\p{L}+/gu)){const tok=m[0],w=tok.toLowerCase();if(w.length>24||clitic(t,m.index,w.length))continue;
    cnt.set(w,(cnt.get(w)||0)+1);
    const before=t.slice(0,m.index).trimEnd(),start=!before||/[.!?…„"»—:]$/.test(before);
    if(!start&&tok[0]!==w[0])cap.set(w,(cap.get(w)||0)+1);
    if(!ctx.has(w)&&!(D.get(w)<CORE))ctx.set(w,(m.index>30?"…":"")+t.slice(Math.max(0,m.index-30),m.index)+"⟨"+tok+"⟩"+t.slice(m.index+tok.length,m.index+tok.length+30)+"…")}});
  const total=[...cnt.values()].reduce((a,b)=>a+b,0),rows=[],names=[];
  const U=[...cnt.entries()].filter(([w])=>w.length>=2&&(!D.has(w)||D.get(w)>=CORE)&&!/\d/.test(w)&&!(keep&&keep.includes(w)));
  for(let i=0;i<U.length;i++){const [w,n]=U[i];
    if(i%150===0){onProg&&onProg(i,U.length);if(!inWorker)await new Promise(r=>setTimeout(r,0))}     // lăsăm ecranul să respire
    if((cap.get(w)||0)/n>.6){names.push({w,n});continue}       // scris mereu cu literă mare: nume propriu, îl lăsăm
    const rw=D.has(w)?D.get(w):1e9,C=gen(w,D).filter(x=>x.r*20<rw).slice(0,4);if(!C.length){names.push({w,n,none:1});continue}
    const b=C[0],gap=C[1]?C[1].s-b.s:9;
    // sigur = diacritice, ligaturi sau o literă lipsă la un cuvânt lung; restul (litere schimbate/în plus) le alegi tu
    const sure=b.r<30000&&((b.t==="dia"||b.t==="lig")&&gap>=1||b.t==="ins"&&w.length>=4&&gap>=1.5);
    rows.push({w,n,C,auto:sure?b.c:null,orto:b.t==="orto"?b.c:null,ctx:ctx.get(w)||""});
  }
  rows.sort((a,b)=>b.n-a.n);
  return {rows,names,total,unk:U.reduce((a,[,n])=>a+n,0)};
}
// ── lucrările grele, făcute în fix-worker.js (sau aici, dacă telefonul nu poate porni un worker) ──
const jobs={
  // reparația automată de la prima deschidere: semne ciudate, litere lipsă, cuvinte sigure
  async repair({texts,keep,fix:fx0},D,prog){
    if(texts.join(" ").length<1500||badRatio(texts,D)>.35)return {skip:true};      // prea puțin text sau nu e în română
    const fx=Object.assign({},fx0||{}),nw=[];let n=0;const add={};
    for(const [ch,o] of Object.entries(odd(texts))){if(o.n<5||fx[ch]!=null)continue;const g=guessChar(ch,texts,D);if(g){fx[ch]=g.to;nw.push(ch)}}
    if(nw.length)texts=texts.map(t=>{for(const k of nw)t=t.split(k).join(fx[k]);return auto(t)});
    const A=analyze(texts,D),keys=choose(A);if(keys.length)plan(A,D,keys).forEach(x=>{add[x.w]=x.c;n+=x.n});
    const S=await scan(texts,D,keep||[],prog);S.rows.forEach(r=>{if(r.auto&&!add[r.w]){add[r.w]=r.auto;n+=r.n}});
    return {fix:nw.length?fx:null,add,n,keys};
  },
  async scan({texts,keep},D,prog){
    const S=await scan(texts,D,keep||[],prog),A=analyze(texts,D),keys=choose(A);
    return {rows:S.rows,names:S.names,total:S.total,unk:S.unk,P:keys.length?plan(A,D,keys):[]};
  },
  // pentru corectura rapidă cu AI: fiecare cuvânt fără sens o singură dată, cu propoziția în care apare
  async suspects({texts,keep},D){
    const K=new Set(keep||[]),M=new Map();
    for(const t of texts)for(const m of t.matchAll(/\p{L}{2,}/gu)){const tok=m[0],w=tok.toLowerCase();
      if(D.get(w)<CORE||w.length>24||K.has(w)||clitic(t,m.index,tok.length))continue;
      const before=t.slice(Math.max(0,m.index-6),m.index).trimEnd(),start=(!before&&m.index<6)||/[.!?…„"»—:]$/.test(before);
      let o=M.get(w);if(!o)M.set(w,o={w,n:0,cap:0,ctx:[]});o.n++;if(!start&&tok[0]!==w[0])o.cap++;
      if(o.ctx.length<2){let a=Math.max(0,m.index-75),b=Math.min(t.length,m.index+tok.length+55);while(a>0&&/\p{L}/u.test(t[a-1]))a--;while(b<t.length&&/\p{L}/u.test(t[b]))b++;
        o.ctx.push(t.slice(a,m.index)+"⟨"+tok+"⟩"+t.slice(m.index+tok.length,b))}}
    // un cuvânt mai rar, dar care există și nu seamănă cu unul mult mai folosit, e bun: nu-l mai trimitem
    return [...M.values()].filter(o=>o.cap/o.n<=.6&&(!D.has(o.w)||gen(o.w,D).some(x=>x.r*20<D.get(o.w)))).sort((a,b)=>b.n-a.n);
  },
};
let WK=null,seq=0,idle=0;const CB=new Map();
function run(t,data,onProg){
  const here=async()=>jobs[t](data,await dict(),onProg);
  if(typeof Worker==="undefined")return here();
  if(!WK)try{WK=new Worker("fix-worker.js");WK.onmessage=ev=>{const m=ev.data,c=CB.get(m.id);if(!c)return;if(m.p){c.prog&&c.prog(...m.p);return}CB.delete(m.id);rest();m.err?c.no(new Error(m.err)):c.ok(m.r)};
    WK.onerror=ev=>{ev.preventDefault&&ev.preventDefault();const L=[...CB.values()];CB.clear();try{WK.terminate()}catch(_){}WK=null;L.forEach(c=>c.no(new Error("worker")))}}catch(_){return here()}
  clearTimeout(idle);
  return new Promise((ok,no)=>{const id=++seq;CB.set(id,{ok,no,prog:onProg});WK.postMessage({...data,t,id})}).catch(err=>err.message==="worker"?here():Promise.reject(err));
}
// după un minut fără lucru eliberăm memoria (dicționarul)
function rest(){clearTimeout(idle);idle=setTimeout(()=>{if(!CB.size&&WK){WK.terminate();WK=null}},60000)}
// cât de „stricat” pare un text: partea de cuvinte (cu literă mică) care nu sunt în dicționar
function badRatio(texts,D){let t=0,b=0;for(const s of texts)for(const tok of String(s).match(/\p{L}{2,}/gu)||[]){if(tok[0]!==tok[0].toLowerCase())continue;t++;if(!D.has(tok))b++}return t>40?b/t:0}
const isOdd=ch=>ch.codePointAt(0)>=128&&!/\s/.test(ch)&&!OK.has(ch);
// semnele ciudate dintr-un set de paragrafe: {semn: {n: de câte ori, ex: [exemple]}}
function odd(paras){
  const out={};
  for(const p of paras){
    for(let i=0;i<p.length;i++){
      const ch=p[i];if(!isOdd(ch))continue;
      // ne interesează doar semnele lipite de litere (în mijlocul cuvintelor)
      if(!(/\p{L}/u.test(p[i-1]||"")||/\p{L}/u.test(p[i+1]||"")))continue;
      const o=out[ch]=out[ch]||{n:0,ex:[]};o.n++;
      if(o.ex.length<3){let a=i,b=i+1;while(a>0&&!/\s/.test(p[a-1])&&i-a<18)a--;while(b<p.length&&!/\s/.test(p[b])&&b-i<18)b++;const w=p.slice(a,b);if(!o.ex.includes(w))o.ex.push(w)}
    }
  }
  return out;
}
const LET=["ă","â","î","ș","ț","Ă","Â","Î","Ș","Ț","fi","fl","ff","f"];
// fereastra decodorului: arată semnele ciudate din carte și le potrivești cu literele corecte
function sheet({paras,map,onSave}){
  const cur=Object.assign({},map||{});
  const O=odd(paras.map(p=>fix(p,null))),keys=Object.keys(O).sort((a,b)=>O[b].n-O[a].n).slice(0,14);
  const mapped=Object.keys(cur);
  const m=document.createElement("div");m.className="gsheet rofx";
  const row=(k,info)=>{const v=cur[k];const ex=(info?info.ex:[]).map(w=>e(w).split(e(k)).join(`<u>${e(k)}</u>`)).join(" · ");
    return `<div class="rf-row" data-k="${e(k)}"><div class="rf-h"><span class="rf-ch">${e(k)}</span><small>${info?`apare de ${info.n} ori · `:""}${ex||"cheie salvată"}</small></div>
      <div class="rf-ls">${LET.map(l=>`<button data-l="${l}" aria-pressed="${v===l}">${l}</button>`).join("")}<button data-l="" aria-pressed="${v===""}" title="Șterge semnul">∅</button></div></div>`};
  const all=[...new Set([...keys,...mapped])];
  m.innerHTML=`<div class="gs-card"><i class="gs-grab"></i><h3>Diacriticele cărții</h3>
    <p class="note">Ă, Â, Î, Ș, Ț greșite din fonturi vechi se repară singure. ${all.length?"Mai jos sunt semnele ciudate din cartea asta. Atinge litera corectă pentru fiecare, după exemple.":"Nu am găsit semne ciudate în paginile citite până acum. 👌"}</p>
    ${all.map(k=>row(k,O[k])).join("")}
    ${all.some(k=>k==="�")?`<p class="note">„�” înseamnă că PDF-ul nu are deloc litera (pot fi litere diferite), așa că nu o pot ghici sigur. Butonul „Aa” (modul pagină) arată pagina exact ca în carte.</p>`:""}
    <div class="hadd-b"><button class="btn ghost" id="rf-no">Închide</button>${all.length?`<button class="btn" id="rf-ok">Aplică</button>`:""}</div></div>`;
  document.body.appendChild(m);requestAnimationFrame(()=>m.classList.add("in"));
  const shut=()=>{m.classList.remove("in");setTimeout(()=>m.remove(),330)};
  m.addEventListener("click",ev=>{
    if(ev.target===m||ev.target.closest("#rf-no")){shut();return}
    const b=ev.target.closest("[data-l]");if(b){const k=b.closest("[data-k]").dataset.k,l=b.dataset.l;
      if(cur[k]===l)delete cur[k];else cur[k]=l;
      b.parentElement.querySelectorAll("[data-l]").forEach(x=>x.setAttribute("aria-pressed",cur[k]===x.dataset.l));return}
    if(ev.target.closest("#rf-ok")){shut();onSave&&onSave(Object.keys(cur).length?cur:null)}
  });
}
window.roFix=fix;
window.RoFix={v:"r6",jobs,run,fix,auto,odd,sheet,dict,analyze,plan,badRatio,words,choose,guessChar,scan,gen,CORE,clitic};
})();
