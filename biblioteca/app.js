// BIBLIOTECA: raftul, cititorul, notițele și istoricul lecturilor. Totul rămâne pe telefon.
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"]/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[m]));
// datele aplicației stau doar pe acest telefon
const LSK="biblioteca1";
let S={};
try{S=JSON.parse(localStorage.getItem(LSK)||"null")||{}}catch(e){S={}}
S.rd=S.rd||{};S.notes=S.notes||[];S.sub=S.sub||"carti";
const save=()=>{try{localStorage.setItem(LSK,JSON.stringify(S))}catch(e){}};
const dk=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const dayAt=n=>{const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()+n);return d};
const fmtM=s=>`${String(Math.floor(s/60)).padStart(2,"0")}:${String(s%60).padStart(2,"0")}`;
function toast(t){const d=document.createElement("div");d.className="toast";d.textContent=t;document.body.appendChild(d);setTimeout(()=>d.remove(),2600)}
let actx=null,introOn=!!$("intro");
// clopoțel sintetizat (fără fișiere audio): armonicele unui bol tibetan
function bell(vol){
  try{
    actx=actx||new (window.AudioContext||window.webkitAudioContext)();
    if(actx.state==="suspended")actx.resume();
    const t=actx.currentTime;
    [[262,1],[723,.42],[1415,.2],[2340,.08]].forEach(([f,g])=>{
      const o=actx.createOscillator(),a=actx.createGain();o.type="sine";o.frequency.value=f;
      a.gain.setValueAtTime(0,t);a.gain.linearRampToValueAtTime(vol*g,t+.015);a.gain.exponentialRampToValueAtTime(.0001,t+6);
      o.connect(a);a.connect(actx.destination);o.start(t);o.stop(t+6.1)});
  }catch(e){}
}
const autoDone=()=>renderToday();
// ── raft de cărți: PDF-urile stau în IndexedDB, pe telefon ──
const PDFJS="https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/legacy/build/";
let pdfjsP=null;
function loadPdfjs(){
  return pdfjsP||(pdfjsP=new Promise((res,rej)=>{
    const s=document.createElement("script");s.src=PDFJS+"pdf.min.js";
    s.onload=()=>{window.pdfjsLib.GlobalWorkerOptions.workerSrc=PDFJS+"pdf.worker.min.js";res(window.pdfjsLib)};
    s.onerror=()=>{pdfjsP=null;rej(new Error("pdf.js"))};
    document.head.appendChild(s);
  }));
}
let dbP=null;
function db(){
  return dbP||(dbP=new Promise((res,rej)=>{
    const r=indexedDB.open("biblioteca-books",2);
    r.onupgradeneeded=()=>{const d=r.result;
      if(!d.objectStoreNames.contains("books"))d.createObjectStore("books",{keyPath:"id"});
      if(!d.objectStoreNames.contains("files"))d.createObjectStore("files");
      if(!d.objectStoreNames.contains("tracks"))d.createObjectStore("tracks",{keyPath:"id"});   // muzica ta: doar pe telefon
      if(!d.objectStoreNames.contains("tfiles"))d.createObjectStore("tfiles")};
    r.onsuccess=()=>res(r.result);r.onerror=()=>{dbP=null;rej(r.error)};
  }));
}
function idb(stores,mode,fn){
  return db().then(d=>new Promise((res,rej)=>{
    const t=d.transaction(stores,mode);let out;const r=fn(t);
    if(r)r.onsuccess=()=>{out=r.result};
    t.oncomplete=()=>res(out);t.onerror=t.onabort=()=>rej(t.error);
  }));
}
const bkGone=new Set();
const bk={
  all:()=>idb("books","readonly",t=>t.objectStore("books").getAll()),
  // o carte ștearsă nu mai poate fi salvată la loc (ex. salvarea întârziată a OCR-ului sau a poziției)
  put:b=>bkGone.has(b.id)?Promise.resolve():idb("books","readwrite",t=>t.objectStore("books").put(b)),
  file:id=>idb("files","readonly",t=>t.objectStore("files").get(id)),
  fileKeys:()=>idb("files","readonly",t=>t.objectStore("files").getAllKeys()),
  add:(b,buf)=>idb(["books","files"],"readwrite",t=>{t.objectStore("files").put(buf,b.id);return t.objectStore("books").put(b)}),
  del:id=>idb(["books","files"],"readwrite",t=>{t.objectStore("files").delete(id);return t.objectStore("books").delete(id)})
};
let BOOKS=[],addingN=0;
const hueOf=t=>{let h=7;for(const c of t)h=(h*31+c.charCodeAt(0))%997;return Math.round(h/997*360)};
async function renderShelf(){
  try{BOOKS=(await bk.all()).sort((a,b)=>(b.last||b.add)-(a.last||a.add))}catch(e){BOOKS=[]}
  try{if(BOOKS.length&&!addingN){const fk=new Set(await bk.fileKeys()),orph=BOOKS.filter(b=>!fk.has(b.id));
    if(orph.length){for(const b of orph){bkGone.add(b.id);await bk.del(b.id)}BOOKS=BOOKS.filter(b=>fk.has(b.id))}}}catch(e){}
  if(window.ReadHist&&!S.rdhSeed){ReadHist.seed(BOOKS);S.rdhSeed=1;save()}
  $("bk-count").textContent=BOOKS.length?BOOKS.length+(BOOKS.length===1?" carte":" cărți"):"";
  const cur=BOOKS.find(b=>b.pg>1);
  $("bk-now").innerHTML=cur?(()=>{const pr=Math.round(cur.pg/cur.n*100);
    return `<button class="now" data-book="${cur.id}"><span class="ncov">${cur.cov?`<img src="${cur.cov}" alt="">`:""}</span><div><small>Continuă lectura</small><b>${esc(cur.t)}</b><span class="nbar"><i style="width:${pr}%"></i></span><small>p. ${cur.pg} din ${cur.n} · ${pr}%</small></div></button>`})():"";
  // pe raft cărțile stau în ordinea în care le-ai adăugat, ca pe un raft adevărat
  const onShelf=BOOKS.slice().sort((a,b)=>a.add-b.add);
  $("sh-view").textContent=S.view==="cov"?"Cotoare":"Coperți";$("sh-view").hidden=!BOOKS.length;$("shelf").classList.toggle("covers",S.view==="cov");
  if(S.view==="cov"&&BOOKS.length){$("shelf").innerHTML=onShelf.slice().reverse().map(b=>{const p=Math.round((b.pg||1)/(b.n||1)*100);return `<button class="cv" data-book="${b.id}">${b.cov?`<img src="${b.cov}" alt="" loading="lazy">`:`<span class="nc" style="--h:${hueOf(b.t)}">${esc(b.t)}</span>`}${b.pg>1?`<i class="cp"><u style="width:${p}%"></u></i>`:""}<b>${esc(b.t)}</b><small>${b.pg>1?p+"%":b.n+" pagini"}</small></button>`}).join("")+`<small class="shelf-tip">Ține apăsat pe o carte ca s-o ștergi</small>`;return}
  $("shelf").innerHTML=onShelf.map(b=>{
    const H=Math.round(128+Math.min(46,(b.n||100)/10)),W=Math.round(26+Math.min(18,(b.n||100)/28));
    return `<div class="slot"><button class="spine" data-book="${b.id}" style="--h:${hueOf(b.t)};height:${H}px;width:${W}px" aria-label="${esc(b.t)}"><span>${esc(b.t)}</span>${b.pg>1?'<i class="rib"></i>':""}</button></div>`}).join("")
    +Array.from({length:addingN},()=>`<div class="slot"><span class="spine ghost" style="height:150px;width:34px"></span></div>`).join("")
    +(BOOKS.length?`<small class="shelf-tip">Ține apăsat pe o carte ca s-o ștergi</small>`:"")+(BOOKS.length||addingN?"":`<div class="shelf-empty">Raftul e gol. Apasă <b>+ PDF</b> ca să pui prima carte.</div>`);
}
// apăsare lungă pe o carte (cotor sau „Continuă lectura”) → o ștergi direct de pe raft
let bkLP=0,bkLPfired=false;
$("v-carti").addEventListener("pointerdown",e=>{const b=e.target.closest("[data-book]");if(!b)return;bkLPfired=false;clearTimeout(bkLP);
  bkLP=setTimeout(()=>{bkLPfired=true;if(navigator.vibrate)navigator.vibrate(30);const x=BOOKS.find(y=>y.id===b.dataset.book);
    if(x&&confirm(`Ștergi „${x.t}” de pe raft?`))removeBook(x.id)},650)});
["pointerup","pointercancel","pointerleave","scroll"].forEach(n=>$("v-carti").addEventListener(n,()=>clearTimeout(bkLP),true));
$("v-carti").addEventListener("contextmenu",e=>{if(e.target.closest("[data-book]"))e.preventDefault()});
$("v-carti").addEventListener("click",e=>{
  const b=e.target.closest("[data-book]");if(!b)return;
  if(bkLPfired){bkLPfired=false;return}
  audioUnlock();
  if(b.classList.contains("spine")){b.classList.add("pull");setTimeout(()=>{openBook(b.dataset.book);setTimeout(()=>b.classList.remove("pull"),400)},300)}
  else openBook(b.dataset.book);
});
$("bk-file").addEventListener("change",async e=>{
  const files=[...e.target.files];e.target.value="";
  if(!files.length)return;
  try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist()}catch(_){}
  addingN+=files.length;renderShelf();
  let ok=0;
  for(const f of files){
    try{
      const buf=await f.arrayBuffer();
      const lib=await loadPdfjs();
      const doc=await lib.getDocument({data:new Uint8Array(buf.slice(0))}).promise;
      let cov="";
      try{
        const pg=await doc.getPage(1),v=pg.getViewport({scale:300/pg.getViewport({scale:1}).width});
        const c=document.createElement("canvas");c.width=v.width|0;c.height=v.height|0;
        const ctx=c.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,c.width,c.height);
        await pg.render({canvasContext:ctx,viewport:v}).promise;cov=c.toDataURL("image/jpeg",.72);
      }catch(_){}
      const b={id:"b"+Date.now().toString(36)+Math.random().toString(36).slice(2,6),
        t:f.name.replace(/\.pdf$/i,"").replace(/[_]+/g," ").replace(/\s+/g," ").trim()||"Carte",
        n:doc.numPages,pg:1,cov,add:Date.now(),last:0};
      doc.destroy();
      await bk.add(b,buf);ok++;
    }catch(err){toast(String(err).includes("pdf.js")?"Am nevoie de internet prima dată":"Nu am putut deschide "+f.name)}
    addingN--;renderShelf();
  }
  if(ok)toast(ok===1?"Carte adăugată pe raft":ok+" cărți adăugate");
});

// cititorul: pagini una sub alta, desenate doar când sunt aproape de ecran
let RD=null,rdRaf=0;
async function openBook(id){
  const b=BOOKS.find(x=>x.id===id);if(!b)return;
  $("reader").hidden=false;$("rd-t").textContent=b.t;$("rd-pg").textContent="Se deschide…";$("rd-pages").innerHTML="";
  window.Music&&Music.refresh();
  $("reader").classList.toggle("night",!!S.night);$("rd-night").setAttribute("aria-pressed",!!S.night);
  try{
    const [lib,buf]=await Promise.all([loadPdfjs(),bk.file(id)]);
    if(!buf)throw new Error("lipsă");
    const doc=await lib.getDocument({data:new Uint8Array(buf)}).promise;
    if($("reader").hidden){doc.destroy();return}
    const v=(await doc.getPage(1)).getViewport({scale:1});
    RD={b,doc,z:S.zoom||1,ratio:v.height/v.width,cur:b.pg||1,t0:Date.now(),mode:S.rdMode==="page"?"page":"text"};
    RD.crop=b.crop||await findCrop(doc);            // marginile albe ale cărții, tăiate automat
    if(!b.crop){b.crop=RD.crop}
    RD.ratio=v.height*RD.crop.h/(v.width*RD.crop.w);
    b.last=Date.now();window.ReadHist&&ReadHist.track(b,0,b.pg||1);bk.put(b).catch(()=>{});
    $("rd-mode").setAttribute("aria-pressed",RD.mode==="text");$("reader").classList.toggle("textmode",RD.mode==="text");
    $("rd-bm").classList.toggle("on",!!b.mark);bmHide();
    // cartea se deschide mereu unde ai rămas (locul se salvează singur); semnul de carte rămâne pe butonul 🔖
    RD.want=b.pos?{...b.pos,resume:1}:b.mark?{m:b.mark.m,n:b.mark.n,p:b.mark.p,f:b.mark.f,fromMark:1}:null;
    if(RD.want)RD.cur=RD.want.n;
    layoutReader(RD.cur);
    {const R0=RD;setTimeout(()=>{if(RD===R0&&window.BookFind)BookFind.warm()},2500)}   // textul cărții pentru lupă, pregătit în fundal
    clearInterval(rdTimerInt);rdTimerInt=setInterval(rdTimerTick,1000);rdTimerTick();
  }catch(e){
    closeReader();
    if(String(e).includes("lipsă")){if(confirm(`„${b.t}” nu mai are fișierul PDF (a fost șters). O scot de pe raft?`))removeBook(b.id)}
    else toast(String(e).includes("pdf.js")?"Am nevoie de internet prima dată":"Nu pot deschide cartea");
  }
}
// ștergere sigură: nimic nu o mai poate salva la loc după aceea
async function removeBook(id){
  bkGone.add(id);clearTimeout(ocrSaveT);
  {const ob=BOOKS.find(x=>x.id===id);if(ob&&window.ReadHist)ReadHist.removed(ob)}   // istoricul rămâne
  try{await bk.del(id);BOOKS=BOOKS.filter(x=>x.id!==id);toast("Carte ștearsă")}catch(e){toast("Nu am putut șterge cartea")}
  renderShelf();
}
// găsește zona cu conținut a paginilor (fără marginile albe), din câteva pagini-mostră
async function findCrop(doc){
  const N=doc.numPages,sample=N<=6?[...Array(N)].map((_,i)=>i+1):[3,4,5,Math.floor(N/2),Math.floor(N/2)+1,Math.min(N,Math.floor(N*.75))];
  let x0=1,y0=1,x1=0,y1=0,any=false;
  for(const n of sample){
    try{
      const pg=await doc.getPage(n),v1=pg.getViewport({scale:1}),sc=220/v1.width,v=pg.getViewport({scale:sc});
      const c=document.createElement("canvas");c.width=v.width|0;c.height=v.height|0;const g=c.getContext("2d",{willReadFrequently:true});
      g.fillStyle="#fff";g.fillRect(0,0,c.width,c.height);await pg.render({canvasContext:g,viewport:v}).promise;
      const d=g.getImageData(0,0,c.width,c.height).data,W=c.width,H=c.height;
      let a=W,b=H,e=-1,f=-1;
      for(let y=0;y<H;y++)for(let x=0;x<W;x++){const k=(y*W+x)*4;if(d[k]+d[k+1]+d[k+2]<660){if(x<a)a=x;if(x>e)e=x;if(y<b)b=y;if(y>f)f=y}}
      c.width=c.height=0;
      if(e<0)continue;any=true;
      x0=Math.min(x0,a/W);y0=Math.min(y0,b/H);x1=Math.max(x1,(e+1)/W);y1=Math.max(y1,(f+1)/H);
    }catch(err){}
  }
  if(!any)return {x:0,y:0,w:1,h:1};
  const p=.018;x0=Math.max(0,x0-p);y0=Math.max(0,y0-p);x1=Math.min(1,x1+p);y1=Math.min(1,y1+p);
  if(x1-x0>.96&&y1-y0>.96)return {x:0,y:0,w:1,h:1};
  return {x:x0,y:y0,w:x1-x0,h:y1-y0};
}
function layoutReader(goTo){
  const box=$("rd-pages");RD.aw=box.clientWidth;RD.rot=0;
  if(RD.io)RD.io.disconnect();
  if(RD.pages)RD.pages.forEach(unDraw);
  if(RD.mode==="text"){layoutText(goTo);return}
  RD.w=Math.round(Math.min(box.clientWidth-6,900)*RD.z);
  box.innerHTML=Array.from({length:RD.doc.numPages},(_,i)=>`<div class="pg" data-n="${i+1}" style="width:${RD.w}px;height:${Math.round(RD.w*RD.ratio)}px"><span>${i+1}</span></div>`).join("");
  RD.pages=[...box.children];
  RD.io=new IntersectionObserver(es=>es.forEach(e=>e.isIntersecting?drawPage(e.target):unDraw(e.target)),{root:box,rootMargin:"120% 0px"});
  RD.pages.forEach(el=>RD.io.observe(el));
  const t=RD.pages[Math.min(RD.pages.length,goTo||1)-1];
  box.scrollTop=t?t.offsetTop-12:0;
  box.scrollLeft=Math.max(0,(box.scrollWidth-box.clientWidth)/2);
  updPage();rdRestore();
}
async function drawPage(el){
  if(el.dataset.st)return;el.dataset.st="1";
  const R=RD,n=+el.dataset.n;
  try{
    const pg=await R.doc.getPage(n);
    if(RD!==R||!el.dataset.st)return;
    const v1=pg.getViewport({scale:1}),C=R.crop||{x:0,y:0,w:1,h:1};
    const cw=v1.width*C.w,ch=v1.height*C.h;
    el.style.height=Math.round(R.w*ch/cw)+"px";
    let sc=R.w/cw*Math.min(window.devicePixelRatio||1,2.5);
    const maxPx=5e6;if(cw*ch*sc*sc>maxPx)sc=Math.sqrt(maxPx/(cw*ch));
    const v=pg.getViewport({scale:sc,offsetX:-v1.width*C.x*sc,offsetY:-v1.height*C.y*sc});
    const c=document.createElement("canvas");c.width=Math.round(cw*sc);c.height=Math.round(ch*sc);
    const ctx=c.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,c.width,c.height);
    el._task=pg.render({canvasContext:ctx,viewport:v});
    await el._task.promise;el._task=null;
    if(RD!==R||!el.dataset.st){c.width=c.height=0;return}
    el.innerHTML="";el.appendChild(c);markIn(el);rdReanchor();
  }catch(e){if(el.dataset.st&&RD===R)delete el.dataset.st}
}
// ── modul text: cartea așezată ca o carte electronică, cu litere mari ──
function layoutText(goTo){
  const box=$("rd-pages");
  box.style.setProperty("--fs",(S.rdFont||20)+"px");
  box.innerHTML=Array.from({length:RD.doc.numPages},(_,i)=>`<section class="txp wait" data-n="${i+1}"><h6>Pagina ${i+1}</h6><p>…</p></section>`).join("");
  RD.pages=[...box.children];
  RD.io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting)fillText(e.target)}),{root:box,rootMargin:"150% 0px"});
  RD.pages.forEach(el=>RD.io.observe(el));
  const t=RD.pages[Math.min(RD.pages.length,goTo||1)-1];
  if(t){fillText(t).then(()=>{box.scrollTop=t.offsetTop;rdRestore()})}
  updPage();
}
async function fillText(sec){
  if(sec.dataset.st)return;sec.dataset.st="1";
  const R=RD,n=+sec.dataset.n,box=$("rd-pages");
  try{
    const pg=await R.doc.getPage(n),tc=await pg.getTextContent();
    if(RD!==R)return;
    const paras=textToParas(tc.items).map(p=>window.roFix?roFix(p,R.b.fix,R.b.wfix,R.b.wrep):p);
    const before=sec.offsetHeight,above=sec.offsetTop+before<=box.scrollTop+4;
    if(paras.length){sec.innerHTML=`<h6>Pagina ${n}</h6>`+paras.map(p=>`<p>${esc(p)}</p>`).join("")}
    else if(R.b.ocrv===2&&R.b.ocr&&R.b.ocr[n]&&R.b.ocr[n].length){   // pagină scanată, deja transformată în text
      sec.innerHTML=`<h6>Pagina ${n}</h6>`+R.b.ocr[n].map(p=>`<p>${esc(window.roFix?roFix(p,R.b.fix,R.b.wfix,R.b.wrep):p)}</p>`).join("");
    }else{   // pagină scanată (fără text): o arătăm ca imagine, apoi o „citim” (OCR) și o înlocuim cu text mare
      const v1=pg.getViewport({scale:1}),sc=Math.min(2.5,(box.clientWidth*Math.min(devicePixelRatio||1,2))/v1.width),v=pg.getViewport({scale:sc});
      const c=document.createElement("canvas");c.width=v.width|0;c.height=v.height|0;const g=c.getContext("2d");g.fillStyle="#fff";g.fillRect(0,0,c.width,c.height);
      await pg.render({canvasContext:g,viewport:v}).promise;sec.innerHTML=`<h6>Pagina ${n}</h6><div class="ocrst">Transform pagina în text…</div>`;sec.appendChild(c);
      if(R.b.ocrv!==2){R.b.ocr={};R.b.ocrv=2}
      if(!R.b.ocr[n])ocrScanned(R,n,pg,sec);
    }
    sec.classList.remove("wait");markIn(sec);
    if(paras.length&&window.BookFind)BookFind.check(paras);
    if(above)box.scrollTop+=sec.offsetHeight-before;     // păstrăm locul când se completează paginile de deasupra
    rdReanchor();
  }catch(e){delete sec.dataset.st}
}
// ── OCR: cărțile scanate devin text, ca să poată fi citite cu litere mari (Tesseract, rulează pe telefon) ──
const TESS="https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/";
let ocrW=null,ocrQ=Promise.resolve(),ocrSaveT=0;
function ocrWorker(){
  return ocrW||(ocrW=new Promise((res,rej)=>{
    const go=()=>Tesseract.createWorker("ron",1,{workerPath:TESS+"worker.min.js"}).then(res,rej);
    if(window.Tesseract)return go();
    const s=document.createElement("script");s.src=TESS+"tesseract.min.js";s.onload=go;s.onerror=()=>rej(new Error("ocr"));document.head.appendChild(s);
  }).catch(e=>{ocrW=null;throw e}));
}
function ocrScanned(R,n,pg,sec){
  const job=ocrQ.then(async()=>{
    if(RD!==R||!sec.isConnected)return;
    if(!sec.closest("#rd-pages"))return;
    const box=$("rd-pages"),r=sec.getBoundingClientRect(),bb=box.getBoundingClientRect();
    if(r.bottom<bb.top-bb.height*2.5||r.top>bb.bottom+bb.height*2.5){delete sec.dataset.st;return}   // ai trecut de ea: o lăsăm pe mai târziu
    // randăm pagina la rezoluția scanării (~300 dpi), fără margini
    const v1=pg.getViewport({scale:1}),C=R.crop||{x:0,y:0,w:1,h:1};
    const spread=v1.width*C.w>v1.height*C.h*1.15;                  // două pagini scanate una lângă alta
    let sc=300/72;const maxPx=spread?9e6:6e6;if(v1.width*C.w*v1.height*C.h*sc*sc>maxPx)sc=Math.sqrt(maxPx/(v1.width*C.w*v1.height*C.h));
    const v=pg.getViewport({scale:sc,offsetX:-v1.width*C.x*sc,offsetY:-v1.height*C.y*sc});
    const c=document.createElement("canvas");c.width=Math.round(v1.width*C.w*sc);c.height=Math.round(v1.height*C.h*sc);
    const g=c.getContext("2d",{willReadFrequently:true});g.fillStyle="#fff";g.fillRect(0,0,c.width,c.height);
    await pg.render({canvasContext:g,viewport:v}).promise;
    const parts=ocrPrep(c,sc*72/300);
    c.width=c.height=0;
    const w=await ocrWorker();
    const data={blocks:[]};
    for(const p of parts){const r=await w.recognize(p,{},{text:true,blocks:true,hocr:false,tsv:false});data.blocks.push(...(r.data.blocks||[]));p.width=p.height=0}
    const paras=ocrParas(data);
    R.b.ocr=R.b.ocr||{};R.b.ocrv=2;R.b.ocr[n]=paras;
    clearTimeout(ocrSaveT);ocrSaveT=setTimeout(()=>bk.put(R.b).catch(()=>{}),1500);
    if(RD!==R||!sec.isConnected)return;
    const before=sec.offsetHeight,above=sec.offsetTop+before<=box.scrollTop+4;
    sec.innerHTML=`<h6>Pagina ${n}</h6>`+(paras.length?paras.map(p=>`<p>${esc(window.roFix?roFix(p,R.b.fix,R.b.wfix,R.b.wrep):p)}</p>`).join(""):`<p class="muted">(pagină fără text)</p>`);markIn(sec);
    if(above)box.scrollTop+=sec.offsetHeight-before;
    rdReanchor();
  }).catch(e=>{const st=sec.querySelector(".ocrst");if(st)st.textContent="Nu am putut transforma pagina în text (e nevoie de internet prima dată).";});
  ocrQ=job.catch(()=>{});
}
// curățăm scanarea: alb-negru, scoatem „purecii” (punctele mici de murdărie care devin litere greșite)
// și despărțim paginile duble în două, ca rândurile să nu se amestece
function ocrPrep(c,k){
  const W=c.width,H=c.height,g=c.getContext("2d",{willReadFrequently:true}),img=g.getImageData(0,0,W,H),d=img.data;
  const bw=new Uint8Array(W*H);let sum=0;
  for(let i=0,j=0;j<W*H;i+=4,j++){const v=(d[i]*299+d[i+1]*587+d[i+2]*114)/1000;sum+=v;bw[j]=v<150?1:0}
  if(sum/(W*H)<110)for(let j=0;j<W*H;j++)bw[j]^=1;                 // pagină inversată
  // componente conexe mici (sub ~10 pixeli la 300 dpi) = praf
  const minA=Math.max(3,Math.round(10*k*k)),stack=new Int32Array(W*H);   // bw: 1 = negru nevizitat, 2 = vizitat
  for(let p=0;p<W*H;p++){
    if(bw[p]!==1)continue;
    let sp=0,area=0,x0=W,x1=0,y0=H,y1=0;stack[sp++]=p;bw[p]=2;const list=[];
    while(sp){const q=stack[--sp];area++;if(area<=minA)list.push(q);
      const x=q%W,y=(q/W)|0;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;
      for(let dy=-1;dy<=1;dy++){const yy=y+dy;if(yy<0||yy>=H)continue;for(let dx=-1;dx<=1;dx++){const xx=x+dx;if(xx<0||xx>=W)continue;const r=yy*W+xx;if(bw[r]===1){bw[r]=2;stack[sp++]=r}}}}
    if(area<minA){for(const q of list)bw[q]=0;continue}
    const bwd=x1-x0+1,bh=y1-y0+1;
    if((bh>H*.12&&bwd*12<bh)||(bwd>W*.3&&bh*25<bwd)){   // linii verticale/orizontale (marginea scanării, chenare) → afară
      sp=0;stack[sp++]=p;bw[p]=3;
      while(sp){const q=stack[--sp];const x=q%W,y=(q/W)|0;
        for(let dy=-1;dy<=1;dy++){const yy=y+dy;if(yy<0||yy>=H)continue;for(let dx=-1;dx<=1;dx++){const xx=x+dx;if(xx<0||xx>=W)continue;const r=yy*W+xx;if(bw[r]===2){bw[r]=3;stack[sp++]=r}}}}
    }
  }
  for(let j=0;j<W*H;j++)if(bw[j]===3)bw[j]=0;
  for(let i=0,j=0;j<W*H;i+=4,j++){const v=bw[j]?0:255;d[i]=d[i+1]=d[i+2]=v;d[i+3]=255}
  g.putImageData(img,0,0);
  const cut=(x0,x1)=>{const o=document.createElement("canvas");o.width=x1-x0;o.height=H;o.getContext("2d").drawImage(c,x0,0,x1-x0,H,0,0,x1-x0,H);return o};
  if(W>H*1.15){
    const col=new Float32Array(W);for(let y=0;y<H;y+=2)for(let x=0;x<W;x++)col[x]+=bw[y*W+x];
    let best=-1,bv=1e18;const lo=Math.round(W*.42),hi=Math.round(W*.58);
    for(let x=lo;x<hi;x++){let s2=0;for(let t=-15;t<=15;t++)s2+=col[x+t]||0;if(s2<bv){bv=s2;best=x}}
    return [cut(0,best),cut(best,W)];
  }
  return [cut(0,W)];
}
function ocrParas(data){
  const out=[],clean=t=>t.replace(/(^|\s)[|¦]+(?=\s|$)/g," ").replace(/^[|¦\s]+|[|¦\s]+$/g,"").replace(/\s+/g," ").trim();
  for(const bl of data.blocks||[]){
    const lines=[];
    for(const p of bl.paragraphs||[]){
      if(p.confidence<55)continue;                                  // zonele cu poze dau „litere” fără sens
      const raw=(p.lines||[]).map(l=>l.text).join(" ");
      const letters=(raw.match(/[A-Za-zĂÂÎȘȚăâîșțŞŢşţ]/g)||[]).length;
      if(letters<raw.replace(/\s/g,"").length*.7)continue;
      if((p.lines||[]).length===1&&/^\s*\d{1,4}\s+[A-ZĂÂÎȘȚŞŢ .,-]{6,}$|^[A-ZĂÂÎȘȚŞŢ .,-]{6,}\s+\d{1,4}\s*$/.test(raw.trim()))continue;   // antetul paginii
      (p.lines||[]).forEach((l,k)=>{const t=clean(l.text);if(t&&!/^\d{1,4}$/.test(t))lines.push({t,x0:l.bbox.x0,x1:l.bbox.x1,first:k===0})});
    }
    if(!lines.length)continue;
    const q=(a,f)=>{const v=a.slice().sort((x,y)=>x-y);return v[Math.min(v.length-1,Math.floor(v.length*f))]};
    const left=q(lines.map(l=>l.x0),.2),right=q(lines.map(l=>l.x1),.8),Wd=Math.max(1,right-left);
    let cur="";
    lines.forEach((l,i)=>{
      const pv=lines[i-1];
      // paragraf nou: rând retras, rândul dinainte scurt (sfârșit de paragraf sau titlu), sau Tesseract a văzut un paragraf nou după un rând incomplet
      const endP=/[.!?:;”»"…)]$/.test(pv?pv.t:"");
      const brk=!pv||l.x0-left>Wd*.03||pv.x1<left+Wd*.55||(endP&&pv.x1<right-Wd*.1)||(l.first&&endP&&pv.x1<right-Wd*.04);
      if(brk&&cur){out.push(cur);cur=""}
      cur=!cur?l.t:/[-‐‑]$/.test(cur)&&/^[a-zăâîșţțş]/.test(l.t)?cur.replace(/[-‐‑]$/,"")+l.t:cur+" "+l.t;
    });
    if(cur)out.push(cur);
  }
  return out.map(t=>t.replace(/\s+([,.;:!?»”])/g,"$1").trim()).filter(t=>t.length>1);
}
function textToParas(items){
  const lines=[];let cur=null,prevEnd=null;
  for(const it of items){
    if(typeof it.str!=="string")continue;
    const tr=it.transform||[1,0,0,1,0,0],x=tr[4],y=tr[5],h=Math.max(4,Math.hypot(tr[2],tr[3])||it.height||10);
    if(!cur||Math.abs(cur.y-y)>h*.55){cur={y,x,h,t:"",xe:x};lines.push(cur);prevEnd=null}
    if(it.str){
      if(cur.t&&!/\s$/.test(cur.t)&&!/^\s/.test(it.str)&&prevEnd!==null&&x-prevEnd>h*.18)cur.t+=" ";
      cur.t+=it.str;prevEnd=x+(it.width||0);cur.xe=Math.max(cur.xe,prevEnd);
    }
    if(it.hasEOL){cur=null}
  }
  const L=lines.map(l=>({...l,t:l.t.replace(/\s+/g," ").trim()})).filter(l=>l.t&&!/^\d{1,4}$/.test(l.t));
  if(!L.length)return [];
  const gaps=[];for(let i=1;i<L.length;i++){const g=Math.abs(L[i-1].y-L[i].y);if(g>0)gaps.push(g)}
  gaps.sort((a,b)=>a-b);const med=gaps[Math.floor(gaps.length/2)]||L[0].h*1.2;
  const minX=Math.min(...L.map(l=>l.x)),maxXe=Math.max(...L.map(l=>l.xe));
  const out=[];let p="";
  L.forEach((l,i)=>{
    const prev=L[i-1];
    const newPara=!prev||Math.abs(prev.y-l.y)>med*1.45||(l.x-minX>l.h*1.2&&l.x-minX<(maxXe-minX)*.3)||(prev&&prev.xe<maxXe-(maxXe-minX)*.18&&/[.!?:”»"…]$/.test(prev.t));
    if(newPara&&p){out.push(p);p=""}
    if(p.endsWith("-")&&/^[a-zăâîșțşţ]/.test(l.t))p=p.slice(0,-1)+l.t;
    else p+=(p?" ":"")+l.t;
  });
  if(p)out.push(p);
  return out;
}
function unDraw(el){
  if(el.tagName==="SECTION")return;
  if(!el.dataset.st)return;delete el.dataset.st;
  try{el._task&&el._task.cancel()}catch(e){}
  const c=el.querySelector("canvas");if(c){c.width=c.height=0}
  el.innerHTML=`<span>${el.dataset.n}</span>`;
}
function updPage(){
  if(!RD||!RD.pages)return;
  const box=$("rd-pages"),y=box.scrollTop+box.clientHeight*.4,P2=RD.pages;
  let lo=0,hi=P2.length-1;
  while(lo<hi){const m=(lo+hi+1)>>1;if(P2[m].offsetTop<=y)lo=m;else hi=m-1}
  const n=lo+1;
  RD.cur=n;clearTimeout(RD.saveT);RD.saveT=setTimeout(saveProgress,700);
  $("rd-pg").textContent=`${n} / ${RD.doc.numPages}`;
}
function saveProgress(){if(!RD)return;const a=rdSafeAnchor();if(a){RD.b.pos={...a,t:Date.now(),auto:1};RD.b.pg=a.n}else RD.b.pg=RD.cur;window.ReadHist&&ReadHist.track(RD.b,0,RD.b.pg);RD.b.last=Date.now();bk.put(RD.b).catch(()=>{})}
// locul citit e ținut minte continuu, dar numai cât ecranul are aceeași lățime:
// la rotire textul se reașază și poziția veche de scroll ar arăta altă pagină (de ex. 20 → 40)
function rdTrack(){if(!RD||!RD.pages)return;const w=$("rd-pages").clientWidth;if(RD.aw==null)RD.aw=w;if(w!==RD.aw||RD.rot)return;
  if(RD.pin&&Date.now()<RD.pin.until){RD.an=RD.pin.a;return}const a=rdAnchor();if(a)RD.an=a}
function rdSafeAnchor(){if(!RD)return null;const w=$("rd-pages").clientWidth;if(RD.rot||(RD.aw!=null&&w!==RD.aw))return RD.an||null;if(RD.pin&&Date.now()<RD.pin.until)return RD.pin.a;return rdAnchor()||RD.an||null}
// ── locul exact în carte: pagina + paragraful + cât din el ai citit (linia de citit e la 25% din ecran) ──
const RLINE=.25;
function rdAnchor(){
  if(!RD||!RD.pages)return null;
  const box=$("rd-pages"),bb=box.getBoundingClientRect(),y=bb.top+box.clientHeight*RLINE;
  const pg=RD.pages.find(el=>{const r=el.getBoundingClientRect();return r.top<=y&&r.bottom>y});
  if(!pg)return null;const n=+pg.dataset.n,r=pg.getBoundingClientRect();
  if(RD.mode==="text"){
    const ps=[...pg.querySelectorAll("p")];
    const i=ps.findIndex(p=>{const q=p.getBoundingClientRect();return q.bottom>y});
    if(i>=0&&!pg.classList.contains("wait")){const q=ps[i].getBoundingClientRect();return {m:"text",n,p:i,f:Math.max(0,Math.min(1,(y-q.top)/Math.max(1,q.height)))}}
  }
  return {m:RD.mode,n,f:Math.max(0,Math.min(1,(y-r.top)/Math.max(1,r.height)))};
}
function rdApply(a){
  if(!RD||!a)return false;
  const box=$("rd-pages"),pg=RD.pages[a.n-1];if(!pg)return false;
  const bb=box.getBoundingClientRect();let el=pg,f=a.f||0;
  if(RD.mode==="text"&&a.m==="text"&&a.p!=null){const p=pg.querySelectorAll("p")[a.p];if(!p)return false;el=p}
  else if(RD.mode==="text"&&a.m!=="text")f=0;
  const r=el.getBoundingClientRect();
  box.scrollTop+=r.top-bb.top+f*r.height-box.clientHeight*RLINE;
  return true;
}
// după deschidere ținem locul fix câteva secunde, cât se completează paginile din jur
function rdReanchor(){if(RD&&RD.pin&&Date.now()<RD.pin.until)rdApply(RD.pin.a)}
function rdRestore(){
  if(!RD)return;const a=RD.want;RD.want=null;
  if(!a)return;const mk=a.fromMark;
  const go=()=>{rdApply(a);RD.pin={a,until:Date.now()+4000};updPage()};
  const pg=RD.pages[a.n-1];
  if(RD.mode==="text"&&pg)fillText(pg).then(go);else go();
  if(mk)toast("Continui de la semnul de carte 🔖");else if(a.resume&&a.n>1)toast(`Continui de unde ai rămas · pagina ${a.n}`);
}
["touchstart","wheel","mousedown"].forEach(ev=>$("rd-pages").addEventListener(ev,()=>{if(RD)RD.pin=null},{passive:true}));
// ── semnul de carte: atingi un cuvânt (sau îl selectezi) → „Pune semnul aici” ──
function markIn(el){
  if(!RD||!RD.b.mark||!el)return;const mk=RD.b.mark;
  if(+el.dataset.n!==mk.n)return;
  el.querySelectorAll(".bmk,.bmr").forEach(x=>x.replaceWith(...(x.classList.contains("bmk")?[document.createTextNode(x.textContent)]:[])));
  if(el.tagName==="SECTION"&&mk.m==="text"){
    const p=el.querySelectorAll("p")[mk.p];if(!p)return;
    // găsim cuvântul după poziția lui în paragraf
    let pos=0;const w=document.createTreeWalker(p,NodeFilter.SHOW_TEXT);let node;
    while((node=w.nextNode())){const L=node.data.length;if(pos+L>mk.c){const st=mk.c-pos,en=Math.min(L,st+mk.w.length);
      const rg=document.createRange();rg.setStart(node,st);rg.setEnd(node,en);const s2=document.createElement("mark");s2.className="bmk";rg.surroundContents(s2);break}pos+=L}
  }else if(el.tagName!=="SECTION"){
    const rb=document.createElement("i");rb.className="bmr";rb.style.top=(mk.f*100).toFixed(2)+"%";el.appendChild(rb);
  }
}
function setMark(mk){
  if(!RD)return;mk.t=Date.now();RD.b.mark=mk;bk.put(RD.b).catch(()=>{});
  RD.pages.forEach(markIn);
  document.querySelectorAll("#rd-pages .bmk,#rd-pages .bmr").forEach(x=>{if(+x.closest("[data-n]").dataset.n!==mk.n)x.classList.contains("bmk")?x.replaceWith(document.createTextNode(x.textContent)):x.remove()});
  toast("Semn de carte pus 🔖");$("rd-bm").classList.add("on");
}
let bmPend=null;
function bmPop(x,y,mk){
  bmPend=mk;const p=$("bm-pop");p.hidden=false;
  $("bm-w").textContent=mk.w?`„${mk.w}”`:"aici";
  $("bm-note").hidden=!(mk.sel&&mk.sel.split(/\s+/).length>=3);
  $("bm-ask").hidden=!(window.BookFind&&(mk.w||mk.sel));$("bm-askt").textContent=window.Gemini&&Gemini.has()?"Întreabă despre asta":"Caută în carte";
  $("bm-dex").hidden=!(window.Dex&&mk.w&&/\p{L}{2,}/u.test(mk.w));
  $("bm-fix").hidden=!(window.BookFind&&mk.m==="text"&&mk.w&&/\p{L}/u.test(mk.w));
  // butoanele stau deasupra degetului; dacă nu încap sus, coboară sub el
  const W=innerWidth,w=p.offsetWidth||210,h=p.offsetHeight||50;p.style.left=Math.max(10,Math.min(W-w-10,x-w/2))+"px";
  p.style.top=(y-h-14>=60?y-h-14:Math.min(innerHeight-h-10,y+24))+"px";
}
function bmHide(){$("bm-pop").hidden=true;bmPend=null}
function wordAt(x,y){
  let node,off;
  if(document.caretRangeFromPoint){const r=document.caretRangeFromPoint(x,y);if(!r)return null;node=r.startContainer;off=r.startOffset}
  else if(document.caretPositionFromPoint){const r=document.caretPositionFromPoint(x,y);if(!r)return null;node=r.offsetNode;off=r.offset}
  if(!node||node.nodeType!==3)return null;
  const t=node.data,isW=ch=>/[\p{L}\p{N}'’-]/u.test(ch);
  let a=off,b=off;while(a>0&&isW(t[a-1]))a--;while(b<t.length&&isW(t[b]))b++;
  if(a===b)return null;
  return {node,a,b,w:t.slice(a,b)};
}
function charIndexIn(p,node,off){let pos=0;const w=document.createTreeWalker(p,NodeFilter.SHOW_TEXT);let nd;while((nd=w.nextNode())){if(nd===node)return pos+off;pos+=nd.data.length}return -1}
let bmT0=0,bmX=0,bmY=0,bmSelT=0;
$("rd-pages").addEventListener("touchstart",e=>{bmT0=Date.now();bmX=e.touches[0].clientX;bmY=e.touches[0].clientY},{passive:true});
$("rd-pages").addEventListener("click",e=>{
  if(!RD)return;
  if(!$("bm-pop").hidden){bmHide();return}
  if(String(getSelection()||"").trim())return;           // ai selectat cu degetul: se ocupă selecția
  const x=e.clientX,y=e.clientY;
  if(RD.mode==="text"){
    const p=e.target.closest(".txp p"),sec=e.target.closest(".txp");if(!p||!sec)return;
    const hit=wordAt(x,y);if(!hit)return;
    const c=charIndexIn(p,hit.node,hit.a);if(c<0)return;
    const q=p.getBoundingClientRect();
    bmPop(x,y,{m:"text",n:+sec.dataset.n,p:[...sec.querySelectorAll("p")].indexOf(p),c,w:hit.w,ci:charIndexIn(p,hit.node,hit.a),ctx:p.textContent,f:Math.max(0,Math.min(1,(y-q.top)/q.height))});
  }else{
    const pg=e.target.closest(".pg");if(!pg)return;const r=pg.getBoundingClientRect();
    bmPop(x,y,{m:"page",n:+pg.dataset.n,f:(y-r.top)/r.height,w:""});
  }
});
// selecție cu degetul (apăsare lungă pe cuvânt)
document.addEventListener("selectionchange",()=>{
  if(!RD||RD.mode!=="text")return;
  const sel=getSelection();if(!sel||sel.isCollapsed||!sel.rangeCount)return;
  const rg=sel.getRangeAt(0),p=rg.startContainer.parentElement&&rg.startContainer.parentElement.closest(".txp p");if(!p)return;
  const sec=p.closest(".txp"),w=String(sel).trim().split(/\s+/)[0];if(!w)return;
  const c=charIndexIn(p,rg.startContainer,rg.startOffset);if(c<0)return;
  const r=rg.getBoundingClientRect(),q=p.getBoundingClientRect();
  const selT=String(sel).replace(/\s+/g," ").trim().slice(0,900);
  clearTimeout(bmSelT);bmSelT=setTimeout(()=>bmPop(r.left+r.width/2,r.top,{m:"text",n:+sec.dataset.n,p:[...sec.querySelectorAll("p")].indexOf(p),c,w:w.slice(0,40),sel:selT,ctx:p.textContent,f:Math.max(0,Math.min(1,(r.top-q.top)/q.height))}),250);
});
// timpul de citit se adună pe zi; la 10 minute se bifează „Citit”
function readTick(){
  if(!RD)return;const now=Date.now(),m=(now-RD.t0)/6e4;
  if(!document.hidden&&m<3){const k=dk();S.rd[k]=(S.rd[k]||0)+m;save();if(S.rd[k]>=10)autoDone("read");window.ReadHist&&ReadHist.track(RD.b,m*60,RD.cur,1)}
  RD.t0=now;
}
setInterval(readTick,30000);
// temporizator de citit: 10 minute pe zi; pornește când deschizi o carte, se oprește când ieși din aplicație
const READ_GOAL=600;let rdTimerInt=0;
const readSecToday=()=>(S.rd[dk()]||0)*60+(RD&&!document.hidden?(Date.now()-RD.t0)/1000:0);
function rdTimerTick(){
  if(!RD)return;
  const sec=readSecToday(),left=READ_GOAL-sec;
  $("reader").classList.toggle("goal",left<=0);
  $("rd-tbar").style.width=Math.min(100,sec/READ_GOAL*100).toFixed(2)+"%";
  if(left>0){$("rd-tm").textContent="⏱ "+fmtM(Math.ceil(left));return}
  $("rd-tm").textContent=`✓ ${Math.floor(sec/60)} min`;
  if(S.rdGoal!==dk()){S.rdGoal=dk();save();bell(.32);toast("10 minute de citit. Bravo!");autoDone("read")}
}
function audioUnlock(){
  try{actx=actx||new (window.AudioContext||window.webkitAudioContext)();if(actx.state==="suspended")actx.resume();
    const b=actx.createBuffer(1,1,22050),src=actx.createBufferSource();src.buffer=b;src.connect(actx.destination);src.start(0)}catch(e){}
}
document.addEventListener("visibilitychange",()=>{if(!RD)return;if(document.hidden){readTick();saveProgress()}else RD.t0=Date.now()});
addEventListener("pagehide",()=>{if(RD)saveProgress()});
function closeReader(){
  if(window.TTS)TTS.stop();
  clearInterval(rdTimerInt);$("reader").classList.remove("goal");
  if(RD){readTick();saveProgress();clearTimeout(RD.saveT);
    if(RD.io)RD.io.disconnect();if(RD.pages)RD.pages.forEach(unDraw);
    try{RD.doc.destroy()}catch(e){}RD=null}
  $("reader").hidden=true;$("rd-pages").innerHTML="";
  renderShelf();renderToday();
}
function zoom(f){
  if(!RD)return;
  if(RD.mode==="text"){const an=rdAnchor();const fs=Math.max(15,Math.min(32,Math.round((S.rdFont||20)+(f>1?2:-2))));S.rdFont=fs;save();$("rd-pages").style.setProperty("--fs",fs+"px");if(an){rdApply(an);RD.pin={a:an,until:Date.now()+1500}}toast(`Litere ${fs}`);return}
  RD.want=rdAnchor();const nz=Math.min(3,Math.max(.6,Math.round(RD.z*f*100)/100));
  if(nz===RD.z)return;RD.z=nz;S.zoom=nz;save();layoutReader(RD.cur);
}
let rdTrkT=0;
$("rd-pages").addEventListener("scroll",()=>{if(!rdRaf)rdRaf=requestAnimationFrame(()=>{rdRaf=0;updPage()});clearTimeout(rdTrkT);rdTrkT=setTimeout(rdTrack,160)},{passive:true});
$("rd-back").addEventListener("click",closeReader);
$("bm-set").addEventListener("click",e=>{e.stopPropagation();if(bmPend){const m=Object.assign({},bmPend);delete m.sel;delete m.ctx;setMark(m)}bmHide();try{getSelection().removeAllRanges()}catch(_){}});
$("bm-fix").addEventListener("click",e=>{e.stopPropagation();const m=bmPend;bmHide();try{getSelection().removeAllRanges()}catch(_){}if(m&&window.BookFind)BookFind.fixWord(m.sel||m.w,m.ctx||"",m.sel?-1:m.ci)});
$("bm-dex").addEventListener("click",e=>{e.stopPropagation();const m=bmPend;bmHide();try{getSelection().removeAllRanges()}catch(_){}if(m&&m.w&&window.Dex)Dex.open(m.w,m.ctx||"")});
$("bm-ask").addEventListener("click",e=>{e.stopPropagation();const m=bmPend;bmHide();try{getSelection().removeAllRanges()}catch(_){}if(!m||!window.BookFind)return;const t=(m.sel||m.w||"").trim();BookFind.open(window.Gemini&&Gemini.has()?(m.sel&&m.sel.split(/\s+/).length>2?`Explică-mi pasajul: „${t.slice(0,400)}”`:`Ce înseamnă „${t}” aici, în contextul cărții?`):t)});
$("rd-tts").addEventListener("click",()=>{if(window.TTS)TTS.start()});
$("rd-find").addEventListener("click",()=>{if(window.BookFind)BookFind.open()});
$("bm-note").addEventListener("click",e=>{e.stopPropagation();if(bmPend&&bmPend.sel&&RD&&window.Grow)Grow.saveNote({t:bmPend.sel,b:RD.b.t,bid:RD.b.id,n:bmPend.n});bmHide();try{getSelection().removeAllRanges()}catch(_){}});
$("rd-bm").addEventListener("click",()=>{
  if(!RD)return;const mk=RD.b.mark;
  if(!mk){toast("Atinge un cuvânt din carte ca să pui semnul acolo");return}
  const a={m:mk.m,n:mk.n,p:mk.p,f:mk.f},pg=RD.pages[mk.n-1];
  const go=()=>{rdApply(a);RD.pin={a,until:Date.now()+3000};updPage();const el=document.querySelector("#rd-pages .bmk,#rd-pages .bmr");if(el){el.classList.remove("flash");void el.offsetWidth;el.classList.add("flash")}};
  if(RD.mode==="text"&&pg)fillText(pg).then(go);else go();
});
$("rd-mode").addEventListener("click",()=>{
  if(!RD)return;
  RD.want=rdAnchor();
  RD.mode=RD.mode==="text"?"page":"text";S.rdMode=RD.mode;save();
  $("rd-mode").setAttribute("aria-pressed",RD.mode==="text");$("reader").classList.toggle("textmode",RD.mode==="text");
  layoutReader(RD.cur);toast(RD.mode==="text"?"Mod text: litere mari, le reglezi cu − și +":"Mod pagină");
});
$("rd-zi").addEventListener("click",()=>zoom(1.25));
$("rd-zo").addEventListener("click",()=>zoom(.8));
$("rd-night").addEventListener("click",()=>{S.night=!S.night;save();$("reader").classList.toggle("night",S.night);$("rd-night").setAttribute("aria-pressed",S.night)});
$("rd-del").addEventListener("click",async()=>{
  if(!RD)return;const b=RD.b;
  if(!confirm(`Ștergi „${b.t}” de pe raft?`))return;
  bkGone.add(b.id);closeReader();removeBook(b.id);
});
let rdResize=0;
function rdOnResize(){
  if(!RD||!RD.pages)return;const box=$("rd-pages"),w=box.clientWidth;
  if(RD.aw==null){RD.aw=w;return}
  if(w===RD.aw&&!RD.rot)return;                 // doar înălțimea s-a schimbat (bara de jos, tastatura): nimic de refăcut
  if(!RD.rot){RD.rot=1;clearTimeout(rdTrkT);if(RD.pin&&Date.now()<RD.pin.until)RD.an=RD.pin.a}
  clearTimeout(rdResize);
  rdResize=setTimeout(()=>{
    if(!RD)return;const an=RD.an,nw=box.clientWidth;
    RD.aw=nw;RD.rot=0;
    if(!an)return;
    if(RD.mode==="text"){                         // textul s-a reașezat singur: doar ne întoarcem la același paragraf
      const pg=RD.pages[an.n-1];const go=()=>{rdApply(an);RD.pin={a:an,until:Date.now()+2500};RD.an=an;updPage()};
      pg?fillText(pg).then(go):go();
    }else{RD.want=an;layoutReader(an.n)}
  },300);
}
addEventListener("resize",rdOnResize);
addEventListener("orientationchange",rdOnResize);
if(window.visualViewport)visualViewport.addEventListener("resize",rdOnResize);

// ── azi: minutele citite, ținta de 10 minute și zilele la rând ──
function readStreak(){let n=0,i=(S.rd[dk()]||0)>=10?0:-1;while((S.rd[dk(dayAt(i))]||0)>=10){n++;i--}return n}
function renderToday(){
  const el=$("today");if(!el)return;const m=S.rd[dk()]||0,p=Math.min(1,m/10),st=readStreak(),mo=dk().slice(0,7);
  const mon=Object.entries(S.rd).filter(([d])=>d.startsWith(mo)).reduce((a,[,v])=>a+v,0);
  const wk=[...Array(7)].map((_,i)=>{const d=dayAt(i-6),v=S.rd[dk(d)]||0;return `<i class="${v>=10?"ok":v>=1?"half":""}" title="${Math.round(v)} min"><u>${["D","L","Ma","Mi","J","V","S"][d.getDay()]}</u></i>`}).join("");
  el.innerHTML=`<div class="td-ring"><svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="18"/><circle cx="22" cy="22" r="18" class="f${p?"":" z"}" style="stroke-dasharray:${(p*113.1).toFixed(1)} 113.1"/></svg><b>${Math.floor(m)}<small>min</small></b></div>
    <div class="td-t"><b>${m>=10?"Ținta de azi e atinsă ✓":m>=1?`Încă ${Math.ceil(10-m)} ${Math.ceil(10-m)===1?"minut":"minute"} până la țintă`:"Citește 10 minute azi"}</b><small>${st?`🔥 ${st} ${st===1?"zi":"zile"} la rând · `:""}${mon>=60?`${Math.floor(mon/60)} h ${Math.round(mon%60)} min`:Math.round(mon)+" min"} luna asta</small><div class="td-w">${wk}</div></div>`;
}
// ── notițe din cărți ──
const Grow=window.Grow={saveNote(o){S.notes.push({id:Date.now().toString(36)+Math.random().toString(36).slice(2,6),t:o.t,b:o.b,bid:o.bid,n:o.n,d:Date.now()});save();toast("Salvat în notițe ❝")}};
function renderNotes(){
  const R=$("notes-root"),N=S.notes.slice().reverse();
  R.innerHTML=N.length?`<p class="note">${N.length===1?"O notiță":N.length+(N.length%100>0&&N.length%100<20?" notițe":" de notițe")}</p>${N.map(n=>`<article class="ncard" data-nt="${esc(n.id)}"><span class="nq">❝</span><p>${esc(n.t)}</p>
    <div class="nmeta"><b>${esc(n.b||"")}</b>${n.n?` · p. ${n.n}`:""} · ${new Date(n.d).toLocaleDateString("ro-RO",{day:"numeric",month:"short"})}</div>
    <div class="nacts"><button data-na="copy">Copiază</button><button data-na="img">Imagine</button>${n.bid?`<button data-na="open">Deschide cartea</button>`:""}<button data-na="del" class="ndel">Șterge</button></div></article>`).join("")}`
  :`<div class="gempty big"><span>❝</span><b>Notițele tale din cărți</b>Deschide o carte în modul text (Aa), ține apăsat pe un cuvânt și trage ca să selectezi fraza, apoi apasă „Salvează în notițe”.</div>`;
}
async function noteImage(n){
  const W=1080,H=1350,c=document.createElement("canvas");c.width=W;c.height=H;const g=c.getContext("2d");
  const r=g.createRadialGradient(W/2,H*.4,60,W/2,H*.5,H*.8);r.addColorStop(0,"#4a1c14");r.addColorStop(1,"#160805");g.fillStyle=r;g.fillRect(0,0,W,H);
  g.strokeStyle="#d9a441";g.lineWidth=5;g.strokeRect(46,46,W-92,H-92);g.lineWidth=1.5;g.strokeRect(62,62,W-124,H-124);
  try{await document.fonts.load('500 60px "Newsreader"')}catch(e){}
  let size=n.t.length>420?36:n.t.length>220?46:n.t.length>90?58:72,lines=[];g.fillStyle="#f7ead2";g.textAlign="center";
  for(;;size-=3){g.font=`500 ${size}px Newsreader, Georgia, serif`;lines=[];let l="";for(const w of ("„"+n.t+"”").split(" ")){const t=l?l+" "+w:w;if(g.measureText(t).width>W-240&&l){lines.push(l);l=w}else l=t}lines.push(l);if(lines.length*size*1.34<H-420||size<22)break}
  const lh=size*1.34;let y=H/2-lines.length*lh/2+size*.4;lines.forEach(l=>{g.fillText(l,W/2,y);y+=lh});
  g.fillStyle="#d9a441";g.font="600 32px Figtree, system-ui, sans-serif";g.fillText((n.b||"").slice(0,52)+(n.n?" · p. "+n.n:""),W/2,H-118);
  const blob=await new Promise(r=>c.toBlob(r,"image/png"));await shareFile(new File([blob],"notita.png",{type:"image/png"}));
}
async function shareFile(file){
  if(navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file]});return true}catch(e){if(e&&e.name==="AbortError")return false}}
  const a=document.createElement("a");a.href=URL.createObjectURL(file);a.download=file.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);return true;
}
$("notes-root").addEventListener("click",async e=>{
  const b=e.target.closest("[data-na]");if(!b)return;const n=S.notes.find(x=>x.id===b.closest("[data-nt]").dataset.nt);if(!n)return;const a=b.dataset.na;
  if(a==="copy"){try{await navigator.clipboard.writeText(`„${n.t}” — ${n.b||""}`);toast("Copiat")}catch(_){toast("Nu am putut copia")}}
  if(a==="img"){try{await noteImage(n)}catch(_){toast("Nu am putut crea imaginea")}}
  if(a==="open"){const bk=BOOKS.find(x=>x.id===n.bid);if(bk){bk.pos={m:"page",n:n.n||1,f:0};openBook(n.bid)}else toast("Cartea nu mai e pe raft")}
  if(a==="del"&&confirm("Ștergi notița?")){S.notes=S.notes.filter(x=>x!==n);save();renderNotes()}
});
// ── copia de siguranță ──
const pkIn=document.createElement("input");pkIn.type="file";pkIn.id="pk-in";pkIn.multiple=true;pkIn.hidden=true;document.body.appendChild(pkIn);
pkIn.addEventListener("change",async()=>{
  const fs=[...pkIn.files];pkIn.value="";if(!fs.length)return;
  const m=document.createElement("div");m.className="gsheet in";m.innerHTML=`<div class="gs-card"><h3>Aduc cărțile…</h3><p class="note" id="pk-p">Citesc fișierul…</p><div class="sc-pb"><i id="pk-bar"></i></div><p class="note">Nu închide aplicația.</p></div>`;document.body.appendChild(m);
  try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist()}catch(_){}
  const T={books:0,upd:0,tracks:0},miss=[];
  try{for(const f of fs){const r=await Pack.read(f,(a,n)=>{$("pk-p").textContent=`${a} din ${n}`;$("pk-bar").style.width=Math.round(a/n*100)+"%"});T.books+=r.books;T.upd+=r.upd;T.tracks+=r.tracks;if(r.parts>fs.length)miss.push(r)}
    m.querySelector(".gs-card").innerHTML=`<h3>${T.books||T.upd?"Cărțile sunt aici":"Totul era deja aici"}</h3><p>${[T.books?`${T.books===1?"O carte adusă":T.books+" cărți aduse"}`:"",T.upd?`${T.upd} aduse la zi`:"",T.tracks?`${T.tracks===1?"o melodie":T.tracks+" melodii"}`:"","notițele și istoricul"].filter(Boolean).join(", ")}.</p>${miss.length?`<p class="note">Biblioteca are ${miss[0].parts} fișiere. Adu-le și pe celelalte.</p>`:""}<div class="hadd-b">${miss.length?`<label class="btn" for="pk-in">Alege următorul</label>`:""}<button class="btn${miss.length?" ghost":""}" data-x>Gata</button></div>`;
  }catch(err){m.querySelector(".gs-card").innerHTML=`<h3>Nu a mers</h3><p>${esc(err&&err.name==="QuotaExceededError"?"Nu mai e destul loc pe telefon. Eliberează spațiu și încearcă din nou.":err.message||"Fișierul nu a putut fi citit.")}</p><div class="hadd-b"><button class="btn" data-x>Închide</button></div>`}
  m.addEventListener("click",e=>{if(e.target.closest("[data-x],label"))m.remove()});show(S.sub);window.Music&&Music.reload&&Music.reload();
});
$("bk-more").addEventListener("click",()=>{
  const m=document.createElement("div");m.className="gsheet";
  m.innerHTML=`<div class="gs-card"><i class="gs-grab"></i><h3>Biblioteca</h3>
    <div class="ms"><b>Copie de siguranță</b><p class="note">Cărțile, notițele și istoricul într-un fișier. Fă una din când în când: dacă ștergi aplicația, se șterge tot ce e în ea.</p><div id="pk-ui"><button class="btn ghost" id="pk-go">Fă o copie</button></div></div>
    <div class="ms"><b>Adu cărțile dintr-o copie</b><p class="note">De exemplu când schimbi telefonul. Ce ai deja aici rămâne.</p><label class="btn ghost" for="pk-in">Alege fișierul</label></div>
    <div class="ms"><b>Cheia Gemini</b><p class="note">Pentru întrebări despre carte, corectorul de cuvinte și vocea Gemini.</p><div id="gm-ui"></div></div>
    <div class="hadd-b"><button class="btn" data-x>Închide</button></div></div>`;
  document.body.appendChild(m);requestAnimationFrame(()=>m.classList.add("in"));
  const shut=()=>{m.classList.remove("in");setTimeout(()=>m.remove(),330)};
  const gm=()=>{const b=m.querySelector("#gm-ui");if(Gemini.has()){b.innerHTML=`<p>✓ Cheia e pusă (…${esc(Gemini.tail())}) <button class="lk" id="gm-del">Șterge</button></p>`;b.querySelector("#gm-del").onclick=()=>{if(confirm("Ștergi cheia Gemini de pe telefon?")){Gemini.remove();gm()}}}else{b.innerHTML=Gemini.form("");Gemini.wire(b,gm)}};gm();
  m.addEventListener("click",e=>{if(e.target===m||e.target.closest("[data-x]")||e.target.closest('label[for="pk-in"]')){setTimeout(shut,60);return}if(e.target.closest("#pk-go"))Pack.ui(m.querySelector("#pk-ui"))});
});
$("sh-view").addEventListener("click",()=>{S.view=S.view==="cov"?"":"cov";save();renderShelf()});
// ── paginile aplicației ──
function show(v){
  S.sub=v;save();["carti","notite","istoric"].forEach(k=>{$("v-"+k).hidden=k!==v});
  document.querySelectorAll("#nav [data-v]").forEach(b=>b.setAttribute("aria-selected",b.dataset.v===v));
  if(v==="carti"){renderShelf();renderToday()}else if(v==="notite")renderNotes();else ReadHist.render();
  scrollTo(0,0);
}
$("nav").addEventListener("click",e=>{const b=e.target.closest("[data-v]");if(b)show(b.dataset.v)});
addEventListener("load",()=>show(S.sub));
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&!RD)renderToday()});
// actualizări: versiunea nouă se încarcă singură, dar nu în timp ce citești
if("serviceWorker" in navigator){
  const had=!!navigator.serviceWorker.controller;let done=false;
  navigator.serviceWorker.register("sw.js",{updateViaCache:"none"}).then(r=>{r.update().catch(()=>{});document.addEventListener("visibilitychange",()=>{if(!document.hidden)r.update().catch(()=>{})})}).catch(()=>{});
  navigator.serviceWorker.addEventListener("controllerchange",()=>{if(!had||done||RD||document.querySelector(".gsheet"))return;done=true;location.reload()});
}
