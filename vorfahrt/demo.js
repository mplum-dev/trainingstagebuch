// Erfundene Kunden zum Ausprobieren. Der Demo-Modus speichert nichts.
function demoDaten(){
  const um=(t,h,m=0)=>{const d=new Date();d.setDate(d.getDate()+t);d.setHours(h,m,0,0);return d.toISOString()},jetzt=new Date();
  const bald=new Date(jetzt.getTime()+2*36e5);bald.setMinutes(0,0,0);
  const K={
    d1:{id:'d1',name:'Rheinwerk Pumpen',source:'demo',at:um(0,7,40),fehlt:[],adresse:'Hafenstraße 12, 50735 Köln',facts:[['Branche','Maschinenbau'],['Mitarbeitende','820'],['Telefon','0221 5550140']],extra:[['Vertragsende',datum(um(120,9))]],
      contacts:[{name:'Petra Lindqvist',title:'Leitung Controlling',email:'lindqvist@example.com',phone:'0221 5550141'},{name:'Jonas Weber',title:'IT-Architektur',email:'weber@example.com',phone:'0221 5550147'}],
      opps:[{name:'Berichtswesen Werk Süd',stage:'Angebot',amount:'86.000 €',close:tag(um(45,9)),next:'Rollenkonzept mit IT klären',open:true,text:'Ablösung der Excel-Berichte in drei Werken.',extra:[['Mitbewerber','Hausinterne Lösung'],['Entscheidung durch','Geschäftsführung']]},{name:'Schulungspaket',stage:'Gewonnen',amount:'9.500 €',close:tag(um(-200,9)),next:'',open:false,won:true,text:'',extra:[]}],
      cases:[{nr:'00041877',subject:'Export bricht bei großen Berichten ab',status:'In Arbeit',prio:'Hoch',at:um(-6,9)}],tasks:[{subject:'Referenzkunden aus dem Maschinenbau schicken',due:tag(um(-2,9))}],
      history:[{at:um(-16,10),subject:'Telefonat mit Petra Lindqvist',text:'Budget für das nächste Quartal ist angemeldet, aber noch nicht freigegeben. Sie will die IT früh dabeihaben.'},{at:um(-41,10),subject:'Workshop Anforderungen',text:'Drei Werke, 140 Berichtsempfänger. Wichtig: Werksleiter sehen nur ihr eigenes Werk.'}]},
    d2:{id:'d2',name:'Klinikverbund Nordheide',source:'demo',at:um(0,7,40),fehlt:[],adresse:'Am Stadtpark 3, 21337 Lüneburg',facts:[['Branche','Gesundheit'],['Mitarbeitende','4.100']],extra:[],contacts:[{name:'Dr. Selin Aydın',title:'Kaufmännische Leitung',email:'aydin@example.com',phone:'04131 555020'}],opps:[{name:'OP-Auslastung',stage:'Qualifizierung',amount:'120.000 €',close:tag(um(140,9)),next:'Datenschutz-Unterlagen liefern',open:true,text:'',extra:[]}],cases:[],tasks:[],history:[{at:um(-9,14),subject:'Erstgespräch',text:'Großes Interesse, aber jede Datenquelle muss durch den Datenschutz.'}]}};
  const leer={ende:'',segs:[],beob:[],transkript:'',notiz:null,ziel:''};
  const B={
    b1:{...leer,id:'b1',titel:'Angebot durchsprechen',at:bald.toISOString(),ort:K.d1.adresse,kunde:'d1',ziel:'Zusage für einen Test im Werk Süd'},
    b2:{...leer,id:'b2',titel:'Vorstellung OP-Auslastung',at:um(2,10,30),ort:K.d2.adresse,kunde:'d2'},
    b3:{...leer,id:'b3',titel:'Erstgespräch',at:um(-9,14),ort:K.d2.adresse,kunde:'d2',beob:[{at:um(-9,14,20),art:'Stimmung',text:'Dr. Aydın hat selbst nach Preisen gefragt'}],
      transkript:'Wir verlieren im Moment ungefähr zwei OP-Stunden am Tag, weil niemand die Auslastung im Blick hat. Bevor wir Daten freigeben, muss unser Datenschutz draufschauen. Können Sie uns die Unterlagen bis Ende der Woche schicken?',
      notiz:{text:'Der Klinikverbund verliert nach eigener Aussage etwa zwei OP-Stunden am Tag, weil die Auslastung nicht sichtbar ist. Vor jeder Datenfreigabe prüft der Datenschutz.',punkte:[{art:'Bedarf',text:'OP-Auslastung tagesaktuell sehen'},{art:'Einwand',text:'Datenfreigabe erst nach Prüfung durch den Datenschutz'}],schritte:[{text:'Datenschutz-Unterlagen schicken',seite:'wir',bis:tag(um(-5,9))}],mail:'Guten Tag Frau Dr. Aydın,\n\nvielen Dank für das Gespräch. Die Unterlagen für Ihren Datenschutz schicke ich Ihnen bis Ende der Woche.\n\nViele Grüße'}}};
  return{K,B};
}
