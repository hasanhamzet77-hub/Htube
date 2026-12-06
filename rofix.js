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
  t=t.normalize("NFC");
  // fonturi românești vechi: „ºi”, „þ”, „sã” (numai când semnele stau lipite de litere, în text românesc)
  if(/[ºªþÞ]/.test(t)&&/\p{L}[ºªþÞ]|[ºªþÞ]\p{L}/u.test(t))t=t.replace(/[ºªþÞãÃ]/g,c=>LEG[c]);
  else if(/[ãÃ]/.test(t)&&RO_WORDS.test(t))t=t.replace(/[ãÃ]/g,c=>LEG[c]);
  // forma corectă românească: virgulă dedesubt, nu sedilă
  t=t.replace(/[şţŞŢ]/g,c=>({"ş":"ș","ţ":"ț","Ş":"Ș","Ţ":"Ț"})[c]);
  if(/ı/.test(t))t=t.replace(/ı/g,"i");
  return t;
}
function fix(s,map){
  let t=String(s??"");
  if(map)for(const k of Object.keys(map))if(map[k]!=null&&t.includes(k))t=t.split(k).join(map[k]);
  return auto(t);
}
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
const LET=["ă","â","î","ș","ț","Ă","Â","Î","Ș","Ț"];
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
window.RoFix={fix,auto,odd,sheet};
})();
