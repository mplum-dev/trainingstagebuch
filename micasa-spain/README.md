# Hausly

Verbindet Eigentümer und Hausverwaltungen in Europa: Nachrichten, Schäden, Hausgeld, Fristen. Früher „MiCasa Spain“, deshalb heißt der Ordner noch so. Länder mit Euro, Oberfläche auf Deutsch, Englisch und Spanisch. Steuerhilfe gibt es nur für Spanien.

**Stand: MVP in Entwicklung.** Nicht für echte Kundendaten freigegeben. Was dafür fehlt, steht unten unter „Vor dem Livegang“.

## Was funktioniert

| Bereich | Stand |
|---|---|
| Startseite, Deutsch, Englisch, Spanisch, hell und dunkel | fertig |
| Konto, Passwort zurücksetzen, Anmeldung in zwei Schritten | fertig, gegen lokales Supabase getestet |
| Immobilien, Übersicht, Aufgaben, Kosten, CSV- und Kalenderexport | fertig |
| Dokumente in privatem Speicher | fertig, gegen lokales Supabase getestet |
| KI-Übersetzung und -Auswertung | programmiert, **nur mit nachgestellter KI getestet** |
| Modelo 210 in sieben Schritten, Eigennutzung und Vermietung | fertig als Schätzung, **nicht steuerlich abgenommen** |
| Begleitete Abgabe des Modelo 210 in sechs Schritten | fertig, **das amtliche Formular wurde noch nie ausgefüllt** |
| Verwaltung von Gemeinschaften: Einheiten, Hausgeld, Import, Mitteilungen, Zahlungserinnerungen, Schadensmeldungen, Nachrichten | in der Demo nutzbar, gegen lokales Supabase getestet, für echte Anlagen ausgeschaltet |
| Stripe-Abos | programmiert, **noch nie gegen Stripe ausgeführt** |
| Erinnerungen per E-Mail | Logik getestet, **Versand über Resend noch nie ausgeführt** |

Die Demo auf der Startseite läuft ohne Konto mit erfundenen Daten im Browser. Darin gibt es keine echte KI und keine Abos. Die gezeigte Auswertung ist von Hand geschrieben.

## Starten

Nur Demo, ohne Konten:

```bash
npm install
npm run dev          # http://localhost:3000
```

Mit echter Anmeldung, Datenbank und Speicher (braucht Docker):

```bash
npx supabase start   # zeigt URL und Schlüssel an
cp .env.example .env.local   # Werte eintragen
npm run dev
```

E-Mails landen lokal in Mailpit unter http://127.0.0.1:54324.

## Prüfen

```bash
npm run check        # Lint, Typen, Unit-Tests
npm run test:db      # Rechte, Grenzen, Speicher gegen lokales Supabase
npm run test:e2e     # Browser: Handy, iPad, Desktop
```

`test:db` und die echten Abläufe in `test:e2e` lesen `.env.test.local`: `TEST_SUPABASE_URL`, `TEST_SUPABASE_ANON_KEY`, `TEST_SUPABASE_SERVICE_KEY`, `TEST_DB_URL`. Ohne diese Datei werden sie übersprungen. Niemals ein echtes Projekt eintragen: die Tests legen Konten an und löschen sie.

## Veröffentlichen

1. **Supabase**: Projekt in einer EU-Region anlegen (z. B. Frankfurt), `npx supabase link`, `npx supabase db push`. Unter Authentication die Adresse der App als Site URL und Redirect URL eintragen, E-Mail-Bestätigung und TOTP einschalten, Mindestlänge 10, eigenen Mailversand hinterlegen.
2. **Vercel**: Repository verbinden, Root Directory `micasa-spain`, Variablen aus `.env.example` setzen. `vercel.json` legt Frankfurt und den täglichen Lauf um 06:20 UTC fest.
3. **Stripe (Testmodus)**: zwei Monatspreise anlegen und eintragen, Kundenportal einschalten, Webhook auf `/api/billing/webhook` mit `checkout.session.completed` und `customer.subscription.*`.
4. **Resend**: Domain bestätigen, Schlüssel und Absender eintragen.

Nur die Demo als statische Dateien, etwa für GitHub Pages:

```bash
NEXT_PUBLIC_BASE_PATH=/trainingstagebuch/hausly npm run build:demo   # Ergebnis in .next-demo
```

Der Demo-Build überschreibt auch `.next`. Danach vor `npm start` erneut `npm run build` ausführen.

`NEXT_PUBLIC_DEMO_COMMUNITY` ändert den Namen der Beispielanlage.

## Vor dem Livegang

- Steuerberatung prüft die Regeln, siehe [docs/TAX_SOURCES.md](docs/TAX_SOURCES.md)
- Impressum, Datenschutzerklärung, AGB und Widerruf; `/legal` ist nur ein Platzhalter
- Auftragsverarbeitung mit Supabase, Vercel, Anthropic, Stripe und Resend, dazu Datenschutz-Folgenabschätzung
- Offene Punkte in [SECURITY.md](SECURITY.md)
- Echter Test mit KI, Stripe und E-Mail, mit erfundenen Dokumenten
- Kontingente und Preise mit den tatsächlichen KI-Kosten abgleichen; die Zahlen in `src/lib/plans.ts` sind Annahmen

Weitere Unterlagen: [Produkt](docs/PRD.md), [Gemeinschaften](docs/COMMUNITIES.md), [Architektur](ARCHITECTURE.md), [Fahrplan](ROADMAP.md).

Schrift: Instrument Sans, SIL Open Font License. Zeichnungen und Beispielbrief sind eigene, erfundene Inhalte. Die Fotos der Apartmentanlage stammen vom Projektinhaber; Aufnahmedaten sind entfernt.
