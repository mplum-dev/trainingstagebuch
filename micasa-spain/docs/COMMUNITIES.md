# Gemeinschaften und Hausverwaltungen

Erweitert Hausly um Eigentümergemeinschaften. Die privaten Funktionen bleiben unverändert und getrennt. Die Verwaltung bleibt für die amtlichen Unterlagen verantwortlich; Hausly ergänzt ihre Buchhaltung und ersetzt sie nicht.

## Stand

| Phase | Inhalt | Stand |
|---|---|---|
| 1 Grundlage | Mandanten, Rollen, Anlagen, Gebäude, Einheiten, Eigentümer mit Zeitraum, geprüfte Einladungen | gebaut, gegen lokales Supabase getestet |
| 2 Finanzen | Hausgeld, Sonderumlagen, Zahlungen, Import aus Excel und CSV, Salden, Kontoauszug als PDF, Haushalt | gebaut und getestet |
| 3 Austausch | Mitteilungen in drei Sprachen, geplant, mit Lesestand | gebaut, Übersetzung **nur mit nachgestellter KI getestet** |
| 3 Austausch | Zahlungserinnerungen mit Freigabe, gemeldete Zahlungen, Schadensmeldungen mit Foto und Stand | gebaut, gegen lokales Supabase getestet, Versand macht die Verwaltung selbst |
| 3 Austausch | Direkte Nachrichten zwischen Eigentümer und Verwaltung | gebaut, gegen lokales Supabase getestet, ohne Benachrichtigung per E-Mail |
| 3 Austausch | Fragen und freigegebene Antworten, Suche nach Stichwörtern oder mit KI | gebaut, gegen lokales Supabase getestet, KI **nur mit nachgestellter KI getestet** |
| 3 Austausch | Dokumente der Gemeinschaft, Versand per E-Mail, Push, Versammlungen | **offen** |
| 4 Vertrieb | Abrechnung je Einheit, eigenes Erscheinungsbild, KI-Assistenten, WhatsApp Business | **offen** |

Für echte Gemeinschaften ist der Bereich ausgeschaltet. `NEXT_PUBLIC_COMMUNITY_LIVE=true` zeigt ihn an. Eine Hausverwaltung anlegen kann nur, wer in `platform_admins` steht; diese Zeile trägt man direkt in der Datenbank ein.

## Datenmodell

```
companies ─< communities ─< buildings ─< units ─< ownerships >─ Konto
                 │                          ├─< charges ─< payments
                 ├─< memberships >─ Konto   └─< payments
                 ├─< announcements ─< announcement_reads
                 ├─< budget_lines, community_expenses
                 ├─< payment_reminders, payment_notices (je Einheit)
                 ├─< issues ── issue_details (privat)
                 ├─< messages (je Einheit und Person)
                 └─< invitations, import_batches, community_activity, community_audit
```

- Jede Zeile trägt `community_id`. Zusammengesetzte Fremdschlüssel verhindern, dass eine Buchung auf die Einheit einer anderen Anlage zeigt.
- Eigentum hat Beginn und Ende. Nach einem Verkauf sehen alte und neue Eigentümer nur die Buchungen ihrer eigenen Zeit.
- Salden werden nicht gespeichert. `src/lib/community/ledger.ts` rechnet sie in Cent aus Forderungen und Zahlungen.
- Beträge lassen sich nicht ändern oder löschen, nur mit Grund stornieren. Eine Zahlung in Prüfung zählt nicht als bezahlt.
- `source_key` ist je Anlage eindeutig. Derselbe Import legt deshalb nichts doppelt an.

## Rollen

| | Plattform | Hausverwaltung | Verwalter der Anlage | Präsident | Eigentümer |
|---|---|---|---|---|---|
| Hausverwaltung anlegen | ja | – | – | – | – |
| Anlage anlegen | – | eigene | – | – | – |
| Verwalter einladen | – | ja | – | – | – |
| Präsident und Eigentümer einladen | – | ja | ja | – | – |
| Einheiten, Hausgeld, Zahlungen, Import | – | ja | ja | – | – |
| Einzelne Salden | – | alle | alle | – | nur eigene |
| Summen und Haushalt | – | ja | ja | lesen | – |
| Mitteilungen | – | schreiben | schreiben | lesen | lesen |
| Zahlungserinnerungen | – | freigeben | freigeben | – | nur eigene |
| „Ich habe überwiesen“ | – | erledigen | erledigen | – | für eigene Einheit |
| Schaden an Gemeinschaftsflächen | – | alles, antworten | alles, antworten | Ort, Art, Stand, Antwort | Ort, Art, Stand, Antwort |
| Schaden in der Wohnung, jede Beschreibung und jedes Foto | – | lesen | lesen | – | nur eigene |
| Nachrichten | – | lesen, schreiben | lesen, schreiben | – | nur das eigene Gespräch |
| Freigegebene Antworten | – | schreiben, auch für alle Anlagen der Firma | schreiben, nur für die eigene Anlage | lesen | lesen |
| Protokoll | – | lesen | lesen | – | – |

Hausverwaltung, Verwalter und Plattform brauchen die Anmeldung in zwei Schritten. Ohne sie liefert die Datenbank keine Daten. Wer mehrere Rollen hat, bekommt die Rechte aller. Durchgesetzt wird das in Postgres, die Oberfläche blendet nur aus.

## Zahlungserinnerungen

`src/lib/community/reminder.ts` füllt eine feste Vorlage in der Sprache des Eigentümers, ohne KI. Gerechnet wird nur die Zeit der heutigen Eigentümer, Rückstände von Vorbesitzern tauchen nicht auf. Die Verwaltung prüft jeden Text und gibt ihn frei, höchstens einmal je Einheit und Tag. Danach ist er unveränderlich. Automatisch geht nichts hinaus, und förmliche Mahnungen sind nicht vorgesehen. „Ich habe überwiesen“ ändert keinen Saldo; erst die Verwaltung bucht den Eingang.

## Schadensmeldungen

`issues` enthält, was bei Gemeinschaftsflächen alle sehen dürfen. Beschreibung, Foto, Einheit und Person liegen getrennt in `issue_details`. Angelegt wird beides nur über `report_issue`, höchstens zehnmal je Person und Tag. Fotos werden im Browser verkleinert und verlieren dabei Aufnahmeort und Kameradaten. Übersetzt wird erst, wenn die Verwaltung darauf tippt.

## Nachrichten

Ein Gespräch gehört zu einer Einheit und einer Person, Miteigentümer sehen es nicht. Der Wortlaut ist unveränderlich, die Verwaltung darf nur Übersetzungen eingegangener Nachrichten ablegen. „Gelesen“ setzt allein die Gegenseite über `read_messages`. Eigentümer schreiben höchstens 30 Nachrichten am Tag. Mit dem Konto einer Person verschwinden auch ihre Nachrichten. Wer in der Verwaltung geschrieben hat, wird nicht festgehalten.

## Fragen und Antworten

`answers` enthält nur, was die Verwaltung selbst schreibt und freigibt, höchstens 200 Einträge je Anlage. Fragen der Eigentümer werden nicht gespeichert. Aus einem Gespräch lässt sich ein Entwurf vorbereiten; freigeben geht erst, wenn jemand bestätigt hat, dass nichts Persönliches darin steht. Die Oberfläche weist auf gefundene Namen, Einheiten und Beträge hin, ersetzt das Lesen aber nicht.

Ablauf einer Frage: Notfälle, Schulden, Streit und Recht erkennt eine Wortliste (`gate`), sie gehen nie an die KI. Danach sucht die KI, wenn die Verwaltung sie eingeschaltet hat (`communities.ai_answers`, anfangs aus), sonst die Stichwortsuche. Die KI schreibt keine Antwort, sie nennt nur die Nummer eines freigegebenen Eintrags. Ist sie nicht erreichbar oder das Kontingent verbraucht (20 je Person und Tag, 300 je Anlage und Monat), übernimmt die Stichwortsuche. An die Verwaltung geht eine Frage erst, wenn die Person darauf tippt.

„Das hilft mir“ zählt je Person einmal. Wer geklickt hat, kann niemand lesen.

## Länder

Anlage und Immobilie haben ein Land (`src/lib/countries.ts`, nur Länder mit Euro). Es steuert zurzeit allein, ob die spanische Steuerhilfe erscheint. Regeln anderer Länder für Hausgeld, Versammlungen oder Steuern sind nicht hinterlegt.

## Einladungen

Ein Code hat 256 Bit, gilt 14 Tage und einmal. Gespeichert wird nur sein Fingerabdruck. Annehmen kann ihn nur ein Konto mit genau der eingeladenen und bestätigten E-Mail-Adresse. Niemand kann eine Einheit selbst beanspruchen. Die Verwaltung verschickt den Link selbst.

## Vor der ersten echten Anlage

- Auftrag oder Beschluss der Gemeinschaft und Vertrag zur Auftragsverarbeitung
- Aufbewahrung und Löschung von Buchungen rechtlich festlegen; bis dahin gibt es dafür keinen Automatismus
- Prüfung der Rechte durch Dritte und Test mit dem Export der verwendeten Verwaltungssoftware
- Offene Punkte in [SECURITY.md](../SECURITY.md)

Nicht vorgesehen: Zahlungen auslösen, Geld verwahren, auf Bankkonten zugreifen, WhatsApp-Gruppen auslesen. Abstimmungen erst nach Prüfung des spanischen Rechts. Preise für Verwaltungen sind nicht festgelegt.
