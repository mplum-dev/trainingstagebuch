// Regeln ohne Oberfläche: Zutaten einordnen, gesprochene Sätze verstehen, Antworten von Claude prüfen.
const ARTEN=['gemuese','blatt','obst','ei','milch','kaese','fleisch','fisch','brot','trocken','glas','sonst'];
const MUSTER=[
  ['glas',/senf|ketchup|mayo|marmelade|konfitüre|honig|sauce|soße|pesto|dose|konserve|essig|\böl\b|olivenöl|oliven|kapern|gurkengl|wein|bier|saft|tomatenmark|passata|brühe|sirup|tahin|miso|mus\b/],
  ['ei',/^(.* )?(ei|eier|eigelb|eiweiß)\b/],
  ['kaese',/käse|kaese|feta|mozzarella|parmesan|gouda|emmentaler|camembert|brie|cheddar|halloumi|ricotta|frischkäse/],
  ['milch',/milch|sahne|joghurt|jogurt|quark|butter|schmand|crème|creme|skyr|kefir/],
  ['fisch',/fisch|lachs|thunfisch|garnele|shrimp|forelle|kabeljau|hering|sardine|sardelle/],
  ['fleisch',/fleisch|hack|huhn|hähnchen|pute|speck|schinken|wurst|würst|salami|steak|chorizo|bacon|schnitzel|filet/],
  ['brot',/brot|brötchen|toast|baguette|semmel|wrap|tortilla|croissant|breze/],
  ['trocken',/nudel|pasta|spaghetti|penne|reis|linse|mehl|haferflocken|couscous|bulgur|quinoa|bohne|kichererbse|nüsse|nuss|mandel|zucker|gnocchi|polenta|grieß|müsli/],
  ['blatt',/salat|spinat|rucola|kraut|kräuter|petersilie|basilikum|koriander|minze|dill|schnittlauch|kohl|mangold|lauch|frühlingszwiebel|rosmarin|thymian/],
  ['obst',/apfel|äpfel|birne|banane|beere|zitrone|limette|orange|mandarine|traube|kiwi|mango|ananas|pfirsich|pflaume|kirsche|melone|avocado|obst/],
  ['gemuese',/tomate|paprika|zwiebel|knoblauch|karotte|möhre|kartoffel|zucchini|aubergine|gurke|brokkoli|blumenkohl|pilz|champignon|kürbis|sellerie|fenchel|mais|erbse|rote bete|radies|ingwer|chili|spargel|gemüse/]];
const artVon=n=>{n=n.toLowerCase();return(MUSTER.find(([,r])=>r.test(n))||['sonst'])[0]};

const ZW={null:0,ein:1,eine:1,einen:1,einem:1,einer:1,eins:1,zwei:2,zwo:2,drei:3,vier:4,fünf:5,sechs:6,sieben:7,acht:8,neun:9,zehn:10,elf:11,zwölf:12,dreizehn:13,vierzehn:14,fünfzehn:15,sechzehn:16,siebzehn:17,achtzehn:18,neunzehn:19,zwanzig:20,fünfundzwanzig:25,dreißig:30,fünfunddreißig:35,vierzig:40,fünfundvierzig:45,fünfzig:50,sechzig:60,neunzig:90};
const zahl=w=>w==null?NaN:/^\d+([.,]\d+)?$/.test(w)?parseFloat(w.replace(',','.')):ZW[w.toLowerCase()]??NaN;
const ORD={erste:1,ersten:1,erstes:1,zweite:2,zweiten:2,zweites:2,dritte:3,dritten:3,drittes:3,vierte:4,vierten:4,viertes:4};

// "zehn Minuten", "eine halbe Stunde", "1 Stunde 20 Minuten" -> Minuten
function dauer(t){
  t=t.toLowerCase();let m=0,x;
  if(/halbe stunde/.test(t))m+=30;else if(/dreiviertelstunde/.test(t))m+=45;else if(/viertelstunde/.test(t))m+=15;else if(/(anderthalb|eineinhalb) stunden/.test(t))m+=90;
  else if(x=t.match(/([\wäöüß.,]+) stunden?/)){const n=zahl(x[1]);if(n>0)m+=n*60}
  if(x=t.match(/([\wäöüß.,]+) (minuten?|min\b)/)){const n=zahl(x[1]);if(n>0)m+=n}
  if(x=t.match(/([\wäöüß.,]+) sekunden?/)){const n=zahl(x[1]);if(n>0)m+=n/60}
  return m>0&&m<=1440?m:0;
}

const EINH=/^(g|gramm|kg|kilo|ml|l|liter|el|tl|esslöffel|teelöffel|becher|packung|packungen|päckchen|dose|dosen|glas|gläser|bund|scheiben?|stücke?|zehen?|zehe|handvoll|tüte|flasche|kopf|köpfe|stangen?|rest)$/i;
const MENGW=/^(halbe[rsn]?|paar|bisschen|wenig|etwas|viele?|einige|mehrere|kleine[rsn]?|große[rsn]?)$/i;
function zutat(s){
  let w=s.trim().split(/\s+/).filter(Boolean),menge=[];
  while(w.length>1&&(!isNaN(zahl(w[0]))||EINH.test(w[0])||MENGW.test(w[0])||/^\d+\s?(g|kg|ml|l)$/i.test(w[0])))menge.push(w.shift());
  const name=w.join(' ').slice(0,60);if(!name)return null;
  const mg=menge.map((x,i)=>ZW[x.toLowerCase()]>1?ZW[x.toLowerCase()]:x).join(' ').slice(0,40);
  return{name:name[0].toUpperCase()+name.slice(1),menge:mg,art:artVon(name),bald:false,unsicher:false};
}
const FUELL=/\b(ich|wir|hab|habe|haben|hätte|da|ist|sind|noch|auch|außerdem|dann|gibt|es|im kühlschrank|in der küche|zu hause|hier|also|ähm?|äh|und zwar|bitte|füge|hinzu|dazu|nämlich|von gestern übrig|übrig)\b/gi;
// JS kennt bei \b keine Umlaute, darum erst mit Leerzeichen einfassen.
const wortweg=(t,re)=>(' '+t.replace(/([,.;!?])/g,' $1 ')+' ').replace(re,' ').replace(/\s+/g,' ').trim();
const teile=t=>wortweg(t.replace(/\n/g,','),FUELL).split(/\s*(?:[,;.!?]|\bund\b|\bsowie\b|\bplus\b)\s*/i).map(x=>x.trim()).filter(Boolean);
const zutatenAus=t=>teile(t).map(zutat).filter(z=>z&&z.name.length>1);

const SCHALTER=[['vegan',/vegan/],['vegetarisch',/vegetarisch|ohne fleisch/],['schnell',/schnell|wenig zeit/],['topf',/(ein|einem|einen) topf|one pot|wenig abwasch/],['scharf',/scharf/],['kinder',/kinder/],['ohneEinkauf',/nichts einkaufen|ohne einkauf/],['mutig',/mutig|verrückt|experiment/]];

function verstehe(roh,ort,ideen=[]){
  const t=roh.toLowerCase().replace(/[!?.]+$/,'').trim(),n=t.split(/\s+/).length;let x;
  if(!t)return{typ:'nichts'};
  if(/^(hilfe|was kann ich sagen|befehle)$/.test(t))return{typ:'hilfe'};
  if(n<=4&&/^(stopp?|ruhe|still|sei still|hör auf|pause)\b/.test(t)&&!/timer|wecker/.test(t))return{typ:'still'};
  if(/timer|wecker|stoppuhr/.test(t)){
    if(/stopp?|aus|lösch|abbrech|beend/.test(t))return{typ:'timerAus'};
    return{typ:'timer',minuten:dauer(t)||(x=t.match(/timer (?:auf )?([\wäöüß]+)$/))&&zahl(x[1])||0};
  }
  if(ort=='kochen'){
    if(x=t.match(/^(?:gehe? zu |zu )?schritt ([\wäöüß]+)$/)){const k=zahl(x[1]);if(k>0)return{typ:'schritt',n:k}}
    if(n<=5&&/^(ok(ay)? )?(weiter|nächste[rsn]?|und dann|was jetzt|was kommt (jetzt|dann))/.test(t))return{typ:'weiter'};
    if(n<=5&&/^(einen (schritt )?)?(zurück|vorherige[rsn]?)/.test(t))return{typ:'zurueck'};
    if(n<=5&&/(noch ?mal|wiederhol|lies|vorlesen)/.test(t)&&!/zutaten/.test(t))return{typ:'nochmal'};
    if(n<=5&&/zutaten|was brauche ich/.test(t))return{typ:'zutaten'};
    if(n<=4&&/^(fertig|beenden|schließen|rezept (schließen|beenden))/.test(t))return{typ:'ende'};
    // Nebengespräche in der Küche sollen keine Anfrage auslösen, deshalb nur echte Fragen.
    if(/^(frage|sag mal|wie|was|warum|wann|welche|womit|wo|kann|könnte|darf|muss|soll|reicht|geht|ist das|ich habe kein|mir fehlt|hilf)/.test(t)||/\?$/.test(roh.trim()))return{typ:'frage',text:roh.replace(/^frage[:, ]*/i,'')};
    return{typ:'unklar'};
  }
  if(/(kühlschrank|liste) leeren|alles (löschen|weg)/.test(t))return{typ:'leeren'};
  if(/(andere|neue|mehr|weitere) (ideen|vorschläge|gerichte)/.test(t))return{typ:'zaubern',neu:true};
  if(/^(öffne|zeig|nimm|koche?n?|ich (nehme|koche)|wir (nehmen|kochen)|starte|das|den|die|nummer|gericht|rezept)\b/.test(t)||/^öffne/.test(t)){
    const w=t.split(/\s+/),o=w.map(a=>ORD[a]).find(Boolean)||((x=t.match(/(?:nummer|gericht|rezept) ([\wäöüß]+)/))?zahl(x[1]):0);
    if(o>0&&o<=ideen.length)return{typ:'oeffne',n:o-1};
    const i=ideen.findIndex(g=>g.toLowerCase().split(/[^a-zäöüß]+/).some(a=>a.length>4&&t.includes(a)));if(i>=0)return{typ:'oeffne',n:i};
  }
  if(x=t.match(/(?:für|sind|zu) ([\wäöüß]+)(?: (?:personen|leute|person|portionen))$|wir sind zu (zweit|dritt|viert|fünft|sechst)$/)){
    const k=x[2]?{zweit:2,dritt:3,viert:4,fünft:5,sechst:6}[x[2]]:zahl(x[1]);if(k>0&&k<=12)return{typ:'personen',n:k}}
  if(x=t.match(/^(?:entferne|lösche|streiche?|weg mit|nimm|kein|keine|keinen)\s+(.+?)(?: (?:raus|weg|mehr))?$/)||t.match(/^(.+?) (?:ist|sind) (?:weg|leer|alle|aufgebraucht)$/)){
    const namen=x[1].split(/\s*(?:,|\bund\b)\s*/).map(a=>a.replace(/^(de[nrm]|die|das) /,'')).filter(Boolean);return{typ:'weg',namen}}
  const kocht=/zauber|was (kann|können|könnte|soll|sollen) (ich|wir)|(ideen|vorschläge|rezepte?|gerichte?)( bitte)?$|^(los|leg los|koch was)/;
  if(n<=6&&!/,|\bund\b/.test(t)){const s=SCHALTER.find(([,r])=>r.test(t));if(s&&!kocht.test(t))return{typ:'schalter',was:s[0],an:!/\b(nicht|kein)\b/.test(t)}}
  if(kocht.test(t)){
    const vorn=roh.slice(0,roh.toLowerCase().search(kocht)).replace(/\b(bitte|also|und|daraus|damit)\s*$/i,'');
    return{typ:'zaubern',zutaten:/\b(hab|habe|haben|da sind|da ist)\b/i.test(vorn)?vorn:'',schalter:SCHALTER.filter(([,r])=>r.test(t)).map(s=>s[0])};
  }
  return{typ:'zutaten',text:roh};
}
// Ohne Kommas gesprochen ("Eier Spinat Feta") kann nur Claude sauber trennen.
const mehrdeutig=t=>teile(t).some(x=>x.split(/\s+/).filter(w=>isNaN(zahl(w))&&!EINH.test(w)&&!MENGW.test(w)).length>2);

const str=(v,n)=>typeof v=='string'||typeof v=='number'?String(v).trim().slice(0,n):'';
const liste=(v,n)=>Array.isArray(v)?v.slice(0,n):[];
const num=(v,a,b)=>Math.min(b,Math.max(a,Number(v)||0));
const pruefZutat=z=>{const name=str(z?.name,60);return name?{name,menge:str(z.menge,40),art:ARTEN.includes(z.art)&&z.art!='sonst'?z.art:artVon(name),bald:z.bald===true,unsicher:z.unsicher===true}:null};
const pruefIdee=g=>{const name=str(g?.name,90);return name?{name,idee:str(g.idee,300),stil:str(g.stil,40),minuten:Math.round(num(g.minuten,0,600)),nutzt:liste(g.nutzt,20).map(x=>str(x,60)).filter(Boolean),fehlt:liste(g.fehlt,12).map(x=>str(x,60)).filter(Boolean),farben:liste(g.farben,4).filter(f=>/^#[0-9a-f]{6}$/i.test(f))}:null};
const pruefRezept=r=>{const schritte=liste(r?.schritte,25).map(s=>({text:str(s?.text,900),minuten:num(s?.minuten,0,1440)})).filter(s=>s.text);
  return schritte.length?{zutaten:liste(r.zutaten,40).map(z=>({name:str(z?.name,80),menge:str(z?.menge,40)})).filter(z=>z.name),schritte,tipp:str(r.tipp,500)}:null};
if(typeof module!='undefined')module.exports={artVon,zahl,dauer,zutatenAus,verstehe,mehrdeutig,pruefZutat,pruefIdee,pruefRezept};
