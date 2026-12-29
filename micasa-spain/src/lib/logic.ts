import { SUPPORTED_YEARS, TAX_RULES } from "./tax/rules";
import type { Expense, ExpenseCategory, Locale, Property, Task, TaxDeclaration } from "./types";

const LANG: Record<Locale, string> = { de: "de-DE", en: "en-GB", es: "es-ES" };
export const money = (n: number, l: Locale, digits = 2) =>
  new Intl.NumberFormat(LANG[l], { style: "currency", currency: "EUR", minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: "always" as unknown as boolean }).format(n);
export const percent = (n: number, l: Locale) => new Intl.NumberFormat(LANG[l], { style: "percent", maximumFractionDigits: 2 }).format(n);
export const date = (iso: string, l: Locale, o: Intl.DateTimeFormatOptions = { day: "2-digit", month: "2-digit", year: "numeric" }) =>
  new Intl.DateTimeFormat(LANG[l], { ...o, timeZone: "UTC" }).format(new Date(iso.slice(0, 10) + "T00:00:00Z"));
export const monthName = (m: number, l: Locale, style: "short" | "long" | "narrow" = "short") =>
  new Intl.DateTimeFormat(LANG[l], { month: style, timeZone: "UTC" }).format(new Date(Date.UTC(2024, m, 1)));

/** Heutiges Datum in der Zeitzone des Geräts */
export function today(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export const addDays = (iso: string, n: number) => new Date(Date.parse(iso + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
export const daysUntil = (iso: string, now: string) => Math.round((Date.parse(iso + "T00:00:00Z") - Date.parse(now + "T00:00:00Z")) / 864e5);

/** Liest Zahlen mit deutschem oder englischem Trennzeichen. "1.234" gilt als Tausend, "1.23" als Dezimalzahl. */
export function parseAmount(raw: string): number | null {
  let s = raw.replace(/[€\s\u00a0'’]/g, "");
  if (!/^\d[\d.,]*$/.test(s)) return null;
  const comma = s.lastIndexOf(","), dot = s.lastIndexOf(".");
  if (comma >= 0 && dot >= 0) s = comma > dot ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  else if (/^\d{1,3}([.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, "");
  else s = s.replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export type Urgency = "overdue" | "urgent" | "soon" | "later" | "none";
export function urgency(t: Pick<Task, "due_date" | "remind_days">, now: string): Urgency {
  if (!t.due_date) return "none";
  const d = daysUntil(t.due_date, now);
  return d < 0 ? "overdue" : d <= 7 ? "urgent" : d <= Math.max(30, t.remind_days) ? "soon" : "later";
}
const ORDER: Urgency[] = ["overdue", "urgent", "soon", "later", "none"];
/** Offene Aufgaben: überfällige zuerst, dann nach Datum, bei gleichem Datum der höhere Betrag zuerst. */
export function prioritize(tasks: Task[], now: string): Task[] {
  return tasks.filter((t) => !t.done_at).sort((a, b) =>
    ORDER.indexOf(urgency(a, now)) - ORDER.indexOf(urgency(b, now)) ||
    (a.due_date ?? "9").localeCompare(b.due_date ?? "9") || (b.amount ?? 0) - (a.amount ?? 0) || a.title.localeCompare(b.title));
}
/** Aufgaben, an die jetzt erinnert werden soll */
export const dueReminders = (tasks: Task[], now: string) =>
  prioritize(tasks, now).filter((t) => t.due_date && daysUntil(t.due_date, now) <= t.remind_days);

export type Suggestion = { key: string; property: Property; year: number; due: string; opens: string };
/** Erkennt fehlende Steuererklärungen für Eigennutzung. Vorschläge werden erst nach Bestätigung zu Aufgaben. */
export function suggestDeclarations(properties: Property[], declarations: TaxDeclaration[], tasks: Task[], now: string): Suggestion[] {
  const out: Suggestion[] = [];
  for (const p of properties) {
    if (p.country !== "ES" || p.rental_status === "rented" || p.ownership_structure === "company") continue;
    for (const year of SUPPORTED_YEARS) {
      const { from, to } = TAX_RULES[year].ownUse;
      if (now > to || Number(now.slice(0, 4)) <= year) continue;
      if (p.purchase_date && p.purchase_date > `${year}-12-31`) continue;
      const key = `m210:${p.id}:${year}`;
      if (tasks.some((t) => t.source_key === key) || declarations.some((d) => d.property_id === p.id && d.tax_year === year && d.status === "filed")) continue;
      out.push({ key, property: p, year, due: to, opens: from });
    }
  }
  return out;
}

export function expenseSummary(expenses: Expense[], year: number) {
  const list = expenses.filter((e) => e.spent_on.startsWith(String(year)));
  const months = Array<number>(12).fill(0);
  const cats = new Map<ExpenseCategory, number>();
  let total = 0;
  for (const e of list) {
    months[Number(e.spent_on.slice(5, 7)) - 1] += e.amount;
    cats.set(e.category, (cats.get(e.category) ?? 0) + e.amount);
    total += e.amount;
  }
  return { list, months, total, categories: [...cats].sort((a, b) => b[1] - a[1]) };
}

/** CSV für Excel: Semikolon, Komma als Dezimalzeichen, Schutz vor Formeln in Textfeldern */
export function toCsv(rows: (string | number)[][]) {
  const cell = (v: string | number) => typeof v === "number" ? v.toFixed(2).replace(".", ",") : `"${v.replace(/^(?=[=+\-@\t\r])/, "'").replace(/"/g, '""')}"`;
  return "\ufeff" + rows.map((r) => r.map(cell).join(";")).join("\r\n");
}

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const fold = (line: string) => {
  const out: string[] = []; let cur = "";
  for (const ch of line) {
    if (new TextEncoder().encode(cur + ch).length > 73) { out.push(cur); cur = ""; }
    cur += ch;
  }
  return [...out, cur].join("\r\n ");
};
/** Kalenderdatei mit Erinnerung, damit Fristen auch bei geschlossener App ankommen */
export function toIcs(tasks: Task[], stamp = new Date()) {
  const now = stamp.toISOString().replace(/[-:]|\.\d+/g, "");
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Hausly//DE", ...tasks.filter((t) => t.due_date && !t.done_at).flatMap((t) => [
    "BEGIN:VEVENT", `UID:${t.id}@hausly`, `DTSTAMP:${now}`, `DTSTART;VALUE=DATE:${t.due_date!.replace(/-/g, "")}`,
    fold(`SUMMARY:${esc(t.title)}`), ...(t.notes ? [fold(`DESCRIPTION:${esc(t.notes)}`)] : []),
    "BEGIN:VALARM", "ACTION:DISPLAY", fold(`DESCRIPTION:${esc(t.title)}`), `TRIGGER:-P${t.remind_days}D`, "END:VALARM", "END:VEVENT",
  ]), "END:VCALENDAR", ""].join("\r\n");
}
