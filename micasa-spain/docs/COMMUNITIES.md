# Gemeinschaften und Hausverwaltungen

Erweitert MiCasa um Eigentümergemeinschaften. Die privaten Funktionen bleiben unverändert und getrennt. Die Verwaltung bleibt für die amtlichen Unterlagen verantwortlich; MiCasa ergänzt ihre Buchhaltung und ersetzt sie nicht.

## Stand

| Phase | Inhalt | Stand |
|---|---|---|
| 1 Grundlage | Mandanten, Rollen, Anlagen, Gebäude, Einheiten, Eigentümer mit Zeitraum, geprüfte Einladungen | gebaut, gegen lokales Supabase getestet |
| 2 Finanzen | Hausgeld, Sonderumlagen, Zahlungen, Import aus Excel und CSV, Salden, Kontoauszug als PDF, Haushalt | gebaut und getestet |
| 3 Austausch | Mitteilungen in drei Sprachen, geplant, mit Lesestand | gebaut, Übersetzung **nur mit nachgestellter KI getestet** |
| 3 Austausch | Dokumente der Gemeinschaft, Anfragen, Versand per E-Mail, Push, Versammlungen | **offen** |
| 4 Vertrieb | Abrechnung je Einheit, eigenes Erscheinungsbild, KI-Assistenten, WhatsApp Business | **offen** |

Für echte Gemeinschaften ist der Bereich ausgeschaltet. `NEXT_PUBLIC_COMMUNITY_LIVE=true` zeigt ihn an. Eine Hausverwaltung anlegen kann nur, wer in `platform_admins` steht; diese Zeile trägt man direkt in der Datenbank ein.

## Datenmodell

```
companies ─< communities ─< buildings ─< units ─< ownerships >─ Konto
                 │                          ├─< charges ─< payments
                 ├─< memberships >─ Konto   └─< payments
                 ├─< announcements ─< announcement_reads
                 ├─< budget_lines, community_expenses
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
| Protokoll | – | lesen | lesen | – | – |

Hausverwaltung, Verwalter und Plattform brauchen die Anmeldung in zwei Schritten. Ohne sie liefert die Datenbank keine Daten. Wer mehrere Rollen hat, bekommt die Rechte aller. Durchgesetzt wird das in Postgres, die Oberfläche blendet nur aus.

## Einladungen

Ein Code hat 256 Bit, gilt 14 Tage und einmal. Gespeichert wird nur sein Fingerabdruck. Annehmen kann ihn nur ein Konto mit genau der eingeladenen und bestätigten E-Mail-Adresse. Niemand kann eine Einheit selbst beanspruchen. Die Verwaltung verschickt den Link selbst.

## Vor der ersten echten Anlage

- Auftrag oder Beschluss der Gemeinschaft und Vertrag zur Auftragsverarbeitung
- Aufbewahrung und Löschung von Buchungen rechtlich festlegen; bis dahin gibt es dafür keinen Automatismus
- Prüfung der Rechte durch Dritte und Test mit dem Export der verwendeten Verwaltungssoftware
- Offene Punkte in [SECURITY.md](../SECURITY.md)

Nicht vorgesehen: Zahlungen auslösen, Geld verwahren, auf Bankkonten zugreifen, WhatsApp-Gruppen auslesen. Abstimmungen erst nach Prüfung des spanischen Rechts. Preise für Verwaltungen sind nicht festgelegt.
