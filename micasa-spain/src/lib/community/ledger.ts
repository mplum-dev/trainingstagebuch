import { addDays } from "@/lib/logic";
import type { Charge, Payment, Unit } from "./types";

// Rechnet in Cent, damit sich nichts durch Rundung verschiebt.
export const cents = (n: number) => Math.round(n * 100);
const euro = (c: number) => c / 100;

export type ChargeStatus = "upcoming" | "due" | "partial" | "paid" | "overdue" | "review";
export type ChargeView = Charge & { paid: number; open: number; status: ChargeStatus };
export type Account = {
  charges: ChargeView[];
  /** Offen und bereits fällig, abzüglich Guthaben */
  outstanding: number;
  /** Bezahlt, aber noch keiner Forderung zugeordnet */
  credit: number;
  received: number;
  next: ChargeView | null;
};

/**
 * Konto einer Einheit. Zahlungen mit fester Zuordnung tilgen zuerst ihre Forderung, der Rest immer die älteste offene.
 * Nur bestätigte Zahlungen zählen. Zahlungen in Prüfung ändern nur die Anzeige des Status.
 */
export function account(charges: Charge[], payments: Payment[], now: string): Account {
  const list = charges.filter((c) => !c.cancelled_at).sort((a, b) => a.due_date.localeCompare(b.due_date) || a.source_key.localeCompare(b.source_key));
  const valid = payments.filter((p) => !p.reversed_at);
  const open = new Map(list.map((c) => [c.id, cents(c.amount)]));
  let rest = 0;
  for (const p of valid.filter((x) => x.status === "confirmed")) {
    const due = (p.charge_id && open.get(p.charge_id)) || 0, use = Math.min(due, cents(p.amount));
    if (use) open.set(p.charge_id!, due - use);
    rest += cents(p.amount) - use;
  }
  for (const c of list) { const use = Math.min(rest, open.get(c.id)!); open.set(c.id, open.get(c.id)! - use); rest -= use; }
  // Unklare Zahlungen: dieselbe Reihenfolge, aber nur als Hinweis
  const pinned = new Set(valid.filter((p) => p.status === "under_review" && p.charge_id).map((p) => p.charge_id));
  let pending = valid.reduce((s, p) => s + (p.status === "under_review" && !p.charge_id ? cents(p.amount) : 0), 0);
  const views = list.map((c): ChargeView => {
    const left = open.get(c.id)!, paid = cents(c.amount) - left;
    let review = left > 0 && pinned.has(c.id);
    if (left > 0 && !review && pending > 0) { review = true; pending -= left; }
    const status: ChargeStatus = left === 0 ? "paid" : review ? "review" : c.due_date < now ? "overdue" : paid > 0 ? "partial" : c.due_date <= addDays(now, 30) ? "due" : "upcoming";
    return { ...c, paid: euro(paid), open: euro(left), status };
  });
  const dueNow = views.filter((c) => c.due_date <= now).reduce((s, c) => s + cents(c.open), 0);
  return {
    charges: views, outstanding: euro(dueNow), credit: euro(rest),
    received: euro(valid.reduce((s, p) => s + (p.status === "confirmed" ? cents(p.amount) : 0), 0)),
    next: views.find((c) => c.open > 0 && c.due_date > now) ?? null,
  };
}

export type UnitAccount = Account & { unit: Unit };
export function accounts(units: Unit[], charges: Charge[], payments: Payment[], now: string): UnitAccount[] {
  const group = <X extends { unit_id: string }>(rows: X[]) => { const m = new Map<string, X[]>(); for (const r of rows) { const l = m.get(r.unit_id); if (l) l.push(r); else m.set(r.unit_id, [r]); } return m; };
  const c = group(charges), p = group(payments);
  return units.map((unit) => ({ unit, ...account(c.get(unit.id) ?? [], p.get(unit.id) ?? [], now) }));
}

export type Totals = { units: number; charged: number; received: number; outstanding: number; rate: number | null; nextDue: string | null; debtors: number };
export function totals(list: UnitAccount[], now: string): Totals {
  let charged = 0, received = 0, outstanding = 0, debtors = 0, settled = 0; let nextDue: string | null = null;
  for (const a of list) {
    for (const c of a.charges) if (c.due_date <= now) { charged += cents(c.amount); settled += cents(c.paid); }
    received += cents(a.received); outstanding += cents(a.outstanding); if (a.outstanding > 0) debtors++;
    if (a.next && (!nextDue || a.next.due_date < nextDue)) nextDue = a.next.due_date;
  }
  return { units: list.length, charged: euro(charged), received: euro(received), outstanding: euro(outstanding), debtors, nextDue, rate: charged ? settled / charged : null };
}

export const monthly = <X>(rows: X[], day: (x: X) => string, amount: (x: X) => number, year: number) => {
  const m = Array<number>(12).fill(0);
  for (const r of rows) if (day(r).startsWith(String(year))) m[Number(day(r).slice(5, 7)) - 1] += cents(amount(r));
  return m.map(euro);
};

export type FeePlan = { title: string; year: number; rhythm: 1 | 3 | 12; day: number; basis: "total" | "each"; amount: number; units: Unit[]; kind: Charge["kind"] };
/**
 * Erzeugt Forderungen. "total" verteilt den Jahresbetrag nach Miteigentumsanteil, "each" nimmt denselben Jahresbetrag je Einheit.
 * Rundungsreste kommen in die letzte Rate beziehungsweise auf die Einheiten mit dem größten Rest, die Summe stimmt immer auf den Cent.
 */
export function planFees(p: FeePlan): Pick<Charge, "unit_id" | "kind" | "title" | "amount" | "due_date" | "source_key">[] {
  const yearly = new Map<string, number>();
  if (p.basis === "each") for (const u of p.units) yearly.set(u.id, cents(p.amount));
  else {
    const sum = p.units.reduce((s, u) => s + (u.coefficient ?? 0), 0);
    if (!sum || p.units.some((u) => !u.coefficient)) throw new Error("coefficient");
    const total = cents(p.amount), exact = p.units.map((u) => ({ id: u.id, v: (total * u.coefficient!) / sum }));
    let left = total - exact.reduce((s, x) => s + Math.floor(x.v), 0);
    for (const x of exact.sort((a, b) => (b.v % 1) - (a.v % 1) || a.id.localeCompare(b.id))) yearly.set(x.id, Math.floor(x.v) + (left-- > 0 ? 1 : 0));
  }
  const parts = 12 / p.rhythm, out = [];
  for (const u of p.units) for (let i = 0; i < parts; i++) {
    const all = yearly.get(u.id)!, each = Math.floor(all / parts), amount = i === parts - 1 ? all - each * (parts - 1) : each;
    if (amount <= 0) continue;
    const month = String(i * p.rhythm + 1).padStart(2, "0"), due = `${p.year}-${month}-${String(p.day).padStart(2, "0")}`;
    out.push({ unit_id: u.id, kind: p.kind, title: p.title, amount: euro(amount), due_date: due, source_key: chargeKey(u.id, p.title, due) });
  }
  return out;
}
const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
/** Gleiche Einheit, Bezeichnung und Fälligkeit gelten als dieselbe Forderung, egal ob von Hand, aus dem Plan oder importiert. */
export const chargeKey = (unit: string, title: string, due: string) => `c:${unit}:${due}:${norm(title)}`;
/** Beim Stornieren stellt die Datenbank "x:<id>:" voran, damit der Schlüssel wieder frei ist. */
export const originalKey = (key: string) => (key.startsWith("x:") ? key.slice(39) : key);
/** n unterscheidet echte gleiche Zahlungen am selben Tag ohne Verwendungszweck. */
export const paymentKey = (unit: string, day: string, amount: number, reference: string, n = 1) => `p:${unit}:${day}:${cents(amount)}:${norm(reference)}:${n}`;
