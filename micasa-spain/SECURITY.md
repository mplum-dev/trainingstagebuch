# Sicherheit und Datenschutz

## Umgesetzt

- Row Level Security auf allen Tabellen, auch gegen das Verknüpfen fremder Datensätze
- Anmeldung in zwei Schritten (TOTP). Ist sie eingerichtet, liefert die Datenbank ohne zweiten Schritt keine Daten
- Privater Speicher, signierte Links mit 5 Minuten Laufzeit, erlaubte Dateitypen, 10 MB je Datei
- Geheime Schlüssel nur auf dem Server, `server-only` verhindert den Import in den Browser
- Content Security Policy mit Einmalcode, kein Einbetten in fremde Seiten
- Protokoll über Anlegen, Ändern und Löschen, ohne Inhalte. Nutzer können es nicht verändern
- Kontolöschung mit Dateien, Datenexport, wählbare Aufbewahrungsfrist
- Stripe-Webhook mit Signaturprüfung, Livemodus gesperrt

## KI und Dokumente

Dokumente gelten als nicht vertrauenswürdig. Der Aufruf hat keine Werkzeuge, kann also nichts auslösen. Die Systemanweisung verbietet, Anweisungen aus dem Dokument zu befolgen. Die Antwort muss einem festen Schema folgen und wird geprüft. Nichts wird ohne Bestätigung eingetragen. Ein manipuliertes Dokument kann trotzdem eine falsche Zusammenfassung erzeugen, deshalb stehen Zitat und Original daneben.

Übertragen wird das ganze Dokument, aber kein Name, keine E-Mail-Adresse und keine Kontodaten aus der App. Vorher ist eine Einwilligung nötig, die sich in den Einstellungen widerrufen lässt.

## Offen, vor echten Kundendaten zu klären

1. **KI-Verarbeitung außerhalb der EU.** Die Anthropic-API lässt sich nicht auf die EU festlegen, und das voreingestellte Modell verlangt 30 Tage Datenspeicherung. Möglich sind ein EU-Angebot über einen Cloud-Anbieter oder eine Rechtsgrundlage für die Übermittlung. Rechtlich prüfen lassen.
2. Verträge zur Auftragsverarbeitung und Datenschutz-Folgenabschätzung fehlen.
3. Dateigröße: Der Browser meldet sie, die Datenbank prüft nur diese Angabe gegen das Kontingent. Ein manipulierter Client könnte mehr belegen, höchstens 10 MB je Datei.
4. Keine Virenprüfung hochgeladener Dateien.
5. Kein externer Sicherheitstest.
6. Verschlüsselung im Ruhezustand kommt vom Hoster, nicht aus der App.
7. Der JSON-Export enthält keine Dateien, die lädt man einzeln.

Sicherheitslücken bitte nicht als öffentliches Issue melden, sondern über „Report a vulnerability“ im Repository. Diese Funktion muss dort noch eingeschaltet werden.
