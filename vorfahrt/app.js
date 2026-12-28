'use strict';
const $=i=>document.getElementById(i),M=$('m'),D=$('dlg'),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>[...crypto.getRandomValues(new Uint8Array(6))].map(x=>x.toString(16).padStart(2,'0')).join('');
let S={E:{sf:{},claude:'',openai:''},K:{},B:{}},key=null,demo=false,view='besuche',cur=null,tab='vor',art='Bedarf',such='',treffer=null,busy='',letzteView='besuche';
let tt;const toast=t=>{const e=$('toast');e.textContent=t;e.hidden=false;clearTimeout(tt);tt=setTimeout(()=>e.hidden=true,4500)};
class Hinweis extends Error{} // Meldungen, die so auf den Bildschirm dürfen
const fehlertext=e=>e instanceof Hinweis?e.message:!navigator.onLine?'Gerade kein Netz. Versuch es später noch einmal.':(console.error(e),'Das hat nicht geklappt: '+(e.message||e));

// ---- Speicher: IndexedDB, jeder Eintrag einzeln mit AES-GCM verschlüsselt, Schlüssel aus dem Code (PBKDF2)
const dbP=new Promise((ok,no)=>{const r=indexedDB.open('vorfahrt',1);r.onupgradeneeded=()=>{r.result.createObjectStore('daten');r.result.createObjectStore('ton')};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const tx=async(s,mode,f)=>{const db=await dbP;return new Promise((ok,no)=>{const t=db.transaction(s,mode),r=f(t.objectStore(s));t.oncomplete=()=>ok(r?.result);t.onerror=t.onabort=()=>no(t.error)})};
const enc=async buf=>{const iv=crypto.getRandomValues(new Uint8Array(12));return{iv,d:await crypto.subtle.encrypt({name:'AES-GCM',iv},key,buf)}};
const dec=o=>crypto.subtle.decrypt({name:'AES-GCM',iv:o.iv},key,o.d);
const ableiten=async(code,salt)=>crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:6e5},await crypto.subtle.importKey('raw',new TextEncoder().encode(code),'PBKDF2',false,['deriveKey']),{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
let kette=Promise.resolve();
// Schreibt in Aufrufreihenfolge. Der Stand wird sofort festgehalten, damit spätere Änderungen nicht hineinrutschen.
function put(id,wert){if(demo)return Promise.resolve();const t=new TextEncoder().encode(JSON.stringify(wert));
  const p=kette.then(async()=>{const o=await enc(t);await tx('daten','readwrite',s=>s.put(o,id))});kette=p.catch(()=>toast('Speichern hat nicht geklappt. Ist der Speicher voll?'));return p}
const weg=id=>{if(!demo)kette=kette.then(()=>tx('daten','readwrite',s=>s.delete(id))).catch(()=>{})};
const saveE=()=>put('e',S.E),saveK=k=>put('k:'+k.id,k),saveB=b=>put('b:'+b.id,b);
async function laden(){const db=await dbP;const l=await new Promise((ok,no)=>{const o=[],r=db.transaction('daten').objectStore('daten').openCursor();r.onsuccess=()=>{const c=r.result;if(!c)return ok(o);o.push([c.key,c.value]);c.continue()};r.onerror=()=>no(r.error)});
  for(const[k,v]of l){if(k=='schloss')continue;const o=JSON.parse(new TextDecoder().decode(await dec(v)));if(k=='e')S.E={...S.E,...o};else S[k[0]=='k'?'K':'B'][o.id]=o}}
const demoTon=new Map(),tonId=(b,s,n)=>`${b}|${s}|${String(n).padStart(6,'0')}`;
async function tonPut(id,blob){const buf=await blob.arrayBuffer();if(demo){demoTon.set(id,buf);return}const o=await enc(buf);await tx('ton','readwrite',s=>s.put(o,id))}
const bereich=p=>IDBKeyRange.bound(p,p+'\uffff');
async function tonLesen(b,seg){const p=`${b.id}|${seg.id}|`;const l=demo?[...demoTon].filter(x=>x[0].startsWith(p)).sort((a,b)=>a[0]<b[0]?-1:1).map(x=>x[1]):await Promise.all((await tx('ton','readonly',s=>s.getAll(bereich(p)))).map(dec));return new Blob(l,{type:seg.mime.split(';')[0]})}
async function tonWeg(b){const p=b.id+'|';if(demo){for(const k of demoTon.keys())if(k.startsWith(p))demoTon.delete(k);return}await tx('ton','readwrite',s=>s.delete(bereich(p)))}

// ---- Salesforce: Anmeldung mit PKCE, ohne Client Secret
const REDIRECT=location.origin+location.pathname.replace(/index\.html$/,'');
const b64u=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
let rueck=null;{const q=new URLSearchParams(location.search);if(q.has('code')||q.has('error')){rueck={code:q.get('code'),state:q.get('state'),error:q.get('error_description')||q.get('error')};history.replaceState(null,'',REDIRECT)}}
async function sfAnmelden(){
  const{host,client}=S.E.sf;if(!host||!client)throw new Hinweis('Trage zuerst Domain und Consumer Key ein.');
  const v=b64u(crypto.getRandomValues(new Uint8Array(48))),state=b64u(crypto.getRandomValues(new Uint8Array(16)));
  localStorage.setItem('vorfahrt-login',JSON.stringify({v,state}));await kette;
  location.href=`https://${host}/services/oauth2/authorize?`+new URLSearchParams({response_type:'code',client_id:client,redirect_uri:REDIRECT,scope:'api refresh_token',state,code_challenge_method:'S256',code_challenge:b64u(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v)))});
}
async function token(p){
  let r;try{r=await fetch(`https://${S.E.sf.host}/services/oauth2/token`,{method:'POST',body:new URLSearchParams({client_id:S.E.sf.client,...p})})}
  catch{throw new Hinweis(navigator.onLine?'Salesforce lässt die Anmeldung von dieser Adresse nicht zu. In Setup > CORS muss sie freigegeben sein.':'Gerade kein Netz.')}
  const j=await r.json().catch(()=>({}));
  if(!r.ok){if(p.grant_type=='refresh_token'&&j.error=='invalid_grant'){delete S.E.sf.access;delete S.E.sf.refresh;await saveE()}throw new Hinweis(p.grant_type=='refresh_token'?'Die Salesforce-Anmeldung ist abgelaufen. Melde dich in den Einstellungen neu an.':'Salesforce hat die Anmeldung abgelehnt: '+(j.error_description||j.error||r.status))}
  const inst=new URL(j.instance_url||S.E.sf.inst);if(inst.protocol!='https:'||!inst.hostname.endsWith('.salesforce.com'))throw new Hinweis('Unerwartete Adresse in der Antwort von Salesforce.');
  Object.assign(S.E.sf,{access:j.access_token,inst:inst.origin,refresh:j.refresh_token||S.E.sf.refresh,user:j.id?j.id.split('/').pop():S.E.sf.user});await saveE();
}
async function sfZurueck(){const x=rueck;rueck=null;let l={};try{l=JSON.parse(localStorage.getItem('vorfahrt-login'))||{}}catch{}localStorage.removeItem('vorfahrt-login');
  if(x.error)throw new Hinweis('Salesforce meldet: '+x.error);if(!l.state||l.state!=x.state)throw new Hinweis('Die Anmeldung passt nicht zu dieser App. Bitte noch einmal starten.');
  await token({grant_type:'authorization_code',code:x.code,redirect_uri:REDIRECT,code_verifier:l.v});
  try{const s=await sfQuery('SELECT ApiName,IsDefault FROM TaskStatus WHERE IsClosed=true');S.E.sf.fertig=s[0]?.ApiName;await saveE()}catch{}}
let refreshP=null;const erneuern=()=>refreshP??=token({grant_type:'refresh_token',refresh_token:S.E.sf.refresh}).finally(()=>refreshP=null);
async function sf(pfad,{lesen,...opt}={},nochmal=true){lesen??=!opt.method;
  const c=S.E.sf;if(!c.access)throw new Hinweis('Nicht mit Salesforce verbunden. Das geht in den Einstellungen.');
  const alt=c.access;let r;
  try{r=await fetch(c.inst+pfad,{...opt,headers:{Authorization:'Bearer '+c.access,...(opt.body?{'Content-Type':'application/json'}:{})}})}
  catch(e){if(!navigator.onLine)throw new Hinweis('Gerade kein Netz. Versuch es später noch einmal.');
    // Nur Lesen wiederholen: Beim Schreiben ist offen, ob es schon angekommen ist
    if(nochmal&&c.refresh&&lesen){if(c.access==alt)await erneuern();return sf(pfad,{lesen,...opt},false)}throw new Hinweis('Keine Antwort von Salesforce. Ist die Adresse der App in Setup > CORS freigegeben?')}
  if(r.status==401&&nochmal&&c.refresh){if(c.access==alt)await erneuern();return sf(pfad,{lesen,...opt},false)}
  const j=await r.json().catch(()=>null);if(!r.ok)throw new Hinweis('Salesforce meldet: '+(j?.[0]?.message||r.status));return j;
}
const sfQuery=async q=>(await sf(`/services/data/${V}/query?q=${encodeURIComponent(q)}`)).records;
async function kundeLaden(id,name){
  const q=abfragen(id),n=Object.keys(q),roh={},fehlt=[];
  const j=await sf(`/services/data/${V}/composite/batch`,{lesen:true,method:'POST',body:JSON.stringify({haltOnError:false,batchRequests:n.map(k=>({method:'GET',url:`${V}/query?q=${encodeURIComponent(q[k])}`}))})});
  j.results.forEach((r,i)=>{if(r.statusCode==200)roh[n[i]]=r.result.records;else fehlt.push(TEILE[n[i]])});
  if(!roh.account?.length)throw new Hinweis('Diesen Kunden konnte Salesforce nicht liefern.');
  const k=ordnen(id,name,roh,fehlt);S.K[id]=k;await saveK(k);return k;
}
async function abgleich(){
  const e=await sfQuery(`SELECT Id,Subject,StartDateTime,EndDateTime,Location,AccountId,Account.Name FROM Event WHERE OwnerId='${sfId(S.E.sf.user)}' AND IsAllDayEvent=false AND StartDateTime>=TODAY AND StartDateTime<=NEXT_N_DAYS:14 ORDER BY StartDateTime LIMIT 100`);
  const da=new Set(e.map(x=>x.Id)),heute=new Date();heute.setHours(0,0,0,0);const bis=new Date(heute);bis.setDate(bis.getDate()+14);
  for(const b of Object.values(S.B))if(b.sf&&!da.has(b.sf)&&new Date(b.at)>=heute&&new Date(b.at)<bis&&!b.beob.length&&!b.segs.length&&!b.ziel&&!b.transkript&&!b.notiz){delete S.B[b.id];weg('b:'+b.id)}
  for(const x of e){let b=Object.values(S.B).find(y=>y.sf==x.Id);if(!b){b=neuerBesuch();b.sf=x.Id;S.B[b.id]=b}
    Object.assign(b,{titel:x.Subject||'Termin',at:new Date(x.StartDateTime).toISOString(),ende:x.EndDateTime||'',ort:x.Location||'',kunde:x.AccountId||b.kunde||''});await saveB(b)}
  const ids=new Map(e.filter(x=>x.AccountId).map(x=>[x.AccountId,x.Account?.Name||'Kunde']));let ok=0,no=0,i=0;
  for(const[id,n]of ids){setBusy(`Lade ${n} (${++i} von ${ids.size})`);try{await kundeLaden(id,n);ok++}catch(err){if(!navigator.onLine)throw err;no++}}
  S.E.sync=new Date().toISOString();await saveE();
  toast(`${e.length} Termine, ${ok} Kunden geladen${no?`, ${no} nicht möglich`:''}.`);
}
async function uebergeben(b,what){
  const pfad=`/services/data/${V}/`;
  if(b.versucht){ // Vielleicht kam der letzte Versuch an, nur die Antwort nicht
    const da=(await sfQuery(`SELECT Id,Description FROM Task WHERE OwnerId='${sfId(S.E.sf.user)}' AND CreatedDate=LAST_N_DAYS:30 ORDER BY CreatedDate DESC LIMIT 200`)).filter(t=>(t.Description||'').includes(marke(b)));
    if(da.length){b.gesendet=new Date().toISOString();await saveB(b);return'Das Protokoll war schon in Salesforce angekommen.'}}
  const a=aufgaben(b,what,S.E.sf.fertig);b.versucht=true;await saveB(b);
  const r=await sf(pfad+'composite/sobjects',{method:'POST',body:JSON.stringify({allOrNone:true,records:a})});
  const f=r.find(x=>!x.success);if(f){b.versucht=false;await saveB(b);const m=r.flatMap(x=>x.errors||[]).find(x=>x.statusCode!='ALL_OR_NONE_OPERATION_ROLLED_BACK');throw new Hinweis('Salesforce hat nichts gespeichert: '+(m?.message||'unbekannter Grund'))}
  b.gesendet=new Date().toISOString();await saveB(b);return a.length>1?`Protokoll und ${a.length-1} Aufgaben sind in Salesforce.`:'Das Protokoll ist in Salesforce.';
}

// ---- Aufnahme: alle 5 Sekunden gesichert, alle 10 Minuten ein neuer Abschnitt
let rec=null,uhr;
const zeit=s=>`${String(Math.floor(s/60)).padStart(2,'0')}:${String(Math.floor(s%60)).padStart(2,'0')}`,recSek=()=>(Date.now()-rec.start)/1000;
async function wach(){try{if(rec&&document.visibilityState=='visible')rec.lock=await navigator.wakeLock?.request('screen')}catch{}}
async function recStart(b){
  if(rec)throw new Hinweis('Es läuft schon eine Aufnahme.');if(!window.MediaRecorder||!navigator.mediaDevices)throw new Hinweis('Dieses Gerät kann hier nicht aufnehmen.');
  let st;try{st=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:true,autoGainControl:true}})}catch{throw new Hinweis('Kein Zugriff aufs Mikrofon. Erlaube ihn in den Einstellungen des Geräts.')}
  rec={b,st,start:Date.now(),q:Promise.resolve()};b.einwilligung=new Date().toISOString();
  st.getAudioTracks()[0].onended=()=>recStop('Die Aufnahme wurde vom Gerät beendet. Bis hierhin ist alles gesichert.');
  st.getAudioTracks()[0].onmute=()=>toast('Das Mikrofon ist gerade stumm, zum Beispiel wegen eines Anrufs.');
  await abschnitt();wach();
  uhr=setInterval(()=>{const t=$('rt');if(t)t.textContent=zeit(recSek());if(rec&&Date.now()-rec.seg0>6e5&&!rec.wechsel){rec.wechsel=true;abschnittEnde().then(()=>rec&&!rec.stopp&&abschnitt()).catch(e=>recStop(fehlertext(e))).finally(()=>rec&&(rec.wechsel=false))}},500);
  $('rec').hidden=false;$('rec').innerHTML='<div><span>Aufnahme <time id="rt">00:00</time></span><button data-a="recstop">Beenden</button></div>';
}
async function abschnitt(){
  const mime=['audio/webm;codecs=opus','audio/mp4'].find(m=>MediaRecorder.isTypeSupported(m)),r=new MediaRecorder(rec.st,{...(mime?{mimeType:mime}:{}),audioBitsPerSecond:32000});
  const R=rec,b=R.b,seg={id:uid(),mime:r.mimeType||mime||'audio/mp4',sek:0};let n=0;b.segs.push(seg);R.seg0=Date.now();R.r=r;R.seg=seg;
  r.ondataavailable=e=>{if(!e.data.size)return;const id=tonId(b.id,seg.id,n++);R.q=R.q.then(()=>tonPut(id,e.data)).catch(()=>{if(!R.voll){R.voll=true;setTimeout(()=>recStop('Der Speicher ist voll. Die Aufnahme wurde beendet.'))}})};
  r.start(5000);await saveB(b);
}
const abschnittEnde=async()=>{const R=rec,s=R.seg;if(R.r.state!='inactive')await new Promise(ok=>{R.r.onstop=ok;R.r.stop()});s.sek=Math.round((Date.now()-R.seg0)/1000);await R.q;await saveB(R.b)};
async function recStop(text){if(!rec||rec.stopp)return;rec.stopp=true;clearInterval(uhr);const R=rec;try{await abschnittEnde()}catch{}R.st.getTracks().forEach(t=>t.stop());R.lock?.release().catch(()=>{});rec=null;$('rec').hidden=true;toast(text||'Aufnahme gesichert.');if(cur==R.b.id&&view=='besuch'&&!R.b.entwurf)tab='nach';draw()}
document.addEventListener('visibilitychange',wach);addEventListener('beforeunload',e=>{if(rec)e.preventDefault()});

// ---- Transkript (OpenAI) und Notizen (Claude), je mit eigenem Schlüssel
async function transkribieren(b){
  if(!S.E.openai)throw new Hinweis('Dafür fehlt der OpenAI-Schlüssel in den Einstellungen.');
  const k=S.K[b.kunde],offen=b.segs.filter(s=>s.text==null);let i=0;
  for(const s of offen){setBusy(`Transkribiere Teil ${++i} von ${offen.length}`);const blob=await tonLesen(b,s);if(!blob.size){s.text='';continue}
    const f=new FormData();f.append('file',blob,'aufnahme.'+(s.mime.includes('mp4')?'m4a':'webm'));f.append('model','gpt-transcribe');f.append('response_format','json');f.append('languages[]','de');f.append('languages[]','en');
    for(const w of k?[k.name,...k.contacts.slice(0,15).map(c=>c.name)]:[])f.append('keywords[]',w);
    let r;try{r=await fetch('https://api.openai.com/v1/audio/transcriptions',{method:'POST',headers:{Authorization:'Bearer '+S.E.openai},body:f})}catch{throw new Hinweis('Keine Verbindung zu OpenAI. Die Aufnahme bleibt gesichert.')}
    const j=await r.json().catch(()=>({}));if(!r.ok)throw new Hinweis(r.status==401?'OpenAI lehnt den Schlüssel ab.':'OpenAI meldet: '+(j.error?.message||r.status));
    s.text=j.text||'';b.transkript=[b.transkript,s.text].filter(Boolean).join('\n\n');await saveB(b)}
}
const skript=src=>new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>no(new Hinweis('Die App ist nicht vollständig geladen. Öffne sie einmal mit Netz.'));document.head.append(s)});
async function notizen(b){
  if(!S.E.claude)throw new Hinweis('Dafür fehlt der Claude-Schlüssel in den Einstellungen.');
  if(!window.Anthropic)await skript('claude-sdk.js');const A=window.Anthropic;let m;
  try{m=await new A({apiKey:S.E.claude,dangerouslyAllowBrowser:true}).beta.messages.stream({model:'claude-opus-5-6',max_tokens:32000,betas:['server-side-fallback-2026-07-01'],fallbacks:'default',output_config:{effort:'medium',format:{type:'json_schema',schema:NOTIZ_SCHEMA}},system:NOTIZ_SYSTEM,messages:[{role:'user',content:notizFrage(b,S.K[b.kunde])}]}).finalMessage()}
  catch(e){if(e instanceof A.AuthenticationError)throw new Hinweis('Claude lehnt den Schlüssel ab.');if(e instanceof A.RateLimitError)throw new Hinweis('Claude ist gerade ausgelastet oder dein Limit ist erreicht. Versuch es gleich noch einmal.');if(e instanceof A.APIConnectionError)throw new Hinweis('Keine Verbindung zu Claude.');if(e instanceof A.APIError)throw new Hinweis('Claude meldet: '+e.message);throw e}
  if(m.stop_reason!='end_turn')throw new Hinweis(m.stop_reason=='refusal'?'Claude hat diese Anfrage abgelehnt.':'Die Notizen kamen unvollständig an. Versuch es noch einmal.');
  let n;try{n=JSON.parse(m.content.filter(c=>c.type=='text').map(c=>c.text).join(''))}catch{throw new Hinweis('Die Notizen kamen unlesbar an. Versuch es noch einmal.')}
  for(const s of n.schritte)if(!/^\d{4}-\d\d-\d\d$/.test(s.bis))s.bis='';b.notiz=n;await saveB(b);
}

// ---- Ansichten
const neuerBesuch=()=>({id:uid(),titel:'',at:'',ende:'',ort:'',kunde:'',ziel:'',beob:[],segs:[],transkript:'',notiz:null});
const wann=(d,lang)=>{d=new Date(d);const h=new Date(),t=Math.round((new Date(d).setHours(0,0,0,0)-new Date(h).setHours(0,0,0,0))/864e5);return t==0?'Heute':t==1?'Morgen':t==-1?'Gestern':d.toLocaleDateString('de-DE',lang||Math.abs(t)>6?{weekday:'short',day:'numeric',month:'short'}:{weekday:'long'})},um=d=>new Date(d).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'});
const stand=k=>k.source=='csv'?`Aus CSV, ${wann(k.at,1)}`:`Stand: ${wann(k.at,1)}, ${um(k.at)}`;
const setBusy=t=>{busy=t;const e=$('busy');if(e){e.textContent=t;e.hidden=!t}};
const busyZeile=()=>`<p id="busy" role="status" class="dim" ${busy?'':'hidden'}>${esc(busy)}</p>`;
const kname=b=>S.K[b.kunde]?.name||'';
function vBesuche(){
  const l=Object.values(S.B).sort((a,b)=>new Date(a.at)-new Date(b.at)),j=Date.now(),kommt=l.filter(b=>+new Date(b.ende||+new Date(b.at)+36e5)>=j),alt=l.filter(b=>!kommt.includes(b)).reverse(),n=kommt[0];
  const z=b=>`<li class="tap"><button data-a="besuch" data-id="${b.id}"><b>${um(b.at)}</b><span><strong>${esc(kname(b)||b.titel)}</strong><small>${esc(wann(b.at,1))}${kname(b)?', '+esc(b.titel):''}</small></span>${b.kunde&&S.K[b.kunde]?'<span class="tag ok">Geladen</span>':'<span class="tag wait">Ohne Kundendaten</span>'}</button></li>`;
  const za=b=>`<li class="tap"><button data-a="besuch" data-id="${b.id}"><span></span><span><strong>${esc(kname(b)||b.titel)}</strong><small>${esc(wann(b.at,1))}${kname(b)?', '+esc(b.titel):''}</small></span>${b.gesendet?'<span class="tag ok">In Salesforce</span>':b.notiz?'<span class="tag wait">Notiz fertig</span>':'<span class="tag wait">Notiz offen</span>'}</button></li>`;
  return `<div class="row sb"><h1>Besuche</h1><button data-a="neu">Neuer Besuch</button></div>
  ${demo?'<div class="card"><p>Demo mit erfundenen Kunden. Nichts davon wird gespeichert.</p><div class="row"><button data-a="demoende">Demo beenden</button></div></div>':''}
  ${n?`<button class="sign" data-a="besuch" data-id="${n.id}"><span><small>${esc(wann(n.at))}, ${um(n.at)} Uhr</small><strong>${esc(kname(n)||n.titel)}</strong><i></i><small>${esc([kname(n)?n.titel:'',n.ort||S.K[n.kunde]?.adresse].filter(Boolean).join(', ')||'Ort noch offen')}</small></span></button>`:`<div class="card"><h2>Kein Besuch geplant</h2><p class="dim">${S.E.sf.access?'Lade deine Termine aus Salesforce oder leg einen Besuch von Hand an.':'Leg einen Besuch an oder verbinde Salesforce in den Einstellungen.'}</p></div>`}
  ${S.E.sf.access?`<div class="st tight"><button class="p" data-a="sync">Termine und Kundendaten laden</button>${busyZeile()}<small>${S.E.sync?'Zuletzt geladen: '+esc(wann(S.E.sync,1))+', '+um(S.E.sync):'Lädt deine Termine der nächsten 14 Tage samt Kundendaten.'}</small></div>`:''}
  ${kommt.length>1?`<section class="st"><h2>Weitere Besuche</h2><ul class="list">${kommt.slice(1).map(z).join('')}</ul></section>`:''}
  ${alt.length?`<section class="st"><h2>Vergangen</h2><ul class="list">${alt.slice(0,60).map(za).join('')}</ul></section>`:''}`;
}
const oppHtml=o=>`<li><div class="row sb"><h3>${esc(o.name)}</h3><span class="amt">${esc(o.amount)}</span></div><small>${esc([o.stage,o.close&&'Abschluss '+datum(o.close)].filter(Boolean).join(', '))}</small>${o.next?`<p>Nächster Schritt: ${esc(o.next)}</p>`:''}${o.text||o.extra?.length?`<details><summary>Mehr</summary>${o.text?`<p class="pre">${esc(o.text)}</p>`:''}${o.extra?.length?`<dl>${o.extra.map(x=>`<dt>${esc(x[0])}</dt><dd>${esc(x[1])}</dd>`).join('')}</dl>`:''}</details>`:''}</li>`;
function akte(k){
  const off=k.opps.filter(o=>o.open),zu=k.opps.filter(o=>!o.open),sek=(t,l,f)=>l?.length?`<section class="st"><h2>${t}</h2><ul class="list">${l.map(f).join('')}</ul></section>`:'';
  return `${k.fehlt?.length?`<p class="dim">Nicht geladen, vermutlich fehlt dir dafür die Berechtigung: ${esc(k.fehlt.join(', '))}</p>`:''}
  ${sek('Offene Opportunities',off,oppHtml)}
  ${sek('Kontakte',k.contacts,c=>`<li><h3>${esc(c.name)}</h3>${c.title?`<small>${esc(c.title)}</small>`:''}<div class="row">${c.phone?`<a href="tel:${esc(c.phone.replace(/[^\d+]/g,''))}">${esc(c.phone)}</a>`:''}${c.email?`<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>`:''}</div></li>`)}
  ${sek('Offene Kundenvorgänge',k.cases,c=>`<li><h3>${esc(c.subject)}</h3><small>${esc([c.nr,c.status,c.prio&&'Priorität '+c.prio].filter(Boolean).join(', '))}</small></li>`)}
  ${sek('Offene Aufgaben',k.tasks,t=>`<li><h3>${esc(t.subject)}</h3>${t.due?`<small>Fällig ${datum(t.due)}</small>`:''}</li>`)}
  ${sek('Letzte Kontakte',k.history,h=>`<li><h3>${esc(h.subject)}</h3><small>${datum(h.at)}</small>${h.text?(h.text.length>220?`<details><summary>Notiz lesen</summary><p class="pre">${esc(h.text)}</p></details>`:`<p class="pre">${esc(h.text)}</p>`):''}</li>`)}
  ${k.facts.length||k.extra?.length?`<section class="st"><h2>Stammdaten</h2><div class="card"><dl>${[...k.facts,...(k.extra||[])].map(x=>`<dt>${esc(x[0])}</dt><dd>${esc(x[1])}</dd>`).join('')}</dl></div></section>`:''}
  ${zu.length?`<details><summary>Abgeschlossene Opportunities (${zu.length})</summary><ul class="list">${zu.map(oppHtml).join('')}</ul></details>`:''}`;
}
const karte=o=>o?`<a href="https://maps.apple.com/?daddr=${encodeURIComponent(o)}" target="_blank" rel="noopener">${esc(o)}</a>`:'';
function vBesuch(){
  const b=S.B[cur];if(!b){view='besuche';return vBesuche()}const k=S.K[b.kunde];
  return `<div class="st tight"><div class="row sb"><button class="t" data-a="zurueck">Zurück</button><button class="t" data-a="aendern">Ändern</button></div><h1>${esc(k?.name||b.titel)}</h1><p>${esc(wann(b.at))}, ${um(b.at)} Uhr${k?', '+esc(b.titel):''}</p><p>${karte(b.ort||k?.adresse)}</p></div>
  <div class="tabs" role="tablist">${[['vor','Vorher'],['ort','Vor Ort'],['nach','Danach']].map(t=>`<button role="tab" aria-selected="${tab==t[0]}" data-a="tab" data-t="${t[0]}">${t[1]}</button>`).join('')}</div>
  ${{vor:tVor,ort:tOrt,nach:tNach}[tab](b,k)}`;
}
const tVor=(b,k)=>`<label>Mein Ziel für den Besuch<textarea data-f="ziel" placeholder="Was soll danach feststehen?">${esc(b.ziel)}</textarea></label>
  ${k?`<div class="st tight"><div class="row"><button data-a="vorlesen">${speechSynthesis?.speaking?'Vorlesen beenden':'Briefing vorlesen'}</button>${k.source=='sf'?'<button data-a="kneu">Neu laden</button>':''}<small>${stand(k)}</small></div>${busyZeile()}</div>${akte(k)}`:`<div class="card"><p>Diesem Besuch ist noch kein Kunde zugeordnet.</p><div class="row"><button data-a="aendern">Kunden zuordnen</button></div></div>`}`;
const beobListe=b=>b.beob.length?`<ul class="list">${b.beob.map((o,i)=>`<li><div class="row sb"><small>${esc(o.art)}, ${um(o.at)}</small><button class="t" data-a="obweg" data-i="${i}" aria-label="Beobachtung löschen">Löschen</button></div><p class="pre">${esc(o.text)}</p></li>`).reverse().join('')}</ul>`:'';
const tOrt=b=>`${rec?.b==b?'<p>Die Aufnahme läuft. Lass die App offen und den Bildschirm an, sonst stoppt sie auf dem iPhone.</p>':`<button class="recbtn" data-a="recfrage" ${rec?'disabled':''}>Gespräch aufnehmen</button>`}
  <section class="st"><h2>Beobachtung</h2><div class="chips" role="group" aria-label="Art">${ARTEN.map(a=>`<button data-a="art" data-t="${a}" aria-pressed="${a==art}">${a}</button>`).join('')}</div>
  <textarea id="ob" data-f="entwurf" aria-label="Beobachtung" placeholder="Was ist dir aufgefallen?">${esc(b.entwurf)}</textarea><button class="p" data-a="obneu">Festhalten</button></section>${beobListe(b)}`;
function tNach(b,k){
  const n=b.notiz,sek=b.segs.reduce((s,x)=>s+x.sek,0),offen=b.segs.some(s=>s.text==null)&&rec?.b!=b;
  return `${busyZeile()}
  ${b.segs.length?`<section class="st"><h2>Aufnahme</h2><p class="dim">${b.segs.length==1?'1 Teil':b.segs.length+' Teile'}${sek?', '+zeit(sek)+' Minuten':''}</p><div id="audio"></div><div class="row">${offen?`<button class="p" data-a="trans" ${busy?'disabled':''}>Transkribieren</button>`:''}<button data-a="hoeren">Anhören</button><button class="t bad" data-a="tonweg">Aufnahme löschen</button></div>${offen&&!S.E.openai?'<small>Zum Transkribieren brauchst du einen OpenAI-Schlüssel in den Einstellungen.</small>':''}</section>`:''}
  <section class="st"><h2>Transkript</h2><textarea data-f="transkript" aria-label="Transkript" placeholder="Hier einfügen, zum Beispiel aus Sprachmemos, oder diktieren">${esc(b.transkript)}</textarea>
  <div class="row"><button class="${n?'':'p'}" data-a="notiz" ${busy?'disabled':''}>${n?'Notizen neu erstellen':'Notizen erstellen'}</button>${S.E.claude?'':'<button data-a="frage">Auftrag für Claude kopieren</button>'}</div>${S.E.claude?'':'<small>Notizen entstehen automatisch, sobald in den Einstellungen ein Claude-Schlüssel steht. Ohne ihn kannst du den Auftrag kopieren und in die Claude-App einfügen.</small>'}</section>
  <section class="st"><h2>Notizen</h2><textarea data-n="text" aria-label="Zusammenfassung" placeholder="Zusammenfassung">${esc(n?.text)}</textarea>
  ${n?.punkte.length?`<ul class="list">${n.punkte.map((p,i)=>`<li><div class="row sb"><small>${esc(p.art)}</small><button class="t" data-a="punktweg" data-i="${i}" aria-label="Punkt löschen">Löschen</button></div><p>${esc(p.text)}</p></li>`).join('')}</ul>`:''}${beobListe(b)}</section>
  <section class="st"><h2>Nächste Schritte</h2>${(n?.schritte||[]).map((s,i)=>`<div class="step"><input data-s="text" data-i="${i}" aria-label="Schritt" value="${esc(s.text)}"><div class="row"><select data-s="seite" data-i="${i}" aria-label="Wer"><option value="wir" ${s.seite!='kunde'?'selected':''}>Wir</option><option value="kunde" ${s.seite=='kunde'?'selected':''}>Kunde</option></select><input type="date" data-s="bis" data-i="${i}" aria-label="Bis wann" value="${esc(s.bis)}"></div><button class="t" data-a="schrittweg" data-i="${i}" aria-label="Schritt löschen">Löschen</button></div>`).join('')}<div class="row"><button data-a="schrittneu">Schritt hinzufügen</button></div></section>
  ${n?.mail?`<section class="st"><h2>Mail an den Kunden</h2><textarea data-n="mail" aria-label="Mailentwurf">${esc(n.mail)}</textarea><div class="row"><button data-a="mail">In Mail öffnen</button></div></section>`:''}
  <section class="st"><h2>Abschließen</h2>${b.gesendet?`<p class="tag ok">In Salesforce seit ${esc(wann(b.gesendet,1))}, ${um(b.gesendet)}</p>`:''}<div class="row">${k?.source=='sf'&&!b.gesendet?`<button class="p" data-a="sffrage" ${busy?'disabled':''}>An Salesforce übergeben</button>`:''}<button data-a="teilen">Protokoll teilen</button></div>${k?.source!='sf'?'<small>Direkt übergeben geht nur bei Kunden, die aus Salesforce geladen sind.</small>':''}</section>`;
}
function vKunden(){
  const l=Object.values(S.K).filter(k=>k.name.toLowerCase().includes(such.toLowerCase())).sort((a,b)=>a.name.localeCompare(b.name,'de'));
  return `<div class="row sb"><h1>Kunden</h1><button data-a="csv">CSV importieren</button></div><input id="such" type="search" aria-label="Kunden suchen" placeholder="Kunden suchen" value="${esc(such)}">${busyZeile()}
  <div id="kl" class="st">${kListe(l)}</div>`;
}
const kListe=l=>`${S.E.sf.access&&such.trim().length>1?'<div class="row"><button data-a="sfsuche">In Salesforce suchen</button></div>':''}${treffer?`<h2>In Salesforce</h2>${treffer.length?`<ul class="list">${treffer.map((t,i)=>`<li class="tap"><button data-a="sfholen" data-i="${i}"><span></span><span><strong>${esc(t.Name)}</strong><small>${esc(t.BillingCity||'')}</small></span><span class="tag">Laden</span></button></li>`).join('')}</ul>`:'<p class="dim">Nichts gefunden.</p>'}<h2>Auf diesem Gerät</h2>`:''}${l.length?`<ul class="list">${l.map(k=>`<li class="tap"><button data-a="kunde" data-id="${esc(k.id)}"><span></span><span><strong>${esc(k.name)}</strong><small>${stand(k)}</small></span><span class="tag wait">${k.opps.filter(o=>o.open).length||'keine'} offen</span></button></li>`).join('')}</ul>`:`<p class="dim">${such?'Kein Kunde auf diesem Gerät passt dazu.':'Noch keine Kunden. Lade sie aus Salesforce oder importiere einen Bericht als CSV.'}</p>`}`;
function vKunde(){const k=S.K[cur];if(!k){view='kunden';return vKunden()}
  return `<div class="st tight"><button class="t" data-a="zurueck">Zurück</button><h1>${esc(k.name)}</h1><p>${karte(k.adresse)}</p><div class="row"><button class="p" data-a="neu" data-k="${esc(k.id)}">Besuch planen</button>${k.source=='sf'?'<button data-a="kneu">Neu laden</button>':''}<small>${stand(k)}</small></div>${busyZeile()}</div>${akte(k)}<div class="row"><button class="t bad" data-a="kweg">Kunden vom Gerät löschen</button></div>`}
function vMehr(){const s=S.E.sf;return `<h1>Einstellungen</h1>${busyZeile()}
  <section class="card"><h2>Salesforce</h2>${s.access?`<p>Verbunden mit ${esc(s.host)}</p><div class="row"><button data-a="sfab">Trennen</button></div>`:`<label>Domain<input id="sfh" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="firma.my.salesforce.com" value="${esc(s.host)}"></label><label>Consumer Key<input id="sfc" autocapitalize="none" autocorrect="off" spellcheck="false" value="${esc(s.client)}"></label><div class="row"><button class="p" data-a="sfan">Mit Salesforce verbinden</button></div>
  <details><summary>Was die Salesforce-Administration einrichten muss</summary><div class="st pre">${esc(ADMIN())}</div><div class="row"><button data-a="admin">Anleitung teilen</button></div></details>`}</section>
  <section class="card"><h2>Automatische Notizen</h2><p class="dim">Zum Transkribieren geht die Aufnahme an OpenAI. Für die Notizen gehen Transkript, Beobachtungen und die Namen von Kontakten und Opportunities an Anthropic. Beides nur, wenn du auf den Knopf tippst. Kläre vorher, ob deine Firma das erlaubt.</p>
  <label>Claude-Schlüssel<input id="kc" type="password" autocomplete="off" placeholder="${S.E.claude?'Gespeichert':'sk-ant-…'}"></label><label>OpenAI-Schlüssel<input id="ko" type="password" autocomplete="off" placeholder="${S.E.openai?'Gespeichert':'sk-…'}"></label><div class="row"><button class="p" data-a="keys">Speichern</button>${S.E.claude||S.E.openai?'<button class="t bad" data-a="keysweg">Schlüssel entfernen</button>':''}</div></section>
  <section class="card"><h2>Dieses Gerät</h2><p class="dim">Alles liegt verschlüsselt auf diesem Gerät. Ohne deinen Code kommt niemand daran, auch du nicht.</p><div class="row">${demo?'<button data-a="demoende">Demo beenden</button>':'<button data-a="sperren">Jetzt sperren</button><button class="t bad" data-a="allesweg">Alles löschen</button>'}</div></section>`}
const ADMIN=()=>`Bitte für die Web-App „Vorfahrt“ einrichten:

1. External Client App anlegen und OAuth aktivieren.
Callback-URL: ${REDIRECT}
Scopes: „Manage user data via APIs (api)“ und „Perform requests at any time (refresh_token, offline_access)“
PKCE verlangen. „Require secret“ für Web Server Flow und für Refresh Token Flow ausschalten, denn die App läuft im Browser und kann kein Secret geheim halten.
Empfohlen: Refresh Token Rotation einschalten und die App nur für bestimmte Nutzer freigeben.

2. Setup > CORS: Ursprung ${location.origin} zulassen und „Enable CORS for OAuth endpoints“ einschalten.

3. Den Consumer Key und die My Domain (firma.my.salesforce.com) weitergeben.

Die App liest Accounts, Kontakte, Opportunities, Cases, Aufgaben und Termine mit den Rechten des angemeldeten Nutzers. Sie schreibt nur Aufgaben (Task), und nur nach Bestätigung.`;
function draw(){M.innerHTML={besuche:vBesuche,besuch:vBesuch,kunden:vKunden,kunde:vKunde,mehr:vMehr}[view]();
  $('nav').hidden=false;$('nav').innerHTML=[['besuche','Besuche'],['kunden','Kunden'],['mehr','Einstellungen']].map(n=>`<button data-a="nav" data-t="${n[0]}" ${n[0]==view||n[0]==(view=='besuch'?'besuche':view=='kunde'?'kunden':'')?'aria-current="page"':''}>${n[1]}</button>`).join('')}
const geh=(v,id)=>{if(v=='besuch'||v=='kunde')letzteView=['besuche','kunden','kunde'].includes(view)&&!(view=='kunde'&&v=='kunde')?view:'besuche';view=v;if(id!==undefined)cur=id;speechSynthesis?.cancel();draw();scrollTo(0,0)};
const dialog=h=>{D.innerHTML=`<div class="st">${h}</div>`;if(!D.open)D.showModal()};
const frage=(t,x,a,k,d='')=>dialog(`<h2 id="dh">${t}</h2><p>${x}</p><div class="row"><button class="${k=='bad'?'bad':'p'}" data-a="${a}" ${d}>${k=='bad'?'Löschen':k}</button><button data-a="zu">Abbrechen</button></div>`);
const arbeit=async(t,f)=>{if(busy)return;busy=t;draw();let e;try{await f()}catch(x){e=x}busy='';draw();if(e)toast(fehlertext(e))};
async function teilen(text,titel){try{if(navigator.share)return await navigator.share({title:titel,text})}catch(e){if(e.name=='AbortError')return}try{await navigator.clipboard.writeText(text);toast('Kopiert.')}catch{dialog(`<h2 id="dh">Zum Kopieren</h2><textarea readonly>${esc(text)}</textarea><div class="row"><button data-a="zu">Schließen</button></div>`)}}
function besuchForm(b,k){const d=b?new Date(b.at):new Date(Math.ceil((Date.now()+36e5)/36e5)*36e5),kid=b?.kunde||k||'';
  dialog(`<h2 id="dh">${b?'Besuch ändern':'Neuer Besuch'}</h2><label>Anlass<input id="ft" value="${esc(b?.titel)}" placeholder="z. B. Angebot durchsprechen"></label><label>Kunde<select id="fk"><option value="">Noch keiner</option>${Object.values(S.K).sort((x,y)=>x.name.localeCompare(y.name,'de')).map(x=>`<option value="${esc(x.id)}" ${x.id==kid?'selected':''}>${esc(x.name)}</option>`).join('')}</select></label><label>Datum<input id="fd" type="date" value="${tag(d)}"></label><label>Uhrzeit<input id="fz" type="time" value="${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}"></label><label>Ort<input id="fo" value="${esc(b?.ort)}" placeholder="Leer lassen für die Kundenadresse"></label><div class="row"><button class="p" data-a="speichern" data-id="${b?.id||''}">Speichern</button><button data-a="zu">Abbrechen</button>${b?`<button class="t bad" data-a="bwegfrage">Besuch löschen</button>`:''}</div>`)}
const mitNotiz=b=>b.notiz??={text:'',punkte:[],schritte:[],mail:''};
const A={
  zu:()=>D.close(),nav:e=>{treffer=null;such='';geh(e.dataset.t,null)},zurueck:()=>geh(letzteView=='kunde'?'kunden':letzteView,null),
  besuch:e=>{const b=S.B[e.dataset.id],t=+new Date(b.at),j=Date.now();tab=j<t-9e5?'vor':j<(+new Date(b.ende||0)||t+36e5)?'ort':'nach';geh('besuch',b.id)},kunde:e=>geh('kunde',e.dataset.id),
  tab:e=>{tab=e.dataset.t;speechSynthesis?.cancel();draw()},neu:e=>besuchForm(null,e.dataset.k),aendern:()=>besuchForm(S.B[cur]),
  speichern:async e=>{const d=new Date($('fd').value+'T'+$('fz').value);if(isNaN(d))return toast('Bitte Datum und Uhrzeit angeben.');const neu=!e.dataset.id,b=neu?neuerBesuch():S.B[e.dataset.id];if(!neu&&+d!=+new Date(b.at))b.ende='';Object.assign(b,{titel:$('ft').value.trim()||'Besuch',kunde:$('fk').value,at:d.toISOString(),ort:$('fo').value.trim()});S.B[b.id]=b;await saveB(b);D.close();if(neu){tab='vor';geh('besuch',b.id)}else draw()},
  bwegfrage:()=>frage('Besuch löschen?','Beobachtungen, Aufnahme und Notizen dieses Besuchs verschwinden vom Gerät.','bweg','bad'),
  bweg:async()=>{const b=S.B[cur];if(rec?.b==b)await recStop();await tonWeg(b);delete S.B[b.id];weg('b:'+b.id);D.close();geh('besuche',null)},
  vorlesen:()=>{const s=window.speechSynthesis;if(!s)return toast('Vorlesen geht auf diesem Gerät nicht.');if(s.speaking){s.cancel();return draw()}const u=new SpeechSynthesisUtterance(vorlesetext(S.K[S.B[cur].kunde],S.B[cur]));u.lang='de-DE';const e=document.querySelector('[data-a=vorlesen]');u.onend=u.onerror=()=>{const x=document.querySelector('[data-a=vorlesen]');if(x)x.textContent='Briefing vorlesen'};s.speak(u);e.textContent='Vorlesen beenden'},
  sync:()=>arbeit('Lade Termine',abgleich),
  kneu:()=>{const k=view=='kunde'?S.K[cur]:S.K[S.B[cur].kunde];arbeit('Lade '+k.name,()=>kundeLaden(k.id,k.name))},
  sfsuche:()=>arbeit('Suche in Salesforce',async()=>{treffer=await sfQuery(`SELECT Id,Name,BillingCity FROM Account WHERE Name LIKE '%${soql(such.trim())}%' ORDER BY Name LIMIT 25`)}),
  sfholen:e=>{const t=treffer[e.dataset.i];arbeit('Lade '+t.Name,async()=>{await kundeLaden(t.Id,t.Name);treffer=null;such='';view='kunde';cur=t.Id;letzteView='kunden'})},
  kweg:()=>frage('Kunden löschen?','Die Daten verschwinden nur von diesem Gerät, in Salesforce ändert sich nichts.','kwegja','bad'),kwegja:()=>{delete S.K[cur];weg('k:'+cur);D.close();geh('kunden',null)},
  csv:()=>$('csv').click(),
  art:e=>{art=e.dataset.t;document.querySelectorAll('[data-a=art]').forEach(x=>x.setAttribute('aria-pressed',x==e))},
  obneu:async()=>{const t=$('ob').value.trim();if(!t)return $('ob').focus();const b=S.B[cur];b.beob.push({at:new Date().toISOString(),art,text:t});b.entwurf='';await saveB(b);draw()},
  obweg:e=>{const b=S.B[cur];b.beob.splice(e.dataset.i,1);saveB(b);draw()},
  recfrage:()=>dialog('<h2 id="dh">Sind alle einverstanden?</h2><p>Ein Gespräch heimlich aufzunehmen ist in Deutschland strafbar (§ 201 StGB). Frag alle im Raum, bevor du startest, und sag dazu, was mit der Aufnahme passiert.</p><label class="ck"><input type="checkbox" id="ew"><span>Alle Anwesenden haben zugestimmt</span></label><div class="row"><button class="p" data-a="recstart">Aufnahme starten</button><button data-a="zu">Abbrechen</button></div>'),
  recstart:async e=>{if(!$('ew').checked)return toast('Ohne Zustimmung aller geht es nicht.');e.disabled=true;try{await recStart(S.B[cur]);D.close();draw()}catch(x){e.disabled=false;toast(fehlertext(x))}},recstop:()=>recStop(),
  trans:()=>arbeit('Transkribiere',()=>transkribieren(S.B[cur])),
  hoeren:async()=>{const b=S.B[cur],a=$('audio');a.replaceChildren();for(const s of b.segs){const x=document.createElement('audio');x.controls=true;x.src=URL.createObjectURL(await tonLesen(b,s));a.append(x)}},
  tonweg:()=>frage('Aufnahme löschen?','Transkript und Notizen bleiben erhalten.','tonwegja','bad'),tonwegja:async()=>{const b=S.B[cur];if(rec?.b==b)await recStop();await tonWeg(b);b.segs=[];await saveB(b);D.close();draw()},
  notiz:()=>{const b=S.B[cur];if(!b.transkript.trim()&&!b.beob.length)return toast('Dafür braucht es ein Transkript oder Beobachtungen.');if(b.notiz&&S.E.claude)return dialog('<h2 id="dh">Notizen ersetzen?</h2><p>Deine Änderungen an Zusammenfassung, Schritten und Mail gehen dabei verloren.</p><div class="row"><button class="p" data-a="notizja">Ersetzen</button><button data-a="zu">Abbrechen</button></div>');A.notizja()},
  notizja:()=>{D.close();const b=S.B[cur];arbeit('Claude schreibt die Notizen',()=>notizen(b))},
  frage:()=>{const b=S.B[cur];teilen(`${NOTIZ_SYSTEM}\n\nGib aus: Zusammenfassung, Punkte nach Art (${ARTEN.join(', ')}), nächste Schritte, Mailentwurf.\n\n${notizFrage(b,S.K[b.kunde])}`,'Auftrag für Claude')},
  punktweg:e=>{const b=S.B[cur];b.notiz.punkte.splice(e.dataset.i,1);saveB(b);draw()},schrittweg:e=>{const b=S.B[cur];b.notiz.schritte.splice(e.dataset.i,1);saveB(b);draw()},
  schrittneu:()=>{const b=S.B[cur];mitNotiz(b).schritte.push({text:'',seite:'wir',bis:''});saveB(b);draw();[...document.querySelectorAll('[data-s=text]')].pop().focus()},
  mail:()=>{const b=S.B[cur];location.href=`mailto:?subject=${encodeURIComponent('Unser Gespräch: '+b.titel)}&body=${encodeURIComponent(b.notiz.mail)}`},
  teilen:()=>{const b=S.B[cur],t=protokoll(b);if(!t)return toast('Es gibt noch nichts zu teilen.');teilen(`${kname(b)?kname(b)+': ':''}${b.titel}, ${datum(b.at)}\n\n${t}`,b.titel)},
  sffrage:()=>{const b=S.B[cur],k=S.K[b.kunde];if(!protokoll(b))return toast('Es gibt noch nichts zu übergeben.');const a=aufgaben(b,k.id,'').slice(1);
    dialog(`<h2 id="dh">An Salesforce übergeben</h2><label>Ablegen bei<select id="wh"><option value="${esc(k.id)}">Kunde: ${esc(k.name)}</option>${k.opps.filter(o=>o.open).map(o=>`<option value="${esc(o.id)}">Opportunity: ${esc(o.name)}</option>`).join('')}</select></label><p>Es entsteht eine erledigte Aufgabe mit diesem Protokoll${a.length?` und ${a.length==1?'eine offene Aufgabe':a.length+' offene Aufgaben'} für dich`:''}. Andere in deiner Firma können das lesen.</p><div class="card pre">${esc(protokoll(b))}</div>${a.length?`<ul class="list">${a.map(x=>`<li><h3>${esc(x.Subject)}</h3><small>${x.ActivityDate?'Fällig '+datum(x.ActivityDate):'Ohne Termin'}</small></li>`).join('')}</ul>`:''}<div class="row"><button class="p" data-a="sfsenden">Übergeben</button><button data-a="zu">Abbrechen</button></div>`)},
  sfsenden:()=>{const w=$('wh').value,b=S.B[cur];D.close();arbeit('Übergebe an Salesforce',async()=>toast(await uebergeben(b,w)))},
  sfan:async()=>{const h=hostname($('sfh').value),c=$('sfc').value.trim();if(demo)return toast('Beende zuerst die Demo.');if(!h)return toast('Die Domain sieht so aus: firma.my.salesforce.com');if(!c)return toast('Der Consumer Key fehlt.');Object.assign(S.E.sf,{host:h,client:c});await saveE();sfAnmelden().catch(e=>toast(fehlertext(e)))},
  sfab:async()=>{const s=S.E.sf;try{await fetch(`https://${s.host}/services/oauth2/revoke`,{method:'POST',body:new URLSearchParams({token:s.refresh||s.access})})}catch{}S.E.sf={host:s.host,client:s.client};await saveE();draw();toast('Getrennt. Geladene Kunden bleiben auf dem Gerät.')},
  admin:()=>teilen(ADMIN(),'Vorfahrt einrichten'),
  keys:async()=>{const c=$('kc').value.trim(),o=$('ko').value.trim();if(demo)return toast('In der Demo wird nichts gespeichert. Beende sie zuerst.');if(c)S.E.claude=c;if(o)S.E.openai=o;await saveE();draw();toast('Gespeichert.')},keysweg:async()=>{S.E.claude=S.E.openai='';await saveE();draw()},
  sperren:async()=>{if(rec)await recStop();await kette;location.reload()},
  allesweg:()=>frage('Wirklich alles löschen?','Kunden, Besuche, Aufnahmen und Schlüssel verschwinden von diesem Gerät. Das lässt sich nicht rückgängig machen.','loeschen','bad'),
  loeschen:async()=>{if(rec)await recStop();await kette;await tx('daten','readwrite',s=>s.clear());await tx('ton','readwrite',s=>s.clear());localStorage.removeItem('vorfahrt-login');location.reload()},
  demo:()=>{demo=true;const d=demoDaten();S.K=d.K;S.B=d.B;geh('besuche',null)},demoende:async()=>{if(rec)await recStop();location.reload()}
};
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(b&&A[b.dataset.a]&&!b.disabled)Promise.resolve(A[b.dataset.a](b)).catch(x=>toast(fehlertext(x)))});
const sichern={};const spaeter=b=>{clearTimeout(sichern[b.id]);sichern[b.id]=setTimeout(()=>S.B[b.id]&&saveB(b),400)};
document.addEventListener('input',e=>{const t=e.target,d=t.dataset,b=S.B[cur];
  if(t.id=='such'){such=t.value;treffer=null;$('kl').innerHTML=kListe(Object.values(S.K).filter(k=>k.name.toLowerCase().includes(such.toLowerCase())).sort((a,b)=>a.name.localeCompare(b.name,'de')));return}
  if(view!='besuch'||!b)return;if(d.f)b[d.f]=t.value;else if(d.n)mitNotiz(b)[d.n]=t.value;else if(d.s)b.notiz.schritte[d.i][d.s]=t.value;else return;spaeter(b)});
$('csv').addEventListener('change',async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{const buf=await f.arrayBuffer();let t;try{t=new TextDecoder('utf-8',{fatal:true}).decode(buf)}catch{t=new TextDecoder('windows-1252').decode(buf)}
  const l=csvKunden(t);for(const n of l){const da=Object.values(S.K).find(k=>k.name==n.name),k=da||{id:uid(),name:n.name,source:'csv',fehlt:[],adresse:'',facts:[],extra:[],contacts:[],opps:[],cases:[],tasks:[],history:[]};
    if(da?.source=='sf')continue; // direkt geladene Daten sind vollständiger
    k.at=new Date().toISOString();for(const x of['adresse','facts','contacts','opps'])if(n[x].length)k[x]=n[x];S.K[k.id]=k;await saveK(k)}
  draw();toast(`${l.length} Kunden aus der Datei gelesen.`)}catch(x){toast(x.message||'Die Datei ließ sich nicht lesen.')}});

// ---- Start: Code festlegen oder eingeben
async function start(){
  const s=await tx('daten','readonly',o=>o.get('schloss'));$('nav').hidden=true;
  M.innerHTML=s?`<h1>Vorfahrt</h1><form id="lf" class="st"><label>Dein Code<input id="lc" type="password" autocomplete="current-password" autofocus></label><button class="p" id="lb">Entsperren</button></form>${rueck?'<p class="dim">Danach wird die Salesforce-Anmeldung abgeschlossen.</p>':''}`
  :`<div class="sign"><span><strong>Vorfahrt</strong><i></i><small>Kundenbesuche vorbereiten, festhalten, nachbereiten</small></span></div><p>Lade vor der Fahrt alles über den Kunden auf dein Gerät. Vor Ort hältst du Beobachtungen fest oder nimmst das Gespräch auf. Danach entstehen daraus Notizen und Aufgaben.</p>
  <form id="lf" class="card"><h2>Code festlegen</h2><p class="dim">Er verschlüsselt alles auf diesem Gerät. Vergisst du ihn, sind die Daten verloren.</p><label>Code, mindestens 8 Zeichen<input id="lc" type="password" autocomplete="new-password"></label><label>Code wiederholen<input id="l2" type="password" autocomplete="new-password"></label><button class="p" id="lb">Loslegen</button></form><div class="row"><button data-a="demo">Erst mit Demodaten ansehen</button></div>`;
}
document.addEventListener('submit',async e=>{e.preventDefault();if(e.target.id!='lf')return;const b=$('lb'),c=$('lc').value,l2=$('l2'),alt=b.textContent;
  if(l2){if(c.length<8)return toast('Der Code braucht mindestens 8 Zeichen.');if(c!=l2.value)return toast('Die beiden Codes sind verschieden.')}
  b.disabled=true;b.textContent='Einen Moment …';
  try{
    if(l2){const salt=crypto.getRandomValues(new Uint8Array(16));key=await ableiten(c,salt);const probe=await enc(new TextEncoder().encode('ok'));await tx('daten','readwrite',s=>s.put({salt,probe},'schloss'));navigator.storage?.persist?.().catch(()=>{})}
    else{const s=await tx('daten','readonly',o=>o.get('schloss'));key=await ableiten(c,s.salt);try{await dec(s.probe)}catch{key=null;b.disabled=false;b.textContent=alt;$('lc').value='';$('lc').focus();return toast('Der Code stimmt nicht.')}}
    await laden();
  }catch(x){key=null;b.disabled=false;b.textContent=alt;return toast(fehlertext(x))}
  if(rueck){view='mehr';arbeit('Verbinde mit Salesforce',async()=>{await sfZurueck();view='besuche';toast('Mit Salesforce verbunden.')})}else geh(l2?'mehr':'besuche',null)});
start().catch(()=>{M.innerHTML='<h1>Vorfahrt</h1><p>Dieser Browser lässt keinen Speicher zu. Im privaten Modus läuft die App nicht.</p>'});
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
