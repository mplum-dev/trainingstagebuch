# No gym. No excuses. Use what you have.

Training für zu Hause, mit Gym- und Aktivitäten-Tracker, als installierbare Web-App. Läuft offline, alle Daten bleiben auf dem Gerät. Nur für den Bitcoin-Kurs in der Leiste ganz oben fragt die App CoinGecko oder Kraken ab. Eine eingetragene Bitcoin-Menge wird dabei nicht übertragen.

## Installieren (iPhone)

1. GitHub Pages einschalten: Settings > Pages > Branch `main`, Ordner `/ (root)`, Save.
2. Die Adresse in Safari öffnen, dann Teilen > Zum Home-Bildschirm.

## Aufbau

- Im Hauptordner liegt die fertige App (erzeugt, nicht von Hand ändern).
- `quelle/index.html` und `quelle/src/` sind der Quelltext. `python3 quelle/src/build.py <Schriftenordner>` baut die App nach `quelle/app/`; der Schriftenordner enthält die entpackten npm-Pakete `@fontsource/barlow` und `@fontsource/barlow-semi-condensed` 6.0.0 als `fontsource-barlow-6.0.0/` und `fontsource-barlow-semi-condensed-6.0.0/`. Den Inhalt danach in den Hauptordner kopieren.

Bild-, Schrift- und Modelllizenzen: siehe `QUELLEN.txt`.

## Tagescoach

Im Ordner `tagescoach/` liegt eine eigene, unabhängige App: Sie fragt morgens Schlaf, Energie, Arbeit und Termine ab und schlägt daraus Pausen, Feierabend, Sport und Schlafenszeit vor. Kein Build nötig. Die Regeln stehen in `tagescoach/plan.js`, die Daten bleiben auf dem Gerät. Über GitHub Pages ist sie unter `…/tagescoach/` erreichbar.

## Rotkehlchen

Im Ordner `rotkehlchen/` liegt eine eigene Zyklus-App: Jahres- und Monatskalender, Vorhersage von Periode und Eisprung, Tageseinträge (Blutung, Sex, Beschwerden, Stimmung, Temperatur, Tests), Analyse mit Mustern, Praxisbericht und Teilen mit dem Partner. Kein Build nötig. Die Rechenregeln stehen in `rotkehlchen/logic.js`. Einträge bleiben auf dem Gerät und lassen sich mit einem Code verschlüsseln, eine Content Security Policy sperrt Verbindungen zu fremden Servern. Die App ist kein Verhütungsmittel. Schrift: Bricolage Grotesque, SIL Open Font License.

## Vorfahrt

Im Ordner `vorfahrt/` liegt eine eigene App für Kundenbesuche im Vertrieb. Vorher: Termine der nächsten 14 Tage und Kundendaten aus Salesforce aufs Gerät laden (oder einen Bericht als CSV importieren), offline lesen oder vorlesen lassen. Vor Ort: Beobachtungen festhalten, Gespräch aufnehmen. Danach: transkribieren, Notizen erstellen, Protokoll und Aufgaben nach Bestätigung an Salesforce übergeben. Kein Build nötig. Mit Demodaten lässt sich alles ohne Zugang ansehen.

- Daten und Aufnahmen liegen mit einem Code verschlüsselt auf dem Gerät. Eine Content Security Policy erlaubt nur Verbindungen zu Salesforce, Anthropic und OpenAI.
- Salesforce braucht einmalig eine External Client App und eine CORS-Freigabe. Die Anleitung mit den passenden Adressen steht in der App unter Einstellungen.
- Automatische Notizen brauchen eigene Schlüssel: OpenAI für das Transkript (`gpt-transcribe`), Claude für die Notizen.
- `logic.js` enthält die Regeln, `app.js` Speicher, Schnittstellen und Oberfläche. `claude-sdk.js` ist das gebündelte Paket `@anthropic-ai/sdk` 1.25.0 (Lizenz liegt daneben). Schrift: Barlow, SIL Open Font License.

## Restezauber

Im Ordner `restezauber/` liegt eine eigene Koch-App: Kühlschrank fotografieren oder ansagen, was noch da ist, vier kreative Gerichte bekommen, dann Schritt für Schritt kochen, mit Sprachbefehlen, Vorlesen und Timern. Rückfragen zum Rezept gehen per Sprache, Text oder Foto. Kein Build nötig.

- Derselbe Code läuft auf zwei Wegen. Als Seite in Claude (Artefakt) antwortet Claude über das Konto des Betrachters, ohne Schlüssel. Als Web-App über GitHub Pages (`…/restezauber/`) braucht sie einen eigenen Claude-Schlüssel, der unverschlüsselt im Browser liegt.
- Fürs Artefakt den Block zwischen `<!--pwa-->` und `<!--/pwa-->` aus `index.html` entfernen und mit `style.css`, `logic.js`, `app.js` und `gabarito.woff2` veröffentlichen.
- `logic.js` enthält Sprachbefehle, Zutatenerkennung und Prüfung der Antworten, `app.js` alles Übrige. Spracherkennung macht der Browser (Safari, Chrome), im Artefakt das Diktat von Claude.
- `claude-sdk.js` ist das gebündelte Paket `@anthropic-ai/sdk` 1.25.0 (Lizenz liegt daneben). Schrift: Gabarito, SIL Open Font License.
