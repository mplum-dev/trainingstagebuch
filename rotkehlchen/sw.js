// Erst Netz, dann Speicher: neue Fassungen kommen von selbst, offline läuft die letzte weiter.
const V='rotkehlchen-1',FILES=['./','style.css','logic.js','app.js','bricolage.woff2','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png'];
addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>skipWaiting())));
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('rotkehlchen-')&&x!=V).map(x=>caches.delete(x)))).then(()=>clients.claim())));
addEventListener('fetch',e=>{
  if(e.request.method!='GET'||new URL(e.request.url).origin!=location.origin)return;
  e.respondWith(caches.open(V).then(async c=>{
    try{const r=await fetch(e.request,{cache:'no-cache',signal:AbortSignal.timeout(4000)});if(r.ok)await c.put(e.request,r.clone());return r}
    catch{return await c.match(e.request,{ignoreSearch:true})||Response.error()}
  }));
});
