// Speicher auf dem Gerät (IndexedDB) mit derselben Schnittstelle, die index.html erwartet.
{
const mem=new Map,subs=new Set;let idb=null;
const wait=r=>new Promise((a,b)=>{r.onsuccess=()=>a(r.result);r.onerror=()=>b(r.error)});
const ready=(async()=>{
  const o=indexedDB.open('trainingstagebuch',1);o.onupgradeneeded=()=>o.result.createObjectStore('docs');
  idb=await wait(o);const s=idb.transaction('docs').objectStore('docs');
  const [k,v]=await Promise.all([wait(s.getAllKeys()),wait(s.getAll())]);k.forEach((x,i)=>mem.set(x,v[i]));
  navigator.storage?.persist?.().catch(()=>{});return true;
})().catch(()=>false);
const write=list=>new Promise((a,b)=>{const t=idb.transaction('docs','readwrite'),s=t.objectStore('docs');
  for(const [k,v] of list)v===null?s.delete(k):s.put(v,k);
  t.oncomplete=()=>{for(const [k,v] of list)v===null?mem.delete(k):mem.set(k,v);subs.forEach(f=>f());a()};
  t.onerror=t.onabort=()=>b({code:t.error?.name=='QuotaExceededError'?'quota_exceeded':'unavailable'})});
const meta={fromCache:false,hasPendingWrites:false};
const snap=p=>({id:p.split('/').pop(),exists:mem.has(p),data:()=>mem.get(p),metadata:meta});
const listen=g=>{subs.add(g);queueMicrotask(g);return()=>subs.delete(g)};
const db={
  doc:p=>({set:v=>write([[p,JSON.parse(JSON.stringify(v))]]),delete:()=>write([[p,null]]),onSnapshot:f=>listen(()=>f(snap(p)))}),
  collection:p=>({onSnapshot:f=>listen(()=>f({docs:[...mem.keys()].filter(k=>k.startsWith(p+'/')).map(snap),metadata:meta}))})
};
const save=async({filename,data})=>{
  const f=new File([data],filename,{type:filename.endsWith('.json')?'application/json':'text/csv'});
  if(matchMedia('(pointer:coarse)').matches&&navigator.canShare?.({files:[f]}))return navigator.share({files:[f]});
  const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
};
window.claude={local:true,use:async n=>await ready?{db,user:{id:async()=>'ich'},downloads:{save}}[n]??null:null};

// Sicherung
const str=(x,n=300)=>typeof x=='string'&&x.length<=n,num=x=>typeof x=='number'&&isFinite(x)&&x>=0;
const okEntry=e=>e&&str(e.name,60)&&num(e.start)&&(e.note==null||str(e.note))&&(e.type=='act'?num(e.min)&&num(e.km)&&str(e.int,20):e.type=='gym'&&num(e.end)&&Array.isArray(e.ex)&&e.ex.every(x=>str(x?.n,60)&&Array.isArray(x.sets)&&x.sets.length&&x.sets.every(s=>num(s?.w)&&num(s.r))));
const okPlan=p=>p&&str(p.name,60)&&Array.isArray(p.ex)&&p.ex.every(n=>str(n,60))&&(p.t==null||Array.isArray(p.t)&&p.t.every(t=>str(t,20)));
const okHome=h=>h==null||Array.isArray(h.have)&&h.have.every(x=>/^(stuhl|sofa|bett|bank|tisch|wand|treppe|handtuch|rucksack|flaschen)$/.test(x))&&/^(ganz|beine|arme|ruecken|bauch|puls)$/.test(h.goal)&&[5,10,20,30].includes(h.min)&&[1,2,3].includes(h.lv)&&typeof h.adj=='number'&&Math.abs(h.adj)<=15;
const okVids=v=>v==null||Array.isArray(v)&&v.length<=20&&v.every(x=>str(x?.t,80)&&str(x.u,600)&&x.u.startsWith('https://'));
const okBtc=b=>b==null||num(b.a)&&b.a<=21e6&&(b.h==null||typeof b.h=='boolean');
const okSet=s=>s&&num(s.goal)&&s.goal>=1&&s.goal<=8&&num(s.rest)&&(s.prog==null||str(s.prog,60))&&okHome(s.home)&&okVids(s.vids)&&okBtc(s.btc);
const root='data/users/ich/lists/';
addEventListener('DOMContentLoaded',()=>{
  const $=i=>document.getElementById(i),say=t=>$('bkm').textContent=t;
  $('bks').onclick=async()=>{await ready;const docs={};for(const [k,v] of mem)if(!k.endsWith('/draft'))docs[k.slice(root.length)]=v;
    const d=new Date,day=[d.getFullYear(),d.getMonth()+1,d.getDate()].map(x=>String(x).padStart(2,'0')).join('-');
    try{await save({filename:`no-excuses-${day}.json`,data:JSON.stringify({app:'trainingstagebuch',v:1,docs})});say('Sicherung erstellt.')}catch(e){say(e?.name=='AbortError'?'Abgebrochen.':'Die Sicherung hat nicht geklappt.')}};
  $('bkl').onclick=()=>$('bkf').click();
  $('bkf').onchange=async()=>{const f=$('bkf').files[0];$('bkf').value='';if(!f)return;
    try{await ready;const j=JSON.parse(await f.text());if(j.app!='trainingstagebuch')throw 0;const l=[];let n=0;
      for(const [k,v] of Object.entries(j.docs)){const m=k.match(/^(entries|plans|state)\/([\w-]{1,60})$/);if(!m)continue;
        if(m[1]=='entries'?okEntry(v):m[1]=='plans'?okPlan(v):m[2]=='settings'&&okSet(v)){l.push([root+k,v]);if(m[1]=='entries')n++}}
      await write(l);say(`${n} ${n==1?'Eintrag':'Einträge'} aus der Sicherung geladen.`)}catch{say('Diese Datei ist keine gültige Sicherung.')}};
  const app=navigator.standalone||matchMedia('(display-mode:standalone)').matches;
  if(!app&&/iPhone|iPad|iPod/.test(navigator.userAgent))$('inst').hidden=false;
});
if('serviceWorker' in navigator)addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
}
