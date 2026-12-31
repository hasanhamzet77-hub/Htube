// IMPERIUM · planul pe 2027, pe cinci trepte: an (cartonașe), trimestru (ce poate strica planul), lună (un obicei),
// săptămână (duminica, 15 minute) și zi (varianta întreagă sau varianta mică). Totul stă în S.p27, deci intră și în copia de siguranță.
(()=>{
const Y=2027,FIRST=Y+"-01-01",LAST=Y+"-12-31",MAX=5;
const MON=["ianuarie","februarie","martie","aprilie","mai","iunie","iulie","august","septembrie","octombrie","noiembrie","decembrie"];
const QEND=["31 martie","30 iunie","30 septembrie","31 decembrie"];
const el=id=>document.getElementById(id),two=n=>String(n).padStart(2,"0"),id=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
function D(){const p=S.p27=S.p27||{};p.cards=p.cards||[];p.q=p.q||{};p.m=p.m||{};p.w=p.w||{};return p}
const at=(k,n=0)=>{const d=new Date(k+"T12:00");d.setDate(d.getDate()+n);return dk(d)};
const gap=(a,b)=>Math.round((new Date(b+"T12:00")-new Date(a+"T12:00"))/864e5);
const mk=m=>`${Y}-${two(m)}`,days=m=>new Date(Y,m,0).getDate();
const nowM=()=>{const t=dk();return t<FIRST?1:t>LAST?12:+t.slice(5,7)};
const nowQ=()=>Math.ceil(nowM()/3);
const zile=n=>n===1?'o zi':`${n} ${n%100>=20||(n&&n%100===0)?'de ':''}zile`;
const human=k=>`${+k.slice(8)} ${MON[+k.slice(5,7)-1]}`;
let vq=0,vm=0;                                   // trimestrul și luna la care te uiți pe pagină

// ── obiceiul lunii: "f" = varianta întreagă, "m" = varianta mică ──
const habitOn=d=>d>=FIRST&&d<=LAST?D().m[d.slice(0,7)]||null:null;
const val=d=>{const h=habitOn(d);return h&&(h.log||{})[d]||""};
const counts=d=>{const h=habitOn(d);return !!h&&(!h.s||d>=h.s||!!val(d))};       // zilele dinainte să alegi obiceiul nu se pun ca ratate
function setVal(d,v){
  const h=habitOn(d);if(!h)return;h.log=h.log||{};if(v)h.log[d]=v;else delete h.log[d];save();
  if(d===dk()&&window.Grow){Grow.revoke("p27:"+d);if(v)Grow.award("p27:"+d,v==="f"?20:10,v==="f"?"Obiceiul lunii":"Varianta mică")}
}
function run(){let n=0,d=dk();if(!val(d))d=at(d,-1);while(val(d)){n++;d=at(d,-1)}return n}
function missed(){let n=0,d=at(dk(),-1);while(counts(d)&&!val(d)){n++;d=at(d,-1)}return n}
const total=h=>{const v=Object.values((h&&h.log)||{});return {f:v.filter(x=>x==="f").length,m:v.filter(x=>x==="m").length}};
// luna încheiată care așteaptă o hotărâre: păstrezi, ajustezi sau înlocuiești obiceiul
function closing(){
  const t=dk(),c=nowM();
  for(const m of [c-1,c]){const h=m>0&&D().m[mk(m)];if(h&&!h.v&&m<12&&t>=`${mk(m)}-${days(m)}`&&!D().m[mk(m+1)])return m}
  return 0;
}

// ── săptămâna: de luni până duminică ──
function weekKey(){const t=dk(),w=new Date(t+"T12:00").getDay();if(w===1&&at(t,-1)>=FIRST&&!D().w[at(t,-1)])return at(t,-1);return at(t,(7-w)%7)}
function weekFacts(k){
  const t=dk(),out={f:0,m:0,x:0,n:0,twice:[]},ds=[];for(let i=-6;i<=0;i++){const d=at(k,i);if(d<=t)ds.push(d)}
  let r=0,worst=0;
  ds.forEach(d=>{if(!counts(d))return;const v=val(d);if(!v&&d===t)return;out.n++;v?out[v]++:out.x++;r=v?0:r+1;worst=Math.max(worst,r)});
  if(worst>=2)out.twice.push(habitOn(ds[ds.length-1])?.n||"Obiceiul lunii");
  (S.habits||[]).forEach(h=>{let a=0,b=0;ds.forEach(d=>{const on=(S.hlog[d]||[]).includes(h.id);if(!on&&d===t)return;a=on?0:a+1;b=Math.max(b,a)});if(b>=2)out.twice.push(h.n||"Obicei")});
  return out;
}
const hasPlan=()=>{const p=D();return p.cards.length>0||Object.keys(p.m).length>0};

// ── bucăți folosite și pe „Azi”, și pe pagină ──
const dayBtns=h=>{const v=val(dk());return `<div class="p27-two">
  <button data-p27="day" data-v="f" aria-pressed="${v==="f"}"><b>Întreg</b><span>${esc(h.full||h.n)}</span></button>
  <button data-p27="day" data-v="m" aria-pressed="${v==="m"}"><b>Varianta mică</b><span>${esc(h.mini||"Orice, dar nu zero")}</span></button></div>`};
function notices(){
  const t=dk(),o=[],h=habitOn(t),x=missed(),c=closing(),k=weekKey();
  if(h&&x&&!val(t))o.push(`<div class="p27-n"><span>${x===1?"Ieri ai sărit o zi. Azi fă măcar varianta mică, ca să nu sară a doua.":`Ai sărit ${zile(x)} la rând. Reia azi cu varianta mică.`}</span></div>`);
  if(c)o.push(`<button class="p27-n" data-p27="close" data-m="${c}"><span>Cum a mers obiceiul din ${MON[c-1]}? Hotărăște ce faci cu el în ${MON[c]}.</span><em>›</em></button>`);
  if(hasPlan()&&!D().w[k]&&k>=FIRST&&k<=LAST&&t>=k)o.push(`<button class="p27-n" data-p27="week"><span>${t===k?"E duminică: 15 minute pentru săptămâna ta.":"Nu ai făcut privirea de duminică. O poți face azi."}</span><em>›</em></button>`);
  return o.join("");
}
function when(){const t=dk();if(t<FIRST){const n=gap(t,FIRST);return n===1?"Începe mâine":`Începe peste ${zile(n)}`}if(t>LAST)return "An încheiat";return `Ziua ${gap(FIRST,t)+1} din 365`}

// ── cardul de pe „Azi” ──
function card(){
  const R=el("az-27");if(!R)return;
  if(dk()>LAST&&!closing()){R.innerHTML="";return}
  if(!hasPlan()){R.innerHTML=`<button class="p27c p27e" data-p27="open"><i>2027</i><span><b>Fă-ți planul pe an</b><small>3–5 obiective, un obicei pe lună și o privire duminica.</small></span><em>›</em></button>`;return}
  const act=D().cards.filter(c=>c.on),h=habitOn(dk()),nh=!h&&dk()<FIRST&&D().m[mk(1)],n=run();
  R.innerHTML=`<div class="p27c"><button class="p27c-h" data-p27="open" aria-label="Deschide planul pe 2027"><b>2027</b><span>${when()}</span><em>›</em></button>
    ${act.length?`<ol>${act.map(c=>`<li class="${c.done?"ok":""}">${esc(c.what)}</li>`).join("")}</ol>`:""}
    ${h?`<div class="p27-day"><small>Obiceiul din ${MON[nowM()-1]}${n>1?` · ${zile(n)} la rând`:""}</small><b>${esc(h.n)}</b>${dayBtns(h)}</div>`
      :nh?`<div class="p27-day"><small>Obiceiul din ianuarie, de la 1 ale lunii</small><b>${esc(nh.n)}</b></div>`
      :!closing()?`<button class="p27-n" data-p27="habit" data-m="${nowM()}"><span>Alege obiceiul pentru ${MON[nowM()-1]}.</span><em>›</em></button>`:""}
    ${notices()}</div>`;
}

// ── pagina ──
function map(){
  const t=dk(),s=11.2;let o="";
  for(let m=1;m<=12;m++){const y=(m-1)*13+8;o+=`<text x="0" y="${y+3}">${MON[m-1].slice(0,3)}</text>`;
    for(let d=1;d<=days(m);d++){const k=`${mk(m)}-${two(d)}`,v=val(k),x=30+(d-1)*s,miss=!v&&k<t&&counts(k);
      o+=`<circle class="${v||(miss?"x":"d")}" cx="${x.toFixed(1)}" cy="${y}" r="${v==="f"?4.2:v==="m"?2.6:miss?3:2.1}"/>`;if(k===t)o+=`<circle class="t" cx="${x.toFixed(1)}" cy="${y}" r="5.4"/>`}}
  return `<svg class="p27map" viewBox="0 0 372 160" role="img" aria-label="Toate zilele din 2027">${o}</svg>`;
}
const DIF={usor:"Ușor",greu:"Greu",imposibil:"Imposibil"};
const goal=c=>`<button class="p27k${c.done?" ok":""}" data-p27="goal" data-id="${c.id}">${c.done?'<i class="stamp">Îndeplinit</i>':""}
  <span><small>Vreau</small>${esc(c.what)}</span><span><small>Cât e de greu</small>${DIF[c.diff]||"Greu"}</span>
  ${c.why?`<span><small>De ce</small><u>${esc(c.why)}</u></span>`:""}${c.feel?`<span><small>Cum mă voi simți</small>${esc(c.feel)}</span>`:""}
  ${!c.why||!c.feel?`<div class="tip">Mai scrie ${!c.why?"de ce îl vrei":""}${!c.why&&!c.feel?" și ":""}${!c.feel?"cum te vei simți":""}.</div>`:""}
  ${c.diff==="imposibil"&&!c.done?`<div class="tip">Ce parte din el e doar grea și se poate termina în 2027? Rescrie-l așa.</div>`:""}</button>`;
function render(){
  const R=el("p27-root");if(!R)return;const p=D(),t=dk();vq=vq||nowQ();vm=vm||nowM();
  const act=p.cards.filter(c=>c.on),later=p.cards.filter(c=>!c.on),fears=p.q[vq]||[],h=p.m[mk(vm)],k=weekKey(),w=p.w[k],today=habitOn(t);
  const tot=Object.values(p.m).reduce((a,x)=>{const c=total(x);a.f+=c.f;a.m+=c.m;return a},{f:0,m:0});
  R.innerHTML=`
  <div class="p27h"><h2>2027</h2><p>${when()}${tot.f+tot.m?` · ${zile(tot.f+tot.m)} ${tot.f+tot.m===1?"bifată":"bifate"}`:""}</p>${map()}
    <div class="p27leg"><span><i></i>întreg</span><span><i class="m"></i>varianta mică</span><span><i class="x"></i>sărit</span></div></div>
  ${notices()}
  <section class="p27s"><h3><small>1. Anul</small>Cartonașele</h3><p>Patru rânduri pentru fiecare obiectiv. Rămân active doar cele mai importante 3–5; restul așteaptă.</p>
    ${act.map(goal).join("")}<button class="p27a" data-p27="goal">${p.cards.length?"Adaugă un cartonaș":"Scrie primul cartonaș"}</button>
    ${later.length?`<details class="p27l"${act.length?"":" open"}><summary>Mai târziu · ${later.length}</summary>${later.map(c=>`<button class="p27r" data-p27="goal" data-id="${c.id}"><span><b>${esc(c.what)}</b></span><em>›</em></button>`).join("")}</details>`:""}</section>
  <section class="p27s"><h3><small>2. Trimestrul</small>Ce poate strica planul</h3><p>E ${QEND[vq-1]} și nu ți-a ieșit. Ce s-a întâmplat? Scrie fiecare motiv și ce faci dacă apare.</p>
    <div class="p27t">${[1,2,3,4].map(q=>`<button data-p27="vq" data-q="${q}" aria-pressed="${q===vq}" class="${(p.q[q]||[]).length?"has":""}">${MON[q*3-3].slice(0,3)}–${MON[q*3-1].slice(0,3)}</button>`).join("")}</div>
    ${fears.map(f=>`<button class="p27r" data-p27="fear" data-id="${f.id}"><span><small>Dacă</small><b>${esc(f.x)}</b><small>atunci</small>${esc(f.y||"…")}</span><em>›</em></button>`).join("")}
    <button class="p27a" data-p27="fear">Adaugă un motiv</button></section>
  <section class="p27s"><h3><small>3. Luna</small>Un singur obicei</h3><p>Alege obiceiul care rezolvă cea mai mare problemă de mai sus și ține-l 30 de zile.</p>
    <div class="p27t" id="p27-mt">${MON.map((n,i)=>`<button data-p27="vm" data-m="${i+1}" aria-pressed="${i+1===vm}" class="${p.m[mk(i+1)]?"has":""}">${n.slice(0,3)}</button>`).join("")}</div>
    ${h?habitBox(h,vm):`<button class="p27a" data-p27="habit" data-m="${vm}">Alege obiceiul din ${MON[vm-1]}</button>`}</section>
  <section class="p27s"><h3><small>4. Săptămâna</small>Niciodată de două ori</h3><p>O zi sărită nu strică nimic. Două la rând încep un obicei nou, cel greșit. Duminica te uiți 15 minute înapoi.</p>
    ${k>=FIRST&&k<=LAST?`<button class="p27r" data-p27="week"><span><b>Săptămâna până duminică, ${human(k)}</b><small>${w?"Făcută. Atinge ca s-o vezi.":"Trei întrebări scurte"}</small></span><em>${w?"✓":"›"}</em></button>`:""}
    ${(()=>{const o=Object.keys(p.w).filter(x=>x!==k).sort().reverse();return o.length?`<details class="p27l"><summary>Săptămânile trecute · ${o.length}</summary>${o.map(x=>`<button class="p27r" data-p27="week" data-k="${x}"><span><b>${human(x)}</b><small>${esc(p.w[x].c||p.w[x].b||"")}</small></span><em>›</em></button>`).join("")}</details>`:""})()}</section>
  <section class="p27s"><h3><small>5. Ziua</small>Mai mic, dar nu zero</h3><p>În ziua cea mai proastă faci varianta mică. Se pune la fel de bine în șir.</p>
    ${today?`<div class="p27b"><h4>${esc(today.n)}</h4>${dayBtns(today)}</div>`:`<div class="p27b" style="color:var(--muted);font-size:14.5px">${t<FIRST&&p.m[mk(1)]?"Butoanele apar aici și pe „Azi” de la 1 ianuarie.":"Butoanele apar aici și pe „Azi” după ce alegi obiceiul lunii."}</div>`}</section>`;
  const on=R.querySelector('#p27-mt [aria-pressed="true"]');if(on)on.parentNode.scrollLeft=on.offsetLeft-on.parentNode.clientWidth/2+on.offsetWidth/2;
}
function habitBox(h,m){
  const t=dk(),c=total(h),f0=(new Date(Y,m-1,1).getDay()+6)%7,fx=Object.values(D().q).flat().find(f=>f.id===h.fx);
  let g=["L","Ma","Mi","J","V","S","D"].map(x=>`<small>${x}</small>`).join("")+Array(f0).fill("<span></span>").join("");
  for(let d=1;d<=days(m);d++){const k=`${mk(m)}-${two(d)}`,v=val(k);
    g+=k>t?`<i class="off">${d}</i>`:`<button data-p27="cell" data-d="${k}" class="${v||(k<t&&counts(k)?"x":"")}${k===t?" p27now":""}" aria-label="${d} ${MON[m-1]}: ${v==="f"?"întreg":v==="m"?"varianta mică":"nebifat"}">${d}</button>`}
  return `<div class="p27b"><h4>${esc(h.n)}</h4><div style="color:var(--muted);font-size:13.5px">${c.f+c.m?zile(c.f+c.m):"Nicio zi bifată încă"}${c.m?`, din care ${c.m} cu varianta mică`:""}</div>
    <dl>${h.when?`<dt>Când</dt><dd>${esc(h.when)}</dd>`:""}<dt>Întreg</dt><dd>${esc(h.full||h.n)}</dd><dt>Mic</dt><dd>${esc(h.mini||"…")}</dd>${h.rew?`<dt>Răsplata</dt><dd>${esc(h.rew)}</dd>`:""}${fx?`<dt>Rezolvă</dt><dd>${esc(fx.x)}</dd>`:""}</dl>
    <div class="p27g">${g}</div><button class="link" style="margin-top:12px" data-p27="habit" data-m="${m}">Schimbă</button></div>`;
}
function redraw(){const y=scrollY;card();const r=el("p27-root");if(r&&r.offsetParent){render();scrollTo(0,y)}}

// ── ferestre ──
const F=(m,cls="p27f")=>{m.classList.add(cls);return m};
const read=f=>Object.fromEntries([...new FormData(f)].map(([k,v])=>[k,String(v).trim()]));
const foot=(ok,del)=>`<div class="hadd-b"><button type="button" class="btn ghost" data-close>Renunță</button><button class="btn">${ok}</button></div>${del?`<button type="button" class="del" data-del>${del}</button>`:""}`;
function sheet(html,ok,del){const m=F(Grow.sheet(html,ok));const b=m.querySelector("[data-del]");if(b)b.addEventListener("click",()=>{if(del()===false)return;save();m.click();redraw()});return m}

function goalSheet(gid){
  const p=D(),c=p.cards.find(x=>x.id===gid),act=p.cards.filter(x=>x.on&&x!==c).length;
  const m=sheet(`<h3>${c?"Cartonașul":"Cartonaș nou"}</h3>
    <label>Ce vreau<textarea name="what" rows="2" maxlength="140" placeholder="ex. Alerg un semimaraton până în septembrie">${esc(c?c.what:"")}</textarea></label>
    <div class="fs">Cât e de greu</div><div class="seg">${Object.entries(DIF).map(([k,n])=>`<label><input type="radio" name="diff" value="${k}"${(c?c.diff:"greu")===k?" checked":""}><span>${n}</span></label>`).join("")}</div>
    <label>De ce vreau asta<textarea name="why" rows="2" maxlength="220" placeholder="Motivul adevărat, nu cel frumos">${esc(c?c.why:"")}</textarea></label>
    <label>Cum mă voi simți când reușesc<textarea name="feel" rows="2" maxlength="220">${esc(c?c.feel:"")}</textarea></label>
    <label class="chk"><input type="checkbox" name="on"${(c?c.on:act<MAX)?" checked":""}> Printre cele mai importante (cel mult ${MAX})</label>
    ${c?`<label class="chk"><input type="checkbox" name="done"${c.done?" checked":""}> Îndeplinit</label>`:""}
    ${foot(c?"Salvează":"Adaugă",c?"Șterge cartonașul":"")}`,f=>{
      const v=read(f);if(!v.what){toast("Scrie ce vrei");return false}
      if(v.on&&act>=MAX){toast(`Ai deja ${MAX}. Mută întâi unul la „Mai târziu”`);return false}
      const x=c||{id:id(),t:dk()},was=!!x.done;Object.assign(x,{what:v.what,diff:v.diff||"greu",why:v.why,feel:v.feel,on:!!v.on,done:v.done?(x.done||dk()):""});
      if(!c)p.cards.push(x);save();redraw();
      if(x.done&&!was){Grow.award("p27c:"+x.id,500,"Obiectiv 2027");Grow.confetti(true)}else if(!x.done&&was)Grow.revoke("p27c:"+x.id);
    },()=>{if(!confirm(`Ștergi cartonașul „${c.what}”?`))return false;p.cards=p.cards.filter(x=>x!==c)});
  return m;
}
function fearSheet(fid){
  const p=D(),q=vq||nowQ(),L=p.q[q]=p.q[q]||[],c=L.find(x=>x.id===fid);
  sheet(`<h3>E ${QEND[q-1]} și planul a căzut</h3>
    <label>Dacă se întâmplă asta<textarea name="x" rows="2" maxlength="200" placeholder="ex. Vin acasă obosit și sar peste sală">${esc(c?c.x:"")}</textarea></label>
    <label>atunci fac asta<textarea name="y" rows="2" maxlength="200" placeholder="ex. Fac 10 minute acasă, înainte de cină">${esc(c?c.y:"")}</textarea></label>
    ${foot(c?"Salvează":"Adaugă",c?"Șterge motivul":"")}`,f=>{
      const v=read(f);if(!v.x){toast("Scrie ce poate merge prost");return false}
      if(c)Object.assign(c,v);else L.push({id:id(),x:v.x,y:v.y});save();redraw();
    },()=>{if(!confirm("Ștergi motivul?"))return false;p.q[q]=L.filter(x=>x!==c)});
}
function habitSheet(m,from){
  const p=D(),c=p.m[mk(m)],b=c||from||{},fs=[...(p.q[Math.ceil(m/3)]||[])];
  sheet(`<h3>Obiceiul din ${MON[m-1]}</h3>
    ${fs.length?`<div class="fs">Ce problemă rezolvă?</div><div class="sg" id="p27-fx">${fs.map(f=>`<button type="button" data-fx="${f.id}" aria-pressed="${b.fx===f.id}">${esc(f.x)}</button>`).join("")}</div><input type="hidden" name="fx" value="${esc(b.fx||"")}">`:""}
    <label>Obiceiul<input name="n" maxlength="80" value="${esc(b.n||"")}" placeholder="ex. Citesc seara"></label>
    <label>Când <small>(o oră sau „după ce…”)</small><input name="when" maxlength="80" value="${esc(b.when||"")}" placeholder="ex. după ce adorm copiii"></label>
    <label>Varianta întreagă<input name="full" maxlength="80" value="${esc(b.full||"")}" placeholder="ex. 20 de pagini"></label>
    <label>Varianta mică <small>(o poți face și în ziua cea mai proastă)</small><input name="mini" maxlength="80" value="${esc(b.mini||"")}" placeholder="ex. o pagină"></label>
    <label>Răsplata<input name="rew" maxlength="80" value="${esc(b.rew||"")}" placeholder="ex. un ceai bun după"></label>
    ${foot("Salvează",c?"Șterge obiceiul și bifele lui":"")}`,f=>{
      const v=read(f);if(!v.n){toast("Scrie obiceiul");return false}
      if(!v.mini){toast("Scrie și varianta mică");return false}
      if(c)Object.assign(c,v);else p.m[mk(m)]={...v,s:dk(),log:{}};
      if(m>1&&!c){const o=p.m[mk(m-1)];if(o&&!o.v)o.v=o.n===v.n?"ajustat":"inlocuit"}
      vm=m;save();redraw();toast("Obiceiul e salvat");
    },()=>{if(!confirm(`Ștergi obiceiul din ${MON[m-1]}, cu tot cu zilele bifate?`))return false;delete p.m[mk(m)]})
    .addEventListener("click",e=>{const x=e.target.closest("[data-fx]");if(!x)return;const box=x.parentNode,on=x.getAttribute("aria-pressed")!=="true";
      box.querySelectorAll("button").forEach(y=>{y.setAttribute("aria-pressed",y===x&&on);y.style.boxShadow=y===x&&on?"inset 0 0 0 1.5px var(--accent)":""});box.nextElementSibling.value=on?x.dataset.fx:""});
}
function closeSheet(m){
  const h=D().m[mk(m)];if(!h)return;const c=total(h),from=h.s&&h.s>mk(m)+"-01"?+h.s.slice(8):1,n=days(m)-from+1;
  const s=F(Grow.sheet(`<h3>${esc(h.n)}</h3><p class="facts">În ${MON[m-1]} l-ai făcut <b>${c.f+c.m} din ${zile(n)}</b>${c.m?`, din care ${c.m} cu varianta mică`:""}.</p>
    <div class="gtpl" style="grid-template-columns:1fr"><button type="button" data-c="k"><span>🔁</span>Îl păstrez și în ${MON[m]}</button><button type="button" data-c="a"><span>🛠️</span>Îl ajustez</button><button type="button" data-c="r"><span>🌱</span>Îl înlocuiesc cu altul</button></div>
    <div class="hadd-b"><button type="button" class="btn ghost" data-close>Mai târziu</button></div>`,()=>true));
  s.addEventListener("click",e=>{const b=e.target.closest("[data-c]");if(!b)return;const {n,when,full,mini,rew,fx}=h,copy={n,when,full,mini,rew,fx};s.click();
    if(b.dataset.c==="k"){h.v="pastrat";D().m[mk(m+1)]={...copy,s:dk(),log:{}};vm=m+1;save();redraw();toast(`Continui în ${MON[m]}`)}
    else setTimeout(()=>habitSheet(m+1,b.dataset.c==="a"?copy:null),340)});
}
function weekSheet(k){
  k=k||weekKey();const p=D(),w=p.w[k]||{},x=weekFacts(k),neu=!p.w[k];
  sheet(`<h3>Săptămâna până pe ${human(k)}</h3>
    ${x.n||x.twice.length?`<p class="facts">${x.n?`Obiceiul lunii: <b>${x.f+x.m} din ${zile(x.n)}</b>${x.m?`, ${x.m} cu varianta mică`:""}.<br>`:""}${x.twice.length?`Sărite cel puțin două zile la rând: <b>${x.twice.map(esc).join(", ")}</b>.`:"Nimic sărit două zile la rând."}</p>`:""}
    <label>Ce mi-am promis?<textarea name="a" rows="2" maxlength="600">${esc(w.a||"")}</textarea></label>
    <label>Ce am ratat de două ori?<textarea name="b" rows="2" maxlength="600">${esc(w.b||"")}</textarea></label>
    <label>Ce schimb săptămâna viitoare?<textarea name="c" rows="2" maxlength="600">${esc(w.c||"")}</textarea></label>
    ${neu?`<label class="chk"><input type="checkbox" name="todo"> Pune schimbarea în lista de luni</label>`:""}
    ${foot("Salvează","")}`,f=>{
      const v=read(f);if(!v.a&&!v.b&&!v.c){toast("Scrie măcar un răspuns");return false}
      p.w[k]={a:v.a,b:v.b,c:v.c,t:Date.now()};save();
      if(v.todo&&v.c){const o=hgRead(),i=hgUid(),d=at(k,1)<dk()?dk():at(k,1);o.tasks[i]={id:i,text:v.c.slice(0,90),date:d,time:"",type:"task",done:false,doneAt:null,created:Date.now()};hgWrite(o);renderHabits()}
      if(neu)Grow.award("p27w:"+k,40,"Privirea de duminică");redraw();
    });
}

document.addEventListener("click",e=>{
  const b=e.target.closest("[data-p27]");if(!b)return;const a=b.dataset.p27,x=b.dataset;
  if(a==="open")Grow.setSub("azi","2027",true);
  else if(a==="goal")goalSheet(x.id);
  else if(a==="fear")fearSheet(x.id);
  else if(a==="habit")habitSheet(+x.m);
  else if(a==="close")closeSheet(+x.m);
  else if(a==="week")weekSheet(x.k);
  else if(a==="vq"){vq=+x.q;redraw()}
  else if(a==="vm"){vm=+x.m;redraw()}
  else if(a==="day"){const t=dk(),v=val(t)===x.v?"":x.v;setVal(t,v);if(v&&navigator.vibrate)navigator.vibrate(12);redraw()}
  else if(a==="cell"){const v=val(x.d);setVal(x.d,v===""?"f":v==="f"?"m":"");redraw()}
});
window.Plan27={card,render};
if(typeof S!=="undefined"&&el("az-27"))card();
})();
