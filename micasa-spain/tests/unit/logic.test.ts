import { describe, expect, it } from "vitest";
import { dueReminders, expenseSummary, money, parseAmount, prioritize, suggestDeclarations, toCsv, toIcs, urgency } from "@/lib/logic";
import { demoSnapshot } from "@/lib/store/demo-data";
import type { Task } from "@/lib/types";
import { LOCALES, messages } from "@/messages";

const task = (x: Partial<Task>): Task => ({ id: "1", property_id: null, document_id: null, title: "A", notes: "", category: "other", due_date: null, amount: null, remind_days: 14, source_key: null, done_at: null, created_at: "", ...x });

describe("Beträge", () => {
  it.each([["1.234,56", 1234.56], ["1,234.56", 1234.56], ["1234,5", 1234.5], ["12.50", 12.5], ["98.400", 98400], ["1.234.567", 1234567], ["285.000 €", 285000], ["0", 0]])("%s", (s, n) => expect(parseAmount(s)).toBe(n));
  it.each(["", "abc", "-5", "1,2,3", "12.34.5", "1e5"])("lehnt %j ab", (s) => expect(parseAmount(s)).toBeNull());
  it("zeigt Euro europäisch", () => { expect(money(1234.5, "de")).toBe("1.234,50\u00a0€"); expect(money(1234.5, "es")).toBe("1.234,50\u00a0€"); });
});
describe("Aufgaben", () => {
  const now = "2026-12-28";
  it("Dringlichkeit", () => expect(["2026-12-27", "2026-12-28", "2027-01-04", "2027-01-05", "2027-03-01", null].map((due_date) => urgency({ due_date, remind_days: 14 }, now))).toEqual(["overdue", "urgent", "urgent", "soon", "later", "none"]));
  it("Reihenfolge: überfällig, bald, ohne Termin; erledigte fehlen", () => {
    const list = [task({ title: "ohne" }), task({ title: "bald", due_date: "2026-12-30" }), task({ title: "alt", due_date: "2026-12-01" }), task({ title: "fertig", done_at: "x" }), task({ title: "bald teuer", due_date: "2026-12-30", amount: 9 })];
    expect(prioritize(list, now).map((t) => t.title)).toEqual(["alt", "bald teuer", "bald", "ohne"]);
  });
  it("erinnert erst im gewählten Zeitraum", () => expect(dueReminders([task({ due_date: "2027-01-11" }), task({ due_date: "2027-01-12" })], now)).toHaveLength(1));
});
describe("Vorschläge zu Modelo 210", () => {
  const s = demoSnapshot("2026-12-28");
  it("2025 ist bis Jahresende 2026 offen", () => expect(suggestDeclarations(s.properties, [], [], "2026-12-28").map((x) => x.year)).toEqual([2025]));
  it("2026 erscheint ab Januar 2027", () => expect(suggestDeclarations(s.properties, [], [], "2027-01-02")).toMatchObject([{ year: 2026, opens: "2027-04-01" }]));
  it("nicht vor dem Kauf, nicht doppelt, nicht bei Dauervermietung", () => {
    const p = s.properties[0], key = `m210:${p.id}:2025`;
    expect(suggestDeclarations([{ ...p, purchase_date: "2026-02-01" }], [], [], "2026-12-28")).toEqual([]);
    expect(suggestDeclarations([p], [], [task({ source_key: key })], "2026-12-28")).toEqual([]);
    expect(suggestDeclarations([{ ...p, rental_status: "rented" }], [], [], "2026-12-28")).toEqual([]);
  });
});
describe("Export", () => {
  it("CSV schützt vor Formeln", () => expect(toCsv([["=SUMME(A1)", 'Sag "Hallo"', 1234.5]])).toBe('\ufeff"\'=SUMME(A1)";"Sag ""Hallo""";1234,50'));
  it("Kalender: Sonderzeichen, Alarm, kurze Zeilen", () => {
    const ics = toIcs([task({ title: "Hausgeld; Müll, Äpfel " + "ü".repeat(80), due_date: "2027-01-05", remind_days: 7 }), task({ due_date: null })], new Date("2026-12-28T10:00:00Z"));
    expect(ics).toContain("DTSTART;VALUE=DATE:20270105"); expect(ics).toContain("TRIGGER:-P7D"); expect(ics).toContain("Hausgeld\\; Müll\\, Äpfel");
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    for (const l of ics.split("\r\n")) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
  });
  it("Summen je Monat und Kategorie passen zusammen", () => {
    const s = expenseSummary(demoSnapshot("2026-12-28").expenses, 2026), sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
    expect(sum(s.months)).toBeCloseTo(s.total); expect(sum(s.categories.map((c) => c[1]))).toBeCloseTo(s.total);
  });
});
it("Texte: jede Sprache gefüllt, gleiche Platzhalter", () => {
  const vars = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
  for (const [k, v] of Object.entries(messages)) {
    expect(v, k).toHaveLength(LOCALES.length);
    for (const s of v) { expect(s.trim(), k).not.toBe(""); expect(vars(s), k).toBe(vars(v[0])); }
  }
});
