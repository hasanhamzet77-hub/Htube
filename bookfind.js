// IMPERIUM — Caută în carte: lupa din cititor. Găsește locurile din carte (merge și fără internet)
// și, cu cheia gratuită Gemini, răspunde la întrebări pe baza cărții, cu trimitere la pagini.
(function(){
const $b=id=>document.getElementById(id);
const e=s=>String(s??"").replace(/[&<>"]/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[m]));
// „împăturire” caracter cu caracter (ă→a, ș→s…): păstrează pozițiile, ca să putem colora potrivirile în textul original
const fold=s=>{let o="";for(const ch of String(s)){const c=ch.normalize("NFD")[0].toLowerCase();o+=c.length===ch.length?c:ch.toLowerCase()}return o};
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
const fixSig=b=>JSON.stringify(b.fix||null)+"|"+(b.ocrv||0)+"|"+Object.keys(b.ocr||{}).length+"|"+Object.keys(b.wfix||{}).length;          // cartea → textul ei pe pagini (se păstrează cât e deschisă aplicația)
let panel=null,busy=false,ctrl=null;

// ── textul cărții, pagină cu pagină (aceleași paragrafe ca în modul text) ──
async function index(onProg){
  const R=RD,id=R.b.id;let I=IDX.get(id);
  if(I&&I.done)return I;
  if(!I){I={pages:[],done:false,p:null};IDX.set(id,I)}
  if(I.p)return I.p;
  I.p=(async()=>{
    const N=R.doc.numPages;
    const C=await cacheGet(id);
    if(C&&C.sig===fixSig(R.b)&&C.pages&&C.pages.length===N){
      I.pages=C.pages.map((paras,k)=>({n:k+1,paras,f:paras.map(fold)}));I.done=true;I.p=null;I.scan=I.pages.filter(p=>!p.paras.length).length;return I}
    for(let n=1;n<=N;n++){
      if(RD!==R)throw new Error("închis");
      if(I.pages[n-1])continue;
      let paras=[];
      try{const pg=await R.doc.getPage(n),tc=await pg.getTextContent();paras=textToParas(tc.items)}catch(_){}
      if(!paras.length&&R.b.ocr&&R.b.ocr[n])paras=R.b.ocr[n].slice();
      if(window.roFix)paras=paras.map(p=>roFix(p,R.b.fix,R.b.wfix));
      I.pages[n-1]={n,paras,f:paras.map(fold)};
      if(onProg&&(n%8===0||n===N))onProg(n,N);
    }
    I.done=true;I.p=null;
    I.scan=I.pages.filter(p=>!p.paras.length).length;
    cachePut({id,sig:fixSig(R.b),pages:I.pages.map(p=>p.paras)});
    return I;
  })().catch(err=>{I.p=null;throw err});
  return I.p;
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
    <button class="bf-fix" id="bf-words"><b>f_e</b><span>Cuvinte cu litere lipsă (de ex. „ie” în loc de „fie”)? Repară-le</span></button>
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
    R.b.fix=map;R.b.fixAsk=1;bk.put(R.b).catch(()=>{});IDX.delete(R.b.id);
    close();const an=rdAnchor();RD.want=an;layoutReader(an?an.n:R.cur);toast(map?"Literele au fost corectate":"Corecturile au fost scoase");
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
async function wordSheet(){
  if(!RD||!window.RoFix)return;const R=RD;close();
  const m=document.createElement("div");m.className="gsheet rofx wfx";
  m.innerHTML=`<div class="gs-card"><i class="gs-grab"></i><h3>Cuvinte cu litere lipsă</h3><div id="wf-b"><p class="note" id="wf-p">Citesc cartea și o compar cu dicționarul…</p></div></div>`;
  document.body.appendChild(m);requestAnimationFrame(()=>m.classList.add("in"));
  const shut=()=>{m.classList.remove("in");setTimeout(()=>m.remove(),330)};
  m.addEventListener("click",ev=>{if(ev.target===m||ev.target.closest("[data-x]"))shut()});
  let D,I;
  try{[D,I]=await Promise.all([RoFix.dict(),index((n,N)=>{const p=m.querySelector("#wf-p");if(p)p.textContent=`Citesc cartea… ${n}/${N}`})])}
  catch(err){m.querySelector("#wf-b").innerHTML=`<p class="note">Nu am putut pregăti verificarea${navigator.onLine===false?" (prima dată are nevoie de internet pentru dicționar)":""}.</p><div class="hadd-b"><button class="btn ghost" data-x>Închide</button></div>`;return}
  if(RD!==R)return;
  const texts=I.pages.flatMap(p=>p.paras),A=RoFix.analyze(texts,D);
  const auto=RoFix.choose(A),top=[...new Set([...auto,...A.letters.filter(x=>x.n>=8).slice(0,8).map(x=>x.k)])].slice(0,9).map(k=>A.letters.find(x=>x.k===k)).filter(Boolean);
  const sel=new Set(auto),off=new Set();
  const had=Object.keys(R.b.wfix||{}).length;
  const draw=()=>{
    const P=RoFix.plan(A,D,[...sel]).filter(x=>!off.has(x.w)),occ=P.reduce((a,x)=>a+x.n,0);
    const hl=(x)=>{const i=[...Array(x.c.length+1).keys()].find(i=>x.c.slice(0,i)+x.c.slice(i+x.k.length)===x.w&&x.c.slice(i,i+x.k.length)===x.k);return i==null?e(x.c):e(x.c.slice(0,i))+`<u>${e(x.k)}</u>`+e(x.c.slice(i+x.k.length))};
    m.querySelector("#wf-b").innerHTML=`
      <p class="note">${A.unkN?`Din ${A.total.toLocaleString("ro-RO")} de cuvinte, ${A.unkN.toLocaleString("ro-RO")} nu sunt în dicționar.`:"Nu am găsit cuvinte necunoscute."}${had?` Ai deja ${had} cuvinte reparate în cartea asta.`:""}</p>
      ${top.length?`<div class="fa-h">Ce literă lipsește? (alese automat, le poți schimba)</div><div class="wf-ls">${top.map(x=>`<button data-wk="${e(x.k)}" aria-pressed="${sel.has(x.k)}"><b>${e(x.k)}</b><small>${x.n.toLocaleString("ro-RO")}×</small></button>`).join("")}</div>`:""}
      ${P.length?`<div class="fa-h">Se vor repara ${occ.toLocaleString("ro-RO")} cuvinte (${P.length} forme) · atinge unul ca să-l lași cum e</div>
        <div class="wf-list">${P.slice(0,60).map(x=>`<button data-ww="${e(x.w)}"><s>${e(x.w)}</s> → <b>${hl(x)}</b><small>${x.n}×</small></button>`).join("")}${P.length>60?`<p class="note">…și încă ${P.length-60}</p>`:""}</div>`:sel.size?`<p class="note">Nimic de reparat cu literele alese.</p>`:""}
      ${off.size?`<p class="note">Lași neschimbate: ${[...off].map(e).join(", ")}</p>`:""}
      <div class="hadd-b">${had?`<button class="btn ghost" id="wf-undo">Scoate reparațiile</button>`:`<button class="btn ghost" data-x>Închide</button>`}${P.length?`<button class="btn" id="wf-ok">Repară</button>`:""}</div>
      <p class="note">Folosesc un dicționar românesc: unde lipsește litera aleasă și cuvântul corect există, îl completez. Pagina originală (modul „Aa”) rămâne neatinsă.</p>`;
  };
  draw();
  m.addEventListener("click",ev=>{
    const k=ev.target.closest("[data-wk]");if(k){const v=k.dataset.wk;sel.has(v)?sel.delete(v):sel.add(v);draw();return}
    const w=ev.target.closest("[data-ww]");if(w){off.add(w.dataset.ww);draw();return}
    if(ev.target.closest("#wf-undo")){R.b.wfix=null;R.b.wAsk=1;save2();shut();toast("Reparațiile au fost scoase");return}
    if(ev.target.closest("#wf-ok")){const P=RoFix.plan(A,D,[...sel]).filter(x=>!off.has(x.w));const map=Object.assign({},R.b.wfix||{});P.forEach(x=>{map[x.w]=x.c});
      R.b.wfix=map;R.b.wAsk=1;save2();shut();toast(`Am reparat ${P.reduce((a,x)=>a+x.n,0).toLocaleString("ro-RO")} cuvinte`)}
  });
  function save2(){bk.put(R.b).catch(()=>{});IDX.delete(R.b.id);if(RD===R){const an=rdAnchor();RD.want=an;layoutReader(an?an.n:R.cur)}}
}
// ── reparare automată, în fundal, la prima deschidere a cărții ──
// 1) semne ciudate în cuvinte (ligaturi fără literă) → înlocuirea care dă cuvinte românești
// 2) litere care lipsesc din multe cuvinte des folosite (de ex. „fi”, „fl”, „f”) → completate din dicționar
const AUTOV=3;   // crește când se îmbunătățește detecția, ca să verifice din nou cărțile deja deschise
async function autoRepair(){
  const R=RD;if(!R||!window.RoFix||(R.b.wAuto||0)>=AUTOV)return;
  let D,I;try{[D,I]=await Promise.all([RoFix.dict(),index()])}catch(_){return}
  if(RD!==R)return;
  let texts=I.pages.flatMap(p=>p.paras);
  const done=()=>{R.b.wAuto=AUTOV;bk.put(R.b).catch(()=>{})};
  if(texts.join(" ").length<1500||RoFix.badRatio(texts,D)>.35){done();return}      // prea puțin text sau nu e în română
  const fx=Object.assign({},R.b.fix||{}),odd=[];
  for(const [ch,o] of Object.entries(RoFix.odd(texts))){if(o.n<5||fx[ch]!=null)continue;const g=RoFix.guessChar(ch,texts,D);if(g){fx[ch]=g.to;odd.push(g.to||"∅")}}
  if(odd.length){const nw=Object.keys(fx).filter(k=>!(R.b.fix||{})[k]);texts=texts.map(t=>{for(const k of nw)t=t.split(k).join(fx[k]);return RoFix.auto(t)})}
  const A=RoFix.analyze(texts,D),keys=RoFix.choose(A);let n=0,map=null;
  if(keys.length){const P=RoFix.plan(A,D,keys);n=P.reduce((a,x)=>a+x.n,0);if(n){map=Object.assign({},R.b.wfix||{});P.forEach(x=>{map[x.w]=x.c})}}
  if(odd.length)R.b.fix=fx;if(map)R.b.wfix=map;
  done();
  if(!odd.length&&!map)return;
  IDX.delete(R.b.id);if(RD===R){const an=rdAnchor();RD.want=an;layoutReader(an?an.n:R.cur)}
  const msg=map?`Am reparat automat ${n.toLocaleString("ro-RO")} cuvinte cu litere lipsă (${keys.join(", ")})`:`Am reparat automat literele stricate din carte`;
  let u=document.querySelector(".fd-undo");if(u)u.remove();u=document.createElement("div");u.className="fd-undo";u.innerHTML=`<span>${e(msg)}</span><button>Vezi</button>`;
  document.body.appendChild(u);u.querySelector("button").onclick=()=>{u.remove();wordSheet()};setTimeout(()=>u&&u.remove(),8000);
}
function warm(){if(!RD)return;index().then(()=>autoRepair()).catch(()=>{})}
window.BookFind={open,close,check,fixSheet,wordSheet,warm};
})();
