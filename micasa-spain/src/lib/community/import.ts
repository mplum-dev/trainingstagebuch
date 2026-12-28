import { parseAmount } from "@/lib/logic";
import { chargeKey, cents, originalKey, paymentKey } from "./ledger";
import type { Building, Charge, ImportKind, Ownership, Payment, Unit } from "./types";

export const MAX_ROWS = 5000;
export type Cell = string | number | Date | boolean | null | undefined;
export type Target = "unit" | "building" | "coefficient" | "owner" | "email" | "share" | "from" | "to" | "title" | "amount" | "date" | "reference";
export const TARGETS: Record<ImportKind, { key: Target; required?: boolean }[]> = {
  units: [{ key: "unit", required: true }, { key: "building" }, { key: "coefficient" }],
  owners: [{ key: "unit", required: true }, { key: "owner", required: true }, { key: "email" }, { key: "share" }, { key: "from" }, { key: "to" }],
  charges: [{ key: "unit", required: true }, { key: "title", required: true }, { key: "amount", required: true }, { key: "date", required: true }],
  balances: [{ key: "unit", required: true }, { key: "amount", required: true }, { key: "date", required: true }],
  payments: [{ key: "unit", required: true }, { key: "amount", required: true }, { key: "date", required: true }, { key: "reference" }],
};
const WORDS: Record<Target, string[]> = {
  unit: ["einheit", "wohnung", "apartment", "unit", "unidad", "piso", "vivienda", "finca", "inmueble", "propiedad", "apto"],
  building: ["gebaude", "block", "building", "edificio", "bloque", "escalera", "portal"],
  coefficient: ["miteigentum", "coeficiente", "coefficient", "cuota de participacion", "quote", "coef"],
  owner: ["eigentumer", "owner", "propietario", "titular", "name", "nombre"],
  email: ["email", "e-mail", "mail", "correo"],
  share: ["anteil", "share", "porcentaje", "participacion", "%"],
  from: ["von", "seit", "from", "desde", "alta"], to: ["bis", "until", "hasta", "baja"],
  title: ["bezeichnung", "titel", "concepto", "description", "title", "descripcion"],
  amount: ["betrag", "saldo", "offen", "amount", "importe", "balance", "pendiente", "deuda"],
  date: ["fallig", "datum", "date", "vencimiento", "fecha", "due", "stichtag"],
  reference: ["verwendungszweck", "referenz", "reference", "referencia", "concepto", "observaciones"],
};
const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/** Schlägt vor, welche Spalte wohin gehört. Jede Spalte wird höchstens einmal vergeben. */
export function guessMapping(kind: ImportKind, header: string[]): Partial<Record<Target, number>> {
  const h = header.map(plain), used = new Set<number>(), map: Partial<Record<Target, number>> = {};
  for (const exact of [true, false]) for (const { key } of TARGETS[kind]) {
    if (map[key] !== undefined) continue;
    const i = h.findIndex((x, n) => !used.has(n) && x && WORDS[key].some((w) => (exact ? x === w : x.includes(w))));
    if (i >= 0) { map[key] = i; used.add(i); }
  }
  return map;
}

/** CSV mit Semikolon, Komma oder Tabulator, Anführungszeichen und Zeilenumbrüchen im Feld */
export function parseCsv(text: string): string[][] {
  const s = text.replace(/^\ufeff/, ""), first = s.split(/\r?\n/, 1)[0];
  const sep = [";", "\t", ","].map((c) => [c, first.split(c).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = []; let row: string[] = [], cur = "", quoted = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) { if (c !== '"') cur += c; else if (s[i + 1] === '"') { cur += '"'; i++; } else quoted = false; }
    else if (c === '"' && !cur) quoted = true;
    else if (c === sep) { row.push(cur); cur = ""; }
    else if (c === "\n") { row.push(cur.replace(/\r$/, "")); rows.push(row); row = []; cur = ""; }
    else cur += c;
  }
  if (cur || row.length) { row.push(cur.replace(/\r$/, "")); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}
/** Excel speichert CSV oft in Windows-1252. Ist der Text kein gültiges UTF-8, wird so gelesen. */
export function decodeCsv(bytes: ArrayBuffer) {
  try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { return new TextDecoder("windows-1252").decode(bytes); }
}
export async function readTable(file: File): Promise<Cell[][]> {
  if (/\.xlsx$/i.test(file.name)) {
    const { readSheet } = await import("read-excel-file/browser");
    return ((await readSheet(file)) as Cell[][]).filter((r) => r.some((x) => x !== null && String(x).trim()));
  }
  if (/\.(csv|txt)$/i.test(file.name)) return parseCsv(decodeCsv(await file.arrayBuffer()));
  throw Object.assign(new Error("import_type"), { code: "import_type" });
}

/** Liest 31.12.2026, 31/12/2026, 2026-12-31 und Excel-Daten. Bei Schrägstrichen gilt Tag vor Monat. */
export function parseDay(v: Cell): string | null {
  if (v instanceof Date) return Number.isNaN(+v) ? null : v.toISOString().slice(0, 10);
  const s = String(v ?? "").trim(), iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/), eu = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2})$/);
  const [y, m, d] = iso ? [iso[1], iso[2], iso[3]] : eu ? [eu[3].length === 2 ? `20${eu[3]}` : eu[3], eu[2], eu[1]] : [];
  if (!y || !m || !d) return null;
  const out = `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`, t = new Date(out + "T00:00:00Z");
  return !Number.isNaN(+t) && t.toISOString().startsWith(out) ? out : null;
}
const text = (v: Cell) => String(v ?? "").trim();
/** Beträge mit Minus oder in Klammern sind keine gültigen Forderungen oder Zahlungen. */
const amountOf = (v: Cell) => (typeof v === "number" ? (Number.isFinite(v) ? cents(v) / 100 : null) : parseAmount(text(v)));
/** Anteile dürfen drei Nachkommastellen haben: 2,345 ist hier nie 2345. */
const decimalOf = (v: Cell) => { const n = typeof v === "number" ? v : Number(text(v).replace(/%$/, "").trim().replace(",", ".") || NaN); return Number.isFinite(n) ? n : null; };

export type RowError = "unit_missing" | "unit_unknown" | "owner_missing" | "email" | "share" | "coefficient" | "period" | "title_missing" | "amount" | "amount_zero" | "date" | "differs";
export type RowState = "new" | "duplicate" | "error";
export type Checked = { line: number; cells: string[]; state: RowState; error?: RowError; unitLabel: string; value?: Record<string, unknown> };
export type Existing = { units: Unit[]; buildings: Building[]; ownerships: Ownership[]; charges: Charge[]; payments: Payment[] };

/** Prüft jede Zeile einzeln. Fehlerhafte und schon vorhandene Zeilen werden nie übernommen. */
export function checkRows(kind: ImportKind, rows: Cell[][], map: Partial<Record<Target, number>>, have: Existing): Checked[] {
  const unitBy = new Map(have.units.map((u) => [plain(u.label), u])), seen = new Set<string>(), count = new Map<string, number>();
  const chargeBy = new Map(have.charges.map((c) => [c.source_key, c]));
  // Eine stornierte Buchung darf durch dieselbe Datei nicht wieder auftauchen.
  const payKeys = new Set(have.payments.map((p) => originalKey(p.source_key))), cancelled = new Set(have.charges.filter((c) => c.cancelled_at).map((c) => originalKey(c.source_key) + cents(c.amount)));
  const ownerKey = (u: string, n: string, e: string) => `${u}|${plain(n)}|${plain(e)}`;
  const ownerKeys = new Set(have.ownerships.map((o) => ownerKey(o.unit_id, o.owner_name, o.email)));
  return rows.map((r, i): Checked => {
    const get = (k: Target) => (map[k] === undefined ? undefined : r[map[k]!]);
    const unitLabel = text(get("unit")), row = { line: i + 2, unitLabel, cells: TARGETS[kind].map(({ key }) => { const v = get(key); return v instanceof Date ? (parseDay(v) ?? "") : text(v); }) };
    const bad = (error: RowError): Checked => ({ ...row, state: "error", error });
    const once = (key: string, known: boolean, value: Record<string, unknown>): Checked => { const dup = known || seen.has(key); seen.add(key); return { ...row, state: dup ? "duplicate" : "new", value }; };
    if (!unitLabel) return bad("unit_missing");
    if (kind === "units") {
      const raw = text(get("coefficient")), coefficient = raw ? decimalOf(get("coefficient")) : null;
      if (raw && !(coefficient! > 0 && coefficient! <= 100)) return bad("coefficient");
      return once(plain(unitLabel), unitBy.has(plain(unitLabel)), { label: unitLabel, building: text(get("building")), coefficient });
    }
    const unit = unitBy.get(plain(unitLabel));
    if (!unit) return bad("unit_unknown");
    if (kind === "owners") {
      const owner_name = text(get("owner")), email = text(get("email")).toLowerCase(), rawShare = text(get("share")), share = rawShare ? decimalOf(get("share")) : 100;
      if (!owner_name) return bad("owner_missing");
      if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return bad("email");
      if (!(share! > 0 && share! <= 100)) return bad("share");
      const valid_from = parseDay(get("from")), valid_to = parseDay(get("to"));
      if ((text(get("from")) && !valid_from) || (text(get("to")) && !valid_to)) return bad("date");
      if (valid_from && valid_to && valid_to < valid_from) return bad("period");
      const key = ownerKey(unit.id, owner_name, email);
      return once(key, ownerKeys.has(key), { unit_id: unit.id, owner_name, email, share_percent: share, valid_from, valid_to });
    }
    const amount = amountOf(get("amount")), day = parseDay(get("date"));
    if (amount === null || amount < 0) return bad("amount");
    if (amount === 0) return bad("amount_zero");
    if (!day) return bad("date");
    if (kind === "payments") {
      const reference = text(get("reference")).slice(0, 200), base = paymentKey(unit.id, day, amount, reference, 0), n = (count.get(base) ?? 0) + 1;
      count.set(base, n);
      const source_key = paymentKey(unit.id, day, amount, reference, n);
      return once(source_key, payKeys.has(source_key), { unit_id: unit.id, charge_id: null, amount, paid_on: day, reference, status: "confirmed", source_key });
    }
    const title = kind === "balances" ? "Saldo" : text(get("title")).slice(0, 160);
    if (!title) return bad("title_missing");
    const source_key = chargeKey(unit.id, title, day), old = chargeBy.get(source_key);
    if (old && cents(old.amount) !== cents(amount)) return bad("differs");
    return once(source_key, !!old || cancelled.has(source_key + cents(amount)), { unit_id: unit.id, kind: kind === "balances" ? "opening" : "regular", title, amount, due_date: day, source_key });
  });
}
