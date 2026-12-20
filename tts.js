// IMPERIUM — Carte audio: cititorul îți citește cartea cu voce (vocile din iPhone), de unde ai rămas.
// Pagină cu pagină, propoziție cu propoziție; paragraful citit se luminează. „Mod mașină”: ecran negru, butoane mari.
(function(){
const $t=id=>document.getElementById(id);
const e=s=>String(s??"").replace(/[&<>"]/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[m]));
const SS=window.speechSynthesis;
const st=()=>{S.tts=S.tts||{};const T=S.tts;if(!T.rate)T.rate=1;return T};
let P=null;          // {R, n, paras, p, s, sents, playing, utt, wake, end, timer}
let voices=[];
function loadVoices(){voices=SS?SS.getVoices():[];return voices}
if(SS){loadVoices();SS.onvoiceschanged=()=>{loadVoices();if($t("tt-vs"))drawVoices()}}
const roFirst=()=>{const V=loadVoices();const rank=v=>(/^ro/i.test(v.lang)?0:/^en/i.test(v.lang)?2:1)*10+(/premium|enhanced|îmbunătățit|neural/i.test(v.name+v.voiceURI)?0:1);return V.slice().sort((a,b)=>rank(a)-rank(b)||a.name.localeCompare(b.name))};
function voice(){const T=st(),V=loadVoices();return V.find(v=>v.voiceURI===T.voice)||V.find(v=>/^ro/i.test(v.lang))||null}
// propoziții scurte (iPhone se încurcă la bucăți foarte lungi)
function split(t){
  // punctele de la cuprins („......”), liniuțele lungi și numerele de pagină singure nu se citesc
  const src=String(t).replace(/[._·…]{3,}/g," ").replace(/\s+/g," ");
  const out=[];for(const s of src.match(/[^.!?…;:]+[.!?…;:]*["”»)]*\s*/g)||[src]){
    let x=s.trim();if(!x||!/\p{L}{2,}/u.test(x))continue;
    while(x.length>220){let k=x.lastIndexOf(", ",220);if(k<80)k=x.lastIndexOf(" ",220);if(k<40)k=220;out.push(x.slice(0,k+1).trim());x=x.slice(k+1).trim()}
    if(x)out.push(x)}
  return out;
}
async function pageParas(R,n){
  try{const pg=await R.doc.getPage(n),tc=await pg.getTextContent();let p=textToParas(tc.items);
    if(!p.length&&R.b.ocr&&R.b.ocr[n])p=R.b.ocr[n];
    return p.map(x=>window.roFix?roFix(x,R.b.fix,R.b.wfix,R.b.wrep):x).filter(x=>/\p{L}{2,}/u.test(x))}catch(_){return []}
}
function mark(){
  document.querySelectorAll(".txp p.tts-on").forEach(x=>x.classList.remove("tts-on"));
  if(!P||RD!==P.R||RD.mode!=="text")return;
  const sec=RD.pages&&RD.pages[P.n-1];if(!sec||sec.classList.contains("wait"))return;
  const el=sec.querySelectorAll("p")[P.p];if(!el)return;el.classList.add("tts-on");
  if(!document.querySelector(".tts-car")&&P.follow!==false){const box=$t("rd-pages"),r=el.getBoundingClientRect(),b=box.getBoundingClientRect();
    if(r.top<b.top+60||r.bottom>b.bottom-140){box.scrollTo({top:box.scrollTop+r.top-b.top-box.clientHeight*.25,behavior:"smooth"});RD.pin=null}}
}
async function speak(){
  if(!P||!P.playing)return;
  if(P.end&&Date.now()>=P.end){stop("Cronometrul de somn s-a terminat. Noapte bună!");return}
  while(P&&(!P.paras||P.p>=P.paras.length)){
    if(P.paras)P.n++,P.p=0;
    if(P.n>P.R.doc.numPages){stop("Ai ajuns la sfârșitul cărții. 🎉");return}
    P.paras=await pageParas(P.R,P.n);P.s=0;P.sents=null;
    if(!P||!P.playing)return;
    if(RD===P.R&&RD.mode==="text"&&RD.pages[P.n-1]){const sec=RD.pages[P.n-1];if(sec.classList.contains("wait"))fillText(sec).then(mark)}
  }
  if(!P.sents)P.sents=split(P.paras[P.p]);
  if(P.s>=P.sents.length){P.p++;P.s=0;P.sents=null;speak();return}
  ui();mark();
  const u=new SpeechSynthesisUtterance(P.sents[P.s]),v=voice();
  if(v){u.voice=v;u.lang=v.lang}else u.lang="ro-RO";
  u.rate=st().rate;u.pitch=1;
  const my=P.tok=(P.tok||0)+1;
  u.onend=()=>{if(!P||P.tok!==my||!P.playing)return;P.s++;speak()};
  u.onerror=ev=>{if(!P||P.tok!==my)return;if(ev.error==="interrupted"||ev.error==="canceled")return;P.s++;setTimeout(speak,200)};
  P.utt=u;SS.speak(u);
  // bucata asta e locul unde ai rămas: îl salvăm și ca loc de citit
  if(P.s===0){try{P.R.b.pos={m:"text",n:P.n,p:P.p,f:0,t:Date.now(),auto:1};P.R.b.pg=P.n;bk.put(P.R.b).catch(()=>{})}catch(_){}}
}
async function wake(on){
  try{if(on&&"wakeLock" in navigator&&!P.wake){P.wake=await navigator.wakeLock.request("screen");P.wake.addEventListener("release",()=>{if(P)P.wake=null})}
    else if(!on&&P&&P.wake){P.wake.release();P.wake=null}}catch(_){}
}
function start(){
  if(!SS){toast("Telefonul nu are voce de citire aici");return}
  if(!RD)return;
  if(P&&P.R===RD){toggle();return}
  stop();
  const a=(typeof rdSafeAnchor==="function"&&rdSafeAnchor())||{n:RD.cur||1,p:0};
  P={R:RD,n:a.n||RD.cur||1,p:a.m==="text"&&a.p!=null?a.p:0,s:0,paras:null,playing:true};
  // pornim exact din gestul de atingere (iPhone cere asta), cu o pauză scurtă, apoi textul paginii
  SS.cancel();const warm=new SpeechSynthesisUtterance(" ");warm.volume=0;SS.speak(warm);
  if(window.Music)Music.duck(true);
  wake(true);bar();
  pageParas(P.R,P.n).then(ps=>{if(!P)return;P.paras=ps;if(P.p>=ps.length)P.p=0;speak()});
}
function toggle(){
  if(!P)return;
  if(P.playing){P.playing=false;P.tok++;SS.cancel();wake(false);if(window.Music)Music.duck(false)}
  else{P.playing=true;wake(true);if(window.Music)Music.duck(true);speak()}
  ui();
}
function skip(d){if(!P)return;P.tok++;SS.cancel();
  if(d>0){P.p++;P.s=0;P.sents=null}else{if(P.s>0)P.s=0;else if(P.p>0)P.p--;else if(P.n>1){P.n--;P.paras=null;P.p=0;pageParas(P.R,P.n).then(ps=>{if(!P)return;P.paras=ps;P.p=Math.max(0,ps.length-1);P.sents=null;if(P.playing)speak();else{ui();mark()}});return}P.sents=null}
  if(P.playing)speak();else{ui();mark()}}
function stop(msg){
  if(!P)return;const was=P;P=null;was.tok=(was.tok||0)+1;try{SS.cancel()}catch(_){}
  try{was.wake&&was.wake.release()}catch(_){}
  clearInterval(was.timerI);if(window.Music)Music.duck(false);
  document.querySelectorAll(".txp p.tts-on").forEach(x=>x.classList.remove("tts-on"));
  const b=$t("tt-bar");if(b)b.remove();const rd=$t("reader");if(rd)rd.classList.remove("tts-on");const c=document.querySelector(".tts-car");if(c)c.remove();
  if(msg)toast(msg);
}
function setRate(r){st().rate=r;save();if(P&&P.playing){P.tok++;SS.cancel();P.sents=null;speak()}ui()}
function sleep(min){if(!P)return;P.end=min?Date.now()+min*60000:null;toast(min?`Se oprește singur peste ${min} min`:"Fără cronometru");ui()}
const left=()=>P&&P.end?Math.max(0,Math.ceil((P.end-Date.now())/60000)):0;
// ── bara de control din cititor ──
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
  if(sub)sub.textContent=`${v?v.name:"voce implicită"} · ${st().rate.toFixed(2).replace(/0$/,"")}×${P.end?` · ⏾ ${left()} min`:""}`;
  const cp=$t("tc-pg");if(cp)cp.textContent=`Pagina ${P.n} din ${P.R.doc.numPages}${P.end?` · se oprește în ${left()} min`:""}`;
  const cs=$t("tc-s");if(cs)cs.textContent=P.sents&&P.sents[P.s]||"";
}
// ── mod mașină: ecran negru, trei butoane mari, ecranul nu se stinge ──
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
    if(a==="pp")toggle();else if(a==="prev")skip(-1);else if(a==="next")skip(1);else if(a==="exit"){c.remove();mark()}});
  wake(true);ui();
}
// ── vocea, viteza, cronometrul de somn ──
function drawVoices(){
  const box=$t("tt-vs");if(!box)return;const T=st(),cur=voice();
  const V=roFirst();
  box.innerHTML=V.length?V.slice(0,40).map(v=>`<button data-vu="${e(v.voiceURI)}" aria-pressed="${cur&&cur.voiceURI===v.voiceURI}"><b>${e(v.name)}</b><small>${e(v.lang)}${/^ro/i.test(v.lang)?" · română":""}</small></button>`).join(""):`<p class="note">Se încarcă vocile…</p>`;
}
function settings(){
  const m=document.createElement("div");m.className="gsheet ttsheet";
  m.innerHTML=`<div class="gs-card"><i class="gs-grab"></i><h3>🎧 Vocea cititorului</h3>
    <div class="fa-h">Viteza</div><div class="tc-rate tt-rates">${[.8,.9,1,1.15,1.3,1.5].map(r=>`<button data-rate="${r}" aria-pressed="${st().rate===r}">${r}×</button>`).join("")}</div>
    <div class="fa-h">Cronometru de somn</div><div class="tc-rate tt-rates">${[[0,"Fără"],[15,"15 min"],[30,"30 min"],[60,"60 min"]].map(([v,l])=>`<button data-sl="${v}" aria-pressed="${(P&&P.end?left():0)>0?Math.abs(left()-v)<v*.5&&v>0:v===0}">${l}</button>`).join("")}</div>
    <div class="fa-h">Voci (atinge ca s-o asculți)</div><div class="tt-vs" id="tt-vs"></div>
    <p class="note">Vocea românească standard de pe iPhone e „Ioana”. Pentru o voce mult mai naturală: Setări iPhone → Accesibilitate → Conținut vorbit → Voci → Română → descarcă varianta „Îmbunătățită” (sau „Premium”, dacă apare), apoi redeschide aplicația și alege-o aici.</p>
    <div class="hadd-b"><button class="btn" data-x>Gata</button></div></div>`;
  document.body.appendChild(m);requestAnimationFrame(()=>m.classList.add("in"));drawVoices();
  const shut=()=>{m.classList.remove("in");setTimeout(()=>m.remove(),330)};
  m.addEventListener("click",ev=>{
    if(ev.target===m||ev.target.closest("[data-x]")){shut();return}
    const r=ev.target.closest("[data-rate]");if(r){setRate(+r.dataset.rate);m.querySelectorAll("[data-rate]").forEach(x=>x.setAttribute("aria-pressed",+x.dataset.rate===st().rate));return}
    const sl=ev.target.closest("[data-sl]");if(sl){sleep(+sl.dataset.sl);m.querySelectorAll("[data-sl]").forEach(x=>x.setAttribute("aria-pressed",x===sl));return}
    const vu=ev.target.closest("[data-vu]");if(vu){st().voice=vu.dataset.vu;save();drawVoices();
      if(P&&P.playing){P.tok++;SS.cancel();P.sents=null;speak()}
      else{SS.cancel();const u=new SpeechSynthesisUtterance("Bună, eu îți voi citi cartea.");const v=voice();if(v){u.voice=v;u.lang=v.lang}u.rate=st().rate;SS.speak(u)}
      ui()}
  });
}
// cartea se închide → cititul se oprește; aplicația trece în fundal → iPhone oprește vocea, o reluăm la întoarcere
document.addEventListener("visibilitychange",()=>{if(!P)return;if(!document.hidden&&P.playing){wake(true);if(!SS.speaking){P.tok++;P.sents=null;speak()}}});
setInterval(()=>{if(P){ui();if(P.end&&Date.now()>=P.end&&P.playing)stop("Cronometrul de somn s-a terminat. Noapte bună!")}},20000);
window.TTS={start,stop,toggle,get on(){return !!P}};
})();
