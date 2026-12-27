const $=i=>document.getElementById(i),H=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const KEY='tagescoach',M=$('m');
// S: last = Angaben vom letzten Plan, plan = {d,in,p,w}, form/prop = angefangene Angaben und offener Vorschlag, log = [{d,a}] erledigter Sport
let S={log:[]};try{S={...S,...JSON.parse(localStorage.getItem(KEY)||'{}')}}catch{}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S));return true}catch{toast('Speichern ist gerade nicht möglich, zum Beispiel im privaten Modus.');return false}};
const dkey=(d=new Date)=>[d.getFullYear(),d.getMonth()+1,d.getDate()].map(x=>String(x).padStart(2,'0')).join('-');
const now=()=>{const d=new Date;return d.getHours()*60+d.getMinutes()};
const mins=s=>{const m=/^(\d\d):(\d\d)/.exec(s||'');return m?m[1]*60+ +m[2]:null};
const dur=m=>m<60?m+' min':Math.floor(m/60)+' h'+(m%60?' '+m%60+' min':'');
let tt;const toast=m=>{$('toast').textContent=m;$('toast').hidden=false;clearTimeout(tt);tt=setTimeout(()=>$('toast').hidden=true,4500)};
const of=k=>S[k]?.d==dkey()?S[k]:null;
const week=()=>{const d=new Date,i=(d.getDay()+6)%7;d.setDate(d.getDate()-i);const a=dkey(d),t=S.log.map(x=>x.a).slice(-10).sort((x,y)=>x-y);
  return{n:S.log.filter(x=>x.d>=a).length,left:7-i,usual:t.length>=3?t[t.length>>1]:null,done:of('plan')?.p.find(x=>x.f)||null}};
const newForm=from=>({wake:420,ws:540,h:8,bed:1380,art:'home',goal:3,...(from||S.last),...(from?{}:{sl:0,en:0,ev:[],work:new Date().getDay()%6!=0}),d:dkey()});
const mode=()=>of('prop')?'prop':of('form')||!of('plan')?'form':'plan';

const row=(x,i,ed)=>{const n=now(),on=!ed&&x.a<=n&&x.b>n,sp=SPORT.includes(x.k),nm=H(nameOf(x)),fix=x.k=='ev'||x.f;
  return`<li class="${sp?'s ':''}${x.k=='stop'?'stop ':''}${on?'now':!ed&&x.b<=n?'past':''}">${ed&&!fix?`<input type="time" id="t-${i}" value="${hm(x.a)}" aria-label="Uhrzeit: ${nm}">`:`<b>${hm(x.a)}</b>`}<span><strong>${nm}</strong>${x.b>x.a?`<small>${on?'Jetzt, ':''}bis ${hm(x.b)}, ${dur(x.b-x.a)}</small>`:''}</span>${ed?fix||['work','stop','bed'].includes(x.k)?'':`<button class="t x" data-a="drop" data-v="${i}" aria-label="${nm} weglassen">×</button>`:sp?`<button id="f-${i}" class="${x.f?'done':''}" data-a="done" data-v="${i}" aria-pressed="${!!x.f}">${x.f?'✓ Erledigt':'Erledigt?'}</button>`:''}</li>`};
const reasons=w=>w.length?`<div class="box"><h3>Warum so?</h3>${w.map(t=>`<p>${H(t)}</p>`).join('')}</div>`:'';
const strip=q=>{$('bar').hidden=$('key').hidden=!q;if(!q)return;const p=q.p,a=Math.min(q.in.wake,p[0].a),z=Math.max(...p.map(x=>x.b)),L=(x,y,c)=>`<i class="${c}" style="left:${(x-a)/(z-a)*100}%;width:${(y-x)/(z-a)*100}%"></i>`,w=p.find(x=>x.k=='work'),s=p.find(x=>x.k=='stop'),n=now();
  $('bar').innerHTML=(w&&s&&s.a>w.a?L(w.a,s.a,'work'):'')+['pause','food'].flatMap(k=>p.filter(x=>x.k==k)).map(x=>L(x.a,x.b,'rest')).join('')+p.filter(x=>x.k=='ev').map(x=>L(x.a,x.b,'ev')).join('')+p.filter(x=>SPORT.includes(x.k)).map(x=>L(x.a,x.b,'s')).join('')+(n>=a&&n<z?`<i class="now" style="left:${(n-a)/(z-a)*100}%"></i>`:'');
  $('bar').setAttribute('aria-label',`Dein Tag von ${hm(a)} bis ${hm(z)}`)};
const formView=f=>{
  const ch=(k,l,t)=>`<div class="q"><h3 id="q-${k}">${t}</h3><div class="chips" role="group" aria-labelledby="q-${k}">${l.map(([a,b])=>`<button id="${k}-${a}" data-a="pick" data-k="${k}" data-v="${a}" aria-pressed="${String(f[k])==String(a)}">${b}</button>`).join('')}</div></div>`;
  const ti=(k,t)=>`<label>${t}<input type="time" id="i-${k}" value="${hm(f[k])}"></label>`;
  return ch('sl',[[4,'Unter 5 h'],[5,'5 bis 6 h'],[6,'6 bis 7 h'],[7,'7 bis 8 h'],[8,'Über 8 h']],'Wie lange hast du geschlafen?')+ch('en',[[1,'Niedrig'],[2,'Mittel'],[3,'Hoch']],'Wie ist deine Energie?')+ch('work',[[true,'Ja'],[false,'Nein']],'Arbeitest du heute?')+(f.work?ch('h',[4,5,6,7,8,9,10].map(h=>[h,h+' h']),'Wie lange, ohne Pausen?'):'')+
  `<div class="form">${ti('wake','Aufgestanden')}${f.work?ti('ws','Arbeitsbeginn'):''}${ti('bed','Schlafenszeit')}</div>
<div class="box"><h3>Feste Termine</h3>${f.ev.map((e,i)=>`<div class="row sb"><span>${hm(e.a)} bis ${hm(e.b)}, ${H(e.n)}${e.w?' (Arbeit)':''}</span><button class="t" data-a="evx" data-v="${i}" aria-label="${H(e.n)} entfernen">Entfernen</button></div>`).join('')}<div class="form"><label class="wide">Termin<input id="e-n" maxlength="60" autocomplete="off" placeholder="z. B. Zahnarzt"></label><label>Von<input id="e-a" type="time"></label><label>Bis<input id="e-b" type="time"></label></div><div class="row sb">${f.work?'<label class="ck"><input id="e-w" type="checkbox">Gehört zur Arbeit</label>':''}<button data-a="ev">Termin hinzufügen</button></div></div>`+
  ch('art',Object.entries(ART).map(([a,b])=>[a,b[0]]),'Wo machst du am liebsten Sport?')+ch('goal',[1,2,3,4,5,6,7].map(n=>[n,n]),'Sporttage pro Woche')+
  `<div class="row"><button class="p big" id="make" data-a="make">Tag planen</button>${of('plan')?'<button class="t" data-a="cancel">Abbrechen</button>':''}</div><p class="sm dim">Der Coach rechnet nach festen Regeln auf deinem Gerät. Deine Angaben verlassen es nicht. Bei Beschwerden frag ärztlich nach.</p>`};
let was='';const draw=()=>{
  const md=was=mode(),fo=document.activeElement?.id,g=new Date().getHours();
  if(md=='form'){const f=of('form')||newForm();S.form=f;const keep=['e-n','e-a','e-b'].map(i=>$(i)?.value||''),kw=$('e-w')?.checked;
    $('h').textContent=g<11?'Guten Morgen':g<18?'Guten Tag':'Guten Abend';$('hp').textContent='Sag kurz, wie es dir geht. Danach steht dein Tag.';strip(null);M.innerHTML=formView(f);
    ['e-n','e-a','e-b'].forEach((i,j)=>$(i).value=keep[j]);if($('e-w'))$('e-w').checked=!!kw}
  else if(md=='prop'){const q=S.prop,c=clashes(q.p);$('h').textContent='Mein Vorschlag';$('hp').textContent='Noch nicht übernommen. Ändere Uhrzeiten oder streiche etwas mit ×.';strip(q);
    M.innerHTML=`<ol>${q.p.map((x,i)=>row(x,i,true)).join('')}</ol>${c.length?`<div class="box warn"><h3>Bitte prüfen</h3>${c.map(t=>`<p>${H(t)}</p>`).join('')}</div>`:''}<div class="row"><button class="p big" id="take" data-a="take">Plan übernehmen</button><button data-a="redo">Angaben ändern</button>${of('plan')?'<button class="t" data-a="cancel">Abbrechen</button>':''}</div>${reasons(q.w)}`}
  else{const q=S.plan,n=now(),x=q.p.find(x=>x.a<=n&&x.b>n&&!x.f)||q.p.find(x=>x.a>n&&!x.f),e=q.p.find(x=>x.k=='stop'),w=week();
    $('h').textContent=!x?'Für heute ist alles durch':x.a<=n?'Jetzt: '+nameOf(x):`${hm(x.a)} ${nameOf(x)}`;
    $('hp').textContent=(x&&x.a>n?`In ${dur(x.a-n)}. `:x?`Bis ${hm(x.b)}. `:'')+(e&&e!=x&&e.a>n?`Feierabend um ${hm(e.a)}.`:'');strip(q);
    M.innerHTML=`<ol>${q.p.map((x,i)=>row(x,i)).join('')}</ol><p>${w.n} von ${q.in.goal} Sporttagen diese Woche geschafft.</p><div class="row"><button data-a="edit">Plan anpassen</button><button data-a="redo">Neu planen</button></div>${reasons(q.w)}<p class="sm dim">Der Coach kann dir keine Erinnerungen schicken. Öffne ihn, um zu sehen, was als Nächstes dran ist.</p>`}
  if(fo)$(fo)?.focus({preventScroll:true})};
const go=()=>{if(mode()!=was)$('toast').hidden=true;document.activeElement?.blur();save();draw();scrollTo(0,0)};
const addEv=()=>{const n=$('e-n').value.trim(),a=mins($('e-a').value);let b=mins($('e-b').value);
  if(!n){$('e-n').focus();toast('Gib dem Termin einen Namen.');return false}
  if(a==null||b==null){toast('Trage Beginn und Ende des Termins ein.');return false}
  if(b<=a){if(a<1080){toast('Das Ende muss nach dem Beginn liegen.');return false}b+=1440}
  S.form.ev.push({n,a,b,...($('e-w')?.checked?{w:1}:{})});S.form.ev.sort((x,y)=>x.a-y.a);['e-n','e-a','e-b'].forEach(i=>$(i).value='');if($('e-w'))$('e-w').checked=false;return true};
const acts={
  pick:b=>{const{k,v}=b.dataset;S.form[k]=k=='art'?v:k=='work'?v=='true':+v;save();draw()},
  ev:()=>{if(addEv()){save();draw()}},evx:b=>{S.form.ev.splice(+b.dataset.v,1);save();draw()},
  make:()=>{const f=S.form;if(!f.sl||!f.en)return toast('Wähle zuerst Schlaf und Energie aus.');
    if(['e-n','e-a','e-b'].some(i=>$(i).value.trim())&&!addEv())return;
    const bed=f.bed<720?f.bed+1440:f.bed;if(bed-f.wake<240)return toast('Zwischen Aufstehen und Schlafen liegen weniger als vier Stunden. Prüfe die Zeiten.');
    const ev=f.ev.map(e=>e.b<=f.wake?{...e,a:e.a+1440,b:e.b+1440}:e).filter(e=>e.a<bed);
    S.prop={d:dkey(),in:f,...makePlan({...f,bed,ev:f.work?ev:ev.map(({w,...e})=>e)},now(),week())};S.form=null;go()},
  take:()=>{S.plan=S.prop;S.last=(({sl,en,ev,work,d,...x})=>x)(S.plan.in);S.prop=S.form=null;S.plan.p=prune(S.plan.p);const ok=save();go();if(ok)toast('Dein Plan für heute steht.')},
  redo:()=>{S.form=structuredClone(newForm((of('prop')||of('plan'))?.in));S.prop=null;go()},
  cancel:()=>{S.form=S.prop=null;go()},
  edit:()=>{S.prop=structuredClone(S.plan);go()},
  drop:b=>{S.prop.p.splice(+b.dataset.v,1);save();draw()},
  done:b=>{const x=S.plan.p[b.dataset.v],d=dkey();if(x.f){delete x.f;S.log=S.log.filter(l=>l.d!=d)}else{x.f=1;S.log=[...S.log.filter(l=>l.d!=d),{d,a:x.a}].slice(-400)}save();draw()}};
// Über Nacht offen gelassene Ansicht: erst neu zeichnen, statt mit gestrigen Daten zu arbeiten
let shown='';
M.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;if(shown!=dkey()){shown=dkey();return go()}acts[b.dataset.a](b)});
M.addEventListener('input',e=>{const m=e.target.id.match(/^([it])-(\w+)$/),t=m&&mins(e.target.value);if(t==null)return;
  if(m[1]=='i')S.form[m[2]]=t;else{const x=S.prop.p[m[2]],d=x.b-x.a;x.a=t<S.prop.in.wake&&t<720?t+1440:t;x.b=x.a+d}save()});
// Erst nach dem Verlassen des Feldes sortieren, sonst schließt sich die Zeitauswahl oder ein Tippen geht verloren
let bt;M.addEventListener('focusout',e=>{if(!/^t-/.test(e.target.id))return;clearTimeout(bt);bt=setTimeout(()=>{if(S.prop&&!M.contains(document.activeElement?.closest('input'))){S.prop.p=prune(S.prop.p);save();draw()}},300)});
const refresh=()=>{if(document.hidden)return;const d=dkey();if(shown!=d||mode()=='plan'){shown=d;draw()}};
let last=-1;setInterval(()=>{const n=now();if(n!=last){last=n;refresh()}},1000);
addEventListener('visibilitychange',refresh);
refresh();navigator.storage?.persist?.().catch(()=>{});
if('serviceWorker'in navigator)addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
