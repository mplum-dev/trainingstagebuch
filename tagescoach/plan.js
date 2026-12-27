// Planungsregeln, ohne Oberfläche. Zeiten sind Minuten ab Mitternacht, nach Mitternacht über 1440.
const ART={home:['Zu Hause',[10,20,30]],gym:['Gym',[40,60,75]],out:['Draußen',[20,30,45]]};
const NAME={work:'Arbeit beginnen',stop:'Feierabend',pause:'Pause',food:'Essenspause',home:'Training zu Hause',gym:'Training im Gym',out:'Sport draußen',walk:'Spaziergang',mini:'Fünf Minuten bewegen',calm:'Runterfahren, Bildschirm weg',bed:'Schlafen'};
const SPORT=['home','gym','out','walk','mini'];
const hm=m=>String(Math.floor(m/60)%24).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const nameOf=x=>x.k=='ev'?x.n:x.k=='food'&&x.a>=660&&x.a<=870?'Mittagspause':NAME[x.k];
const sortPlan=p=>p.sort((x,y)=>x.a-y.a||x.b-y.b);

// f: Angaben, now: Uhrzeit, w: {n: Sporttage diese Woche, left: Tage bis Sonntag samt heute, usual: übliche Sportzeit oder null, done: heute schon erledigter Sport oder null}
function makePlan(f,now,w){
  const why=[],p=f.ev.map(e=>({k:'ev',n:e.n,a:e.a,b:e.b})),tired=f.sl<=5||f.en==1;
  now=Math.max(now,f.wake);
  let bed=f.bed;
  if(f.sl<=5){
    const last=Math.max(0,...f.ev.map(e=>e.b));
    bed=Math.min(f.bed,Math.max(f.bed-45,last+45));
    if(bed<f.bed)why.push(`Du hast kurz geschlafen, deshalb geht es heute ${f.bed-bed} Minuten früher ins Bett.`);
  }
  let ws=0,we=0;
  if(f.work){
    const at=(t,work)=>f.ev.some(e=>!!e.w==work&&t>=e.a&&t<e.b);
    const gap=t=>Math.min(9999,...f.ev.filter(e=>e.a>=t).map(e=>e.a))-t;
    const cap=bed-120,need=f.h*60;
    let t=ws=Math.max(f.ws,f.wake),done=0,run=0,food=f.h<5;
    while(done<need&&t<cap){
      if(at(t,false)){t++;run=0;continue}
      if(!at(t,true)){
        const due=run>=(tired?75:90),left=Math.min(need-done,cap-t),g=gap(t);
        if(!food&&done>=120&&left>=60&&g>=30&&(t>=720&&run>=45||done>=240||due&&t>=690)){
          const d=Math.min(g,45);p.push({k:'food',a:t,b:t+d});t+=d;run=0;food=true;continue}
        const d=tired?15:10;
        if(due&&left>=30&&g>=d){p.push({k:'pause',a:t,b:t+d});t+=d;run=0;continue}
      }
      t++;done++;run++;
    }
    we=t;
    if(ws<cap){
      p.push({k:'work',a:ws,b:ws},{k:'stop',a:we,b:we});
      why.push(done<need?`${f.h} Stunden Arbeit passen heute nicht ganz hinein. Um ${hm(we)} ist trotzdem Schluss, damit vor dem Schlafen zwei Stunden frei bleiben.`:`Feierabend ist um ${hm(we)} erreicht: ${f.h} Stunden Arbeit, Pausen und private Termine eingerechnet.`);
      if(tired)why.push('Heute gibt es öfter und länger Pause, weil du wenig Schlaf oder Energie hast.');
    }else{ws=we=0;why.push('Der Arbeitsbeginn liegt zu nah an deiner Schlafenszeit. Prüfe die Zeiten.')}
  }
  if(w.done){p.push(w.done);why.push('Dein Sport für heute ist schon erledigt.')}
  else{
    const rem=f.goal-w.n;let k=f.art,d=ART[k][1][f.en-1],say;
    if(f.sl==4||f.sl==5&&f.en==1){k='walk';d=20;say=('Nach so wenig Schlaf ist ein Spaziergang besser als hartes Training.')}
    else if(rem<=0&&f.en<3){k='walk';d=20;say=('Dein Wochenziel ist erreicht. Ein Spaziergang reicht heute.')}
    else say=(rem>0?`Bis zum Wochenziel ${rem==1?'fehlt noch 1 Sporttag':`fehlen noch ${rem} Sporttage`}${rem>=w.left?', heute zählt also':''}. Die Dauer richtet sich nach deiner Energie.`:'Wochenziel erreicht und noch Energie übrig: Sport ist heute ein Bonus.');
    const pad=k=='gym'?20:5,busy=[...f.ev,...(we>ws?[{a:ws,b:we}]:[])],pref=w.usual??(we?we+30:f.wake+150);let best=null;
    for(let s=Math.ceil(Math.max(now+10,f.wake+30)/5)*5;s+d<=bed-90;s+=5)
      if(busy.every(b=>s+d+pad<=b.a||s-pad>=b.b)&&(best==null||Math.abs(s-pref)<Math.abs(best-pref)))best=s;
    if(best!=null){p.push({k,a:best,b:best+d});why.push(say);if(w.usual!=null)why.push(`Du machst sonst meist gegen ${hm(w.usual)} Sport. Der Vorschlag liegt möglichst nah daran.`)}
    else{
      const q=p.find(x=>x.k=='pause'&&x.a>=now)||p.find(x=>x.k=='food'&&x.a>=now);
      if(q)p.push({k:'mini',a:q.a,b:q.a+5});
      why.push(q?'Für ganzen Sport ist kein Fenster frei. Nutze stattdessen fünf Minuten einer Pause.':'Für Sport ist heute kein passendes Fenster mehr frei.');
    }
  }
  if(!f.ev.some(e=>e.b>bed-45&&e.a<bed))p.push({k:'calm',a:bed-45,b:bed});
  p.push({k:'bed',a:bed,b:bed});
  return{p:sortPlan(p.filter(x=>x.f||['ev','work','stop','bed'].includes(x.k)||x.b>now)),w:why};
}

// Nach vorgezogenem Feierabend keine Arbeitspausen mehr
const prune=p=>{const s=p.find(x=>x.k=='stop');return sortPlan(s?p.filter(x=>!(['pause','food'].includes(x.k)&&x.a>=s.a)):p)};

// Überschneidungen nach Änderungen von Hand
function clashes(p){
  const o=[],w=p.find(x=>x.k=='work'),s=p.find(x=>x.k=='stop'),bed=p.find(x=>x.k=='bed'),B=p.filter(x=>x.k=='ev').map(x=>[x.a,x.b,x.n]);
  if(w&&s){if(s.a<=w.a)o.push('Der Feierabend liegt vor dem Arbeitsbeginn.');else B.push([w.a,s.a,'Arbeit'])}
  for(const x of p){
    if(SPORT.includes(x.k)&&x.k!='mini'&&!x.f)for(const[a,b,n]of B)if(x.a<b&&x.b>a)o.push(`${nameOf(x)} überschneidet sich mit: ${n}.`);
    if(x.k!='bed'&&x.b>bed.a)o.push(`${nameOf(x)} endet erst nach der Schlafenszeit.`);
  }
  return o;
}
