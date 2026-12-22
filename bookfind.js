// IMPERIUM — Caută în carte: lupa din cititor. Găsește locurile din carte (merge și fără internet)
// și, cu cheia gratuită Gemini, răspunde la întrebări pe baza cărții, cu trimitere la pagini.
(function(){
const $b=id=>document.getElementById(id);
const e=s=>String(s??"").replace(/[&<>"]/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[m]));
// „împăturire” caracter cu caracter (ă→a, ș→s…): păstrează pozițiile, ca să putem colora potrivirile în textul original
const FC=new Map(),fch=ch=>{let r=FC.get(ch);if(r===undefined){const c=ch.normalize("NFD")[0].toLowerCase(),l=ch.toLowerCase();r=c.length===1?c:l.length===1?l:ch;FC.set(ch,r)}return r};
const fold=s=>String(s).replace(/[^\x00-\x7f]/g,fch).replace(/[A-Z]+/g,x=>x.toLowerCase());
const STOP=new Set("se sa ma te il le isi iar asa ori cel cea cei cele si sau dar ca ce cum cine unde cand care este sunt fost fie din din in la pe cu de despre pentru prin spre fara asupra intre dupa inainte un una unei unui niste o al ai ale lui lor ei el ea eu tu noi voi mai foarte doar tot toate toti acest aceasta acel acea asta ast cartea carte pagina pagini spune zice explica explicami ma imi iti isi ne va vreau poti te rog the and of to is in what".split(" "));
const words=q=>fold(q).replace(/[^\p{L}\p{N}\s]/gu," ").split(/\s+/).filter(w=>w.length>2&&!STOP.has(w));
const isL=c=>!!c&&/[\p{L}\p{N}]/u.test(c);
// caută doar la începutul cuvintelor („țin” nu se potrivește în „aparține”)
const at0=(f,w,from)=>{let k=from||0;while((k=f.indexOf(w,k))>=0){if(!isL(f[k-1]))return k;k++}return -1};
const stem=w=>w.length<=4?w:w.slice(0,Math.max(4,w.length-2));
const IDX=new Map();
const db=()=>new Promise((res,rej)=>{const r=indexedDB.open("imp-booktext",1);r.onupgradeneeded=()=>r.result.createObjectStore("t",{keyPath:"id"});r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
async function cacheGet(id){try{const d=await db();return await new Promise(r=>{const q=d.transaction("t").objectStore("t").get(id);q.onsuccess=()=>r(q.result||null);q.onerror=()=>r(null)})}catch(_){return null}}
async function cachePut(o){try{const d=await db();d.transaction("t","readwrite").objectStore("t").put(o)}catch(_){}}
let panel=null,busy=false,ctrl=null;
// textul brut din PDF se citește o singură dată și se păstrează pe telefon; corecturile se aplică peste el, în bucăți mici
const RAWV="raw1",RAW=new Map(),tick=()=>new Promise(r=>setTimeout(r,0));
const page=(n,paras)=>({n,paras,_f:null,get f(){return this._f||(this._f=this.paras.map(fold))}});          // paginile cărții, corectate

// ── textul cărții, pagină cu pagină (aceleași paragrafe ca în modul text) ──
async function index(onProg){
  const R=RD,id=R.b.id;let I=IDX.get(id);
  if(I&&I.done)return I;
  if(!I){I={pages:[],done:false,p:null};IDX.set(id,I)}
  if(I.p)return I.p;
  I.p=(async()=>{
    const N=R.doc.numPages;let W=RAW.get(id);
    if(!W){W=[];const C=await cacheGet(id);if(C&&C.sig===RAWV&&C.pages&&C.pages.length===N)W=C.pages;RAW.clear();RAW.set(id,W)}
    let fresh=0,t0=performance.now();
    for(let n=1;n<=N;n++){
      if(RD!==R)throw new Error("închis");
      if(!W[n-1]){
        let ps=[],ok=true;try{const pg=await R.doc.getPage(n),tc=await pg.getTextContent();ps=textToParas(tc.items)}catch(_){ok=false}
        if(ok){W[n-1]=ps;fresh++}else W[n-1]=null;
      }
      const raw=W[n-1]&&W[n-1].length?W[n-1]:R.b.ocr&&R.b.ocr[n]||[];
      I.pages[n-1]=page(n,window.roFix?raw.map(p=>roFix(p,R.b.fix,R.b.wfix,R.b.wrep)):raw.slice());
      if(performance.now()-t0>12){if(onProg)onProg(n,N);await tick();t0=performance.now()}
    }
    I.done=true;I.p=null;
    I.scan=I.pages.filter(p=>!p.paras.length).length;
    if(fresh&&W.every(Boolean))cachePut({id,sig:RAWV,pages:W});
    return I;
  })().catch(err=>{I.p=null;throw err});
  return I.p;
}

// după o corectură: schimbăm doar paragrafele diferite din paginile deja afișate (cartea nu se mai reîncarcă și nu sare locul)
async function refresh(R){
  IDX.delete(R.b.id);if(RD!==R)return;
  if(window.TTS&&TTS.fresh)TTS.fresh();
  if(R.mode!=="text")return;                       // în modul pagină se vede originalul
  const W=RAW.get(R.b.id)||[],an=rdAnchor();let ch=0;
  for(const sec of R.pages){
    if(!sec.dataset.st||sec.classList.contains("wait")||sec.querySelector("canvas"))continue;
    const n=+sec.dataset.n;let raw=W[n-1];
    if(!raw)try{raw=textToParas((await (await R.doc.getPage(n)).getTextContent()).items)}catch(_){continue}
    if(!raw.length)raw=R.b.ocr&&R.b.ocr[n]||[];
    if(RD!==R)return;
    const ps=sec.querySelectorAll("p");if(ps.length!==raw.length)continue;let c=0;
    raw.forEach((t,i)=>{const nt=roFix(t,R.b.fix,R.b.wfix,R.b.wrep);if(ps[i].textContent!==nt){ps[i].textContent=nt;c++}});
    if(c){markIn(sec);ch+=c}
  }
  if(ch&&an)rdApply(an);
}

// ── căutare în text ──
function find(I,q){
  const fq=fold(q).replace(/\s+/g," ").trim(),W=words(q),out=[];
  if(!fq)return out;
  const phrase=fq.length>=3;
  for(const P of I.pages)P.f.forEach((f,i)=>{
    let at=-1,len=0,score=0;
    if(phrase&&(at=at0(f,fq))>=0){len=fq.length;score=100}
    else if(W.length){
      let hit=0,first=-1,fl=0;
      for(const w of W){const s=stem(w),k=at0(f,s);if(k>=0){hit++;if(first<0||k<first){first=k;fl=s.length}}}
      if(hit&&(hit===W.length||(W.length>=3&&hit>=W.length-1))){score=hit*10;at=first;len=fl}
    }
    if(score)out.push({n:P.n,i,at,len,score});
  });
  out.sort((a,b)=>b.score-a.score||a.n-b.n||a.i-b.i);
  return out;
}
function snippet(I,h,q){
  const t=I.pages[h.n-1].paras[h.i],f=I.pages[h.n-1].f[h.i];
  const a=Math.max(0,h.at-70),b=Math.min(t.length,h.at+h.len+110);
  let s=t.slice(a,b),fs=f.slice(a,b);
  const marks=[];const fq=fold(q).trim();
  const terms=[fq.length>=3?fq:null,...words(q).map(stem)].filter(Boolean);
  for(const w of terms){let k=0;while((k=at0(fs,w,k))>=0){let end=k+w.length;while(end<fs.length&&/[\p{L}]/u.test(fs[end]))end++;marks.push([k,end]);k=end}}
  marks.sort((x,y)=>x[0]-y[0]);let o="",pos=0;
  for(const [x,y] of marks){if(x<pos)continue;o+=e(s.slice(pos,x))+"<mark>"+e(s.slice(x,y))+"</mark>";pos=y}
  o+=e(s.slice(pos));
  return (a>0?"…":"")+o+(b<t.length?"…":"");
}

// ── fragmentele trimise la Gemini: toată cartea dacă e scurtă, altfel paginile potrivite + pagina unde ești ──
function context(I,q,deep){
  const full=I.pages.reduce((a,p)=>a+p.paras.join("\n").length,0),cur=RD.cur||1;
  const txt=p=>`[Pagina ${p.n}]\n${p.paras.join("\n")}`;
  if(!deep)return quick(I,q,cur,txt);
  if(full<=160000)return {text:I.pages.filter(p=>p.paras.length).map(txt).join("\n\n"),all:true};
  const W=[...new Set(words(q).map(stem))],N=I.pages.length;
  const df=W.map(w=>I.pages.filter(p=>p.f.some(f=>f.includes(w))).length);
  const sc=I.pages.map(p=>{let s=0;const all=p.f.join(" ");W.forEach((w,k)=>{let c=0,i=0;while((i=at0(all,w,i))>=0&&c<20){c++;i+=w.length}if(c)s+=(1+Math.log(c))*Math.log(1+N/(df[k]||1))});return s});
  const pick=new Set();
  [cur-1,cur,cur+1].forEach(n=>{if(n>=1&&n<=N)pick.add(n)});
  I.pages.map((p,i)=>[i+1,sc[i]]).filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1]).slice(0,18).forEach(([n])=>{pick.add(n)});
  let budget=60000;const sel=[];
  for(const n of [...pick]){const p=I.pages[n-1];if(!p.paras.length)continue;const t=txt(p);if(budget-t.length<0)continue;budget-=t.length;sel.push(n)}
  // pentru întrebări generale (despre ce e cartea), adăugăm pagini din toată cartea
  if(budget>8000)for(let k=0;k<24&&budget>3000;k++){const n=1+Math.round(k*(N-1)/23);const p=I.pages[n-1];if(!p||!p.paras.length||sel.includes(n))continue;const t=txt(p).slice(0,2500);budget-=t.length;sel.push(n)}
  sel.sort((a,b)=>a-b);
  return {text:sel.map(n=>{const t=txt(I.pages[n-1]);return t.length>6000?t.slice(0,6000)+"…":t}).join("\n\n"),all:false};
}
// rapid: pagina unde ești + cele mai potrivite câteva pagini (~16.000 de semne)
function quick(I,q,cur,txt){
  const W=[...new Set(words(q).map(stem))],N=I.pages.length;
  const df=W.map(w=>I.pages.filter(p=>p.f.some(f=>at0(f,w)>=0)).length);
  const sc=I.pages.map(p=>{let s=0;const all=p.f.join(" ");W.forEach((w,k)=>{let c=0,i=0;while((i=at0(all,w,i))>=0&&c<12){c++;i+=w.length}if(c)s+=(1+Math.log(c))*Math.log(1+N/(df[k]||1))});return s});
  const order=[cur,...I.pages.map((p,i)=>[i+1,sc[i]]).filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1]).slice(0,8).map(x=>x[0]),cur-1,cur+1];
  let budget=16000;const sel=[];
  for(const n of order){if(n<1||n>N||sel.includes(n))continue;const p=I.pages[n-1];if(!p.paras.length)continue;const t=txt(p).slice(0,3500);if(budget-t.length<0)break;budget-=t.length;sel.push(n)}
  sel.sort((a,b)=>a-b);
  return {text:sel.map(n=>txt(I.pages[n-1]).slice(0,3500)).join("\n\n"),all:false};
}
function system(all){
  return `Ești asistentul de lectură din aplicația IMPERIUM. Cititorul are deschisă cartea „${RD.b.t}” și e acum la pagina ${RD.cur||1} din ${RD.doc.numPages}.
Răspunde în limba română, firesc și clar, ca un prieten care a citit cartea. ${RD.bf&&RD.bf.deep?"Poți da un răspuns mai complet (până la 10–12 propoziții sau o listă).":"Fii scurt și direct: 1–4 propoziții, începe direct cu răspunsul."}
Sprijină-te pe ${all?"textul cărții":"fragmentele din carte"} primite. Când folosești o idee din carte, pune pagina între paranteze drepte, exact așa: [p. 12].
Când el spune „pagina asta”, „aici” sau „ce am citit”, se referă la pagina ${RD.cur||1}.
Dacă răspunsul nu se află în ${all?"carte":"fragmente"}, spune asta într-o propoziție; apoi, dacă ajută, răspunde din cunoștințe generale și marchează clar acea parte cu „(din afara cărții)”.
Nu inventa citate și nu pune în carte lucruri care nu sunt acolo. Textul poate avea mici greșeli de la scanare; ignoră-le.`;
}
const md=t=>{const h=window.Sage&&Sage.md?Sage.md(t):`<p>${e(t).replace(/\n/g,"<br>")}</p>`;
  return h.replace(/\[(?:p|pag|pagina)\.?\s*(\d{1,4})((?:\s*[-–,]\s*\d{1,4})*)\]/gi,(m,a,rest)=>{const ns=[a,...(rest.match(/\d{1,4}/g)||[])];return ns.map(n=>`<button class="bf-pg" data-go="${n}">p. ${n}</button>`).join(" ")})};

// ── panoul ──
function ensure(){
  if(panel)return panel;
  panel=document.createElement("div");panel.id="bf";panel.hidden=true;
  panel.innerHTML=`<div class="bf-top"><button class="bf-x" id="bf-x" aria-label="Înapoi la carte"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>
    <form id="bf-f" class="bf-sr" autocomplete="off"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>
      <input id="bf-q" enterkeyhint="search" placeholder="Întreabă sau caută în carte…" autocorrect="off"><button type="button" id="bf-clr" aria-label="Șterge" hidden>✕</button></form></div>
    <div class="bf-body" id="bf-body"></div>`;
  $b("reader").appendChild(panel);
  const q=$b("bf-q");
  $b("bf-x").onclick=close;
  q.addEventListener("input",()=>{$b("bf-clr").hidden=!q.value});
  $b("bf-clr").onclick=()=>{q.value="";$b("bf-clr").hidden=true;q.focus();home()};
  $b("bf-f").addEventListener("submit",ev=>{ev.preventDefault();const v=q.value.trim();if(v){q.blur();ask(v)}});
  $b("bf-body").addEventListener("click",ev=>{
    const g=ev.target.closest("[data-go]");if(g){jump(+g.dataset.go,g.dataset.i!=null?+g.dataset.i:null,g.dataset.q||"");return}
    const s=ev.target.closest("[data-sug]");if(s){q.value=s.dataset.sug;$b("bf-clr").hidden=false;ask(s.dataset.sug);return}
    if(ev.target.closest("#bf-more")){const st=RD.bf;st.show+=30;drawFinds();return}
    if(ev.target.closest("#bf-stop")){ctrl&&ctrl.abort();return}
    if(ev.target.closest("#bf-deep")){const L=RD.bf.last;if(L){RD.bf.hist.splice(-2,2);ask(L.q,true)}return}
    if(ev.target.closest("#bf-new")){RD.bf.hist=[];RD.bf.last=null;q.value="";$b("bf-clr").hidden=true;home();q.focus();return}
    if(ev.target.closest("#bf-fix")){fixSheet();return}
    if(ev.target.closest("#bf-words")){wordSheet();return}
    if(ev.target.closest("#bf-ai")){close();aiRun();return}
    if(ev.target.closest("#bf-deep20")){close();aiDeep(20);return}
    if(ev.target.closest("#bf-test")){const o=$b("bf-tres");o.hidden=false;o.textContent="Testez…";Gemini.test().then(r=>{o.textContent=r.msg;o.style.color=r.ok?"":"#e5484d"});return}
    if(ev.target.closest("#bf-keydel")){if(confirm("Ștergi cheia Gemini de pe telefon?")){Gemini.remove();home()}return}
  });
  return panel;
}
function open(prefill){
  if(!RD)return;ensure();RD.bf=RD.bf||{hist:[],last:null,show:30};
  try{bmHide()}catch(_){}
  panel.hidden=false;requestAnimationFrame(()=>panel.classList.add("in"));
  const q=$b("bf-q");
  if(prefill){q.value=prefill;$b("bf-clr").hidden=false;ask(prefill);return}
  if(RD.bf.last){q.value=RD.bf.last.q;$b("bf-clr").hidden=false;render()}else{home();setTimeout(()=>q.focus(),280)}
  index().catch(()=>{});            // pregătim textul în fundal
}
function close(){if(!panel)return;panel.classList.remove("in");setTimeout(()=>{panel.hidden=true},280);try{$b("bf-q").blur()}catch(_){}}
function home(){
  const B=$b("bf-body"),ai=window.Gemini&&Gemini.has();
  B.innerHTML=`<div class="bf-home">
    <div class="bf-sugs">${(ai?["Despre ce e cartea asta?","Explică-mi pe scurt pagina asta","Care sunt ideile principale până aici?","Ce sfaturi practice dă cartea?"]:[]).map(s=>`<button data-sug="${e(s)}">${e(s)}</button>`).join("")}</div>
    <p class="bf-hint">${ai?"Întreabă orice despre carte și primești răspunsul cu paginile de unde vine. Sau scrie un cuvânt ca să găsești toate locurile unde apare.":"Scrie un cuvânt sau o expresie și îți arăt toate locurile din carte unde apare. Atingi un rezultat și te duc acolo."}</p>
    <button class="bf-fix" id="bf-ai"><b>⚡</b><span>Corectează rapid toată cartea cu AI: doar cuvintele fără sens, după propoziția lor</span></button>
    <button class="bf-fix" id="bf-deep20"><b>🔎</b><span>Citește atent următoarele 20 de pagini: prinde și cuvintele care nu se potrivesc în propoziție</span></button>
    <button class="bf-fix" id="bf-words"><b>🔍</b><span>Scanner de cuvinte: găsește cuvintele fără sens din carte și le repară</span></button>
    <button class="bf-fix" id="bf-fix"><b>ă ș ț</b><span>Literele românești nu apar bine în carte? Repară-le</span></button>
    ${ai?`<p class="bf-fine">Răspunsurile vin de la Gemini (Google, gratuit) · cheia …${e(Gemini.tail())} <button id="bf-test">testează</button> · <button id="bf-keydel">șterge</button></p><p class="bf-fine" id="bf-tres" hidden></p>`:`<div class="bf-card"><b>Vrei și răspunsuri, ca de la Google?</b>${window.Gemini?Gemini.form("<p>Cu o cheie gratuită Gemini poți întreba orice despre carte („ce vrea să spună aici?”, „rezumă capitolul”) și primești răspunsul cu paginile din carte.</p>"):""}</div>`}</div>`;
  if(!ai&&window.Gemini)Gemini.wire(B,()=>home());
}
async function ask(q,deep){
  const st=RD.bf,R=RD,B=$b("bf-body"),ai=window.Gemini&&Gemini.has();
  st.deep=!!deep;
  st.last={q,ans:"",err:"",finds:null,loading:true,ai,deep:!!deep};st.show=30;render();
  let I;
  try{I=await index((n,N)=>{const p=$b("bf-prog");if(p)p.textContent=`Citesc cartea… ${n}/${N}`})}
  catch(err){if(RD!==R)return;st.last.loading=false;st.last.err="Nu am putut citi textul cărții.";render();return}
  if(RD!==R||st.last.q!==q)return;
  st.last.finds=find(I,q);st.last.loading=false;st.last.scan=I.scan;
  if(!ai){render();return}
  st.last.thinking=true;render();
  const c=context(I,q,deep),L=st.last;
  const hist=st.hist.slice(-6);
  const msgs=[...hist,{role:"user",content:`<carte titlu="${RD.b.t}">\n${c.text}\n</carte>\n\nÎntrebarea mea: ${q}`}];
  busy=true;ctrl=new AbortController();
  let raf=0;
  try{
    const txt=await Gemini.chat({system:system(c.all),msgs,signal:ctrl.signal,max:deep?1400:450,temp:.4,fast:!deep,deep:!!deep,onText:full=>{L.ans=full;if(raf)return;raf=requestAnimationFrame(()=>{raf=0;paintAns()})}});
    L.ans=(txt||L.ans||"").trim();
    st.hist.push({role:"user",content:q},{role:"assistant",content:L.ans});
  }catch(err){if(err.name!=="AbortError")L.err=err.message||"Ceva n-a mers."}
  busy=false;L.thinking=false;if(RD===R&&st.last===L)render();
}
function paintAns(){const a=$b("bf-ans");if(a&&RD&&RD.bf.last&&RD.bf.last.thinking)a.innerHTML=md(RD.bf.last.ans)+`<span class="sg-cur"></span>`}
function render(){
  const L=RD.bf.last,B=$b("bf-body");if(!L||!B)return;
  let h="";
  if(L.ai){
    h+=`<div class="bf-aic"><div class="bf-aih"><span class="bf-orb"></span><b>Răspuns</b>${L.thinking?`<button id="bf-stop">Oprește</button>`:`${!L.deep&&L.ans&&!L.err?`<button id="bf-deep">Mai detaliat</button>`:""}${RD.bf.hist.length?`<button id="bf-new">Nouă</button>`:""}`}</div>`;
    if(L.err)h+=`<p class="bf-err">${e(L.err)}</p>`;
    else if(L.ans)h+=`<div class="bf-ans sg-b" id="bf-ans">${md(L.ans)}${L.thinking?`<span class="sg-cur"></span>`:""}</div>`;
    else h+=`<div class="bf-ans" id="bf-ans"><span class="sg-dots"><i></i><i></i><i></i></span> <small id="bf-prog">${L.loading?"Citesc cartea…":"Mă gândesc…"}</small></div>`;
    if(!L.thinking&&L.ans&&!L.err)h+=`<p class="bf-fine">Răspuns generat de AI, poate greși. Verifică pe paginile indicate.</p>`;
    h+=`</div>`;
  }else if(L.loading)h+=`<p class="bf-hint"><span id="bf-prog">Citesc cartea…</span></p>`;
  h+=`<div id="bf-finds"></div>`;
  B.innerHTML=h;drawFinds();
}
function drawFinds(){
  const L=RD.bf.last,box=$b("bf-finds");if(!box||!L||!L.finds)return;
  const I=IDX.get(RD.b.id),F=L.finds,show=RD.bf.show;
  if(!F.length){box.innerHTML=L.ai?"":`<p class="bf-hint">Nu am găsit „${e(L.q)}” în carte.${L.scan?` (${L.scan} pagini sunt scanate și încă nu au text.)`:""}</p>`;return}
  box.innerHTML=`<div class="bf-fh">${L.ai?"Unde apare în carte":"Găsit în carte"} · ${F.length} ${F.length===1?"loc":"locuri"}</div>`+
    F.slice(0,show).map(h=>`<button class="bf-r" data-go="${h.n}" data-i="${h.i}" data-q="${e(L.q)}"><span class="bf-n">p. ${h.n}</span><span class="bf-s">${snippet(I,h,L.q)}</span></button>`).join("")+
    (F.length>show?`<button class="bf-more" id="bf-more">Arată mai multe (${F.length-show})</button>`:"");
}
// ── du-mă acolo ──
async function jump(n,i,q){
  if(!RD||!RD.pages[n-1])return;close();
  const pg=RD.pages[n-1];
  if(RD.mode==="text"){
    await fillText(pg);
    const ps=pg.querySelectorAll("p");let k=i;
    if(k==null&&q){const fq=fold(q);k=[...ps].findIndex(p=>fold(p.textContent).includes(fq))}
    const a=k!=null&&k>=0&&ps[k]?{m:"text",n,p:k,f:0}:{m:"page",n,f:0};
    rdApply(a);RD.pin={a,until:Date.now()+2500};updPage();
    const el=a.p!=null?ps[a.p]:pg;
    if(el){el.classList.remove("bf-hit");void el.offsetWidth;el.classList.add("bf-hit");setTimeout(()=>el.classList.remove("bf-hit"),3200)}
  }else{
    const I=IDX.get(RD.b.id),P=I&&I.pages[n-1];
    const f=P&&i!=null&&P.paras.length?Math.max(0,i/P.paras.length-.03):0;
    const a={m:"page",n,f};rdApply(a);RD.pin={a,until:Date.now()+2500};updPage();
    pg.classList.remove("flash");void pg.offsetWidth;pg.classList.add("flash");
  }
}
// ── decodorul de diacritice ──
async function rawParas(from,to){
  const R=RD,out=[];
  for(let n=Math.max(1,from);n<=Math.min(R.doc.numPages,to);n++){
    try{const pg=await R.doc.getPage(n),tc=await pg.getTextContent();let p=textToParas(tc.items);if(!p.length&&R.b.ocr&&R.b.ocr[n])p=R.b.ocr[n];out.push(...p)}catch(_){}
  }
  return out;
}
async function fixSheet(){
  if(!RD||!window.RoFix)return;const R=RD,cur=R.cur||1;
  toast("Mă uit prin pagini…");
  const paras=await rawParas(cur-8,cur+12);
  if(RD!==R)return;
  RoFix.sheet({paras,map:R.b.fix,onSave:map=>{
    R.b.fix=map;R.b.fixAsk=1;bk.put(R.b).catch(()=>{});
    close();refresh(R);toast(map?"Literele au fost corectate":"Corecturile au fost scoase");
  }});
}
// dacă o pagină din modul text are semne ciudate în cuvinte, propunem o dată reparația
function check(paras){
  if(!RD||!window.RoFix||RD.fixShown)return;
  // cuvinte cu litere lipsă: verificăm cu dicționarul (se încarcă o singură dată, în fundal)
  if(RD.b.fixAsk)return;
  const O=RoFix.odd(paras);const n=Object.values(O).reduce((a,o)=>a+o.n,0);if(n<3)return;
  banner("Unele litere din carte nu apar corect.",fixSheet,()=>{RD.b.fixAsk=1;bk.put(RD.b).catch(()=>{})});
}
function banner(txt,go,no){
  if(!RD||RD.fixShown)return;
  RD.fixShown=1;
  const b=document.createElement("div");b.className="rf-ban";b.innerHTML=`<span>${e(txt)}</span><button class="go">Repară</button><button class="x" aria-label="Nu">✕</button>`;
  $b("reader").appendChild(b);
  const kill=()=>b.remove();
  b.querySelector(".go").onclick=()=>{kill();go()};
  b.querySelector(".x").onclick=()=>{kill();no&&no()};
  setTimeout(kill,14000);
}
// ── reparatorul de cuvinte: află ce literă lipsește, arată exemple, repară toată cartea ──
// ── SCANNERUL DE CUVINTE: găsește cuvintele fără sens, propune cele mai apropiate cuvinte, le înlocuiește în toată cartea ──
async function wordSheet(){
  if(!RD||!window.RoFix)return;const R=RD;close();
  const m=document.createElement("div");m.className="gsheet rofx wfx";
  m.innerHTML=`<div class="gs-card"><i class="gs-grab"></i><h3>🔍 Scanner de cuvinte</h3><div id="wf-b"><p class="note" id="wf-p">Citesc cartea…</p><div class="sc-pb"><i id="wf-bar"></i></div></div></div>`;
  document.body.appendChild(m);requestAnimationFrame(()=>m.classList.add("in"));
  const shut=()=>{m.classList.remove("in");setTimeout(()=>m.remove(),330)};
  const prog=(t,f)=>{const p=m.querySelector("#wf-p"),b=m.querySelector("#wf-bar");if(p)p.textContent=t;if(b)b.style.width=Math.round(f*100)+"%"};
  let I,S;
  try{I=await index((n,N)=>prog(`Citesc cartea… pagina ${n} din ${N}`,n/N*.5));prog("Caut cuvintele fără sens…",.55);
    S=await RoFix.run("scan",{texts:I.pages.flatMap(p=>p.paras),keep:R.b.wkeep||[]},(i,N)=>prog(`Verific cuvintele… ${i} din ${N}`,.55+.45*i/Math.max(1,N)))}
  catch(err){m.querySelector("#wf-b").innerHTML=`<p class="note">Nu am putut pregăti scanarea${navigator.onLine===false?" (prima dată are nevoie de internet pentru dicționar)":""}.</p><div class="hadd-b"><button class="btn ghost" data-x>Închide</button></div>`;wireX();return}
  if(RD!==R)return;
  const P=S.P;
  if(RD!==R||!m.isConnected)return;
  const sure=new Map();P.forEach(x=>sure.set(x.w,{w:x.w,c:x.c,n:x.n}));S.rows.forEach(r=>{if(r.auto&&!sure.has(r.w))sure.set(r.w,{w:r.w,c:r.auto,n:r.n})});
  const SURE=[...sure.values()].sort((a,b)=>b.n-a.n),REV=S.rows.filter(r=>!sure.has(r.w)&&!r.orto),ORTO=S.rows.filter(r=>r.orto&&!sure.has(r.w));
  const off=new Set(),pick=new Map(),leave=new Set();let tab=SURE.length?"sure":"rev",modern=false,showN=60;
  const had=Object.keys(R.b.wfix||{}).length;
  const count=()=>SURE.filter(x=>!off.has(x.w)).reduce((a,x)=>a+x.n,0)+[...pick.keys()].reduce((a,w)=>a+(S.rows.find(r=>r.w===w)||{n:0}).n,0)+(modern?ORTO.reduce((a,r)=>a+r.n,0):0);
  const ctxH=c=>e(c).replace(/⟨(.*?)⟩/,"<mark>$1</mark>");
  const draw=()=>{
    const n=count();
    m.querySelector("#wf-b").innerHTML=`
      ${(()=>{const na=Object.keys(R.b.wai||{}).length;
        return `<button class="sc-ai" id="sc-ai"><b>⚡ Corectează rapid toată cartea cu AI</b><small>Gemini vede doar cuvintele fără sens, cu propoziția lor · de obicei 1–3 minute${na?` · ${na} corecturi până acum`:""}</small></button><button class="sc-ai" id="sc-deep"><b>🔎 Citește atent următoarele 20 de pagini</b><small>Găsește și cuvinte care există, dar nu au sens în propoziție</small></button>${na?`<button class="bf-more" id="sc-ail">Vezi ce a corectat AI-ul</button>`:""}`})()}

      <div class="sc-sum"><div><b>${S.total.toLocaleString("ro-RO")}</b><small>cuvinte</small></div><div><b>${S.unk.toLocaleString("ro-RO")}</b><small>fără sens</small></div><div><b>${SURE.length}</b><small>sigure</small></div></div>
      ${had?`<p class="note">Ai deja ${had} forme reparate în cartea asta (nu mai apar aici).</p>`:""}
      <div class="sc-tabs">${[["sure",`Sigure · ${SURE.length}`],["rev",`De ales · ${REV.length}`],["orto",`Scriere veche · ${ORTO.length}`],["names",`Nume · ${S.names.length}`]].filter(([k])=>k!=="orto"||ORTO.length).map(([k,l])=>`<button data-tab="${k}" aria-pressed="${tab===k}">${l}</button>`).join("")}</div>
      <div class="sc-list">${tab==="sure"?(SURE.length?`<p class="note">Le repar pe toate. Atinge una ca s-o lași cum e.</p>`+SURE.slice(0,showN).map(x=>`<button class="sc-r${off.has(x.w)?" off":""}" data-off="${e(x.w)}"><s>${e(x.w)}</s> → <b>${e(x.c)}</b><small>${x.n}×</small></button>`).join(""):`<p class="note">Nimic sigur de reparat. 👌</p>`)
        :tab==="rev"?(REV.length?`<p class="note">Alege cuvântul corect sau lasă-l. Ce nu atingi rămâne neschimbat.</p>`+REV.slice(0,showN).map(r=>`<div class="sc-q${leave.has(r.w)?" off":""}"><div class="sc-qh"><b>${e(r.w)}</b><small>${r.n}×</small></div>${r.ctx?`<p>${ctxH(r.ctx)}</p>`:""}
            <div class="sc-c">${r.C.slice(0,3).map(c=>`<button data-pk="${e(r.w)}" data-c="${e(c.c)}" aria-pressed="${pick.get(r.w)===c.c}">${e(c.c)}</button>`).join("")}<button data-own="${e(r.w)}" aria-label="Scriu eu">✎</button><button data-lv="${e(r.w)}" aria-pressed="${leave.has(r.w)}">Lasă</button></div></div>`).join(""):`<p class="note">Nimic de ales.</p>`)
        :tab==="orto"?`<label class="sc-mod"><input type="checkbox" id="sc-mod" ${modern?"checked":""}> Modernizează scrierea (î → â, sînt → sunt)</label><p class="note">Cartea folosește scrierea dinainte de 1993. Nu e o greșeală, dar dacă vrei, o aduc la forma de azi.</p>`+ORTO.slice(0,showN).map(r=>`<div class="sc-r ro"><s>${e(r.w)}</s> → <b>${e(r.orto)}</b><small>${r.n}×</small></div>`).join("")
        :`<p class="note">Cuvinte scrise mereu cu literă mare sau fără nimic apropiat în dicționar: nume, termeni străini. Le las cum sunt.</p><p class="sc-names">${S.names.slice(0,200).map(x=>e(x.w)).join(", ")}</p>`}
        ${(tab==="sure"?SURE:tab==="rev"?REV:tab==="orto"?ORTO:[]).length>showN?`<button class="bf-more" id="sc-more">Arată mai multe</button>`:""}</div>
      <div class="hadd-b sc-go">${had?`<button class="btn ghost" id="wf-undo">Scoate tot</button>`:`<button class="btn ghost" data-x>Închide</button>`}<button class="btn" id="wf-ok"${n?"":" disabled"}>Repară ${n.toLocaleString("ro-RO")} cuvinte</button></div>`;
  };
  draw();wireX();
  function wireX(){m.onclick=ev=>{
    if(ev.target===m||ev.target.closest("[data-x]")){shut();return}
    const t=ev.target.closest("[data-tab]");if(t){tab=t.dataset.tab;showN=60;draw();return}
    if(ev.target.closest("#sc-more")){showN+=100;draw();return}
    if(ev.target.closest("#sc-ai")){shut();aiRun();return}
    if(ev.target.closest("#sc-deep")){shut();aiDeep(20);return}
    if(ev.target.closest("#sc-ail")){shut();aiList(R);return}
    const o=ev.target.closest("[data-off]");if(o){const w=o.dataset.off;off.has(w)?off.delete(w):off.add(w);draw();return}
    const pk=ev.target.closest("[data-pk]");if(pk){const w=pk.dataset.pk;pick.get(w)===pk.dataset.c?pick.delete(w):pick.set(w,pk.dataset.c);leave.delete(w);draw();return}
    const lv=ev.target.closest("[data-lv]");if(lv){const w=lv.dataset.lv;leave.has(w)?leave.delete(w):(leave.add(w),pick.delete(w));draw();return}
    const ow=ev.target.closest("[data-own]");if(ow){const w=ow.dataset.own,v=prompt(`Cu ce înlocuiesc „${w}”?`,pick.get(w)||"");if(v&&v.trim()){pick.set(w,v.trim().toLowerCase());leave.delete(w);draw()}return}
    if(ev.target.closest("#wf-undo")){if(!confirm("Scot toate reparațiile de cuvinte din cartea asta?"))return;Object.keys(R.b.wai||{}).forEach(k=>{if(k[0]==="\u0001"&&R.b.wrep)delete R.b.wrep[k.slice(1)]});R.b.wfix=null;R.b.wkeep=[];R.b.wai={};R.b.wseen=[];R.b.aiDeep=[];save2();shut();toast("Reparațiile au fost scoase");return}
    if(ev.target.closest("#wf-ok")){
      const map=Object.assign({},R.b.wfix||{});let n=0;
      SURE.forEach(x=>{if(!off.has(x.w)){map[x.w]=x.c;n+=x.n}});
      pick.forEach((c,w)=>{map[w]=c;n+=(S.rows.find(r=>r.w===w)||{n:0}).n});
      if(modern)ORTO.forEach(r=>{map[r.w]=r.orto;n+=r.n});
      R.b.wfix=map;R.b.wkeep=[...new Set([...(R.b.wkeep||[]),...off,...leave])];R.b.wAsk=1;save2();shut();toast(`Am reparat ${n.toLocaleString("ro-RO")} cuvinte`)}
  };
  m.onchange=ev=>{if(ev.target.id==="sc-mod"){modern=ev.target.checked;draw()}}}
  function save2(){bk.put(R.b).catch(()=>{});refresh(R)}
}
// ── reparare automată, în fundal, la prima deschidere a cărții ──
// 1) semne ciudate în cuvinte (ligaturi fără literă) → înlocuirea care dă cuvinte românești
// 2) litere care lipsesc din multe cuvinte des folosite (de ex. „fi”, „fl”, „f”) → completate din dicționar
const AUTOV=4;   // crește când se îmbunătățește detecția, ca să verifice din nou cărțile deja deschise
async function autoRepair(){
  const R=RD;if(!R||!window.RoFix||(R.b.wAuto||0)>=AUTOV)return;
  let I,A;try{I=await index();A=await RoFix.run("repair",{texts:I.pages.flatMap(p=>p.paras),keep:R.b.wkeep||[],fix:R.b.fix||null})}catch(_){return}
  if(RD!==R)return;
  const keys=A.keys||[],n=A.n||0,map=n?Object.assign({},A.add,R.b.wfix||{}):null;
  if(A.fix)R.b.fix=Object.assign({},A.fix,R.b.fix||{});if(map)R.b.wfix=map;
  R.b.wAuto=AUTOV;bk.put(R.b).catch(()=>{});
  if(!A.fix&&!map)return;
  refresh(R);
  const msg=map?`Am reparat automat ${n.toLocaleString("ro-RO")} cuvinte${keys.length?` (lipseau: ${keys.join(", ")})`:""}`:`Am reparat automat literele stricate din carte`;
  let u=document.querySelector(".fd-undo");if(u)u.remove();u=document.createElement("div");u.className="fd-undo";u.innerHTML=`<span>${e(msg)}</span><button>Vezi</button>`;
  document.body.appendChild(u);u.querySelector("button").onclick=()=>{u.remove();wordSheet()};setTimeout(()=>u&&u.remove(),8000);
}
function warm(){if(!RD)return;index().then(()=>autoRepair()).catch(()=>{})}

// ── CORECTURA CU AI (Gemini): citește paragrafele cu cuvinte suspecte și le corectează după context ──
let AI=null;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const subseq=(a,b)=>{let i=0;for(const ch of b)if(ch===a[i])i++;return i===a.length};
const AIQ=`Ești corector pentru cărți românești extrase din PDF-uri. Extragerea a stricat unele cuvinte: lipsesc litere (mai ales fi, fl, ff, ti, tt, tf, ft), litere înlocuite, diacritice lipsă, cuvinte trunchiate.
Primești cuvinte suspecte, fiecare cu un fragment din propoziția lui; cuvântul e între ⟨ ⟩. Pentru fiecare cuvânt stricat scrie forma corectă care se potrivește în propoziție, cu toate diacriticele.
Reguli: dacă e corect, e nume propriu, termen străin, regionalism sau scriere veche (î/â, sînt), nu îl pune în listă; nu îl înlocui cu un sinonim; dacă nu ești sigur, nu îl pune.
Răspunde numai cu JSON: listă de obiecte {"w": cuvântul stricat, "c": cuvântul corect}. Dacă nu e nimic, [].`;
const AISYS=`Ești corector pentru cărți românești extrase din PDF-uri sau scanate. Extragerea a stricat unele cuvinte: lipsesc litere (mai ales perechile fi, fl, ff, ti, tt, tf, ft), unele litere sunt înlocuite cu altele, lipsesc diacritice sau cuvântul e trunchiat. Uneori din greșeală iese un alt cuvânt existent, care nu are sens în propoziție (de ex. „ala” în loc de „afla”, „ie” în loc de „fie”).
Citește fiecare propoziție și găsește DOAR cuvintele stricate; scrie forma lor corectă, potrivită propoziției.
Reguli: nu schimba cuvintele corecte; nu corecta gramatica, punctuația sau stilul autorului; nu folosi sinonime; nu moderniza scrierea veche (î/â, sînt); nu traduce; nu atinge nume proprii sau cuvinte străine; dacă lipsește un cuvânt întreg, ignoră.
Răspunde numai cu JSON: o listă de obiecte {"k": numărul paragrafului, "w": cuvântul stricat exact cum apare în text, "c": cuvântul corect}. Dacă nu e nimic de corectat, răspunde [].`;
// protecția sensului: acceptăm doar un cuvânt foarte apropiat ca literă de cel din carte (niciodată un sinonim)
function close2(a,b){
  if(Math.abs(a.length-b.length)>3)return false;
  if(subseq(a,b)&&b.length-a.length<=3)return true;
  const x=fold(a),y=fold(b);if(x===y)return true;
  let p=[...Array(y.length+1).keys()];for(let i=1;i<=x.length;i++){const q=[i];for(let j=1;j<=y.length;j++)q[j]=Math.min(p[j]+1,q[j-1]+1,p[j-1]+(x[i-1]===y[j-1]?0:1));p=q}
  return p[y.length]<=(Math.max(x.length,y.length)<=4?1:2);
}
function aiPill(){
  let p=document.getElementById("ai-pill");
  if(!AI){if(p)p.remove();return}
  if(!p){p=document.createElement("div");p.id="ai-pill";p.className="ai-pill";(document.getElementById("reader")||document.body).appendChild(p)}
  p.innerHTML=AI.end?`<span>✨ ${e(AI.end)}</span><button data-ai="view">Vezi</button><button data-ai="x" aria-label="Închide">✕</button>`
    :`<i class="ai-sp"></i><span>${AI.total?`Corectez cu AI · ${Math.round(AI.done/AI.total*100)}%`:"Caut cuvintele fără sens…"} · ${AI.fixed.toLocaleString("ro-RO")} cuvinte${AI.wait?` · ${e(AI.wait)}`:""}</span><button data-ai="stop">Oprește</button>`;
  p.onclick=ev=>{const b=ev.target.closest("[data-ai]");if(!b)return;
    if(b.dataset.ai==="stop"){AI.stop=true;AI.wait="mă opresc…";aiPill()}
    else if(b.dataset.ai==="view"){const R=AI.R;AI=null;aiPill();aiList(R)}
    else{AI=null;aiPill()}};
}
// o cerere către Gemini, cu pauză doar cât cere varianta gratuită (o cerere la ~4,5 s) și reîncercare la limită
let lastReq=0;
async function aiAsk(system,prompt){
  for(let tr=0;tr<4&&AI&&!AI.stop;tr++){
    const w=lastReq+4500-Date.now();if(w>0)await sleep(w);if(!AI||AI.stop)return null;lastReq=Date.now();
    try{const r=await Gemini.json({system,prompt,max:4000});if(AI)AI.wait="";return Array.isArray(r)?r:[]}
    catch(err){if(err.status===429||/limit/i.test(err.message||"")){if(!AI)return null;AI.wait="limită Google, aștept 40 s";aiPill();for(let k=0;k<40&&AI&&!AI.stop;k++)await sleep(1000);continue}throw err}
  }
  return null;
}
const pairOf=x=>{const w=String(x&&x.w||"").replace(/[⟨⟩]/g,"").trim().toLowerCase(),c=String(x&&x.c||"").trim().toLowerCase();
  return !w||!c||w===c||/[^\p{L}]/u.test(w)||/[^\p{L}-]/u.test(c)||w.length>30||!close2(w,c)?null:{w,c}};
function aiStart(R){
  if(!R||!window.RoFix)return false;
  if(AI&&!AI.end){toast("Corectura cu AI merge deja");return false}
  AI={R,done:0,total:0,fixed:0,stop:false};aiPill();return true;
}
const aiEnd=(R,none)=>{if(!AI)return;const f=AI.fixed.toLocaleString("ro-RO")+(AI.fixed===1?" cuvânt corectat":AI.fixed%100>0&&AI.fixed%100<20?" cuvinte corectate":" de cuvinte corectate");AI.end=AI.stop?`Oprit · ${f} până acum`:AI.fixed?`Gata · ${f} cu AI`:none;aiPill()};
// ⚡ RAPID: toată cartea; trimitem doar cuvintele fără sens, fiecare o dată, cu propoziția lui (câte 60 într-o cerere)
async function aiRun(){
  const R=RD;if(!R)return;if(!window.Gemini||!Gemini.has()){aiKey(()=>aiRun());return}
  if(!aiStart(R))return;const me=AI;
  try{
    const I=await index(),keep=[...(R.b.wkeep||[]),...(R.b.wseen||[])];
    const L=await RoFix.run("suspects",{texts:I.pages.flatMap(p=>p.paras),keep});
    if(AI!==me)return;
    const B=[];for(let i=0;i<L.length;i+=60)B.push(L.slice(i,i+60));AI.total=B.length;aiPill();
    for(const b of B){
      if(AI!==me||AI.stop||RD!==R)break;
      const res=await aiAsk(AIQ,b.map((x,i)=>`${i+1}. ${x.w}: ${x.ctx.join(" // ")}`).join("\n"));
      if(!res||AI!==me)break;
      const map=Object.assign({},R.b.wfix||{}),ai=Object.assign({},R.b.wai||{}),by=new Map(b.map(x=>[x.w,x]));let n=0;
      for(const x of res){const p=pairOf(x);if(!p||!by.has(p.w)||map[p.w])continue;map[p.w]=p.c;ai[p.w]=p.c;AI.fixed+=by.get(p.w).n;n++}
      R.b.wfix=map;R.b.wai=ai;R.b.wseen=[...new Set([...(R.b.wseen||[]),...b.map(x=>x.w)])];bk.put(R.b).catch(()=>{});
      AI.done++;aiPill();if(n)await refresh(R);
    }
  }catch(err){if(AI===me){AI.end=err.message||"Eroare AI";aiPill()}return}
  if(AI===me)aiEnd(R,"Gata · nu am găsit cuvinte stricate");
}
// 🔎 ATENT: citește propozițiile de la pagina curentă înainte; prinde și cuvintele care există, dar nu au sens acolo.
// Un cuvânt existent se schimbă doar în locul acela (cu vecinii lui), nu în toată cartea.
async function aiDeep(count){
  const R=RD;if(!R)return;if(!window.Gemini||!Gemini.has()){aiKey(()=>aiDeep(count));return}
  if(!aiStart(R))return;const me=AI;
  try{
    const [D,I]=await Promise.all([RoFix.dict(),index()]);if(AI!==me)return;
    const N=I.pages.length,st=Math.max(0,(R.cur||1)-1),doneP=new Set(R.b.aiDeep||[]),B=[];let cur={t:[],pages:[],len:0};
    const pages=[];for(let i=0;i<N&&pages.length<count;i++){const p=I.pages[(i+st)%N];if(!doneP.has(p.n)&&(i+st<N||count>=N))pages.push(p)}
    for(const p of pages){const len=p.paras.join(" ").length;if(cur.len&&cur.len+len>7000){B.push(cur);cur={t:[],pages:[],len:0}}cur.t.push(...p.paras);cur.len+=len;cur.pages.push(p.n)}
    if(cur.len)B.push(cur);AI.total=B.length;aiPill();
    for(const b of B){
      if(AI!==me||AI.stop||RD!==R)break;
      const res=await aiAsk(AISYS,"Text:\n"+b.t.map((t,k)=>`[${k+1}] ${t}`).join("\n"));
      if(!res||AI!==me)break;
      const map=Object.assign({},R.b.wfix||{}),rp=Object.assign({},R.b.wrep||{}),ai=Object.assign({},R.b.wai||{});let n=0;
      for(const x of res){const p=pairOf(x);if(!p)continue;
        const t=b.t[(+x.k||0)-1];if(!t)continue;
        const hits=[...t.matchAll(/\p{L}+/gu)].filter(m=>m[0].toLowerCase()===p.w&&!RoFix.clitic(t,m.index,m[0].length));if(hits.length!==1||(R.b.wkeep||[]).includes(p.w))continue;
        if(!D.has(p.w)){if(map[p.w])continue;map[p.w]=p.c;ai[p.w]=p.c}
        else{const h=hits[0],a=(t.slice(0,h.index).match(/\p{L}+[^\p{L}]+$/u)||[""])[0],z=(t.slice(h.index+h[0].length).match(/^[^\p{L}]+\p{L}+/u)||[""])[0];if(!a&&!z)continue;
          const c=h[0][0]!==h[0][0].toLowerCase()?p.c[0].toUpperCase()+p.c.slice(1):p.c,key=a+h[0]+z;if(rp[key])continue;rp[key]=a+c+z;ai["\u0001"+key]=a+c+z}
        AI.fixed++;n++}
      R.b.wfix=map;R.b.wrep=rp;R.b.wai=ai;b.pages.forEach(x=>doneP.add(x));R.b.aiDeep=[...doneP];bk.put(R.b).catch(()=>{});
      AI.done++;aiPill();if(n)await refresh(R);
    }
  }catch(err){if(AI===me){AI.end=err.message||"Eroare AI";aiPill()}return}
  if(AI===me)aiEnd(R,AI.total?"Gata · paginile sunt curate":"Paginile astea sunt deja verificate");
}
function aiKey(then){
  const m=document.createElement("div");m.className="gsheet";m.innerHTML=`<div class="gs-card"><i class="gs-grab"></i><h3>✨ Corectură cu AI</h3>${Gemini.form("<p>Pentru corectura cu AI ai nevoie de cheia gratuită Gemini (aceeași ca la lupă).</p>")}</div>`;
  document.body.appendChild(m);requestAnimationFrame(()=>m.classList.add("in"));
  const shut=()=>{m.classList.remove("in");setTimeout(()=>m.remove(),330)};
  m.addEventListener("click",ev=>{if(ev.target===m)shut()});Gemini.wire(m,()=>{shut();then?then():aiRun()});
}
function aiList(R){
  R=R||RD;if(!R)return;const L=Object.entries(R.b.wai||{});
  const m=document.createElement("div");m.className="gsheet rofx";
  const draw=()=>{const L=Object.entries(R.b.wai||{});m.innerHTML=`<div class="gs-card"><i class="gs-grab"></i><h3>✨ Corectat cu AI · ${L.length}</h3>
    <p class="note">Atinge o corectură ca s-o scoți.</p><div class="sc-list">${L.map(([w,c])=>`<button class="sc-r" data-aix="${e(w)}"><s>${e(w.replace("\u0001",""))}</s> → <b>${e(c)}</b>${w[0]==="\u0001"?"<small>doar aici</small>":""}</button>`).join("")||`<p class="note">Nimic încă.</p>`}</div>
    <div class="hadd-b"><button class="btn ghost" data-x>Închide</button></div></div>`};
  draw();document.body.appendChild(m);requestAnimationFrame(()=>m.classList.add("in"));
  const shut=()=>{m.classList.remove("in");setTimeout(()=>m.remove(),330)};let ch=0;
  m.addEventListener("click",ev=>{if(ev.target===m||ev.target.closest("[data-x]")){shut();if(ch)refresh(R);return}
    const x=ev.target.closest("[data-aix]");if(x){const w=x.dataset.aix;delete R.b.wai[w];if(w[0]==="\u0001"){if(R.b.wrep)delete R.b.wrep[w.slice(1)];bk.put(R.b).catch(()=>{});ch=1;draw();return}if(R.b.wfix)delete R.b.wfix[w];R.b.wkeep=[...new Set([...(R.b.wkeep||[]),w])];bk.put(R.b).catch(()=>{});ch=1;draw()}});
}
// ── corectează un cuvânt găsit de tine: atingi cuvântul → „Corectează” → AI + dicționar → se schimbă în toată cartea ──
async function fixWord(raw,ctx,ci){
  const R=RD;if(!R||!window.RoFix)return;
  let D=null;try{D=await RoFix.dict()}catch(_){}
  const toks=String(raw||"").match(/\p{L}+/gu)||[];if(!toks.length)return;
  // dintr-o selecție mai lungă îl luăm pe primul cuvânt care nu există
  const tok=(D&&toks.find(t=>!(D.get(t.toLowerCase())<RoFix.CORE)))||toks[0],w=tok.toLowerCase();
  const back=(()=>{const x=Object.entries(R.b.wfix||{}).find(([k,v])=>v===w);if(x)return x;const y=Object.entries(R.b.wrep||{}).find(([k,v])=>v.toLowerCase()===w);return y?["\u0000"+y[0],y[1]]:null})();       // e deja un cuvânt corectat?
  // bucata exactă de text atinsă (cu tot cu eventuale semne invizibile), ca înlocuirea să prindă sigur
  const run=(()=>{const t=String(ctx||""),stop=/[\s.,;:!?„”"«»()\[\]…—–\-]/;let i=ci!=null&&ci>=0?ci:t.indexOf(tok);if(i<0)return null;
    let a=i,b=i;while(a>0&&!stop.test(t[a-1]))a--;while(b<t.length&&!stop.test(t[b]))b++;const r=t.slice(a,b);return r&&r.length<40?r:null})();
  const sent=(()=>{const t=String(ctx||"");const i=t.toLowerCase().indexOf(w);if(i<0)return t.slice(0,220);const a=Math.max(0,t.lastIndexOf(".",i-1)+1,i-140),b=Math.min(t.length,(t.indexOf(".",i+w.length)+1)||t.length,i+160);return t.slice(a,b).trim()})();
  const dict=D?RoFix.gen(w,D).slice(0,4).map(x=>x.c):[];
  let ai=null,aiState=window.Gemini&&Gemini.has()?"load":"none",val=dict[0]||w;
  const m=document.createElement("div");m.className="gsheet rofx";
  const hl=e(sent).replace(new RegExp(`(^|[^\\p{L}])(${e(tok).replace(/[.*+?^${}()|[\]\\]/g,"\\$&")})(?=[^\\p{L}]|$)`,"u"),"$1<mark>$2</mark>");
  const draw=()=>{m.innerHTML=`<div class="gs-card"><i class="gs-grab"></i><h3>✏️ Corectează „${e(tok)}”</h3>
    ${sent?`<p class="fw-ctx">${hl}</p>`:""}
    ${run&&run!==tok?`<p class="note">În text, cuvântul are semne ascunse în el („${e([...run].map(ch=>/\p{L}/u.test(ch)?ch:"·").join(""))}”). Îl înlocuiesc exact pe acesta.</p>`:""}
    ${back?`<p class="note">E deja corectat: în carte era „<b>${e(back[0].replace("\u0000",""))}</b>”. <button class="fw-undo" id="fw-undo">Scoate corectura</button></p>`:""}
    <div class="fa-h">Propuneri</div>
    <div class="sc-c fw-sug">${aiState==="load"?`<span class="fw-ai"><i class="ai-sp"></i> Gemini se uită…</span>`:""}${ai&&ai.c&&ai.c!==w?`<button data-fv="${e(ai.c)}" aria-pressed="${val===ai.c}">✨ ${e(ai.c)}</button>`:""}${dict.filter(c=>!ai||c!==ai.c).map(c=>`<button data-fv="${e(c)}" aria-pressed="${val===c}">${e(c)}</button>`).join("")}${!dict.length&&aiState!=="load"&&!(ai&&ai.c&&ai.c!==w)?`<small class="muted">nicio propunere, scrie-l tu mai jos</small>`:""}</div>
    ${ai&&ai.ok?`<p class="note">Gemini crede că „${e(tok)}” e scris corect aici.</p>`:""}${aiState==="err"?`<p class="note">Gemini nu a răspuns acum; alege din dicționar sau scrie-l tu.</p>`:""}
    <label class="dt-lab" style="margin-top:12px">Cuvântul corect<input id="fw-v" value="${e(val)}" autocomplete="off" autocapitalize="off" autocorrect="off"></label>
    <p class="note">Se schimbă peste tot unde apare „${e(tok)}” în carte. Pagina originală (modul „Aa”) rămâne neatinsă.</p>
    <div class="hadd-b"><button class="btn ghost" data-x>Renunță</button><button class="btn" id="fw-ok">Înlocuiește</button></div><p class="fw-v">${e(window.RoFix&&RoFix.v||"")}·b6</p></div>`};
  draw();document.body.appendChild(m);requestAnimationFrame(()=>m.classList.add("in"));
  const shut=()=>{m.classList.remove("in");setTimeout(()=>m.remove(),330)};
  const relayout=()=>refresh(R);
  // schimbarea se vede imediat: înlocuim direct în paginile deja afișate (fără să reîncărcăm cartea)
  const patch=(from,to)=>{if(RD!==R)return 0;let n=0;const esc=from.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"),re=new RegExp(`(?<![\\p{L}])${esc}(?![\\p{L}])`,"giu");
    document.querySelectorAll("#rd-pages .txp:not(.wait) p").forEach(pp=>{const tw=document.createTreeWalker(pp,NodeFilter.SHOW_TEXT);let nd;while((nd=tw.nextNode())){const nv=nd.data.replace(re,m0=>{n++;return m0[0]!==m0[0].toLowerCase()?to[0].toUpperCase()+to.slice(1):to});if(nv!==nd.data)nd.data=nv}});
    IDX.delete(R.b.id);return n};
  m.addEventListener("input",ev=>{if(ev.target.id==="fw-v")val=ev.target.value.trim()});
  m.addEventListener("click",ev=>{
    if(ev.target===m||ev.target.closest("[data-x]")){shut();return}
    const f=ev.target.closest("[data-fv]");if(f){val=f.dataset.fv;draw();return}
    if(ev.target.closest("#fw-undo")&&back[0][0]==="\u0000"){delete R.b.wrep[back[0].slice(1)];bk.put(R.b).catch(()=>{});shut();relayout();toast("Corectura a fost scoasă");return}
    if(ev.target.closest("#fw-undo")){delete R.b.wfix[back[0]];if(R.b.wai)delete R.b.wai[back[0]];R.b.wkeep=[...new Set([...(R.b.wkeep||[]),back[0]])];bk.put(R.b).catch(()=>{});shut();relayout();toast("Corectura a fost scoasă");return}
    if(ev.target.closest("#fw-ok")){const c=(val||"").toLowerCase();if(!c||!/^[\p{L}-]+$/u.test(c)){toast("Scrie un singur cuvânt");return}if(c===w){shut();return}
      const base=back&&back[0][0]!=="\u0000"?back[0]:w;R.b.wfix=Object.assign({},R.b.wfix||{},{[base]:c});R.b.wman=Object.assign({},R.b.wman||{},{[base]:c});
      if(run&&run.toLowerCase()!==c){const cc=run[0]!==run[0].toLowerCase()?c[0].toUpperCase()+c.slice(1):c;
        // cuvânt rupt în două de un spațiu („câș ga”): dacă împreună dau cuvântul corect, le unim
        const t=String(ctx||""),at=t.indexOf(run,Math.max(0,(ci||0)-run.length)),nxt=(t.slice(at+run.length).match(/^\s+(\p{L}+)/u)||[])[1],prv=(t.slice(0,at).match(/(\p{L}+)\s+$/u)||[])[1];
        const lc=c,L=s=>s.toLowerCase();
        if(nxt&&lc.endsWith(L(nxt))&&lc.startsWith(L(run).slice(0,1))&&subseq(L(run+nxt),lc)){R.b.wrep=Object.assign({},R.b.wrep||{},{[t.slice(at,t.indexOf(nxt,at+run.length)+nxt.length)]:cc});delete R.b.wfix[base];delete R.b.wman[base]}
        else if(prv&&lc.startsWith(L(prv))&&subseq(L(prv+run),lc)){const st=t.lastIndexOf(prv,at);R.b.wrep=Object.assign({},R.b.wrep||{},{[t.slice(st,at+run.length)]:(prv[0]!==prv[0].toLowerCase()?c[0].toUpperCase()+c.slice(1):c)});delete R.b.wfix[base];delete R.b.wman[base]}
        else R.b.wrep=Object.assign({},R.b.wrep||{},{[run]:cc})}
      R.b.wkeep=(R.b.wkeep||[]).filter(x=>x!==base);bk.put(R.b).catch(()=>{});shut();
      const key=Object.keys(R.b.wrep||{}).find(k=>R.b.wrep[k].toLowerCase()===c&&(k===run||k.startsWith(run)||k.endsWith(run)))||run||tok;
      const n=patch(key,c);
      // verificare: regula salvată chiar schimbă textul? (altfel spunem, ca să știm ce să reparăm)
      const ok=(window.roFix?roFix(key,R.b.fix,R.b.wfix,R.b.wrep):key).toLowerCase()===c;
      toast(ok?`„${tok}” → „${c}” în toată cartea${n?"":" (se vede la paginile următoare)"}`:`Corectura e salvată, dar nu s-a aplicat (cod ${window.RoFix&&RoFix.v||"?"}). Trimite-i lui Claude o captură.`)}
  });
  if(aiState==="load"){
    try{const r=await Gemini.json({system:"Ești corector pentru cărți românești extrase din PDF-uri sau scanate, unde unele cuvinte au litere lipsă (mai ales fi, fl, ti, tt, tf, ft), litere înlocuite sau diacritice lipsă. Răspunzi numai cu JSON.",
      prompt:`Propoziția: «${sent||tok}»\nCuvântul «${tok}» pare stricat. Care e forma lui corectă în contextul ăsta? Păstrează forma gramaticală potrivită propoziției și pune toate diacriticele (ă, â, î, ș, ț). Răspunde JSON: {"c": "cuvântul corect, un singur cuvânt", "ok": true dacă de fapt e deja corect}.`,max:300});
      const o=Array.isArray(r)?r[0]:r;ai={c:String(o&&o.c||"").trim().toLowerCase(),ok:!!(o&&o.ok)};if(ai.c&&ai.c!==w&&/^[\p{L}-]+$/u.test(ai.c))val=ai.c;aiState="done"}
    catch(_){aiState="err"}
    if(m.isConnected){const keep=m.querySelector("#fw-v");if(keep&&keep.value.trim()&&keep.value.trim()!==(dict[0]||w))val=keep.value.trim();draw()}
  }
}
window.BookFind={open,close,check,fixSheet,wordSheet,warm,aiRun,aiDeep,aiList,fixWord,refresh};
})();
