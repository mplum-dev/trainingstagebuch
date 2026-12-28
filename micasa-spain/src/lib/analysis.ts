import { z } from "zod";

const text = z.string();

// Schema für die Antwort der KI. Alles, was fehlen kann, darf null sein, damit nichts erfunden werden muss.
export const analysisSchema = z.object({
  readable: z.boolean(),
  title: text.describe("Kurzer Titel, höchstens 8 Wörter"),
  category: z.enum(["tax", "community", "insurance", "utilities", "contract", "invoice", "official", "other"]),
  sender: text.nullable(),
  summary: text.describe("Worum es geht, höchstens 60 Wörter, einfache Sprache"),
  translation: text.describe("Vollständige, sinngetreue Übersetzung des lesbaren Textes"),
  amounts: z.array(z.object({ label: text, value: z.number(), currency: text, quote: text.describe("Wörtliche Fundstelle im Original") })),
  deadlines: z.array(z.object({ label: text, date: text.nullable().describe("JJJJ-MM-TT, nur wenn das Datum im Dokument steht, sonst null"), quote: text })),
  obligations: z.array(text),
  next_steps: z.array(text),
  important_clauses: z.array(z.object({ title: text, explanation: text, quote: text })),
  warnings: z.array(text).describe("Betrugszeichen, Unleserliches, Unsicherheiten"),
  confidence: z.enum(["high", "medium", "low"]),
});
export type DocumentAnalysis = z.infer<typeof analysisSchema>;

export const isIsoDate = (s: unknown): s is string =>
  typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;

const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

/** Antwort der KI begrenzen: unmögliche Beträge und Daten verwerfen, Längen kappen. */
export function sanitizeAnalysis(a: DocumentAnalysis): DocumentAnalysis {
  return {
    ...a,
    title: cut(a.title.trim() || "Dokument", 120),
    sender: a.sender && cut(a.sender, 200),
    summary: cut(a.summary, 1000),
    translation: cut(a.translation, 60000),
    amounts: a.amounts.filter((x) => Number.isFinite(x.value) && x.value > 0 && x.value < 1e9).slice(0, 20)
      .map((x) => ({ label: cut(x.label, 150), value: Math.round(x.value * 100) / 100, currency: cut(x.currency, 8), quote: cut(x.quote, 400) })),
    deadlines: a.deadlines.slice(0, 20).map((x) => ({ label: cut(x.label, 150), date: isIsoDate(x.date) ? x.date : null, quote: cut(x.quote, 400) })),
    obligations: a.obligations.slice(0, 15).map((x) => cut(x, 400)),
    next_steps: a.next_steps.slice(0, 15).map((x) => cut(x, 400)),
    important_clauses: a.important_clauses.slice(0, 15).map((x) => ({ title: cut(x.title, 150), explanation: cut(x.explanation, 600), quote: cut(x.quote, 600) })),
    warnings: a.warnings.slice(0, 15).map((x) => cut(x, 400)),
  };
}
