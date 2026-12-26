"""Baut aus index.html die installierbare Web-App in app/ und app.zip."""
import re,os,shutil,json,hashlib,sys
B=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));A=B+'/app';F=sys.argv[1]
shutil.rmtree(A,ignore_errors=True);os.makedirs(A+'/fonts');[shutil.copytree(B+'/'+x if os.path.isdir(B+'/'+x) else B+'/../'+x,A+'/'+x) for x in('img','modell')];shutil.copytree(B+'/src/icons',A+'/icons');shutil.copy(B+'/src/local.js',A)
s=open(B+'/index.html').read()
def r(a,b):
    global s;assert s.count(a)==1,(s.count(a),a[:80]);s=s.replace(a,b)
css=''
for fam,d,ws in(('Red Hat Text','red-hat-text',(400,500,600)),('Red Hat Display','red-hat-display',(700,800,900))):
    p=f'{F}/fontsource-{d}-6.0.0/package/';shutil.copy(p+'LICENSE',f'{A}/fonts/LICENSE-{d}.txt')
    for w in ws:
        n=f'{d}-latin-{w}-normal.woff2';shutil.copy(p+'files/'+n,A+'/fonts');css+=f"@font-face{{font-family:'{fam}';font-weight:{w};font-display:swap;src:url(fonts/{n})}}\n"
s=re.sub(r'<meta name="claude:search"[^>]*>\n','',s);s=re.sub(r'<link rel="stylesheet" href="https://fonts[^>]*>\n','',s)
r('initial-scale=1">','''initial-scale=1,viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="No Excuses"><meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="theme-color" content="#10122b"><meta name="description" content="Training mit dem, was du zu Hause hast">
<link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="icons/icon-180.png?v=4"><link rel="icon" href="icons/icon-192.png?v=4">
<script src="local.js"></script>''')
r('<style>\n','<style>\n'+css)
r('</style></head>','''#bk{height:calc(54px + env(safe-area-inset-top,0px));padding-top:env(safe-area-inset-top,0px)}.wrap{padding-left:max(16px,4vw,env(safe-area-inset-left,0px));padding-right:max(16px,4vw,env(safe-area-inset-right,0px))}
body:not([data-v=zuhause]) #inst{display:none}#inst{margin-top:26px;background:var(--soft);border-radius:12px;padding:14px 16px}
@media(max-width:759px){body{padding-bottom:calc(84px + env(safe-area-inset-bottom,0px))}#rest{bottom:calc(62px + env(safe-area-inset-bottom,0px))}#toast{bottom:calc(86px + env(safe-area-inset-bottom,0px))}body:has(#rest:not([hidden])) #toast{bottom:calc(134px + env(safe-area-inset-bottom,0px))}}
button{touch-action:manipulation}
</style></head>''')
r('</section></main>','</section><p id="inst" hidden>Zum Installieren unten in Safari auf Teilen tippen, dann „Zum Home-Bildschirm“. Trag deine Trainings erst in der installierten App ein, sie hat einen eigenen Speicher.</p></main>')
r('<div id="hl"></div></section>','<div id="hl"></div><div style="border-top:1.5px solid var(--line);padding-top:20px;display:grid;gap:10px"><h3>Sicherung</h3><p class="sm dim">Deine Daten liegen nur auf diesem Gerät. Löschst du die App, sind sie weg. Sichere sie ab und zu, zum Beispiel in iCloud Drive.</p><div class="row"><button id="bks">Sicherung erstellen</button><button id="bkl">Sicherung laden</button></div><input type="file" id="bkf" accept=".json,application/json" hidden><p id="bkm" class="sm" role="status"></p></div></section>')
r('Speichern ist in dieser Ansicht nicht möglich. Melde dich bei Claude an, sonst gehen Einträge beim Schließen verloren.','Speichern ist gerade nicht möglich, zum Beispiel im privaten Modus. Einträge gehen beim Schließen verloren.')
open(A+'/index.html','w').write(s)
json.dump({'name':'No gym. No excuses. Use what you have.','short_name':'No Excuses','lang':'de','id':'./','start_url':'./','scope':'./','display':'standalone','background_color':'#2f3bf0','theme_color':'#2f3bf0','icons':[{'src':f'icons/icon-{n}.png?v=4','sizes':f'{n}x{n}','type':'image/png','purpose':'any'} for n in(192,512)]+[{'src':'icons/icon-512.png?v=4','sizes':'512x512','type':'image/png','purpose':'maskable'}]},open(A+'/manifest.webmanifest','w'),ensure_ascii=False,indent=1)
fs=sorted(os.path.relpath(os.path.join(d,f),A) for d,_,x in os.walk(A) for f in x if not f.startswith('LICENSE') and not d.endswith('modell'))
h=hashlib.sha256(b''.join(open(A+'/'+f,'rb').read() for f in fs)).hexdigest()[:10]
open(A+'/sw.js','w').write(f"""const V='training-{h}',FILES={json.dumps(['./']+fs)};
addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(FILES.map(f=>new Request(f,{{cache:'reload'}})))).then(()=>skipWaiting())));
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('training-')&&x!=V&&x!='training-modell').map(x=>caches.delete(x)))).then(()=>clients.claim())));
addEventListener('fetch',e=>{{if(e.request.method!='GET'||new URL(e.request.url).origin!=location.origin)return;if(e.request.url.includes('/modell/')){{e.respondWith(caches.open('training-modell').then(async c=>{{const h=await c.match(e.request);if(h)return h;const r=await fetch(e.request);if(r.ok)await c.put(e.request,r.clone());return r}}));return}}e.respondWith(caches.open(V).then(c=>c.match(e.request,{{ignoreSearch:true}})).then(r=>r||fetch(e.request)))}});
""")
open(A+'/.nojekyll','w').close()
open(A+'/QUELLEN.txt','w').write('Übungszeichnungen: Everkinetic, https://github.com/everkinetic/data, CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/deed.de), zugeschnitten und freigestellt. Die bearbeiteten Bilder stehen unter derselben Lizenz.\nSchriften: Red Hat Text und Red Hat Display, SIL Open Font License, siehe fonts/.\nBilderkennung: TensorFlow.js und COCO-SSD, Google LLC, Apache License 2.0, siehe modell/LIZENZ.txt.\n')
if os.path.exists(B+'/trainingstagebuch-app.zip'):os.remove(B+'/trainingstagebuch-app.zip')
shutil.make_archive(B+'/trainingstagebuch-app','zip',A);print(len(fs),'Dateien',h)
