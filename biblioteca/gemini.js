// BIBLIOTECA — legătura cu Gemini (Google), varianta gratuită. Cheia se face în 1 minut pe aistudio.google.com/apikey.
// Cheia stă DOAR pe telefon (localStorage, nu în copia de siguranță, nu pe GitHub); cererile pleacă direct de pe telefon la Google.
(function(){
const KEY="bib-gemini-key",BASE="https://generativelanguage.googleapis.com/v1beta/";
// modele cu nivel gratuit, în ordinea preferinței; lista reală se ia de la Google la prima folosire
const PREF=["gemini-3.8-flash","gemini-3.7-flash","gemini-3.6-flash","gemini-3.5-flash","gemini-2.5-flash","gemini-3.5-flash-lite","gemini-3.1-flash-lite","gemini-2.5-flash-lite","gemini-2.0-flash"];
const e=s=>String(s??"").replace(/[&<>"]/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[m]));
const key=()=>{try{return localStorage.getItem(KEY)||""}catch(_){return ""}};
const has=()=>key().length>20;
let models=null;
try{models=JSON.parse(localStorage.getItem("bib-gemini-models")||"null")}catch(_){}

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
async function order(fast){
  if(!models||!models.length){
    try{models=await listModels(key());localStorage.setItem("bib-gemini-models",JSON.stringify(models))}catch(err){if(err.status===400||err.status===403)throw err;models=null}
  }
  const L=models&&models.length?models:PREF;
  const big=L.filter(m=>!/lite/.test(m)).slice(0,2),lite=L.filter(m=>/lite/.test(m)).slice(0,2);
  return (fast?[...lite,...big]:[...big,...lite]).filter((m,i,a)=>a.indexOf(m)===i);
}
function errOf(status,msg){
  if(/ACCESS_TOKEN_TYPE_UNSUPPORTED|OAuth 2 access token/i.test(msg)||status===401)return new Error("Google nu acceptă încă cheia asta (401). Cheile noi au uneori nevoie de câteva minute ca să se activeze. Dacă nu merge nici peste 10 minute, fă una nouă pe aistudio.google.com/apikey, la „Create API key” → „Create API key in new project”.");
  return new Error(status===400&&/api key|API_KEY/i.test(msg)||status===403?"Cheia Gemini nu e validă. Verific-o sau fă alta pe aistudio.google.com/apikey."
    :status===429?"Ai atins limita gratuită pentru moment. Încearcă peste un minut (sau mâine, dacă ai folosit-o mult azi)."
    :status>=500?"Serverul Google e ocupat. Încearcă din nou în câteva clipe."
    :"Eroare de la Gemini"+(msg?": "+String(msg).slice(0,160):" ("+status+")"));
}
// msgs: [{role:"user"|"assistant", content:"..."}]
// cât „gândește” modelul înainte să scrie: puțin = răspuns rapid
function think(m,deep){
  const v=parseFloat((/gemini-(\d+(?:\.\d+)?)/.exec(m)||[])[1]||0);
  if(v>=3)return {thinkingLevel:/lite/.test(m)||(v<3.7)?(deep?"low":"minimal"):(deep?"medium":"low")};
  if(v>=2.5)return /lite/.test(m)?null:{thinkingBudget:deep?1024:0};
  return null;
}
async function chat({system,msgs,onText,max,signal,temp,fast,deep}){
  if(!has())throw new Error("Lipsește cheia Gemini.");
  const contents=msgs.map(m=>({role:m.role==="assistant"?"model":"user",parts:[{text:String(m.content||"")}]}));
  const body={contents,generationConfig:{maxOutputTokens:max||1500,temperature:temp??.6}};
  if(system)body.systemInstruction={parts:[{text:system}]};
  let last;
  for(const m of await order(fast)){
    let res;const go=b=>fetch(BASE+`models/${m}:streamGenerateContent?alt=sse`,{method:"POST",signal,headers:{"content-type":"application/json","x-goog-api-key":key()},body:JSON.stringify(b)});
    const tc=think(m,deep),b1=tc?{...body,generationConfig:{...body.generationConfig,thinkingConfig:tc}}:body;
    try{res=await go(b1);if(!res.ok&&res.status===400&&tc){const t=await res.clone().text();if(/think/i.test(t))res=await go(body)}}
    catch(err){if(err.name==="AbortError")throw err;throw await diagnose(err)}
    if(!res.ok){
      let msg="";try{const j=await res.json();msg=(j.error&&j.error.message)||""}catch(_){}
      last=errOf(res.status,msg);
      if(res.status===404||res.status===429||res.status>=500||(res.status===400&&/model/i.test(msg))){if(res.status===404&&models){models=models.filter(x=>x!==m);try{localStorage.setItem("bib-gemini-models",JSON.stringify(models))}catch(_){}}continue}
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
// când Safari nu primește niciun răspuns, aflăm de ce: fără internet, sau Google răspunde dar blochează cererea din aplicație
async function diagnose(err){
  if(navigator.onLine===false)return new Error("Nu ai internet acum.");
  const raw=String(err&&err.message||err||"");
  try{
    const ctl=new AbortController(),tm=setTimeout(()=>ctl.abort(),10000);
    const r=await fetch(BASE+"models?pageSize=1&key="+encodeURIComponent(key()),{signal:ctl.signal});clearTimeout(tm);
    let msg="";try{const j=await r.json();msg=(j.error&&(j.error.message+" "+((j.error.details||[]).map(d=>d.reason||"").join(" "))))||""}catch(_){}
    if(r.ok)return new Error("Cheia merge, dar Safari a blocat cererea completă. Mai încearcă o dată; dacă se repetă, spune-mi mesajul acesta: „"+raw+"”.");
    if(/^AQ\./.test(key())&&(r.status===401||r.status===403))return new Error("Telefonul ajunge la Google, dar cererea din aplicație a fost respinsă fără explicație. De obicei cheia nouă nu e încă activă: așteaptă 5–10 minute și apasă din nou. Dacă tot nu merge, fă o cheie nouă pe aistudio.google.com/apikey („Create API key in new project”). (detaliu: "+raw+" / "+r.status+")");
    const e2=errOf(r.status,msg);e2.message+=" (detaliu: "+r.status+(msg?" "+msg.trim().slice(0,120):"")+")";return e2;
  }catch(_){
    return new Error("Telefonul nu ajunge la serverul Google ("+(raw||"fără răspuns")+"). Verifică internetul; dacă ai un blocker de reclame sau VPN, oprește-l și încearcă din nou.");
  }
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
  localStorage.setItem(KEY,v);models=L&&L.length?L:null;try{models?localStorage.setItem("bib-gemini-models",JSON.stringify(L)):localStorage.removeItem("bib-gemini-models")}catch(_){}
  return warn;
  document.dispatchEvent(new Event("sage-key"));
}
function remove(){try{localStorage.removeItem(KEY);localStorage.removeItem("bib-gemini-models")}catch(_){}models=null;document.dispatchEvent(new Event("sage-key"))}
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
async function test(){
  try{const t=await chat({msgs:[{role:"user",content:"Răspunde doar cu: OK"}],max:20,fast:true});return {ok:true,msg:"Merge ✓ Gemini a răspuns: "+(t||"").trim().slice(0,40)}}
  catch(err){return {ok:false,msg:err.message||String(err)}}
}
// răspuns structurat (JSON), fără streaming — pentru corectura cărților
async function json({system,prompt,max,signal,fast}){
  if(!has())throw new Error("Lipsește cheia Gemini.");
  const base={contents:[{role:"user",parts:[{text:prompt}]}],generationConfig:{maxOutputTokens:max||4000,temperature:.1,responseMimeType:"application/json"}};
  if(system)base.systemInstruction={parts:[{text:system}]};
  let last;
  for(const m of await order(fast)){
    const tc=think(m,false),body=tc?{...base,generationConfig:{...base.generationConfig,thinkingConfig:tc}}:base;
    let res;const go=b=>fetch(BASE+`models/${m}:generateContent`,{method:"POST",signal,headers:{"content-type":"application/json","x-goog-api-key":key()},body:JSON.stringify(b)});
    try{res=await go(body);if(!res.ok&&res.status===400&&tc){const t=await res.clone().text();if(/think/i.test(t))res=await go(base)}}
    catch(err){if(err.name==="AbortError")throw err;throw await diagnose(err)}
    if(!res.ok){let msg="";try{const j=await res.json();msg=(j.error&&j.error.message)||""}catch(_){}
      last=errOf(res.status,msg);last.status=res.status;
      if(res.status===404||res.status>=500||(res.status===400&&/model/i.test(msg)))continue;
      if(res.status===429){continue}
      throw last}
    const j=await res.json(),txt=((j.candidates||[])[0]||{}).content;const t=txt?(txt.parts||[]).filter(p=>!p.thought).map(p=>p.text||"").join(""):"";
    try{return JSON.parse(t)}catch(_){const mm=t.match(/\[[\s\S]*\]/);if(mm)try{return JSON.parse(mm[0])}catch(_){}return []}
  }
  throw last||new Error("Niciun model Gemini disponibil acum.");
}
// voce naturală (Gemini TTS): text → sunet (PCM 24 kHz), întors ca fișier WAV
const TTSM=["gemini-3.8-flash-tts","gemini-3.8-flash-lite-tts","gemini-3.1-flash-tts-preview","gemini-2.5-flash-preview-tts"];
let ttsOk=null;
function wav(pcm,rate){const b=new ArrayBuffer(44+pcm.length),v=new DataView(b),w=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i))};
  w(0,"RIFF");v.setUint32(4,36+pcm.length,true);w(8,"WAVE");w(12,"fmt ");v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);w(36,"data");v.setUint32(40,pcm.length,true);
  new Uint8Array(b,44).set(pcm);return new Blob([b],{type:"audio/wav"})}
// găsește sunetul (base64) oriunde în răspuns — formatul diferă între endpoint-uri
function findAudio(o,d=0){if(!o||typeof o!=="object"||d>8)return null;
  const mime=o.mimeType||o.mime_type||"";if(typeof o.data==="string"&&o.data.length>200&&(/audio/.test(mime)||o.type==="audio"))return {data:o.data,mime};
  if(o.inlineData)return findAudio(o.inlineData,d+1);
  for(const k in o){const r=findAudio(o[k],d+1);if(r)return r}return null}
function toBlob(a){const bin=atob(a.data),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
  if(/wav|mpeg|mp3|ogg|aac|mp4/.test(a.mime))return new Blob([u],{type:a.mime.split(";")[0]});
  return wav(u,+((/rate=(\d+)/.exec(a.mime)||[])[1]||24000))}
const hdr=()=>({"content-type":"application/json","x-goog-api-key":key()});
let styleWay=null; // "ia" = interactions cu speech_metadata (modelele 3.8), "gc" = generateContent
async function tts({text,voice,signal,lite,style}){
  if(!has())throw new Error("Lipsește cheia Gemini.");
  voice=voice||"Charon";let last;
  // 1) cu stil (ex. „bătrân înțelept”): modelele 3.8 primesc stilul separat de text, prin endpoint-ul interactions
  if(style&&styleWay!=="gc"){
    for(const m of (lite?[TTSM[1],TTSM[0]]:[TTSM[0],TTSM[1]])){
      let r;try{r=await fetch(BASE+"interactions",{method:"POST",signal,headers:hdr(),body:JSON.stringify({model:m,
        input:[{type:"user_input",content:[{type:"text",text,annotations:[{type:"speech_metadata",style}]}]}],
        response_format:{type:"audio"},generation_config:{speech_config:[{voice}]}})})}
      catch(err){if(err.name==="AbortError")throw err;throw await diagnose(err)}
      if(r.ok){const a=findAudio(await r.json().catch(()=>null));if(a){styleWay="ia";return toBlob(a)}continue}
      let msg="";try{const j=await r.json();msg=(j.error&&j.error.message)||""}catch(_){}
      if(r.status===429||r.status===401||r.status===403){const e=errOf(r.status,msg);e.status=r.status;throw e}
      if(r.status>=500)continue;
    }
    if(styleWay!=="ia")styleWay="gc";
  }
  // 2) generateContent: la modelele vechi (3.1/2.5) stilul merge ca indicație în text; la 3.8 textul se citește exact
  const L=ttsOk?[ttsOk,...TTSM.filter(m=>m!==ttsOk)]:lite?[TTSM[1],TTSM[0],...TTSM.slice(2)]:TTSM;
  for(const m of L){
    const old=!/3\.8/.test(m),t=style&&old?`Citește în română, ${style.charAt(0).toLowerCase()+style.slice(1).replace(/\.$/,"")}:\n\n${text}`:text;
    const body=b=>JSON.stringify({contents:[{role:"user",parts:[{text:t}]}],generationConfig:{responseModalities:["AUDIO"],speechConfig:b}});
    const vc={voiceConfig:{prebuiltVoiceConfig:{voiceName:voice}}};
    let r;try{r=await fetch(BASE+`models/${m}:generateContent`,{method:"POST",signal,headers:hdr(),body:body({...vc,languageCode:"ro-RO"})});
      if(r.status===400){const t2=await r.clone().text();if(/language/i.test(t2))r=await fetch(BASE+`models/${m}:generateContent`,{method:"POST",signal,headers:hdr(),body:body(vc)})}}
    catch(err){if(err.name==="AbortError")throw err;throw await diagnose(err)}
    if(!r.ok){let msg="";try{const j=await r.json();msg=(j.error&&j.error.message)||""}catch(_){}last=errOf(r.status,msg);last.status=r.status;
      if(r.status===404||(r.status===400&&/model|not supported|modalit/i.test(msg))||r.status>=500)continue;throw last}
    const a=findAudio(await r.json());
    if(!a){last=new Error("Gemini nu a trimis sunet.");continue}
    ttsOk=m;return toBlob(a);
  }
  throw last||new Error("Vocea Gemini nu e disponibilă acum.");
}
window.Gemini={has,chat,json,tts,save,remove,form,wire,test,tail:()=>key().slice(-4)};
})();
