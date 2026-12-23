// Copia de siguranță: toate cărțile, locul unde ai rămas, corecturile, notițele, istoricul și muzica de citit într-un singur fișier.
// Fișierul nu pleacă nicăieri singur.
(function(){
const MAGIC="BIBLIO1\n",MAXP=120*1048576;         // părți de cel mult ~120 MB, ca iPhone-ul să le poată duce
const KEYS=["rdh","rdhSeed","rd","rdGoal","notes","night","zoom","rdMode","rdFont","tts"];
const all=(st,f)=>idb(st,"readonly",t=>t.objectStore(st)[f]());
const len=x=>x?(x.byteLength!=null?x.byteLength:x.size||0):0;
// planul: ce carte intră în ce parte (mărimile se citesc fără să ținem toate cărțile în memorie)
async function plan(){
  const books=await all("books","getAll"),tracks=(await all("tracks","getAll")).filter(t=>t.z==="raft"),items=[];
  for(const b of books){const f=await idb("files","readonly",t=>t.objectStore("files").get(b.id));if(f)items.push({k:"file",id:b.id,len:len(f),meta:b})}
  for(const m of tracks){const f=await idb("tfiles","readonly",t=>t.objectStore("tfiles").get(m.id));if(f)items.push({k:"track",id:m.id,len:len(f),type:f.type||"audio/mp4",meta:m})}
  const parts=[];let cur=null;
  for(const x of items){if(!cur||cur.size+x.len>MAXP&&cur.items.length){cur={items:[],size:0};parts.push(cur)}cur.items.push(x);cur.size+=x.len}
  if(!parts.length)parts.push({items:[],size:0});
  return {parts,books:books.length,tracks:tracks.length,size:parts.reduce((a,p)=>a+p.size,0)};
}
async function make(part,i,n,onProg){
  const s={};KEYS.forEach(k=>{if(S[k]!==undefined)s[k]=S[k]});if(S.music)s.music={vol:S.music.vol,pl:S.music.pl,appRaft:S.music.appRaft,duckLv:S.music.duckLv};
  const head=new TextEncoder().encode(JSON.stringify({v:1,at:Date.now(),part:i+1,parts:n,s,items:part.items}));
  const out=[new TextEncoder().encode(MAGIC),new Uint8Array(new Uint32Array([head.length]).buffer),head];let k=0;
  for(const x of part.items){const f=await idb(x.k==="file"?"files":"tfiles","readonly",t=>t.objectStore(x.k==="file"?"files":"tfiles").get(x.id));
    if(len(f)!==x.len)throw new Error("O carte s-a schimbat între timp. Încearcă din nou.");out.push(new Blob([f]));onProg&&onProg(++k,part.items.length)}
  const d=new Date(),nm=`biblioteca-${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}${n>1?`-partea-${i+1}-din-${n}`:""}.biblioteca`;
  return new File(out,nm,{type:"application/octet-stream"});
}
// primirea: ce e deja aici și e mai nou rămâne; nimic nu se șterge
async function read(file,onProg){
  const h=new Uint8Array(await file.slice(0,12).arrayBuffer());
  if(new TextDecoder().decode(h.slice(0,8))!==MAGIC)throw new Error("Fișierul ales nu este o bibliotecă salvată din aplicație.");
  const n=new DataView(h.buffer).getUint32(8,true);let H;
  try{H=JSON.parse(new TextDecoder().decode(await file.slice(12,12+n).arrayBuffer()))}catch(_){throw new Error("Fișierul e incomplet. Salvează-l din nou.")}
  let at=12+n;if(file.size<at+H.items.reduce((a,x)=>a+x.len,0))throw new Error("Fișierul e incomplet. Salvează-l din nou.");
  const have=new Map((await all("books","getAll")).map(b=>[b.id,b])),fk=new Set(await all("files","getAllKeys")),tk=new Set(await all("tfiles","getAllKeys"));
  const r={books:0,upd:0,tracks:0,part:H.part,parts:H.parts};let k=0;
  for(const x of H.items){
    const bl=file.slice(at,at+x.len);at+=x.len;
    if(x.k==="file"){const o=have.get(x.id);
      if(!o||!fk.has(x.id)){await bk.add(x.meta,await bl.arrayBuffer());r.books++}
      else if((x.meta.last||0)>(o.last||0)){await bk.put(x.meta);r.upd++}
    }else if(!tk.has(x.id)){const b=new Blob([await bl.arrayBuffer()],{type:x.type});await idb(["tracks","tfiles"],"readwrite",t=>{t.objectStore("tfiles").put(b,x.id);return t.objectStore("tracks").put(x.meta)});r.tracks++}
    onProg&&onProg(++k,H.items.length);
  }
  merge(H.s||{});return r;
}
function merge(o){
  S.rd=S.rd||{};for(const d in o.rd||{})S.rd[d]=Math.max(S.rd[d]||0,o.rd[d]);
  S.notes=S.notes||[];const ids=new Set(S.notes.map(n=>n.id));(o.notes||[]).forEach(n=>{if(!ids.has(n.id))S.notes.push(n)});S.notes.sort((a,b)=>a.d-b.d);
  S.rdh=S.rdh||{};for(const k in o.rdh||{}){const a=S.rdh[k],b=o.rdh[k];if(!a||b.sec>a.sec||(b.sec===a.sec&&b.last>a.last))S.rdh[k]=b}
  for(const k of ["rdhSeed","rdGoal","night","zoom","rdMode","rdFont","tts"])if(S[k]===undefined&&o[k]!==undefined)S[k]=o[k];
  if(o.music&&S.music&&!S.music.moved)Object.assign(S.music,Object.fromEntries(Object.entries(o.music).filter(([,v])=>v!==undefined)),{moved:1});
  save();
}
const mb=n=>n>=1048576?(n/1048576).toFixed(n>=10485760?0:1).replace(".",",")+" MB":Math.max(1,Math.round(n/1024))+" KB";
async function give(file){
  if(navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file]});return true}catch(e){if(e&&e.name==="AbortError")return false}}
  const a=document.createElement("a");a.href=URL.createObjectURL(file);a.download=file.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),120000);return true;
}
// lista de butoane „Pregătește → Salvează” (iPhone cere o atingere proaspătă ca să deschidă fereastra de salvare)
async function ui(box,onDone){
  box.innerHTML=`<p class="note">Mă uit ce ai pe raft…</p>`;let P;
  try{P=await plan()}catch(e){box.innerHTML=`<p class="note">Nu am putut citi raftul. Închide și redeschide aplicația, apoi încearcă din nou.</p>`;return}
  const F=[];const saved=new Set(),n=P.parts.length;
  const draw=()=>{box.innerHTML=`<p class="note"><b>${P.books===1?"O carte":P.books+" cărți"}</b>${P.tracks?`, ${P.tracks===1?"o melodie":P.tracks+" melodii"}`:""}, notițele și istoricul · ${mb(P.size)}${n>1?`, în ${n} fișiere`:""}</p>`+
    P.parts.map((p,i)=>`<button class="btn pk-b${saved.has(i)?" ghost":""}" data-pk="${i}">${saved.has(i)?"✓ Salvat · salvează din nou":F[i]==="w"?"Pregătesc…":F[i]?`Salvează fișierul${n>1?` ${i+1} din ${n}`:""} în Fișiere`:`Pregătește fișierul${n>1?` ${i+1} din ${n}`:""}`}</button>`).join("")};
  draw();
  box.onclick=async e=>{const b=e.target.closest("[data-pk]");if(!b)return;const i=+b.dataset.pk;if(F[i]==="w")return;
    if(!F[i]){F.forEach((f,k)=>{if(k!==i&&f!=="w")F[k]=null});F[i]="w";draw();try{F[i]=await make(P.parts[i],i,n,(a,t)=>{const q=box.querySelector(`[data-pk="${i}"]`);if(q)q.textContent=`Pregătesc… ${a} din ${t}`})}catch(err){F[i]=null;toast(err.message||"Nu am putut pregăti fișierul")}draw();return}
    if(await give(F[i])){saved.add(i);draw();if(saved.size===n&&onDone)onDone()}};
}
window.Pack={plan,make,read,ui,mb};
})();
