# Steuerregeln und Quellen

Stand 28.12.2026. **Noch nicht von einer Steuerberatung abgenommen.** Alle Werte wurden an diesem Tag im Wortlaut der verlinkten amtlichen Seiten nachgelesen.

| Regel | Wert | Quelle |
|---|---|---|
| Nutzwert bei Eigennutzung | 2 % des Katasterwerts | [Instrucciones Modelo 210](https://sede.agenciatributaria.gob.es/Sede/todas-gestiones/impuestos-tasas/impuesto-sobre-renta-no-residentes/modelo-210-irnr______a-no-residentes-permanente_/instrucciones.html) |
| bei allgemeiner Neubewertung, wirksam ab 1.1.2012 | 1,1 % (2023 bis 2026) | Instrucciones; für 2026 [RDL 29/2026](https://www.boe.es/buscar/act.php?id=BOE-A-2026-20823) |
| ohne Katasterwert | 1,1 % auf 50 % des höheren Werts aus Kaufpreis und amtlich geprüftem Wert | Instrucciones |
| Steuersatz EU, Island, Norwegen, Liechtenstein | 19 % | [Tipos de gravamen](https://sede.agenciatributaria.gob.es/Sede/no-residentes/irnr-sin-establecimiento-permanente/tipos-gravamen-irnr-sin-establecimiento-permanente.html) |
| Steuersatz übrige Länder, auch Schweiz und Großbritannien | 24 % | ebenda |
| Ausgabenabzug bei Vermietung | nur Länder mit 19 % | [Inmuebles arrendados](https://sede.agenciatributaria.gob.es/Sede/no-residentes/irnr-sin-establecimiento-permanente/cuestiones-especificas-sobre-tributacion-inmuebles/rendimientos-inmuebles-arrendados.html) |
| Frist Eigennutzung bis Steuerjahr 2025 | ganzes Folgejahr, Lastschrift bis 23.12. | [Nota plazos](https://sede.agenciatributaria.gob.es/Sede/todas-gestiones/impuestos-tasas/impuesto-sobre-renta-no-residentes/modelo-210-irnr______a-no-residentes-permanente_/nota-modificaciones-plazos-presentacion-modelo-210.html) |
| Frist Eigennutzung 2026 | 1.4. bis 31.12.2027, Lastschrift bis 23.12. | [Orden HAC/623/2026](https://www.boe.es/eli/es/o/2026/06/12/hac623) |
| Frist Vermietung 2026, jährlich zusammengefasst, mit Zahlbetrag | 1.4. bis 20.4.2027 | ebenda, dazu [Orden EHA/3316/2010](https://www.boe.es/buscar/act.php?id=BOE-A-2010-19707) |
| Lastschrift dafür | 1.4. bis 15.4.2027 | ebenda |
| Frist Vermietung 2026 ohne Steuerbetrag | 1.1. bis 20.1.2027 | ebenda |
| Mieten jährlich zusammenfassen | für Mieten ab 2024 | Instrucciones, Nota plazos |

Die Berichtigung [BOE-A-2026-14499](https://www.boe.es/diario_boe/txt.php?id=BOE-A-2026-14499) ändert nur eine Feldposition im Modelo 296, keine Fristen.

## Begleitete Abgabe

`src/lib/tax/filing.ts` füllt die Feldwerte, `src/app/app/tax/filing/page.tsx` führt durch Formular, Zahlung und Nachweis. Quellen: Instrucciones, [Formas de presentación y pago](https://sede.agenciatributaria.gob.es/Sede/todas-gestiones/impuestos-tasas/impuesto-sobre-renta-no-residentes/modelo-210-irnr______a-no-residentes-permanente_/formas-presentacion-pago-modelo-210.html), die Bedienhilfen beider Formulare und Art. 14 der Orden EHA/3316/2010.

- Abgaben ab 1.1.2027 zeigen die neuen Felder (Tage, Anteil, Schlüssel der Katasterreferenz), auch für ältere Steuerjahre.
- Überweisung: Es zählt der Eingang. Zahlungskennung allein im Verwendungszweck, 30 Tage gültig, Konto nicht bei einer spanischen „entidad colaboradora“.
- Eigennutzung und Vermietung sind zwei Formulare. Für Mieten vor 2026 gibt es keine Anleitung.
- Die App sendet nichts ab. Steuernummern, Geburtsdaten und IBAN fragt sie nicht ab.
- Das amtliche Formular selbst wurde nicht ausgefüllt, nur die Anleitungen gelesen. Vor dem Livegang einmal bis „Validar declaración“ mit einer Steuerberatung durchspielen.
- Im amtlichen Beispiel 2 steht 125,60 €, rechnerisch sind es 125,609 €. Die App rundet auf 125,61 €. Die Rundung ist zu klären.

## Offene Fragen für die Steuerberatung

1. Ab 2027 gilt eine Staffel von 1,1 bis 3 %. Unklar ist, wie sie bei Nichtresidenten wirkt. 2027 ist deshalb gesperrt.
2. Rundung, Nebenräume mit eigener Katasterreferenz und Doppelbesteuerungsabkommen sind nicht abgebildet.
3. Zuschläge bei verspäteter Abgabe werden erwähnt, aber nicht berechnet.
4. Für Vermietung gibt es noch keinen automatischen Hinweis in der Übersicht, nur für Eigennutzung.
5. IBI und Müllgebühr: keine Termine hinterlegt, weil sie je Gemeinde und Jahr wechseln.
