// IMPERIUM — legătura cu Gemini (Google), varianta gratuită. Cheia se face în 1 minut pe aistudio.google.com/apikey.
// Cheia stă DOAR pe telefon (localStorage, nu în copia de siguranță, nu pe GitHub); cererile pleacă direct de pe telefon la Google.
(function(){
const KEY="imp-gemini-key",BASE="https://generativelanguage.googleapis.com/v1beta/";
// modele cu nivel gratuit, în ordinea preferinței; lista reală se ia de la Google la prima folosire
const PREF=["gemini-3.8-flash","gemini-3.7-flash","gemini-3.6-flash","gemini-3.5-flash","gemini-2.5-flash","gemini-3.5-flash-lite","gemini-3.1-flash-lite","gemini-2.5-flash-lite","gemini-2.0-flash"];
const e=s=>String(s??"").replace(/[&<>"]/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[m]));
const key=()=>{try{return localStorage.getItem(KEY)||""}catch(_){return ""}};
const has=()=>key().length>20;
let models=null;
try{models=JSON.parse(localStorage.getItem("imp-gemini-models")||"null")}catch(_){}

function rank(id){
  const v=(/gemini-(\d+(?:\.\d+)?)/.exec(id)||[])[1];const ver=v?parseFloat(v):0;
  return (/lite/.test(id)?0:100)+ver*10-(/preview|exp/.test(id)?3:0);
}
async function listModels(k){
  const ctl=new AbortController(),tm=setTimeout(()=>ctl.abort(),15000);
  let r;try{r=await fetch(BASE+"models?pageSize=200",{headers:{"x-goog-api-key":k},signal:ctl.signal})}finally{clearTimeout(tm)}
  if(!r.ok){let msg="";try{const j=await r.json();msg=(j.error&&j.error.message)||""}catch(_){}
    const er=new Error(r.status===400||r.status===401||r.status===403?"Google spune că cheia nu e validă"+(msg?": "+msg.slice(0,140):"."):"Google nu răspunde ("+r.status+").");er.status=r.status;throw er}
  const j=await r.json();
  return (j.models||[]).filter(m=>(m.supportedGenerationMethods||[]).includes("generateContent"))
    .map(m=>m.name.replace(/^models\//,"")).filter(id=>/^gemini-/.test(id)&&/flash/.test(id)&&!/image|tts|audio|live|thinking|embedding|vision|customtools|computer/.test(id))
    .sort((a,b)=>rank(b)-rank(a));
}
async function order(){
  if(!models||!models.length){
    try{models=await listModels(key());localStorage.setItem("imp-gemini-models",JSON.stringify(models))}catch(err){if(err.status===400||err.status===403)throw err;models=null}
  }
  const L=models&&models.length?models:PREF;
  return [...L.filter(m=>!/lite/.test(m)).slice(0,2),...L.filter(m=>/lite/.test(m)).slice(0,2)].filter((m,i,a)=>a.indexOf(m)===i);
}
function errOf(status,msg){
  return new Error(status===400&&/api key|API_KEY/i.test(msg)||status===403?"Cheia Gemini nu e validă. Verific-o sau fă alta pe aistudio.google.com/apikey."
    :status===429?"Ai atins limita gratuită pentru moment. Încearcă peste un minut (sau mâine, dacă ai folosit-o mult azi)."
    :status>=500?"Serverul Google e ocupat. Încearcă din nou în câteva clipe."
    :"Eroare de la Gemini"+(msg?": "+String(msg).slice(0,160):" ("+status+")"));
}
// msgs: [{role:"user"|"assistant", content:"..."}]
async function chat({system,msgs,onText,max,signal,temp}){
  if(!has())throw new Error("Lipsește cheia Gemini.");
  const contents=msgs.map(m=>({role:m.role==="assistant"?"model":"user",parts:[{text:String(m.content||"")}]}));
  const body={contents,generationConfig:{maxOutputTokens:max||1500,temperature:temp??.6}};
  if(system)body.systemInstruction={parts:[{text:system}]};
  let last;
  for(const m of await order()){
    let res;
    try{res=await fetch(BASE+`models/${m}:streamGenerateContent?alt=sse`,{method:"POST",signal,headers:{"content-type":"application/json","x-goog-api-key":key()},body:JSON.stringify(body)})}
    catch(err){if(err.name==="AbortError")throw err;throw new Error(navigator.onLine===false?"Nu ai internet acum.":"Nu am putut ajunge la Google. Verifică internetul.")}
    if(!res.ok){
      let msg="";try{const j=await res.json();msg=(j.error&&j.error.message)||""}catch(_){}
      last=errOf(res.status,msg);
      if(res.status===404||res.status===429||res.status>=500||(res.status===400&&/model/i.test(msg))){if(res.status===404&&models){models=models.filter(x=>x!==m);try{localStorage.setItem("imp-gemini-models",JSON.stringify(models))}catch(_){}}continue}
      throw last;
    }
    const rd=res.body.getReader(),dec=new TextDecoder();let buf="",full="",block="";
    for(;;){
      const {done,value}=await rd.read();if(done)break;
      buf+=dec.decode(value,{stream:true});let i;
      while((i=buf.indexOf("\n"))>=0){
        const line=buf.slice(0,i).trim();buf=buf.slice(i+1);
        if(!line.startsWith("data:"))continue;
        let ev;try{ev=JSON.parse(line.slice(5))}catch(_){continue}
        const c=(ev.candidates||[])[0];
        if(ev.promptFeedback&&ev.promptFeedback.blockReason)block=ev.promptFeedback.blockReason;
        const t=c&&c.content&&(c.content.parts||[]).filter(p=>!p.thought).map(p=>p.text||"").join("");
        if(t){full+=t;onText&&onText(full)}
      }
    }
    if(!full&&block)throw new Error("Google a refuzat întrebarea asta.");
    return full;
  }
  throw last||new Error("Niciun model Gemini disponibil acum.");
}
async function save(v){
  v=String(v||"").replace(/[\s"'“”‘’]/g,"");
  if(v.length<20)throw new Error("Cheia pare incompletă. Copiaz-o întreagă (începe cu AQ. sau AIza).");
  let L=null,warn="";
  try{L=await listModels(v)}catch(err){
    if(err.status)throw err;
    if(navigator.onLine===false)throw new Error("Nu ai internet acum.");
    warn="Am salvat cheia, dar nu am putut-o verifica acum. Încearcă o întrebare.";
  }
  localStorage.setItem(KEY,v);models=L&&L.length?L:null;try{models?localStorage.setItem("imp-gemini-models",JSON.stringify(L)):localStorage.removeItem("imp-gemini-models")}catch(_){}
  return warn;
  document.dispatchEvent(new Event("sage-key"));
}
function remove(){try{localStorage.removeItem(KEY);localStorage.removeItem("imp-gemini-models")}catch(_){}models=null;document.dispatchEvent(new Event("sage-key"))}
// formularul de pus cheia (folosit de cititor și de Înțelept)
function form(intro){
  return `<div class="gm-on">${intro||""}
    <ol><li>Deschide <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener"><b>aistudio.google.com/apikey</b></a> și intră cu contul tău Google.</li>
    <li>Apasă <b>„Create API key”</b> și copiază cheia.</li><li>Lipește-o aici.</li></ol>
    <form class="gm-keyf" autocomplete="off"><input class="gm-key" type="text" placeholder="AQ.… sau AIza…" autocapitalize="off" autocorrect="off" spellcheck="false"><button class="btn" type="submit">Salvează</button></form><p class="gm-msg" hidden></p>
    <p class="gm-fine">Gratuit, fără card. Cheia stă doar pe acest telefon (nu ajunge în copia de siguranță sau pe GitHub). La varianta gratuită, Google poate folosi ce trimiți ca să-și îmbunătățească modelele, așa că nu trimite lucruri private.</p></div>`;
}
function wire(root,done){
  const f=root.querySelector(".gm-keyf");if(!f)return;
  f.addEventListener("submit",async ev=>{ev.preventDefault();const b=f.querySelector("button"),inp=f.querySelector(".gm-key");
    const msg=root.querySelector(".gm-msg"),say=(t,ok)=>{if(msg){msg.hidden=!t;msg.textContent=t||"";msg.classList.toggle("ok",!!ok)}};
    inp.blur();b.disabled=true;b.textContent="Verific…";say("Verific cheia la Google…",1);
    try{const w=await save(inp.value);toast(w||"Cheia Gemini e salvată ✓");done&&done()}
    catch(err){say(err.message||"Cheia nu merge.");b.disabled=false;b.textContent="Salvează"}});
}
window.Gemini={has,chat,save,remove,form,wire,tail:()=>key().slice(-4)};
})();
