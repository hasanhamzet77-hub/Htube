// IMPERIUM — Carte audio: cititorul îți citește cartea cu voce, de unde ai rămas.
// Trei voci: Gemini (naturală, cheia gratuită, cu limită pe zi), vocea de pe telefon (Piper, fără limită, fără internet după descărcare)
// sau vocea iPhone. Gemini și cea de pe telefon merg și cu ecranul blocat.
// Paragraful citit se luminează. „Mod mașină”: ecran negru, butoane mari, ecranul nu se stinge.
(function(){
const $t=id=>document.getElementById(id);
const e=s=>String(s??"").replace(/[&<>"]/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[m]));
const SS=window.speechSynthesis;
// stilurile vocii Gemini
const STY={wise:["🧙 Bătrân înțelept","Un bătrân înțelept, cu voce gravă, caldă și liniștită. Vorbește rar, cu pauze scurte de gândire, ca un mentor care împărtășește învățături de viață."],
  calm:["📖 Narator calm","Narator de carte audio: calm, clar, cald, ritm moderat."],nat:["🎙 Natural",""]};
const st=()=>{S.tts=S.tts||{};const T=S.tts;if(!T.rate)T.rate=1;if(!T.sty){T.sty="wise";if(!T.gvPick)T.gv="Algenib"}if(!T.gv)T.gv="Algenib";if(!T.eng)T.eng=window.Gemini&&Gemini.has()?"gem":"ios";return T};
const gem=()=>st().eng==="gem"&&window.Gemini&&Gemini.has();
const loc=()=>st().eng==="loc"||!!(P&&P.forceLoc&&(st().eng==="gem"||st().eng==="cld"));
const cld=()=>st().eng==="cld"&&!!Cloud.key()&&!(P&&P.forceLoc);
const gxPrompt=()=>{const sty=(STY[st().sty]||STY.wise)[1];return "Citește în limba română textul următor, ca într-o carte audio, cu emoția și intonația potrivite conținutului."+(sty?" Vocea: "+sty:"")};
const aud=()=>gem()||loc()||cld();
// cum sună vocea de pe telefon pe fiecare stil: ritm (len), cât de grav (deep: o coborâm puțin), pauza dintre propoziții
const LST={wise:{len:1.08,deep:.87,gap:.5,noise:.5},calm:{len:1.04,deep:.95,gap:.38,noise:.55},nat:{len:1,deep:1,gap:.3,noise:.6}};
// ── Google Cloud Text-to-Speech, voci „Chirp 3 HD” (aceleași voci ca Gemini, în română): cheie separată, ținută doar pe telefon ──
const Cloud=(()=>{const K="imp-gtts-key",U="imp-gtts-use",GX="imp-gtts-gx";let voices=null;
  // modelele Gemini disponibile prin Cloud Text-to-Speech (cu instrucțiuni de stil și emoție); 3.1 e cel mai nou
  const GM=["gemini-3.1-flash-tts-preview","gemini-2.5-flash-tts","gemini-2.5-pro-tts"];
  let gx=null;try{gx=JSON.parse(localStorage.getItem(GX)||"null")}catch(_){}
  const setGx=v=>{gx=v;try{localStorage.setItem(GX,JSON.stringify(v))}catch(_){}};
  const key=()=>{try{return localStorage.getItem(K)||""}catch(_){return ""}};
  const month=()=>new Date().toISOString().slice(0,7);
  const rd=()=>{try{const u=JSON.parse(localStorage.getItem(U)||"{}");return u.m===month()?u:{m:month(),c:0,g:0,s:0}}catch(_){return {m:month(),c:0,g:0,s:0}}};
  const used=()=>rd().c||0;
  const add=(n,g,sec)=>{const u=rd();if(g){u.g=(u.g||0)+n;u.s=(u.s||0)+(sec||0)}else u.c=(u.c||0)+n;try{localStorage.setItem(U,JSON.stringify(u))}catch(_){}};
  // cost estimat Gemini: 25 de „tokeni” audio pe secundă; 2.5 Flash = 10 $/milion, 3.1 Flash = 20 $/milion
  const cost=()=>{const u=rd();return (u.s||0)*25/1e6*(gx&&gx.m&&/2\.5-flash/.test(gx.m)?10:20)};
  async function call(path,body){
    const r=await fetch("https://texttospeech.googleapis.com/v1/"+path,{method:body?"POST":"GET",headers:{"content-type":"application/json","x-goog-api-key":key()},body:body?JSON.stringify(body):undefined});
    if(!r.ok){let msg="";try{const j=await r.json();msg=(j.error&&j.error.message)||""}catch(_){}
      const e=new Error(r.status===429?"Limita Google Cloud atinsă":/billing/i.test(msg)?"Proiectul Google Cloud nu are facturarea activată (Billing). Vezi pașii din setări.":/not been used|disabled|SERVICE_DISABLED/i.test(msg)?"API-ul „Cloud Text-to-Speech” nu e activat în proiect. Vezi pașii din setări.":/API key not valid|API_KEY_INVALID/i.test(msg)?"Cheia Google Cloud nu e validă.":/blocked|restrict/i.test(msg)?"Cheia nu are voie la Text-to-Speech (restricții). Vezi pașii din setări.":"Google Cloud: "+(msg||"eroare "+r.status));
      e.status=r.status;e.raw=msg;throw e}
    return r.json()}
  async function name(v){
    const want="ro-RO-Chirp3-HD-"+v;if(!voices){try{voices=((await call("voices?languageCode=ro-RO")).voices||[]).map(x=>x.name)}catch(_){voices=[]}}
    return voices.includes(want)||!voices.length?want:(voices.find(n=>/Chirp3-HD/.test(n)&&n.endsWith(v))||voices.find(n=>/Chirp3-HD/.test(n))||want)}
  const blob=j=>{const bin=atob(j.audioContent||""),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
    if(!u.length)throw new Error("Google Cloud nu a trimis sunet.");return new Blob([u],{type:"audio/mpeg"})};
  async function chirp(text,v){const j=await call("text:synthesize",{input:{text},voice:{languageCode:"ro-RO",name:await name(v)},audioConfig:{audioEncoding:"MP3"}});add(text.length);return blob(j)}
  // Gemini (expresiv): textul + instrucțiunea de stil; dacă cheia/proiectul nu are voie, ținem minte și citim cu Chirp HD
  async function gemini(text,v,prompt){
    const L=gx&&gx.m?[gx.m,...GM.filter(m=>m!==gx.m)]:GM;let last;
    for(const m of L){
      try{const j=await call("text:synthesize",{input:{prompt:prompt||"Citește următorul text în limba română, natural, cu emoția potrivită textului.",text},voice:{languageCode:"ro-RO",name:v,modelName:m},audioConfig:{audioEncoding:"MP3"}});
        const b=blob(j);if(!gx||gx.m!==m)setGx({m,ok:1});add(text.length,1,text.length/15);return b}
      catch(e){last=e;if(e.status===429)throw e;
        if(e.status===401||e.status===403){setGx({ok:0,why:e.raw||e.message});throw e}
        if(e.status===400||e.status===404)continue;throw e}
    }
    setGx({ok:0,why:last&&(last.raw||last.message)});throw last||new Error("Gemini nu e disponibil prin Google Cloud.")}
  async function synth(text,v,expr,prompt){
    if(expr&&!(gx&&gx.ok===0)){try{return await gemini(text,v,prompt)}catch(e){if(e.status===429)throw e;
      if(window.toast&&!synth.told){synth.told=1;toast("Gemini expresiv nu merge cu această cheie; citesc cu Google HD simplu. Detalii în ⚙︎.")}}}
    return chirp(text,v)}
  return {key,used,synth,cost,gx:()=>gx,resetGx:()=>{setGx(null);synth.told=0},rd,save:k=>{try{localStorage.setItem(K,k.trim());voices=null;setGx(null);synth.told=0}catch(_){}},remove:()=>{try{localStorage.removeItem(K)}catch(_){}}};
})();
// ── motorul de pe telefon (piper-worker.js) ──
const Local=(()=>{let w=null,seq=0,ok=null;const cb=new Map();
  function wk(){if(w)return w;w=new Worker("piper-worker.js");
    w.onmessage=ev=>{const m=ev.data;if(m.t==="prog"){Local.prog=m;if(Local.onprog)Local.onprog(m);return}
      const c=cb.get(m.id);if(!c)return;cb.delete(m.id);m.t==="err"?c[1](new Error(m.msg)):c[0](m)};
    w.onerror=ev=>{for(const[,c] of cb)c[1](new Error("Motorul vocii de pe telefon s-a oprit"));cb.clear();w=null;ev.preventDefault&&ev.preventDefault()};return w}
  const ask=m=>new Promise((res,rej)=>{const id=++seq;cb.set(id,[res,rej]);wk().postMessage({...m,id})});
  return {prog:null,onprog:null,
    has:async()=>{if(ok)return true;try{ok=(await ask({t:"status"})).ok}catch(_){ok=false}return ok},
    get ok(){return !!ok},
    load:async()=>{await ask({t:"load"});ok=true},
    remove:async()=>{await ask({t:"remove"});ok=false},
    synth:async(text)=>{const o=LST[st().sty]||LST.wise,m=await ask({t:"synth",text,len:o.len,noise:o.noise,gap:o.gap});return wavF(stretch(m.pcm,o.deep),m.sr)}};
})();
// întinde sunetul (d<1): vocea devine mai gravă și puțin mai rară (efectul de „bătrân”), dar fișierul rămâne la rată standard
function stretch(f,d){if(d>=.999)return f;const n=Math.floor(f.length/d),o=new Float32Array(n);for(let i=0;i<n;i++){const x=i*d,k=x|0,t=x-k;o[i]=(f[k]||0)*(1-t)+(f[k+1]||0)*t}return o}
// Float32 → WAV
function wavF(f,rate){const b=new ArrayBuffer(44+f.length*2),v=new DataView(b),w=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i))};
  w(0,"RIFF");v.setUint32(4,36+f.length*2,true);w(8,"WAVE");w(12,"fmt ");v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);w(36,"data");v.setUint32(40,f.length*2,true);
  for(let i=0,o=44;i<f.length;i++,o+=2){const x=Math.max(-1,Math.min(1,f[i]));v.setInt16(o,x<0?x*32768:x*32767,true)}
  return new Blob([b],{type:"audio/wav"})}
// vocile Gemini (descrierile sunt ale Google)
const GV=[["Algenib","bărbat · grav, răgușit (bătrân înțelept)"],["Charon","bărbat · calm, explicativ"],["Orus","bărbat · ferm"],["Iapetus","bărbat · clar"],["Sadaltager","bărbat · cunoscător"],["Achird","bărbat · prietenos"],
  ["Gacrux","femeie · matură"],["Sulafat","femeie · caldă"],["Vindemiatrix","femeie · blândă"],["Kore","femeie · fermă"],["Aoede","femeie · lejeră"],["Achernar","femeie · moale"]];
let P=null;
let voices=[];
function loadVoices(){voices=SS?SS.getVoices():[];return voices}
if(SS){loadVoices();SS.onvoiceschanged=()=>{loadVoices();if($t("tt-vs"))drawVoices()}}
const roFirst=()=>{const V=loadVoices();const rank=v=>(/^ro/i.test(v.lang)?0:/^en/i.test(v.lang)?2:1)*10+(/premium|enhanced|îmbunătățit|neural/i.test(v.name+v.voiceURI)?0:1);return V.slice().sort((a,b)=>rank(a)-rank(b)||a.name.localeCompare(b.name))};
function voice(){const T=st(),V=loadVoices();return V.find(v=>v.voiceURI===T.voice)||V.find(v=>/^ro/i.test(v.lang))||null}
function split(t){
  const src=String(t).replace(/[._·…]{3,}/g," ").replace(/\s+/g," ");
  const out=[];for(const s of src.match(/[^.!?…;:]+[.!?…;:]*["”»)]*\s*/g)||[src]){
    let x=s.trim();if(!x||!/\p{L}{2,}/u.test(x))continue;
    while(x.length>220){let k=x.lastIndexOf(", ",220);if(k<80)k=x.lastIndexOf(" ",220);if(k<40)k=220;out.push(x.slice(0,k+1).trim());x=x.slice(k+1).trim()}
    if(x)out.push(x)}
  return out;
}
const PG=new Map();
async function pageParas(R,n){
  const k=R.b.id+":"+n;if(PG.has(k))return PG.get(k);
  let p=[];try{const pg=await R.doc.getPage(n),tc=await pg.getTextContent();p=textToParas(tc.items);
    if(!p.length&&R.b.ocr&&R.b.ocr[n])p=R.b.ocr[n];
    p=p.map(x=>window.roFix?roFix(x,R.b.fix,R.b.wfix,R.b.wrep):x)}catch(_){}
  const out=p.map(x=>split(x));PG.set(k,out);if(PG.size>40)PG.delete(PG.keys().next().value);return out;   // pe pagină: paragrafe → propoziții
}
function mark(pi){
  document.querySelectorAll(".txp p.tts-on").forEach(x=>x.classList.remove("tts-on"));
  if(!P||RD!==P.R||RD.mode!=="text")return;
  const n=P.hn||P.n,p=pi!=null?pi:P.p,sec=RD.pages&&RD.pages[n-1];if(!sec)return;
  if(sec.classList.contains("wait")){fillText(sec).then(()=>mark(pi));return}
  const el=sec.querySelectorAll("p")[p];if(!el)return;el.classList.add("tts-on");
  if(!document.querySelector(".tts-car")){const box=$t("rd-pages"),r=el.getBoundingClientRect(),b=box.getBoundingClientRect();
    if(r.top<b.top+60||r.bottom>b.bottom-140){box.scrollTo({top:box.scrollTop+r.top-b.top-box.clientHeight*.25,behavior:"smooth"});RD.pin=null}}
}
function savePos(n,p){try{P.R.b.pos={m:"text",n,p,f:0,t:Date.now(),auto:1};P.R.b.pg=n;bk.put(P.R.b).catch(()=>{})}catch(_){}}
// ── bucățile de text (≈ 1 minut de citit fiecare), pornind de la o poziție {n,p,s} ──
async function chunkAt(pos){
  const R=P.R,N=R.doc.numPages;let {n,p,s}=pos;const txt=[],parts=[];
  while(n<=N){
    const pg=await pageParas(R,n);
    if(p>=pg.length){if(txt.length&&txt.join(" ").length>250)break;n++;p=0;s=0;continue}
    const sents=pg[p];
    if(s>=sents.length){p++;s=0;continue}
    const t=sents[s],len=txt.join(" ").length;
    const big=loc()?480:900,small=loc()?260:500;
    if(len&&len+t.length>big)break;
    txt.push(t);parts.push({n,p,len});s++;
    if(s>=sents.length&&len+t.length>small){p++;s=0;break}
  }
  if(!txt.length)return null;
  return {key:`${R.b.id}:${pos.n}:${pos.p}:${pos.s}:${loc()?"loc":cld()?"c"+(st().cx!==0?"x":"")+st().gv:st().gv}:${st().sty}`,start:pos,next:{n,p,s},text:txt.join(" "),parts};
}
// ── motorul Gemini: <audio> (merge și cu ecranul blocat, cu butoane pe ecranul de blocare) ──
const BL=new Map();
let audio=null;
function au(){if(audio)return audio;audio=new Audio();audio.setAttribute("playsinline","");audio.preload="auto";
  audio.addEventListener("ended",()=>{if(P&&P.playing&&P.cur&&P.cur.next){P.pos=P.cur.next;playGem()}});
  audio.addEventListener("timeupdate",()=>{if(!P||!P.cur||!P.cur.parts||!audio.duration)return;const f=audio.currentTime/audio.duration*P.cur.text.length;let pi=P.cur.parts[0];for(const x of P.cur.parts)if(x.len<=f)pi=x;
    if(pi&&(P.hn!==pi.n||P.hp!==pi.p)){P.hn=pi.n;P.hp=pi.p;P.n=pi.n;mark(pi.p);ui()}});
  audio.addEventListener("error",()=>{if(P&&P.playing&&P.cur&&P.cur.key){P.err=(P.err||0)+1;if(P.err<3){BL.delete(P.cur.key);playGem()}else{pauseAll();toast("Nu pot reda sunetul acum")}}});
  return audio}
function gen(ch){
  if(BL.has(ch.key))return BL.get(ch.key);
  const pr=(loc()?Local.synth(ch.text):cld()?Cloud.synth(ch.text,st().gv,st().cx!==0,gxPrompt()):Gemini.tts({text:ch.text,voice:st().gv,style:(STY[st().sty]||STY.wise)[1]})).then(b=>URL.createObjectURL(b));
  BL.set(ch.key,pr);pr.catch(()=>BL.delete(ch.key));
  if(BL.size>12){const k=BL.keys().next().value;const v=BL.get(k);BL.delete(k);v.then(u=>URL.revokeObjectURL(u)).catch(()=>{})}
  return pr;
}
async function playGem(){
  if(!P||!P.playing)return;
  if(P.end&&Date.now()>=P.end){stop("Cronometrul de somn s-a terminat. Noapte bună!");return}
  const my=P.tok=(P.tok||0)+1;
  const ch=await chunkAt(P.pos);if(!P||P.tok!==my)return;
  if(!ch){stop("Ai ajuns la sfârșitul cărții. 🎉");return}
  P.cur=ch;P.n=ch.start.n;P.p=ch.start.p;P.hn=ch.start.n;P.hp=ch.start.p;savePos(ch.start.n,ch.start.p);mark(ch.start.p);
  P.wait=BL.has(ch.key)?"":loc()?(Local.ok?"Se pregătește vocea…":"Pornesc vocea de pe telefon…"):cld()?"Google pregătește vocea…":"Gemini pregătește vocea…";ui();
  let url;
  for(let tr=0;tr<5;tr++){
    try{url=await gen(ch);break}
    catch(err){if(!P||P.tok!==my)return;
      // limita Google atinsă: dacă vocea de pe telefon e descărcată, continuăm cu ea, fără pauză
      if((err.status===429||(cld()&&err.status>=400))&&!loc()&&await Local.has()){if(!P||P.tok!==my)return;P.forceLoc=true;toast(err.status===429?"Limita Google s-a atins. Continui cu vocea de pe telefon (fără limită).":(err.message||"Google nu răspunde")+" Continui cu vocea de pe telefon.");playGem();return}
      if(err.status===429){P.wait="Limita gratuită Google: aștept 30 s…";ui();await new Promise(r=>setTimeout(r,30000));if(!P||P.tok!==my)return;continue}
      P.wait="";pauseAll();toast(err.message||(loc()?"Vocea de pe telefon nu merge acum":"Vocea Gemini nu merge acum"));return}
  }
  if(!P||P.tok!==my||!url)return;
  P.wait="";P.err=0;const a=au();a.src=url;a.playbackRate=st().rate;a.play().catch(()=>{if(P){P.playing=false;ui()}});
  ui();media();
  // pregătim deja următoarele două bucăți, ca să nu fie pauze între ele
  chunkAt(ch.next).then(c2=>{if(c2&&P){gen(c2).catch(()=>{});chunkAt(c2.next).then(c3=>{if(c3&&P)setTimeout(()=>{if(P)gen(c3).catch(()=>{})},4000)})}});
}
// ── motorul iPhone (speechSynthesis) ──
async function playIos(){
  if(!P||!P.playing||!SS)return;
  if(P.end&&Date.now()>=P.end){stop("Cronometrul de somn s-a terminat. Noapte bună!");return}
  const R=P.R;let {n,p,s}=P.pos,pg=await pageParas(R,n);
  while(true){if(n>R.doc.numPages){stop("Ai ajuns la sfârșitul cărții. 🎉");return}
    if(p>=pg.length){n++;p=0;s=0;pg=await pageParas(R,n);continue}if(s>=pg[p].length){p++;s=0;continue}break}
  if(!P||!P.playing)return;
  P.pos={n,p,s};P.n=n;P.p=p;P.hn=n;P.hp=p;mark(p);if(s===0)savePos(n,p);
  const txt=pg[p][s],u=new SpeechSynthesisUtterance(txt),v=voice();
  if(v){u.voice=v;u.lang=v.lang}else u.lang="ro-RO";u.rate=st().rate;
  const my=P.tok=(P.tok||0)+1,t0=Date.now();
  u.onend=()=>{if(!P||P.tok!==my||!P.playing)return;
    // vocea iPhone „vorbește” mult prea repede = de fapt nu se aude (se întâmplă în aplicațiile de pe ecranul principal)
    if(txt.length>40&&Date.now()-t0<txt.length*15){P.fast=(P.fast||0)+1;if(P.fast>=3){pauseAll();silentHelp();return}}else P.fast=0;
    P.pos={n,p,s:s+1};playIos()};
  u.onerror=ev=>{if(!P||P.tok!==my)return;if(ev.error==="interrupted"||ev.error==="canceled")return;P.pos={n,p,s:s+1};setTimeout(playIos,200)};
  P.cur={text:txt};ui();SS.speak(u);
}
function silentHelp(){
  const m=document.createElement("div");m.className="gsheet";m.innerHTML=`<div class="gs-card"><i class="gs-grab"></i><h3>Vocea iPhone nu se aude</h3>
    <p class="note">Pe iPhone, vocea sistemului deseori nu merge în aplicațiile puse pe ecranul principal. Vocea Gemini e mult mai naturală și merge și cu ecranul blocat.</p>
    <div class="hadd-b"><button class="btn ghost" data-x>Închide</button><button class="btn" id="sh-g">Folosește vocea Gemini</button></div></div>`;
  document.body.appendChild(m);requestAnimationFrame(()=>m.classList.add("in"));
  const shut=()=>{m.classList.remove("in");setTimeout(()=>m.remove(),330)};
  m.addEventListener("click",ev=>{if(ev.target===m||ev.target.closest("[data-x]"))shut();if(ev.target.closest("#sh-g")){shut();if(window.Gemini&&Gemini.has()){st().eng="gem";save();if(P){P.playing=true;go()}}else keySheet()}});
}
function keySheet(){
  const m=document.createElement("div");m.className="gsheet";m.innerHTML=`<div class="gs-card"><i class="gs-grab"></i><h3>🎧 Vocea Gemini</h3>${Gemini.form("<p>Pentru vocea naturală ai nevoie de cheia gratuită Gemini (aceeași ca la lupă).</p>")}</div>`;
  document.body.appendChild(m);requestAnimationFrame(()=>m.classList.add("in"));
  const shut=()=>{m.classList.remove("in");setTimeout(()=>m.remove(),330)};
  m.addEventListener("click",ev=>{if(ev.target===m)shut()});Gemini.wire(m,()=>{shut();st().eng="gem";save();if(P){P.playing=true;go()}});
}
// ── comenzi comune ──
const go=()=>aud()?playGem():playIos();
async function wake(on){
  try{if(on&&"wakeLock" in navigator&&P&&!P.wake){P.wake=await navigator.wakeLock.request("screen");P.wake.addEventListener("release",()=>{if(P)P.wake=null})}
    else if(!on&&P&&P.wake){P.wake.release();P.wake=null}}catch(_){}
}
function media(){
  if(!("mediaSession" in navigator)||!P)return;
  try{navigator.mediaSession.metadata=new MediaMetadata({title:P.R.b.t,artist:`Pagina ${P.n} din ${P.R.doc.numPages}`,album:"IMPERIUM · carte audio",artwork:[{src:"icon-192.png",sizes:"192x192",type:"image/png"}]});
    navigator.mediaSession.setActionHandler("play",()=>{if(P&&!P.playing)toggle()});
    navigator.mediaSession.setActionHandler("pause",()=>{if(P&&P.playing)toggle()});
    navigator.mediaSession.setActionHandler("nexttrack",()=>skip(1));
    navigator.mediaSession.setActionHandler("previoustrack",()=>skip(-1))}catch(_){}
}
function start(){
  if(!RD)return;
  if(P&&P.R===RD){toggle();return}
  stop();
  const a=(typeof rdSafeAnchor==="function"&&rdSafeAnchor())||{n:RD.cur||1,p:0};
  P={R:RD,pos:{n:a.n||RD.cur||1,p:a.m==="text"&&a.p!=null?a.p:0,s:0},n:a.n||RD.cur||1,p:0,playing:true};
  // iPhone dă voie la sunet doar dintr-o atingere: „deblocăm” acum ambele motoare
  const A=au();A.src="data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";A.play().catch(()=>{});
  if(SS&&!aud()){SS.cancel();const w=new SpeechSynthesisUtterance(" ");w.volume=0;SS.speak(w)}
  if(window.Music)Music.duck(true);
  wake(true);bar();
  if(st().eng==="cld"&&!Cloud.key()){P.playing=false;ui();settings();toast("Pune întâi cheia Google Cloud (o singură dată)");return}
  if(st().eng==="loc"){Local.has().then(ok=>{if(!P)return;if(ok)go();else{P.playing=false;ui();settings();toast("Descarcă întâi vocea de pe telefon (o singură dată)")}});return}
  go();
}
function pauseAll(){if(!P)return;P.playing=false;P.tok=(P.tok||0)+1;try{SS&&SS.cancel()}catch(_){}if(audio)audio.pause();wake(false);if(window.Music)Music.duck(false);ui()}
function toggle(){
  if(!P)return;
  if(P.playing){pauseAll();return}
  P.playing=true;wake(true);if(window.Music)Music.duck(true);
  if(aud()&&audio&&P.cur&&P.cur.key&&audio.src&&!audio.ended&&audio.currentTime>0){audio.play().catch(()=>{});ui();return}
  go();ui();
}
function skip(d){if(!P)return;P.tok=(P.tok||0)+1;try{SS&&SS.cancel()}catch(_){}if(audio)audio.pause();
  const cur=P.cur&&P.cur.start||P.pos;
  if(d>0)P.pos=P.cur&&P.cur.next?P.cur.next:{n:P.pos.n,p:P.pos.p+1,s:0};
  else{const n=P.hn||cur.n,pp=P.hp!=null?P.hp:cur.p;P.pos=pp>0?{n,p:pp-1,s:0}:{n:Math.max(1,n-1),p:0,s:0}}
  P.cur=null;if(P.playing)go();else{P.n=P.pos.n;P.hn=P.pos.n;P.hp=P.pos.p;mark(P.pos.p);ui()}}
function stop(msg){
  if(!P)return;const was=P;P=null;was.tok=(was.tok||0)+1;try{SS&&SS.cancel()}catch(_){}if(audio){audio.pause();audio.removeAttribute("src")}
  try{was.wake&&was.wake.release()}catch(_){}
  if(window.Music)Music.duck(false);
  document.querySelectorAll(".txp p.tts-on").forEach(x=>x.classList.remove("tts-on"));
  const b=$t("tt-bar");if(b)b.remove();const rd=$t("reader");if(rd)rd.classList.remove("tts-on");const c=document.querySelector(".tts-car");if(c)c.remove();
  try{navigator.mediaSession.metadata=null}catch(_){}
  if(msg)toast(msg);
}
function setRate(r){st().rate=r;save();if(audio)audio.playbackRate=r;if(P&&P.playing&&!aud()&&SS){P.tok++;SS.cancel();playIos()}ui()}
function sleep(min){if(!P)return;P.end=min?Date.now()+min*60000:null;toast(min?`Se oprește singur peste ${min} min`:"Fără cronometru");ui()}
const left=()=>P&&P.end?Math.max(0,Math.ceil((P.end-Date.now())/60000)):0;
function bar(){
  let b=$t("tt-bar");if(b)return;
  b=document.createElement("div");b.id="tt-bar";b.className="tts-bar";
  b.innerHTML=`<div class="tt-row"><button data-tt="prev" aria-label="Înapoi"><svg viewBox="0 0 24 24"><path d="M6 5v14M18 6l-9 6 9 6z"/></svg></button>
    <button data-tt="pp" class="tt-pp" aria-label="Pauză"></button>
    <button data-tt="next" aria-label="Înainte"><svg viewBox="0 0 24 24"><path d="M18 5v14M6 6l9 6-9 6z"/></svg></button>
    <div class="tt-info"><b id="tt-pg"></b><small id="tt-sub"></small></div>
    <button data-tt="car" class="tt-car" aria-label="Mod mașină">🚗</button><button data-tt="set" aria-label="Setări voce">⚙︎</button><button data-tt="x" aria-label="Oprește">✕</button></div>`;
  ($t("reader")||document.body).appendChild(b);const rd=$t("reader");if(rd)rd.classList.add("tts-on");
  b.addEventListener("click",ev=>{const k=ev.target.closest("[data-tt]");if(!k)return;const a=k.dataset.tt;
    if(a==="pp")toggle();else if(a==="prev")skip(-1);else if(a==="next")skip(1);else if(a==="x")stop();else if(a==="car")car();else if(a==="set")settings()});
  ui();
}
function ui(){
  const pp=P&&P.playing;
  document.querySelectorAll("[data-tt=pp]").forEach(x=>{x.innerHTML=pp?`<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>`:`<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>`;x.setAttribute("aria-label",pp?"Pauză":"Pornește")});
  if(!P)return;const v=voice();
  const pg=$t("tt-pg"),sub=$t("tt-sub");
  if(pg)pg.textContent=`Pagina ${P.n} din ${P.R.doc.numPages}`;
  if(sub)sub.textContent=P.wait||`${cld()?(st().cx!==0&&!(Cloud.gx()&&Cloud.gx().ok===0)?"Gemini expresiv · ":"Google HD · ")+st().gv:loc()?"Pe telefon · Mihai · "+(STY[st().sty]||STY.wise)[0].replace(/^\S+ /,""):gem()?"Gemini · "+st().gv:(v?v.name:"voce iPhone")} · ${st().rate}×${P.end?` · ⏾ ${left()} min`:""}`;
  const cp=$t("tc-pg");if(cp)cp.textContent=P.wait||`Pagina ${P.n} din ${P.R.doc.numPages}${P.end?` · se oprește în ${left()} min`:""}`;
  const cs=$t("tc-s");if(cs)cs.textContent=P.cur&&P.cur.text?P.cur.text.slice(0,180)+(P.cur.text.length>180?"…":""):"";
  if("mediaSession" in navigator)try{navigator.mediaSession.playbackState=pp?"playing":"paused"}catch(_){}
}
function car(){
  if(document.querySelector(".tts-car"))return;
  const c=document.createElement("div");c.className="tts-car";
  c.innerHTML=`<div class="tc-top"><b>${e(P?P.R.b.t:"")}</b><small id="tc-pg"></small></div>
    <p class="tc-s" id="tc-s"></p>
    <div class="tc-ctl"><button data-tt="prev" aria-label="Înapoi"><svg viewBox="0 0 24 24"><path d="M6 5v14M18 6l-9 6 9 6z"/></svg></button><button data-tt="pp" class="tc-pp"></button><button data-tt="next" aria-label="Înainte"><svg viewBox="0 0 24 24"><path d="M18 5v14M6 6l9 6-9 6z"/></svg></button></div>
    <div class="tc-rate">${[.9,1,1.15,1.3].map(r=>`<button data-rate="${r}" aria-pressed="${st().rate===r}">${r}×</button>`).join("")}</div>
    <button class="tc-x" data-tt="exit">Ieși din modul mașină</button>`;
  document.body.appendChild(c);
  c.addEventListener("click",ev=>{const r=ev.target.closest("[data-rate]");if(r){setRate(+r.dataset.rate);c.querySelectorAll("[data-rate]").forEach(x=>x.setAttribute("aria-pressed",+x.dataset.rate===st().rate));return}
    const k=ev.target.closest("[data-tt]");if(!k)return;const a=k.dataset.tt;
    if(a==="pp")toggle();else if(a==="prev")skip(-1);else if(a==="next")skip(1);else if(a==="exit"){c.remove();mark(P&&P.hp)}});
  wake(true);ui();
}
function drawVoices(){
  const box=$t("tt-vs");if(!box)return;const T=st();
  if(T.eng==="loc"){box.innerHTML=`<button data-lv aria-pressed="true"><b>Mihai</b><small>bărbat · română · pe telefon</small></button>`;return}
  if(T.eng==="gem"||T.eng==="cld"){box.innerHTML=GV.map(([n,d])=>`<button data-gv="${n}" aria-pressed="${T.gv===n}"><b>${n}</b><small>${d}</small></button>`).join("");return}
  const cur=voice(),V=roFirst();
  box.innerHTML=V.length?V.slice(0,40).map(v=>`<button data-vu="${e(v.voiceURI)}" aria-pressed="${cur&&cur.voiceURI===v.voiceURI}"><b>${e(v.name)}</b><small>${e(v.lang)}${/^ro/i.test(v.lang)?" · română":""}</small></button>`).join(""):`<p class="note">Se încarcă vocile…</p>`;
}
let sample=null;
async function preview(name){
  if(st().eng==="loc"){if(!(await Local.has()))return;try{if(sample)sample.pause();toast("Ascultă mostra…");const b=await Local.synth("Bună, dragul meu. Eu sunt vocea care îți va citi cartea. Hai să începem, încet, cu răbdare.");sample=new Audio(URL.createObjectURL(b));sample.play().catch(()=>{})}catch(err){toast(err.message||"Nu pot reda mostra acum")}return}
  if(st().eng==="cld"){if(!Cloud.key())return;try{if(sample)sample.pause();toast("Ascultă mostra…");const b=await Cloud.synth("Bună, dragul meu. Eu sunt vocea care îți va citi cartea. Hai să începem, încet, cu răbdare.",name,st().cx!==0,gxPrompt());sample=new Audio(URL.createObjectURL(b));sample.play().catch(()=>{})}catch(err){toast(err.message)}return}
  if(!(window.Gemini&&Gemini.has()))return;
  try{if(sample)sample.pause();toast("Ascultă mostra…");const b=await Gemini.tts({text:"Bună, dragul meu. Eu sunt vocea care îți va citi cartea. Hai să începem, încet, cu răbdare.",voice:name,style:(STY[st().sty]||STY.wise)[1]});sample=new Audio(URL.createObjectURL(b));sample.play().catch(()=>{})}
  catch(err){toast(err.message||"Nu pot reda mostra acum")}
}
function cloudCard(){
  const k=Cloud.key(),u=Cloud.used();
  const g=Cloud.gx(),r=Cloud.rd();
  if(k)return `<div class="bf-card"><p>✅ Cheia Google Cloud e pusă (…${e(k.slice(-4))}).</p>
    ${g&&g.ok===0&&st().cx!==0?`<p class="note">⚠️ Gemini expresiv nu a mers cu această cheie: <i>${e(String(g.why||"").slice(0,160))}</i>. Citesc cu Google HD simplu. Atinge „🎭 Expresiv” ca să reîncerc.</p>`:g&&g.m?`<p class="note">🎭 Gemini expresiv merge (${e(g.m)}).</p>`:""}
    <p class="note">Luna asta, de pe acest telefon: Gemini expresiv ≈ <b>${Math.round((r.s||0)/60)} min</b> citite (cost estimat ~${Cloud.cost().toFixed(2)} $, se scade din credit) · Google HD simplu: <b>${u.toLocaleString("ro-RO")}</b> din 1.000.000 caractere gratuite.</p>
    <button class="btn ghost" data-ckr>Scoate cheia</button></div>`;
  return `<div class="bf-card tt-ck"><p><b>Voce ca Gemini, fără limita zilnică.</b> Ai nevoie de o cheie Google Cloud (o singură dată, ~5 minute):</p>
    <ol><li>Deschide <a href="https://console.cloud.google.com/billing" target="_blank" rel="noopener">console.cloud.google.com/billing</a> și leagă un cont de facturare (card). Cu Google AI Pro poți activa creditele lunare la <a href="https://developers.google.com/program/my-benefits" target="_blank" rel="noopener">Google Developer Program</a>.</li>
    <li>Activează <a href="https://console.cloud.google.com/apis/library/texttospeech.googleapis.com" target="_blank" rel="noopener">Cloud Text-to-Speech API</a> (butonul „Enable”).</li>
    <li>Mergi la <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noopener">Credentials</a> → „Create credentials” → „API key”. La restricții alege „Cloud Text-to-Speech API”.</li>
    <li>Recomandat: <a href="https://console.cloud.google.com/billing/budgets" target="_blank" rel="noopener">Budgets</a> → buget de 1 € cu alertă, ca să nu ai nicio surpriză.</li>
    <li>Copiază cheia aici:</li></ol>
    <input id="tt-ck" type="text" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="off" placeholder="AIza…" class="gm-key"><button class="btn" data-cks>Salvează și verifică</button><p class="note" id="tt-cmsg">Cheia rămâne doar pe acest telefon.</p></div>`;
}
// cardul vocii de pe telefon: descărcare (o singură dată), progres, ștergere
let dling=false;
async function locCard(){
  const box=$t("tt-loc");if(!box)return;const T=st();
  if(dling){const p=Local.prog;box.innerHTML=`<p><b>Descarc vocea de pe telefon…</b> ${p&&p.mb?p.mb+" MB din ~92":""}</p><div class="tt-prog"><i style="width:${Math.round((p&&p.p||0)*100)}%"></i></div><p class="note">Poți închide fereastra; continuă în fundal cât aplicația e deschisă.</p>`;return}
  const ok=await Local.has();if(!$t("tt-loc")||dling)return;
  if(ok){box.innerHTML=T.eng==="loc"?`<p>✅ Vocea de pe telefon e descărcată. Fără limită, merge și fără internet.</p><button class="btn ghost" data-lrm>Șterge vocea (~90 MB)</button>`:`<p>✅ Rezerva de pe telefon e descărcată: dacă Google nu răspunde sau atinge limita, cititorul continuă singur cu ea.</p>`;return}
  box.innerHTML=`<p><b>${T.eng==="loc"?"Vocea de pe telefon trebuie descărcată o singură dată":"Rezervă fără limită"}</b> (~92 MB, mai bine pe Wi-Fi). ${T.eng==="loc"?"După aceea citește fără limită și fără internet.":"Descarc-o și, dacă Google atinge limita sau nu e internet, cititorul continuă singur cu ea."}</p><button class="btn" data-ldl>⬇︎ Descarcă vocea</button>`;
}
async function dlLocal(){
  if(dling)return;dling=true;Local.onprog=()=>locCard();locCard();
  try{if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});
    await Local.load();dling=false;toast("Vocea de pe telefon e gata 🎉");locCard();
    if(st().eng==="loc"){if(P&&!P.playing){P.playing=true;wake(true);if(window.Music)Music.duck(true);go()}else if(!P)preview()}}
  catch(err){dling=false;locCard();toast("Descărcarea nu a mers: "+(err.message||"verifică internetul")+". Încearcă din nou.")}
  Local.onprog=null;
}
function settings(){
  const T=st(),m=document.createElement("div");m.className="gsheet ttsheet";
  const draw=()=>{m.innerHTML=`<div class="gs-card"><i class="gs-grab"></i><h3>🎧 Vocea cititorului</h3>
    <div class="tc-rate tt-rates tt-eng"><button data-eng="cld" aria-pressed="${T.eng==="cld"}">☁️ Google HD · ca Gemini</button><button data-eng="gem" aria-pressed="${T.eng==="gem"}">✨ Gemini</button><button data-eng="loc" aria-pressed="${T.eng==="loc"}">🧙 Pe telefon</button><button data-eng="ios" aria-pressed="${T.eng==="ios"}">📱 iPhone</button></div>
    ${T.eng==="cld"?cloudCard():""}
    ${T.eng==="loc"||T.eng==="gem"||T.eng==="cld"?`<div class="bf-card tt-loc" id="tt-loc"></div>`:""}
    ${T.eng==="gem"&&!(window.Gemini&&Gemini.has())?`<div class="bf-card">${Gemini.form("<p>Vocea Gemini are nevoie de cheia gratuită (aceeași ca la lupă).</p>")}</div>`:""}
    ${T.eng==="cld"&&Cloud.key()?`<div class="fa-h">Cum citește</div><div class="tc-rate tt-rates"><button data-cx="1" aria-pressed="${T.cx!==0}">🎭 Expresiv · Gemini</button><button data-cx="0" aria-pressed="${T.cx===0}">🎙 Simplu · Chirp HD</button></div>`:""}
    ${T.eng==="gem"||T.eng==="loc"||(T.eng==="cld"&&T.cx!==0)?`<div class="fa-h">Cum să sune</div><div class="tc-rate tt-rates">${Object.entries(STY).map(([k,[l]])=>`<button data-sty="${k}" aria-pressed="${T.sty===k}">${l}</button>`).join("")}</div>`:""}
    <div class="fa-h">Muzica de fundal cât citește vocea</div><div class="tc-rate tt-rates">${[[0,"Oprită"],[.08,"Foarte încet"],[.15,"Încet"],[.3,"Mai tare"]].map(([v,l])=>`<button data-dk="${v}" aria-pressed="${(S.music.duckLv!=null?S.music.duckLv:.15)===v}">${l}</button>`).join("")}</div>
    <div class="fa-h">Viteza</div><div class="tc-rate tt-rates">${[.8,.9,1,1.15,1.3,1.5].map(r=>`<button data-rate="${r}" aria-pressed="${T.rate===r}">${r}×</button>`).join("")}</div>
    <div class="fa-h">Cronometru de somn</div><div class="tc-rate tt-rates">${[[0,"Fără"],[15,"15 min"],[30,"30 min"],[60,"60 min"]].map(([v,l])=>`<button data-sl="${v}">${l}</button>`).join("")}</div>
    <div class="fa-h">Voci (atinge ca s-o asculți)</div><div class="tt-vs" id="tt-vs"></div>
    <p class="note">${T.eng==="cld"?"🎭 Expresiv = modelul Gemini (aceeași voce, cu emoție și intonație după text, urmează stilul ales); costă cam 1–2 $ pe oră de citit, din creditul Google Cloud. 🎙 Simplu = vocile Chirp HD: primul milion de caractere pe lună gratuit, citire curată dar mai plată.":T.eng==="loc"?"Vocea de pe telefon e o rețea neuronală care rulează chiar pe iPhone: fără limită, fără cont, merge și fără internet după descărcare, și cu ecranul blocat. Bătrânul înțelept = vocea Mihai, puțin mai gravă, mai rară, cu pauze mai lungi.":T.eng==="gem"?"Vocea Gemini se face pe serverele Google, câte o bucată de vreun minut, pregătită dinainte. Varianta gratuită are o limită pe zi; dacă ai descărcat vocea de pe telefon, când se atinge limita cititorul continuă singur cu ea.":"Vocea iPhone merge fără internet, dar în aplicațiile de pe ecranul principal uneori nu se aude. Pentru o voce mai bună: Setări → Accesibilitate → Conținut vorbit → Voci → Română → „Îmbunătățită”."}</p>
    <div class="hadd-b"><button class="btn" data-x>Gata</button></div></div>`;drawVoices();setTimeout(locCard,0);if(window.Gemini)Gemini.wire(m,()=>draw())};
  draw();document.body.appendChild(m);requestAnimationFrame(()=>m.classList.add("in"));
  const shut=()=>{m.classList.remove("in");setTimeout(()=>m.remove(),330)};
  m.addEventListener("click",ev=>{
    if(ev.target===m||ev.target.closest("[data-x]")){shut();return}
    if(ev.target.closest("[data-ldl]")){dlLocal();return}
    if(ev.target.closest("[data-cks]")){const v=(m.querySelector("#tt-ck")||{}).value||"";if(v.trim().length<20){toast("Cheia pare incompletă");return}Cloud.save(v);const msg=m.querySelector("#tt-cmsg");if(msg)msg.textContent="Verific cheia…";
      Cloud.synth("Bună.",st().gv).then(b=>{toast("Cheia Google Cloud merge ✅");draw();if(P&&!P.playing){P.playing=true;wake(true);if(window.Music)Music.duck(true);go()}else{sample=new Audio(URL.createObjectURL(b));sample.play().catch(()=>{})}})
      .catch(err=>{Cloud.remove();const mm=m.querySelector("#tt-cmsg");if(mm)mm.textContent="❌ "+err.message});return}
    if(ev.target.closest("[data-ckr]")){Cloud.remove();draw();return}
    const cx=ev.target.closest("[data-cx]");if(cx){T.cx=+cx.dataset.cx;save();if(T.cx)Cloud.resetGx();const was=P&&P.playing;if(P){pauseAll();P.pos=P.cur&&P.cur.start||P.pos;P.cur=null}draw();ui();if(was){P.playing=true;wake(true);if(window.Music)Music.duck(true);go()}else preview(T.gv);return}
    if(ev.target.closest("[data-lrm]")){if(confirm("Ștergi vocea de pe telefon (~90 MB)? O poți descărca din nou oricând.")){Local.remove().then(()=>{toast("Vocea de pe telefon a fost ștearsă");locCard()})}return}
    const en=ev.target.closest("[data-eng]");if(en){const was=P&&P.playing;if(P){pauseAll();P.pos=P.cur&&P.cur.start||P.pos;P.cur=null;P.forceLoc=false}T.eng=en.dataset.eng;save();draw();ui();
      if(T.eng==="loc"){Local.has().then(ok=>{if(ok){if(was){P.playing=true;go()}else preview()}})}
      else if(was&&(T.eng==="ios"||(T.eng==="cld"&&Cloud.key())||(T.eng==="gem"&&Gemini.has()))){P.playing=true;go()}
      else if(!was&&T.eng==="cld"&&Cloud.key())preview(T.gv);return}
    const r=ev.target.closest("[data-rate]");if(r){setRate(+r.dataset.rate);m.querySelectorAll("[data-rate]").forEach(x=>x.setAttribute("aria-pressed",+x.dataset.rate===T.rate));return}
    const sl=ev.target.closest("[data-sl]");if(sl){sleep(+sl.dataset.sl);m.querySelectorAll("[data-sl]").forEach(x=>x.setAttribute("aria-pressed",x===sl));return}
    const sy=ev.target.closest("[data-sty]");if(sy){T.sty=sy.dataset.sty;save();m.querySelectorAll("[data-sty]").forEach(x=>x.setAttribute("aria-pressed",x===sy));
      if(P&&P.playing&&aud()){P.pos=P.cur&&P.cur.start||P.pos;if(audio)audio.pause();playGem()}else preview(T.gv);return}
    const dk=ev.target.closest("[data-dk]");if(dk){S.music.duckLv=+dk.dataset.dk;save();m.querySelectorAll("[data-dk]").forEach(x=>x.setAttribute("aria-pressed",x===dk));if(window.Music&&P&&P.playing)Music.duck(true);return}
    const g=ev.target.closest("[data-gv]");if(g){T.gv=g.dataset.gv;T.gvPick=1;save();drawVoices();
      if(P&&P.playing&&aud()){P.pos=P.cur&&P.cur.start||P.pos;if(audio)audio.pause();playGem()}else preview(T.gv);ui();return}
    if(ev.target.closest("[data-lv]")){preview();return}
    const vu=ev.target.closest("[data-vu]");if(vu){T.voice=vu.dataset.vu;save();drawVoices();
      if(P&&P.playing&&!gem()&&SS){P.tok++;SS.cancel();playIos()}
      else if(SS){SS.cancel();const u=new SpeechSynthesisUtterance("Bună, eu îți voi citi cartea.");const v=voice();if(v){u.voice=v;u.lang=v.lang}u.rate=T.rate;SS.speak(u)}
      ui()}
  });
}
document.addEventListener("visibilitychange",()=>{if(!P||document.hidden||!P.playing)return;wake(true);if(!aud()&&SS&&!SS.speaking){P.tok++;playIos()}});
setInterval(()=>{if(P){ui();if(P.end&&Date.now()>=P.end&&P.playing)stop("Cronometrul de somn s-a terminat. Noapte bună!")}},20000);
window.TTS={fresh(){PG.clear()},start,stop,toggle,get on(){return !!P}};
})();
