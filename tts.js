// IMPERIUM — Carte audio: cititorul îți citește cartea cu voce, de unde ai rămas.
// Două voci: Gemini (naturală, prin cheia gratuită, merge și cu ecranul blocat) sau vocea iPhone (fără internet).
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
    if(len&&len+t.length>900)break;
    txt.push(t);parts.push({n,p,len});s++;
    if(s>=sents.length&&len+t.length>500){p++;s=0;break}
  }
  if(!txt.length)return null;
  return {key:`${R.b.id}:${pos.n}:${pos.p}:${pos.s}:${st().gv}:${st().sty}`,start:pos,next:{n,p,s},text:txt.join(" "),parts};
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
  const pr=Gemini.tts({text:ch.text,voice:st().gv,style:(STY[st().sty]||STY.wise)[1]}).then(b=>URL.createObjectURL(b));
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
  P.wait=BL.has(ch.key)?"":"Gemini pregătește vocea…";ui();
  let url;
  for(let tr=0;tr<5;tr++){
    try{url=await gen(ch);break}
    catch(err){if(!P||P.tok!==my)return;
      if(err.status===429){P.wait="Limita gratuită Google: aștept 30 s…";ui();await new Promise(r=>setTimeout(r,30000));if(!P||P.tok!==my)return;continue}
      P.wait="";pauseAll();toast(err.message||"Vocea Gemini nu merge acum");return}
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
const go=()=>gem()?playGem():playIos();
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
  if(SS&&!gem()){SS.cancel();const w=new SpeechSynthesisUtterance(" ");w.volume=0;SS.speak(w)}
  if(window.Music)Music.duck(true);
  wake(true);bar();go();
}
function pauseAll(){if(!P)return;P.playing=false;P.tok=(P.tok||0)+1;try{SS&&SS.cancel()}catch(_){}if(audio)audio.pause();wake(false);if(window.Music)Music.duck(false);ui()}
function toggle(){
  if(!P)return;
  if(P.playing){pauseAll();return}
  P.playing=true;wake(true);if(window.Music)Music.duck(true);
  if(gem()&&audio&&P.cur&&P.cur.key&&audio.src&&!audio.ended&&audio.currentTime>0){audio.play().catch(()=>{});ui();return}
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
function setRate(r){st().rate=r;save();if(audio)audio.playbackRate=r;if(P&&P.playing&&!gem()&&SS){P.tok++;SS.cancel();playIos()}ui()}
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
  if(sub)sub.textContent=P.wait||`${gem()?"Gemini · "+st().gv:(v?v.name:"voce iPhone")} · ${st().rate}×${P.end?` · ⏾ ${left()} min`:""}`;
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
  if(T.eng==="gem"){box.innerHTML=GV.map(([n,d])=>`<button data-gv="${n}" aria-pressed="${T.gv===n}"><b>${n}</b><small>${d}</small></button>`).join("");return}
  const cur=voice(),V=roFirst();
  box.innerHTML=V.length?V.slice(0,40).map(v=>`<button data-vu="${e(v.voiceURI)}" aria-pressed="${cur&&cur.voiceURI===v.voiceURI}"><b>${e(v.name)}</b><small>${e(v.lang)}${/^ro/i.test(v.lang)?" · română":""}</small></button>`).join(""):`<p class="note">Se încarcă vocile…</p>`;
}
let sample=null;
async function preview(name){
  if(!(window.Gemini&&Gemini.has()))return;
  try{if(sample)sample.pause();toast("Ascultă mostra…");const b=await Gemini.tts({text:"Bună, dragul meu. Eu sunt vocea care îți va citi cartea. Hai să începem, încet, cu răbdare.",voice:name,style:(STY[st().sty]||STY.wise)[1]});sample=new Audio(URL.createObjectURL(b));sample.play().catch(()=>{})}
  catch(err){toast(err.message||"Nu pot reda mostra acum")}
}
function settings(){
  const T=st(),m=document.createElement("div");m.className="gsheet ttsheet";
  const draw=()=>{m.innerHTML=`<div class="gs-card"><i class="gs-grab"></i><h3>🎧 Vocea cititorului</h3>
    <div class="tc-rate tt-rates tt-eng"><button data-eng="gem" aria-pressed="${T.eng==="gem"}">✨ Gemini · naturală</button><button data-eng="ios" aria-pressed="${T.eng==="ios"}">📱 iPhone · fără internet</button></div>
    ${T.eng==="gem"&&!(window.Gemini&&Gemini.has())?`<div class="bf-card">${Gemini.form("<p>Vocea Gemini are nevoie de cheia gratuită (aceeași ca la lupă).</p>")}</div>`:""}
    ${T.eng==="gem"?`<div class="fa-h">Cum să sune</div><div class="tc-rate tt-rates">${Object.entries(STY).map(([k,[l]])=>`<button data-sty="${k}" aria-pressed="${T.sty===k}">${l}</button>`).join("")}</div>`:""}
    <div class="fa-h">Muzica de fundal cât citește vocea</div><div class="tc-rate tt-rates">${[[0,"Oprită"],[.08,"Foarte încet"],[.15,"Încet"],[.3,"Mai tare"]].map(([v,l])=>`<button data-dk="${v}" aria-pressed="${(S.music.duckLv!=null?S.music.duckLv:.15)===v}">${l}</button>`).join("")}</div>
    <div class="fa-h">Viteza</div><div class="tc-rate tt-rates">${[.8,.9,1,1.15,1.3,1.5].map(r=>`<button data-rate="${r}" aria-pressed="${T.rate===r}">${r}×</button>`).join("")}</div>
    <div class="fa-h">Cronometru de somn</div><div class="tc-rate tt-rates">${[[0,"Fără"],[15,"15 min"],[30,"30 min"],[60,"60 min"]].map(([v,l])=>`<button data-sl="${v}">${l}</button>`).join("")}</div>
    <div class="fa-h">Voci (atinge ca s-o asculți)</div><div class="tt-vs" id="tt-vs"></div>
    <p class="note">${T.eng==="gem"?"Vocea Gemini se face pe serverele Google, câte o bucată de vreun minut, pregătită dinainte ca să nu fie pauze. Merge și cu ecranul blocat, cu butoane pe ecranul de blocare. Are nevoie de internet; varianta gratuită are o limită pe zi.":"Vocea iPhone merge fără internet, dar în aplicațiile de pe ecranul principal uneori nu se aude. Pentru o voce mai bună: Setări → Accesibilitate → Conținut vorbit → Voci → Română → „Îmbunătățită”."}</p>
    <div class="hadd-b"><button class="btn" data-x>Gata</button></div></div>`;drawVoices();if(window.Gemini)Gemini.wire(m,()=>draw())};
  draw();document.body.appendChild(m);requestAnimationFrame(()=>m.classList.add("in"));
  const shut=()=>{m.classList.remove("in");setTimeout(()=>m.remove(),330)};
  m.addEventListener("click",ev=>{
    if(ev.target===m||ev.target.closest("[data-x]")){shut();return}
    const en=ev.target.closest("[data-eng]");if(en){const was=P&&P.playing;if(P){pauseAll();P.pos=P.cur&&P.cur.start||P.pos;P.cur=null}T.eng=en.dataset.eng;save();draw();ui();if(was&&(T.eng==="ios"||Gemini.has())){P.playing=true;go()}return}
    const r=ev.target.closest("[data-rate]");if(r){setRate(+r.dataset.rate);m.querySelectorAll("[data-rate]").forEach(x=>x.setAttribute("aria-pressed",+x.dataset.rate===T.rate));return}
    const sl=ev.target.closest("[data-sl]");if(sl){sleep(+sl.dataset.sl);m.querySelectorAll("[data-sl]").forEach(x=>x.setAttribute("aria-pressed",x===sl));return}
    const sy=ev.target.closest("[data-sty]");if(sy){T.sty=sy.dataset.sty;save();m.querySelectorAll("[data-sty]").forEach(x=>x.setAttribute("aria-pressed",x===sy));
      if(P&&P.playing&&gem()){P.pos=P.cur&&P.cur.start||P.pos;if(audio)audio.pause();playGem()}else preview(T.gv);return}
    const dk=ev.target.closest("[data-dk]");if(dk){S.music.duckLv=+dk.dataset.dk;save();m.querySelectorAll("[data-dk]").forEach(x=>x.setAttribute("aria-pressed",x===dk));if(window.Music&&P&&P.playing)Music.duck(true);return}
    const g=ev.target.closest("[data-gv]");if(g){T.gv=g.dataset.gv;T.gvPick=1;save();drawVoices();
      if(P&&P.playing&&gem()){P.pos=P.cur&&P.cur.start||P.pos;if(audio)audio.pause();playGem()}else preview(T.gv);ui();return}
    const vu=ev.target.closest("[data-vu]");if(vu){T.voice=vu.dataset.vu;save();drawVoices();
      if(P&&P.playing&&!gem()&&SS){P.tok++;SS.cancel();playIos()}
      else if(SS){SS.cancel();const u=new SpeechSynthesisUtterance("Bună, eu îți voi citi cartea.");const v=voice();if(v){u.voice=v;u.lang=v.lang}u.rate=T.rate;SS.speak(u)}
      ui()}
  });
}
document.addEventListener("visibilitychange",()=>{if(!P||document.hidden||!P.playing)return;wake(true);if(!gem()&&SS&&!SS.speaking){P.tok++;playIos()}});
setInterval(()=>{if(P){ui();if(P.end&&Date.now()>=P.end&&P.playing)stop("Cronometrul de somn s-a terminat. Noapte bună!")}},20000);
window.TTS={start,stop,toggle,get on(){return !!P}};
})();
