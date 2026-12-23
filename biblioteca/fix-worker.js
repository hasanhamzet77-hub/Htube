// Corectorul de cuvinte lucrează aici, separat de ecran: cât verifică o carte întreagă, cititul nu se mai blochează.
self.window=self;
importScripts("rofix.js");
const R=self.RoFix;
let Q=Promise.resolve();
self.onmessage=ev=>{const m=ev.data;Q=Q.then(async()=>{
  try{const D=await R.dict();const r=await R.jobs[m.t](m,D,(i,N)=>self.postMessage({id:m.id,p:[i,N]}));self.postMessage({id:m.id,r})}
  catch(e){self.postMessage({id:m.id,err:String(e&&e.message||e)})}})};
