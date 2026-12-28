# Architektur

```
Browser (Next.js, PWA)
  ├─ Supabase Auth, Postgres, Storage   direkt, Zugriff regelt RLS
  └─ /api/*  (Vercel, Frankfurt)        Bearer-Token je Anfrage
        ├─ documents/analyze   → Anthropic
        ├─ community/translate → Anthropic
        ├─ billing/*           ↔ Stripe
        ├─ account/delete      → Supabase Admin
        └─ cron/daily          → Aufbewahrung, Resend
```

## Entscheidungen

- **Eine Datenschnittstelle, zwei Umsetzungen.** `Store` (`src/lib/store/types.ts`) wird von `SupabaseStore` und `DemoStore` erfüllt. Die Oberfläche kennt den Unterschied kaum. Eine native App kann dieselbe API und dieselben Tokens nutzen.
- **Token statt Cookies.** Die API erwartet `Authorization: Bearer`. Damit entfällt CSRF.
- **Die Datenbank setzt Regeln durch.** Eigentum, Tarifgrenzen, KI-Kontingent und Zwei-Faktor-Pflicht liegen in Postgres, nicht nur in der Oberfläche.
- **KI ohne Werkzeuge.** Ein Aufruf, ein Dokument, festes Ausgabeformat. Danach prüft `sanitizeAnalysis` Beträge, Daten und Längen.
- **Steuerregeln als Daten.** `src/lib/tax/rules.ts` je Jahr mit Version, Fristen und Quellen, `modelo210.ts` rechnet. Eine Erklärung merkt sich die Regelversion.

- **Gemeinschaften getrennt vom Privaten.** `/admin` hat eine eigene Navigation, `/app/community` zeigt Eigentümern ihr Konto. Keine Tabelle verbindet private Dokumente mit einer Anlage.
- **Import im Browser.** Excel und CSV werden lokal gelesen und geprüft, erst bestätigte Zeilen gehen an die Datenbank.

## Datenmodell

`profiles`, `subscriptions`, `properties`, `documents`, `tasks`, `expenses`, `tax_declarations`, `ai_usage`, `audit_log`. Jede Zeile gehört über `user_id` zu einem Konto. Gemeinschaften haben eigene Tabellen mit `community_id`, siehe [docs/COMMUNITIES.md](docs/COMMUNITIES.md). Dateien liegen im privaten Bucket `documents` unter `<user_id>/…`. Schema: `supabase/migrations/`.

## Ordner

- `src/app` Seiten und API, `src/components` Bausteine, `src/lib` Fachlogik ohne Server, `src/server` nur Server, `src/messages` Texte
- `tests/unit`, `tests/db`, `tests/e2e`; `tests/mock-anthropic.mjs` ersetzt die KI in Tests

## Externe Dienste

Supabase, Vercel, Anthropic, Stripe, Resend. Ohne Schlüssel startet die App als Demo; einzelne Funktionen melden, dass sie nicht eingerichtet sind.
