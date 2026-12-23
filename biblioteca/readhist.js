// BIBLIOTECA — Istoricul lecturilor: fiecare carte citită, cât ai citit din ea și în cât timp.
// Stă în S.rdh (nu lângă fișierul cărții), deci rămâne și după ce scoți cartea de pe raft și intră în copia de siguranță.
(function(){
const $h=id=>document.getElementById(id);
const e=s=>String(s??"").replace(/[&<>"]/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[m]));
const fold=s=>String(s||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[^a-z0-9]+/g," ").trim();
const H=()=>{S.rdh=S.rdh||{};return S.rdh};
// aceeași carte pusă din nou pe raft își continuă istoricul (după titlu și numărul de pagini)
const keyOf=b=>fold(b.t)+"|"+(b.n||0);
function entry(b,create){
  const h=H();let k=b.hk&&h[b.hk]?b.hk:keyOf(b);
  if(!h[k]){const alt=Object.keys(h).find(x=>h[x].ids&&h[x].ids.includes(b.id));if(alt)k=alt}
  if(!h[k]){if(!create)return null;h[k]={t:b.t,n:b.n||0,first:Date.now(),last:Date.now(),sec:0,max:b.pg||1,pg:b.pg||1,days:{},ids:[]}}
  const x=h[k];if(!x.ids.includes(b.id))x.ids.push(b.id);x.t=b.t;if(b.n)x.n=b.n;delete x.del;b.hk=k;
  return x;
}
// apelat din cititor: secunde citite + pagina la care ești
// „cât ai ajuns” crește doar cu pagini pe care ai stat măcar o jumătate de minut (nu cu un salt rapid prin carte)
let lastPg=null;
function track(b,sec,pg,tick){
  if(!b)return;const x=entry(b,true),d=dk();
  if(sec>0){x.sec+=sec;x.days[d]=(x.days[d]||0)+sec;x.last=Date.now()}
  if(pg){if(x.n)pg=Math.min(pg,x.n);x.pg=pg;
    if(tick){if(lastPg&&lastPg.id===b.id&&lastPg.n===pg&&pg>x.max)x.max=pg;lastPg={id:b.id,n:pg}}if(x.n&&!x.done&&x.max>=Math.max(1,x.n-Math.max(2,Math.round(x.n*.03))))x.done=Date.now()}
  save();
}
function removed(b){const x=entry(b,false);if(x){x.del=Date.now();save()}}
// prima dată: cărțile care sunt deja pe raft intră în istoric cu pagina la care ai ajuns (timpul de dinainte nu se știe)
function seed(books){
  let ch=false;
  for(const b of books||[]){if(entry(b,false))continue;if((b.pg||1)<=1&&!b.last)continue;
    const x=entry(b,true);x.first=b.add||Date.now();x.last=b.last||b.add||Date.now();x.old=1;ch=true}
  if(ch)save();
}
const dur=s=>{s=Math.round(s||0);if(s<60)return s>0?"<1 min":"—";const m=Math.round(s/60);if(m<60)return m+" min";const h=Math.floor(m/60),r=m%60;return h+" h"+(r?" "+r+" min":"")};
const dt=t=>t?new Date(t).toLocaleDateString("ro-RO",{day:"numeric",month:"short",year:new Date(t).getFullYear()!==new Date().getFullYear()?"numeric":undefined}):"";
const pct=x=>x.n?Math.min(100,Math.round(x.max/x.n*100)):0;
let filt="all";
function render(){
  const el=$h("rh");if(!el)return;
  const h=H(),L=Object.entries(h).map(([k,x])=>({k,...x})).sort((a,b)=>b.last-a.last);
  const tot=L.reduce((a,x)=>a+x.sec,0),done=L.filter(x=>x.done).length;
  const m0=dk().slice(0,7),month=L.reduce((a,x)=>a+Object.entries(x.days||{}).filter(([d])=>d.startsWith(m0)).reduce((s,[,v])=>s+v,0),0);
  const pages=L.reduce((a,x)=>a+Math.max(0,(x.max||1)-1),0);
  const V=filt==="done"?L.filter(x=>x.done):filt==="now"?L.filter(x=>!x.done&&!x.del):filt==="del"?L.filter(x=>x.del):L;
  el.innerHTML=L.length?`<div class="rh-sum">
      <div><b>${L.length}</b><small>${L.length===1?"carte":"cărți"}</small></div><div><b>${done}</b><small>terminate</small></div>
      <div><b>${dur(tot)}</b><small>timp total</small></div><div><b>${dur(month)}</b><small>luna asta</small></div></div>
    <div class="rh-f">${[["all","Toate"],["now","În lucru"],["done","Terminate"],["del","Scoase de pe raft"]].map(([k,l])=>`<button data-rf="${k}" aria-pressed="${filt===k}">${l}</button>`).join("")}</div>
    ${V.map(x=>{const p=pct(x),spd=x.sec>600&&x.max>1?Math.round((x.max-1)/(x.sec/3600)):0;
      return `<button class="rh-it" data-rk="${e(x.k)}"><div class="rh-t"><b>${e(x.t)}</b>${x.done?`<span class="rh-b ok">✓ terminată</span>`:""}${x.del?`<span class="rh-b">scoasă de pe raft</span>`:""}</div>
        <span class="rh-bar"><i style="width:${p}%"></i></span>
        <div class="rh-m"><span>${x.n?`pagina ${x.max} din ${x.n} · ${p}%`:`pagina ${x.max}`}</span><span>⏱ ${x.old&&!x.sec?"timp necunoscut":dur(x.sec)}</span></div>
        <small>${dt(x.first)}${x.last&&dt(x.last)!==dt(x.first)?" → "+dt(x.last):""}${spd?` · ~${spd} pag/oră`:""}</small></button>`}).join("")||`<p class="note">Nimic aici.</p>`}
    <p class="note">${pages} pagini parcurse în total. Istoricul rămâne chiar dacă ștergi cartea de pe raft și intră în copia de siguranță.</p>`
  :`<div class="rh-empty"><b>Istoricul e gol</b><p>Deschide o carte de pe raft. De acum se notează singur cât citești din fiecare carte și cât timp.</p></div>`;
}
function detail(k){
  const x=H()[k];if(!x)return;
  const D=Object.entries(x.days||{}).sort((a,b)=>b[0].localeCompare(a[0]));
  const days=D.length,avg=days?x.sec/days:0;
  const m=document.createElement("div");m.className="gsheet rhs";
  m.innerHTML=`<div class="gs-card"><i class="gs-grab"></i><h3>${e(x.t)}</h3>
    <div class="rh-sum sm"><div><b>${pct(x)}%</b><small>${x.n?`${x.max}/${x.n} pagini`:"citit"}</small></div><div><b>${x.old&&!x.sec?"?":dur(x.sec)}</b><small>timp citit</small></div><div><b>${days}</b><small>${days===1?"zi":"zile"} de citit</small></div></div>
    <p class="note">Începută ${dt(x.first)}${x.done?` · terminată ${dt(x.done)}`:""}${x.done&&x.first?` (în ${Math.max(1,Math.round((x.done-x.first)/864e5))} zile)`:""}${avg?` · în medie ${dur(avg)} pe zi de citit`:""}${x.del?` · scoasă de pe raft ${dt(x.del)}`:""}</p>
    ${D.length?`<div class="rh-days">${D.slice(0,60).map(([d,s])=>`<div><span>${new Date(d+"T12:00").toLocaleDateString("ro-RO",{weekday:"short",day:"numeric",month:"short"})}</span><i style="width:${Math.min(100,s/Math.max(...D.map(z=>z[1]))*100).toFixed(0)}%"></i><b>${dur(s)}</b></div>`).join("")}</div>`:x.old?`<p class="note">Cartea era pe raft înainte să existe istoricul, așa că timpul de atunci nu se știe. De acum se notează.</p>`:""}
    <div class="hadd-b">${x.done?`<button class="btn ghost" id="rh-undone">Nu e terminată</button>`:`<button class="btn ghost" id="rh-done">Marchează terminată</button>`}<button class="btn ghost" id="rh-del">Șterge din istoric</button></div></div>`;
  document.body.appendChild(m);requestAnimationFrame(()=>m.classList.add("in"));
  const shut=()=>{m.classList.remove("in");setTimeout(()=>m.remove(),330)};
  m.addEventListener("click",ev=>{
    if(ev.target===m){shut();return}
    if(ev.target.closest("#rh-done")){x.done=Date.now();save();shut();render();return}
    if(ev.target.closest("#rh-undone")){delete x.done;save();shut();render();return}
    if(ev.target.closest("#rh-del")&&confirm(`Ștergi „${x.t}” din istoric? Asta nu se poate anula.`)){delete H()[k];save();shut();render()}
  });
}
document.addEventListener("click",ev=>{
  const f=ev.target.closest("[data-rf]");if(f&&f.closest("#rh")){filt=f.dataset.rf;render();return}
  const it=ev.target.closest("[data-rk]");if(it&&it.closest("#rh"))detail(it.dataset.rk);
});
window.ReadHist={track,removed,seed,render,entry};
})();
