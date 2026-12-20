// IMPERIUM — decodorul de diacritice: repară literele românești care ies greșit din unele PDF-uri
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
function fix(s,map,wmap){
  let t=String(s??"");
  if(map)for(const k of Object.keys(map))if(map[k]!=null&&t.includes(k))t=t.split(k).join(map[k]);
  t=auto(t);
  return wmap?words(t,wmap):t;
}
// ── cuvinte cu litere lipsă (de ex. „ie” în loc de „fie”, „oarte” în loc de „foarte”) ──
// înlocuiri cuvânt cu cuvânt, păstrând literele mari
const caseAs=(tok,r)=>tok.length>1&&tok===tok.toUpperCase()?r.toUpperCase():tok[0]!==tok[0].toLowerCase()?r[0].toUpperCase()+r.slice(1):r;
// cuvintele scurte lipite cu cratimă („i-a”, „s-a”, „n-am”) nu se ating
const clitic=(t,i,len)=>len<=2&&(t[i+len]==="-"||t[i-1]==="-");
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
const ALPHA=[..."abcdefghijklmnopqrstuvwxyzăâîșț"],PAIRS=["fi","fl","ff","ft","ffi","ffl","ti","tt","tf","tti","tz","th","ct","st","fj","fb","fh","fk"],PSET=new Set(PAIRS);
// caută ce literă lipsește de obicei din cuvintele necunoscute ale cărții
function analyze(texts,D){
  const cnt=new Map();
  for(const t0 of texts){const t=String(t0);for(const m of t.matchAll(/\p{L}+/gu)){const w=m[0].toLowerCase();if(w.length>24||clitic(t,m.index,w.length))continue;cnt.set(w,(cnt.get(w)||0)+1)}}
  const total=[...cnt.values()].reduce((a,b)=>a+b,0);
  const unk=[...cnt.entries()].filter(([w])=>w.length>1&&!D.has(w)&&!/\d/.test(w));
  const by=new Map();         // literă → [{w,c,n}]
  for(const [w,n] of unk){
    const best=new Map();
    for(const ins of [...ALPHA,...PAIRS])for(let i=0;i<=w.length;i++){const c=w.slice(0,i)+ins+w.slice(i),r=D.get(c);
      if(r!=null&&(!best.has(ins)||r<best.get(ins).r))best.set(ins,{c,r})}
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
window.RoFix={fix,auto,odd,sheet,dict,analyze,plan,badRatio,words,choose,guessChar};
})();
