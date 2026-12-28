// Zyklusrechnung ohne Oberfläche. Tage sind ganze Zahlen (Tage seit 1970), Einträge liegen unter 'JJJJ-MM-TT'.
// Blutung f: 0 keine, 1 Schmierblutung, 2 leicht, 3 mittel, 4 stark. Eine Periode beginnt ab f>=2.
const dn=s=>{const[a,b,c]=s.split('-').map(Number);return Date.UTC(a,b-1,c)/864e5};
const ds=n=>new Date(n*864e5).toISOString().slice(0,10);
const mean=l=>l.reduce((a,x)=>a+x,0)/l.length;

function episodes(days,today){
  const periods=[],inter=[];let e=null;
  const put=()=>{
    if(!e)return;
    const p=periods.at(-1),q=periods.at(-2),near=p&&e.a-p.a<15;
    // Kurze Blutung mitten im Zyklus: rückwirkend als Zwischenblutung werten, damit die echte Periode zählt
    if(near&&q&&p.b-p.a<2&&p.a-q.a<21){inter.push(periods.pop());periods.push(e)}
    else(near?inter:periods).push(e);
  };
  for(const d of Object.keys(days).filter(k=>days[k].f>=2).map(dn).filter(d=>d<=today).sort((a,b)=>a-b)){
    if(e&&d-e.b<=3)e.b=d;else{put();e={a:d,b:d}}
  }
  put();return{periods,inter};
}

// Eisprung aus Test (positiv, Eisprung etwa am Folgetag) oder Temperatur (drei Werte über den sechs davor, der dritte mindestens 0,2 Grad)
function ovulation(days,a,b){
  let lh=null;const t=[];
  for(let d=a+5;d<b;d++){const x=days[ds(d)];if(x?.lh=='+')lh=d;if(x?.t)t.push([d,x.t])}
  if(lh!=null)return{d:lh+1,by:'Test'};
  for(let i=6;i+2<t.length;i++){const m=Math.max(...t.slice(i-6,i).map(x=>x[1]));if(t[i][1]>m&&t[i+1][1]>m&&t[i+2][1]>=m+.195)return{d:t[i][0]-1,by:'Temperatur'}}
  return null;
}

function analyse(days,set,today){
  const{periods,inter}=episodes(days,today),cycles=[];
  for(let i=1;i<periods.length;i++){const p=periods[i-1],len=periods[i].a-p.a;cycles.push({a:p.a,len,dur:p.b-p.a+1,ok:len<=60,ov:ovulation(days,p.a,periods[i].a)})}
  const use=cycles.filter(c=>c.ok).slice(-6).map(c=>c.len);
  // Neuere Zyklen zählen mehr, bei weniger als drei zählt auch die eigene Angabe mit
  let sum=0,w=0;use.forEach((l,i)=>{sum+=l*(i+1);w+=i+1});if(use.length<3){sum+=set.cyc;w++}
  const avg=Math.round(sum/w),m=use.length?mean(use):0,sd=use.length>1?Math.sqrt(use.reduce((a,x)=>a+(x-m)**2,0)/(use.length-1)):0;
  const range=use.length<3?3:Math.min(7,Math.max(1,Math.ceil(sd)));
  const full=periods.filter(p=>today-p.b>3).slice(-6).map(p=>p.b-p.a+1),dur=full.length?Math.round(mean(full)):set.dur;
  const r={periods,inter,cycles,avg,sd,range,dur,n:use.length,last:periods.at(-1)||null};
  if(!r.last)return r;
  const L=r.last;r.day=today-L.a+1;r.bleeding=today<=L.b;
  const hit=set.mode=='hormon'?null:ovulation(days,L.a,today+1);r.hit=hit;
  r.next=hit?Math.max(hit.d+14,L.b+2):L.a+avg;
  r.stale=r.day>avg+45;r.late=Math.max(0,today-r.next);
  if(set.mode=='schwanger'){r.next=null;r.late=0;return r}
  if(set.mode!='hormon'){const s=hit?0:Math.min(2,range-1);r.ov=hit?hit.d:r.next-14;r.fa=r.ov-5-s;r.fb=r.ov+1+s}
  r.phase=r.bleeding?'periode':r.late?'spaet':set.mode=='hormon'?'pause':today<r.fa?'aufbau':today<=r.fb?'fruchtbar':'gelb';
  return r;
}

// Kalendermarkierungen: p Periode, s Schmierblutung, e erwartet, f fruchtbar, o Eisprung
function marks(days,set,today,until){
  const r=analyse(days,set,today),m=new Map,fert=set.mode!='hormon'&&set.mode!='schwanger';
  const win=(ov,s)=>{for(let d=ov-5-s;d<=ov+1+s;d++)if(!m.has(d))m.set(d,'f');m.set(ov,'o')};
  if(set.mode!='hormon')for(const c of r.cycles)if(c.ok)win(c.ov?c.ov.d:c.a+c.len-14,0);
  if(r.last&&!r.stale&&r.next!=null){
    if(fert)win(r.ov,(r.fb-r.fa-6)/2);
    // Höchstens zwölf Zyklen voraus, danach wäre es Raten
    let a=Math.max(r.next,today+(r.late?0:1));
    for(let k=0;k<12&&a<=until;k++,a+=r.avg){if(k&&fert)win(a-14,Math.min(2,r.range-1));for(let d=a;d<a+r.dur;d++)m.set(d,'e')}
  }
  for(const k in days){const d=dn(k);if(days[k].f>=2)m.set(d,'p');else if(days[k].f==1)m.set(d,'s');else if(days[k].f===0&&m.get(d)=='e')m.delete(d)}
  return m;
}

// Beschwerden, die in mindestens zwei Zyklen zur selben Zeit kamen
function patterns(days,r){
  const c=r.cycles.filter(x=>x.ok).slice(-6),o=[];if(c.length<2)return o;
  const names=new Set(Object.values(days).flatMap(d=>[...(d.sy||[]),...(d.mo||[])]));
  for(const n of names)for(const[w,f]of[['vor',x=>[x.a+x.len-5,x.a+x.len-1]],['bei',x=>[x.a,x.a+4]]]){
    const k=c.filter(x=>{const[a,b]=f(x);for(let d=a;d<=b;d++){const e=days[ds(d)];if(e?.sy?.includes(n)||e?.mo?.includes(n))return true}return false}).length;
    if(k>=2&&k>=c.length/2)o.push({n,w,k,of:c.length});
  }
  return o.sort((a,b)=>b.k-a.k);
}
if(typeof module!='undefined')module.exports={dn,ds,episodes,ovulation,analyse,marks,patterns};
