@AGENTS.md

# MiCasa Spain

- Oberfläche auf Deutsch in Sie-Form. Jeder Text steht in `src/messages/index.ts` oder `community.ts` als `[de, en, es]`; ein Test prüft Vollständigkeit und Platzhalter.
- Alle Daten laufen über `useData()`. Dahinter liegt die Schnittstelle `Store` mit `SupabaseStore` und `DemoStore`. Neue Funktionen in beiden umsetzen oder in der Demo offen als nicht verfügbar zeigen.
- Seiten und Layouts sind `.tsx`, Server-Routen und `proxy` sind `.ts`. Davon hängt der statische Demo-Build ab.
- Detailseiten nutzen `?id=` statt dynamischer Pfade, aus demselben Grund.
- Gemeinschaften laufen über `useCommunity()` und `CommunityStore`, ebenfalls mit zwei Umsetzungen. Rechte stehen in `docs/COMMUNITIES.md` und gehören in die Datenbank, nie nur in die Oberfläche.
- Buchungen nie ändern oder löschen, nur stornieren. Salden immer aus `ledger.ts`, nie speichern.
- Steuerregeln nur mit amtlicher Quelle ändern, Version in `rules.ts` erhöhen, `docs/TAX_SOURCES.md` nachziehen. Nie Sätze oder Fristen schätzen.
- KI-Ergebnisse sind Vorschläge. Aufgaben und Ausgaben entstehen erst nach Bestätigung.
- Tarifgrenzen stehen in `src/lib/plans.ts` und in der Datenbank. Immer beide ändern.
- Schemaänderungen als neue Migration, mit RLS und einem Test in `tests/db`.
- Farben nur über die Tokens in `globals.css`. Diagramme einfarbig, Zahlen auch als Text.
- Vor jedem Commit `npm run check`; bei Datenbank oder Oberfläche auch `test:db` und `test:e2e`.
- Keine echten Personen- oder Kundendaten in Tests, Demo oder Screenshots.
