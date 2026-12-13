// IMPERIUM — Dieta: cronometru de la început (ca la NoFap), kg de la start până la țintă, cheat meal-uri,
// verificarea zilnică, listele „am voie / evit” și planurile tale (PDF sau poze) cu ce ai voie să mănânci.
// Datele stau în S.body.diets; fișierele PDF/poze stau doar pe telefon (IndexedDB „imp-dietdocs”).
(function(){
const $d=id=>document.getElementById(id);
const e=s=>String(s??"").replace(/[&<>"]/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[m]));
const B=()=>{S.body=S.body||{};const b=S.body;b.w=b.w||[];b.p=b.p||{};b.diets=b.diets||[];b.ddocs=b.ddocs||[];b.dlist=b.dlist||{};for(const k of ["ok","lim","no","rule"])b.dlist[k]=b.dlist[k]||[];return b};
const r1=x=>Math.round(x*10)/10;
const kg=x=>x==null||isNaN(x)?"–":r1(x).toLocaleString("ro-RO",{minimumFractionDigits:1,maximumFractionDigits:1});
const sgn=x=>(x>0?"+":x<0?"−":"±")+kg(Math.abs(x));
const dshort=d=>new Date(typeof d==="number"?d:d+"T12:00").toLocaleDateString("ro-RO",{day:"numeric",month:"short"});
const curW=()=>{const w=B().w;return w.length?w[w.length-1].kg:(+B().p.kg||null)};
const active=()=>B().diets.find(d=>!d.end);
const startTs=d=>d.st||+new Date(d.start+"T00:00");
const num=v=>{const x=parseFloat(String(v||"").replace(",","."));return isNaN(x)?null:x};
const XP=(k,p,l)=>window.Grow&&Grow.award(k,p,l);
// „23 zile · 4 h 12 min” — după prima oră fără secunde
function since(ms){
  const s=Math.max(0,Math.floor(ms/1000)),dd=Math.floor(s/86400),h=Math.floor(s%86400/3600),m=Math.floor(s%3600/60),sec=s%60;
  return {dd,h,m,sec,txt:dd?`${dd} ${dd===1?"zi":"zile"} · ${h} h ${m} min`:h?`${h} h ${m} min`:`${m} min ${sec} s`};
}
const weekKey=t=>{const d=new Date(t);d.setHours(12,0,0,0);d.setDate(d.getDate()-((d.getDay()+6)%7));return dk(d)};

// ── pagina ──
function html(){
  const b=B(),d=active(),past=b.diets.filter(x=>x.end);
  return `<div id="dt">${d?activeHtml(d):startHtml()}${docsHtml()}${listsHtml()}
    ${past.length?`<details class="hl-list dt-past"><summary>Diete trecute · ${past.length}</summary>${past.slice().reverse().map(x=>{const n=Math.max(1,Math.round(((x.et||+new Date(x.end+"T23:59"))-startTs(x))/864e5));
      return `<div class="hl-li"><span>${e(x.name||"Dietă")}<small> ${dshort(x.start)} – ${dshort(x.end)} · ${n} zile${(x.cheats||[]).length?` · ${x.cheats.length} cheat meal`:""}</small></span><b>${x.sw&&x.ew?sgn(x.ew-x.sw)+" kg":""}</b></div>`}).join("")}</details>`:""}</div>`;
}
function startHtml(){
  const w=curW();
  return `<div class="sec hl dt-start"><div class="sec-h"><h3>Începe o dietă</h3></div>
    <form id="dt-new" class="hl-grid">
      <label class="hl-wide">Ce dietă<input id="dn-n" placeholder="ex. fără zahăr și făină, deficit caloric" maxlength="60" value="${e((B().dplan||{}).name||"")}"></label>
      <label>Kg la început<input id="dn-sw" inputmode="decimal" autocomplete="off" value="${w?kg(w):""}" placeholder="kg"></label>
      <label>Kg țintă<input id="dn-tg" inputmode="decimal" autocomplete="off" placeholder="kg"></label>
      <label>Începe pe<input id="dn-s" type="date" value="${dk()}" max="${dk()}"></label>
      <label>Cheat meal<select id="dn-c"><option value="0">fără</option><option value="1" selected>1 pe săptămână</option><option value="2">2 pe săptămână</option></select></label>
      <label class="hl-wide">De ce o faci<input id="dn-no" maxlength="140" placeholder="ex. vreau abdomen definit până în vară"></label>
      <button class="btn hl-wide" type="submit">Încep dieta</button></form></div>`;
}
function activeHtml(d){
  const now=Date.now(),t0=startTs(d),S0=since(now-t0),w=curW(),sw=+d.sw||null,tg=+d.target||null;
  const lost=sw&&w?sw-w:null,prog=sw&&tg&&w&&sw!==tg?Math.max(0,Math.min(1,(sw-w)/(sw-tg))):null;
  const weeks=(now-t0)/(7*864e5),pace=lost!=null&&weeks>=1?lost/weeks:null;
  const eta=pace>0.05&&tg&&w>tg?Math.ceil((w-tg)/pace*7):null;
  const C=d.cheats||[],lastC=C.length?C[C.length-1].t:t0,free=since(now-lastC);
  const per=+d.cpw||0,wk=weekKey(now),usedW=C.filter(c=>weekKey(c.t)===wk).length;
  let best=0,prev=t0;for(const c of C){best=Math.max(best,c.t-prev);prev=c.t}best=Math.max(best,now-prev);
  const chk=d.chk||{},today=dk(),D=[...Array(14)].map((_,i)=>{const x=new Date();x.setDate(x.getDate()-13+i);return dk(x)}).filter(x=>x>=d.start);
  const done=Object.keys(chk).filter(k=>k>=d.start),ok=done.filter(k=>chk[k]===1).length;
  return `<div class="sec hl dt-hero">
    <div class="dt-top"><div><small>Dieta ta</small><b>${e(d.name||"Dietă")}</b></div><button class="dt-ic" id="dt-edit" aria-label="Modifică dieta"><svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg></button></div>
    <div class="nf-clock dt-clock"><div class="nf-days"><b id="dt-d">${S0.dd}</b><span>${S0.dd===1?"zi":"zile"}</span></div><div class="nf-brk" id="dt-hm">${S0.h} h ${S0.m} min · de la ${dshort(t0)}</div></div>
    <div class="dt-kg">
      <button data-dkg="sw"><small>La început</small><b>${kg(sw)}</b></button>
      <button id="dt-wadd"><small>Acum</small><b>${kg(w)}</b><em>+ cântărire</em></button>
      <button data-dkg="target"><small>Țintă</small><b>${kg(tg)}</b></button></div>
    ${lost!=null?`<div class="dt-lost ${lost>=0?"":"up"}"><b>${lost>=0?"−":"+"}${kg(Math.abs(lost))} kg</b><span>${lost>=0?"ai dat jos":"ai pus"} de la început${pace!=null?` · ${pace>=0?"−":"+"}${kg(Math.abs(pace))} kg/săptămână`:""}</span></div>`:""}
    ${prog!=null?`<div class="hl-bar"><i style="width:${(prog*100).toFixed(1)}%"></i></div><p class="note">${Math.round(prog*100)}% din drum${tg&&w>tg?` · mai ai ${kg(w-tg)} kg`:tg&&w<=tg?" · ai atins ținta 🎉":""}${eta?` · în ritmul ăsta, pe la ${dshort(Date.now()+eta*864e5)}`:""}</p>`:""}
    ${phaseHtml(d)}
    ${d.note?`<p class="dt-why">„${e(d.note)}”</p>`:""}
  </div>
  <div class="sec hl dt-cheat">
    <div class="sec-h"><h3>Cheat meal</h3><span class="muted">${C.length} în total</span></div>
    <div class="dt-free"><small>Fără cheat meal de</small><b id="dt-free">${free.txt}</b><span>cel mai lung: ${since(best).dd} zile${per?` · săptămâna asta ${usedW} din ${per}`:""}</span></div>
    <button class="dt-cbtn${per&&usedW>=per?" over":""}" id="dt-cheat">🍔 Am făcut un cheat meal</button>
    ${per?`<p class="note">${usedW<per?`Ai voie la ${per-usedW===1?"un cheat meal":per-usedW+" cheat meal-uri"} săptămâna asta. Planifică-l, nu-l lăsa să te prindă.`:"Ai folosit cheat meal-ul săptămânii. De luni ai din nou voie."}</p>`:""}
    ${C.length?`<details class="hl-list"><summary>Istoric cheat meal</summary>${C.slice().reverse().map(c=>`<div class="hl-li"><span>${new Date(c.t).toLocaleDateString("ro-RO",{weekday:"short",day:"numeric",month:"short"})}<small> ${e(c.n||"")}</small></span><button data-dcx="${c.t}" aria-label="Șterge">✕</button></div>`).join("")}</details>`:""}
  </div>
  <div class="sec hl dt-day">
    <div class="sec-h"><h3>Azi ai ținut dieta?</h3><span class="muted">${done.length?`${Math.round(ok/done.length*100)}% din zile`:""}</span></div>
    <div class="dt-yn"><button data-dyn="1" aria-pressed="${chk[today]===1}">✓ Da</button><button data-dyn="0" aria-pressed="${chk[today]===0}">✗ Nu</button></div>
    <div class="dt-strip">${D.map(x=>`<i class="${chk[x]===1?"ok":chk[x]===0?"no":""}${x===today?" td":""}" title="${dshort(x)}"><span>${new Date(x+"T12:00").getDate()}</span></i>`).join("")}</div>
    <div class="hadd-b"><button class="btn ghost" id="dt-end">Închei dieta</button></div>
  </div>`;
}
// „Faza 1 · Calmare · săptămâna 2 din 4”
function phaseHtml(d){
  const P=d.phases;if(!P||!P.length)return "";
  const wk=Math.floor((Date.now()-startTs(d))/(7*864e5));let acc=0,i=0;
  for(;i<P.length;i++){if(!P[i].w||wk<acc+P[i].w)break;acc+=P[i].w}
  if(i>=P.length)i=P.length-1;const ph=P[i],inW=wk-acc+1;
  return `<div class="dt-phase"><div class="dt-ph">${P.map((x,k)=>`<i class="${k<i?"done":k===i?"on":""}"></i>`).join("")}</div>
    <b>Faza ${i+1} · ${e(ph.n)}</b><span>${ph.w?`săptămâna ${inW} din ${ph.w}`:`din săptămâna ${acc+1}, permanent`}${ph.t?` · ${e(ph.t)}`:""}</span>
    ${ph.w&&inW>=ph.w?`<small>Treci la faza următoare doar dacă balonarea a scăzut clar.</small>`:""}</div>`;
}
function docsHtml(){
  const L=B().ddocs;
  return `<div class="sec hl dt-docs"><div class="sec-h"><h3>Ce am voie să mănânc</h3><span class="muted">planuri PDF sau poze</span></div>
    ${L.length?`<div class="dt-dl">${L.map(x=>`<div class="dt-doc"><button data-dopen="${x.id}"><span class="dt-dic">${x.type==="pdf"?"PDF":"🖼"}</span><span><b>${e(x.name)}</b><small>${dshort(x.added)}${x.size?` · ${Math.round(x.size/1024)} KB`:""}</small></span></button><button class="dt-dx" data-ddel="${x.id}" aria-label="Șterge">✕</button></div>`).join("")}</div>`:`<p class="note">Pune aici planul de la nutriționist, lista de cumpărături sau orice PDF ori poză cu ce ai voie să mănânci. Îl deschizi dintr-o atingere.</p>`}
    <label class="btn ghost dt-up">＋ Adaugă PDF sau poză<input id="dt-file" type="file" accept="application/pdf,image/*" multiple hidden></label>
    <label class="btn ghost dt-up dt-up2">📥 Importă un plan gata făcut (.json)<input id="dt-plan" type="file" hidden></label>
    <p class="note">Fișierele stau doar pe acest telefon (nu intră în copia de siguranță).</p></div>`;
}
function listsHtml(){
  const Lt=B().dlist;
  const grp=(k,t,ph,open)=>`<details class="dt-grp ${k}"${open?" open":""}><summary><b>${t}</b><span>${Lt[k].length||""}</span></summary><div class="dt-chips">${Lt[k].map((x,i)=>`<span class="dt-chip">${e(x)} <i data-dlx="${k}:${i}" role="button" aria-label="Șterge">✕</i></span>`).join("")||`<small class="muted">nimic încă</small>`}</div>
    <form class="dt-addl" data-dl="${k}"><input placeholder="${ph}" maxlength="80" autocomplete="off"><button aria-label="Adaugă">＋</button></form></details>`;
  return `<div class="sec hl dt-lists"><div class="sec-h"><h3>Pe scurt</h3><span class="muted">ca să nu deschizi PDF-ul</span></div>
    ${grp("ok","✅ Am voie","ex. pui, ouă, orez",true)}${grp("lim","⚠️ Doar puțin / testez mai târziu","ex. ceapă, fasole",true)}${grp("no","⛔ Evit","ex. zahăr, sucuri",true)}${grp("rule","📌 Regulile mele","ex. nimic după cină",false)}</div>`;
}

// ── fișiere în IndexedDB ──
const idb=()=>new Promise((res,rej)=>{const r=indexedDB.open("imp-dietdocs",1);r.onupgradeneeded=()=>r.result.createObjectStore("f");r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
async function fput(id,blob){const d=await idb();return new Promise((res,rej)=>{const t=d.transaction("f","readwrite");t.objectStore("f").put(blob,id);t.oncomplete=res;t.onerror=()=>rej(t.error)})}
async function fget(id){const d=await idb();return new Promise(res=>{const q=d.transaction("f").objectStore("f").get(id);q.onsuccess=()=>res(q.result||null);q.onerror=()=>res(null)})}
async function fdel(id){try{const d=await idb();d.transaction("f","readwrite").objectStore("f").delete(id)}catch(_){}}
// plan gata făcut (fișier .json pregătit de Claude): liste, faze și PDF-ul planului, într-un singur fișier
async function importPlan(j){
  const b=B();let n=0;
  for(const k of ["ok","lim","no","rule"])for(const x of j[k]||[])if(!b.dlist[k].includes(x)){b.dlist[k].push(x);n++}
  if(j.pdf&&j.pdf.data){const bin=atob(j.pdf.data),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
    const id="dd"+Date.now().toString(36);await fput(id,new Blob([u],{type:"application/pdf"}));
    b.ddocs.push({id,name:j.pdf.name||j.name||"Plan",type:"pdf",size:u.length,added:Date.now()})}
  if(j.phases){const d=active();if(d){d.phases=j.phases;d.plan=j.name}else b.dplan={name:j.name,phases:j.phases}}
  save();rerender();toast(`Planul „${j.name||"dietă"}” a fost adăugat`);
}
async function addFiles(files){
  let n=0;
  for(const f of files){
    if(/\.json$/i.test(f.name)||/json|text\/plain/.test(f.type)||(!f.type&&!/\.(pdf|jpe?g|png|heic|webp)$/i.test(f.name))){try{const j=JSON.parse(await f.text());if(j.imperiumDiet){await importPlan(j);continue}}catch(_){}toast("Fișierul nu e un plan IMPERIUM");continue}
    const pdf=/pdf/i.test(f.type)||/\.pdf$/i.test(f.name);if(!pdf&&!/^image\//.test(f.type))continue;
    const id="dd"+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
    try{await fput(id,f)}catch(_){toast("Nu am putut salva fișierul (memorie plină?)");continue}
    B().ddocs.push({id,name:f.name.replace(/\.[^.]+$/,"").slice(0,60)||"Plan",type:pdf?"pdf":"img",size:f.size,added:Date.now()});n++;
  }
  if(n){save();rerender();toast(n===1?"Plan adăugat":`${n} planuri adăugate`)}
}
// vizualizator simplu: PDF pagină cu pagină sau poza, cu zoom (dublă atingere)
async function openDoc(id){
  const x=B().ddocs.find(z=>z.id===id);if(!x)return;
  const blob=await fget(id);if(!blob){toast("Fișierul nu mai e pe telefon");return}
  const v=document.createElement("div");v.className="dt-view";
  v.innerHTML=`<div class="dt-vbar"><button class="dt-ic" id="dv-x" aria-label="Închide"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button><b>${e(x.name)}</b><button class="dt-ic" id="dv-z" aria-label="Mărește"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4M11 8v6M8 11h6"/></svg></button></div><div class="dt-vb" id="dv-b"><p class="note" style="text-align:center;margin-top:40px">Se deschide…</p></div>`;
  document.body.appendChild(v);requestAnimationFrame(()=>v.classList.add("in"));
  const urls=[];const close=()=>{v.classList.remove("in");setTimeout(()=>{v.remove();urls.forEach(u=>URL.revokeObjectURL(u))},280)};
  v.querySelector("#dv-x").onclick=close;
  v.querySelector("#dv-z").onclick=()=>v.classList.toggle("zoom");
  const box=v.querySelector("#dv-b");
  box.addEventListener("dblclick",()=>v.classList.toggle("zoom"));
  if(x.type==="img"){const u=URL.createObjectURL(blob);urls.push(u);box.innerHTML=`<img src="${u}" alt="">`;return}
  try{
    const lib=await loadPdfjs(),doc=await lib.getDocument({data:new Uint8Array(await blob.arrayBuffer())}).promise;
    box.innerHTML="";const W=Math.min(1400,box.clientWidth*2);
    for(let n=1;n<=doc.numPages;n++){
      if(!v.isConnected)return;
      const pg=await doc.getPage(n),vp0=pg.getViewport({scale:1}),vp=pg.getViewport({scale:W/vp0.width});
      const c=document.createElement("canvas");c.width=vp.width;c.height=vp.height;box.appendChild(c);
      await pg.render({canvasContext:c.getContext("2d"),viewport:vp}).promise;
    }
  }catch(err){box.innerHTML=`<p class="note" style="text-align:center;margin-top:40px">Nu am putut deschide PDF-ul${navigator.onLine===false?" (prima dată are nevoie de internet)":""}.</p>`}
}

// ── ferestre mici ──
function sheet(inner,wire){
  const m=document.createElement("div");m.className="gsheet";m.innerHTML=`<div class="gs-card"><i class="gs-grab"></i>${inner}</div>`;
  document.body.appendChild(m);requestAnimationFrame(()=>m.classList.add("in"));
  const shut=()=>{m.classList.remove("in");setTimeout(()=>m.remove(),330)};
  m.addEventListener("click",ev=>{if(ev.target===m||ev.target.closest("[data-x]"))shut()});
  wire(m,shut);
}
function cheatSheet(){
  const d=active();if(!d)return;
  sheet(`<h3>🍔 Cheat meal</h3><p class="note">Nu e un eșec, e o pauză planificată. Notează-l și revino la plan de la masa următoare.</p>
    <label class="dt-lab">Ce ai mâncat (opțional)<input id="dc-n" maxlength="60" placeholder="ex. pizza cu prietenii"></label>
    <label class="dt-lab">Când<select id="dc-w"><option value="0">acum</option><option value="2">acum 2 ore</option><option value="5">acum 5 ore</option><option value="24">ieri</option></select></label>
    <div class="hadd-b"><button class="btn ghost" data-x>Renunță</button><button class="btn" id="dc-ok">Notează</button></div>`,(m,shut)=>{
    m.querySelector("#dc-ok").onclick=()=>{const t=Date.now()-(+m.querySelector("#dc-w").value)*36e5;
      (d.cheats=d.cheats||[]).push({t,n:m.querySelector("#dc-n").value.trim()});d.cheats.sort((a,b)=>a.t-b.t);save();shut();rerender();toast("Notat. Mâine din nou la plan 💪")};
  });
}
function editSheet(){
  const d=active();if(!d)return;
  const st=new Date(startTs(d)),pad=n=>String(n).padStart(2,"0");
  sheet(`<h3>Modifică dieta</h3><div class="hl-grid">
    <label class="hl-wide">Numele<input id="de-n" maxlength="60" value="${e(d.name||"")}"></label>
    <label>Kg la început<input id="de-sw" inputmode="decimal" value="${d.sw?kg(d.sw):""}"></label>
    <label>Kg țintă<input id="de-tg" inputmode="decimal" value="${d.target?kg(d.target):""}"></label>
    <label>A început pe<input id="de-s" type="date" value="${d.start}" max="${dk()}"></label>
    <label>La ora<input id="de-h" type="time" value="${pad(st.getHours())}:${pad(st.getMinutes())}"></label>
    <label class="hl-wide">Cheat meal<select id="de-c">${[[0,"fără"],[1,"1 pe săptămână"],[2,"2 pe săptămână"]].map(([v,l])=>`<option value="${v}"${+(d.cpw||0)===v?" selected":""}>${l}</option>`).join("")}</select></label>
    <label class="hl-wide">De ce o faci<input id="de-no" maxlength="140" value="${e(d.note||"")}"></label></div>
    <div class="hadd-b"><button class="btn ghost" data-x>Renunță</button><button class="btn" id="de-ok">Salvează</button></div>`,(m,shut)=>{
    m.querySelector("#de-ok").onclick=()=>{
      d.name=m.querySelector("#de-n").value.trim()||"Dietă";d.sw=num(m.querySelector("#de-sw").value);d.target=num(m.querySelector("#de-tg").value);
      d.start=m.querySelector("#de-s").value||d.start;const [H,M]=(m.querySelector("#de-h").value||"0:0").split(":").map(Number);
      const t=new Date(d.start+"T00:00");t.setHours(H||0,M||0,0,0);d.st=Math.min(+t,Date.now());
      d.cpw=+m.querySelector("#de-c").value;d.note=m.querySelector("#de-no").value.trim();save();shut();rerender();toast("Salvat")};
  });
}
function weighSheet(){
  sheet(`<h3>Cântărire</h3><p class="note">Dimineața, după baie, înainte să mănânci.</p>
    <label class="dt-lab">Kg azi<input id="dw-k" inputmode="decimal" autocomplete="off" placeholder="ex. 101,8"></label>
    <div class="hadd-b"><button class="btn ghost" data-x>Renunță</button><button class="btn" id="dw-ok">Salvează</button></div>`,(m,shut)=>{
    const i=m.querySelector("#dw-k");setTimeout(()=>i.focus(),250);
    m.querySelector("#dw-ok").onclick=()=>{const k=num(i.value);if(!(k>30&&k<300)){toast("Scrie greutatea în kg");return}
      const d=dk(),w=B().w.filter(x=>x.d!==d);w.push({d,kg:r1(k)});w.sort((a,b)=>a.d<b.d?-1:1);B().w=w;save();XP(`w:${d}`,5,"Cântărire");shut();rerender();toast("Greutate salvată")};
  });
}
function rerender(){if(window.Health)Health.render();if(window.Food)Food.card()}

// ── evenimente ──
document.addEventListener("submit",ev=>{
  if(ev.target.id==="dt-new"){ev.preventDefault();
    const s=$d("dn-s").value||dk(),t=s===dk()?Date.now():+new Date(s+"T08:00");
    const pl=B().dplan;delete B().dplan;
    B().diets.push({phases:pl&&pl.phases,plan:pl&&pl.name,name:$d("dn-n").value.trim()||(pl&&pl.name)||"Dietă",start:s,st:t,sw:num($d("dn-sw").value)||curW(),target:num($d("dn-tg").value),cpw:+$d("dn-c").value,note:$d("dn-no").value.trim(),cheats:[],chk:{}});
    save();XP("diet:"+s,20,"Ai început o dietă");rerender();toast("Dieta a început. Cronometrul merge!");return}
  const f=ev.target.closest(".dt-addl");if(f){ev.preventDefault();const i=f.querySelector("input"),v=i.value.trim();if(!v)return;
    const L=B().dlist[f.dataset.dl];if(!L.includes(v))L.push(v);save();rerender();setTimeout(()=>{const n=document.querySelector(`.dt-addl[data-dl="${f.dataset.dl}"] input`);n&&n.focus()},50)}
});
document.addEventListener("change",ev=>{if(ev.target.id==="dt-file"||ev.target.id==="dt-plan"){addFiles([...ev.target.files]);ev.target.value=""}});
document.addEventListener("click",ev=>{
  const t=ev.target;if(!t.closest("#dt"))return;
  const d=active();
  if(t.closest("#dt-cheat")){cheatSheet();return}
  if(t.closest("#dt-edit")||t.closest("[data-dkg]")){editSheet();return}
  if(t.closest("#dt-wadd")){weighSheet();return}
  const yn=t.closest("[data-dyn]");if(yn&&d){d.chk=d.chk||{};const v=+yn.dataset.dyn,k=dk();if(d.chk[k]===v)delete d.chk[k];else{d.chk[k]=v;if(v===1)XP("dchk:"+k,5,"Ai ținut dieta azi")}save();rerender();return}
  const cx=t.closest("[data-dcx]");if(cx&&d){if(confirm("Ștergi acest cheat meal?")){d.cheats=(d.cheats||[]).filter(c=>c.t!==+cx.dataset.dcx);save();rerender()}return}
  if(t.closest("#dt-end")&&d){if(!confirm("Închei dieta? Rămâne în „Diete trecute”."))return;d.end=dk();d.et=Date.now();d.ew=curW();save();rerender();toast("Dietă încheiată");return}
  const op=t.closest("[data-dopen]");if(op){openDoc(op.dataset.dopen);return}
  const dl=t.closest("[data-ddel]");if(dl){const x=B().ddocs.find(z=>z.id===dl.dataset.ddel);if(x&&confirm(`Ștergi „${x.name}”?`)){B().ddocs=B().ddocs.filter(z=>z!==x);fdel(x.id);save();rerender()}return}
  const lx=t.closest("[data-dlx]");if(lx){const [k,i]=lx.dataset.dlx.split(":");const L=B().dlist[k],[x]=L.splice(+i,1);save();rerender();
    if(x!=null){let u=document.querySelector(".fd-undo");if(u)u.remove();u=document.createElement("div");u.className="fd-undo";u.innerHTML=`<span>Șters: ${e(x)}</span><button>Anulează</button>`;document.body.appendChild(u);
      u.querySelector("button").onclick=()=>{L.splice(+i,0,x);save();rerender();u.remove()};setTimeout(()=>u.remove(),4500)}return}
});
// cronometrul se actualizează singur cât pagina e deschisă
setInterval(()=>{
  const d=active(),el=$d("dt-d");if(!d||!el||document.hidden)return;
  const s=since(Date.now()-startTs(d));el.textContent=s.dd;const hm=$d("dt-hm");if(hm)hm.textContent=`${s.h} h ${s.m} min · de la ${dshort(startTs(d))}`;
  const C=d.cheats||[],f=$d("dt-free");if(f)f.textContent=since(Date.now()-(C.length?C[C.length-1].t:startTs(d))).txt;
},15000);
// pentru cardul de pe Azi
function brief(){const d=active();if(!d)return null;const C=d.cheats||[];
  return {day:since(Date.now()-startTs(d)).dd+1,free:since(Date.now()-(C.length?C[C.length-1].t:startTs(d))).dd,name:d.name}}
window.Diet={html,brief};
})();
