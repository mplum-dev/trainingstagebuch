import { describe, expect, it } from "vitest";
import { checkRows, decodeCsv, guessMapping, parseCsv, parseDay, type Existing } from "@/lib/community/import";
import { account, accounts, chargeKey, monthly, planFees, totals } from "@/lib/community/ledger";
import { demoCommunity } from "@/lib/community/demo-data";
import { ownerView } from "@/lib/community/context";
import { threads, unread } from "@/lib/community/messages";
import { buildReminder, debtors, lastReminder } from "@/lib/community/reminder";
import type { Charge, Ownership, Payment, Unit } from "@/lib/community/types";

const now = "2026-12-28";
const unit = (id: string, coefficient: number | null = null): Unit => ({ id, community_id: "c", building_id: null, label: id, coefficient });
const charge = (id: string, amount: number, due_date: string, x: Partial<Charge> = {}): Charge => ({ id, community_id: "c", unit_id: "u", kind: "regular", title: id, amount, due_date, source_key: chargeKey("u", id, due_date), cancelled_at: null, cancel_reason: null, ...x });
const pay = (amount: number, x: Partial<Payment> = {}): Payment => ({ id: crypto.randomUUID(), community_id: "c", unit_id: "u", charge_id: null, amount, paid_on: "2026-05-01", reference: "", status: "confirmed", source_key: crypto.randomUUID(), reversed_at: null, reverse_reason: null, ...x });
const quarters = ["2026-01-15", "2026-04-15", "2026-07-15", "2026-10-15", "2027-01-15"].map((d, i) => charge(`Q${i + 1}`, 450, d));

describe("Konto einer Einheit", () => {
  it("Beispiel aus der Vorgabe: 1.800 gefordert, 1.550 bezahlt, 250 offen", () => {
    const a = account(quarters, [pay(450), pay(450), pay(450), pay(200)], now);
    expect(a).toMatchObject({ outstanding: 250, received: 1550, credit: 0, next: { id: "Q5", open: 450 } });
    expect(a.charges.map((c) => c.status)).toEqual(["paid", "paid", "paid", "overdue", "due"]);
  });
  it("feste Zuordnung geht vor, der Überschuss tilgt die älteste Forderung", () => {
    const a = account(quarters.slice(0, 2), [pay(500, { charge_id: "Q2" })], now);
    expect(a.charges.map((c) => c.paid)).toEqual([50, 450]);
  });
  it("Zahlung in Prüfung zählt nicht als bezahlt", () => expect(account([quarters[0]], [pay(450, { status: "under_review" })], now)).toMatchObject({ outstanding: 450, received: 0, charges: [{ status: "review" }] }));
  it("Storniertes zählt nicht, Überzahlung bleibt Guthaben", () => {
    expect(account([charge("a", 10, "2026-01-01", { cancelled_at: now })], [], now).outstanding).toBe(0);
    expect(account([quarters[0]], [pay(450, { reversed_at: now })], now).outstanding).toBe(450);
    expect(account([quarters[0]], [pay(500)], now)).toMatchObject({ outstanding: 0, credit: 50 });
  });
  it("Teilzahlung vor Fälligkeit, ferne Rate, Cent genau", () => {
    expect(account([charge("a", 100, "2027-01-10"), charge("b", 100, "2027-06-10")], [pay(30)], now).charges.map((c) => c.status)).toEqual(["partial", "upcoming"]);
    expect(account([charge("a", 0.3, "2026-01-01")], [pay(0.1), pay(0.2)], now).outstanding).toBe(0);
  });
  it("Summen der Anlage", () => {
    const list = accounts([unit("u"), unit("v")], quarters, [pay(1550)], now);
    expect(totals(list, now)).toMatchObject({ units: 2, charged: 1800, received: 1550, outstanding: 250, debtors: 1, nextDue: "2027-01-15", rate: 1550 / 1800 });
    expect(monthly([pay(5)], (p) => p.paid_on, (p) => p.amount, 2026)[4]).toBe(5);
  });
});
describe("Hausgeld festlegen", () => {
  const base = { title: "Hausgeld 2027", year: 2027, rhythm: 3 as const, day: 15, kind: "regular" as const };
  it("verteilt nach Anteil auf den Cent genau", () => {
    const f = planFees({ ...base, basis: "total", amount: 1000, units: [unit("a", 1), unit("b", 1), unit("c", 1)] });
    expect(f).toHaveLength(12); expect(Math.round(f.reduce((s, x) => s + x.amount * 100, 0))).toBe(100000);
  });
  it("gleicher Betrag je Einheit, Rest in der letzten Rate", () => expect(planFees({ ...base, basis: "each", amount: 100.01, units: [unit("a")] }).map((x) => [x.due_date, x.amount])).toEqual([["2027-01-15", 25], ["2027-04-15", 25], ["2027-07-15", 25], ["2027-10-15", 25.01]]));
  it("ohne Anteile keine Verteilung", () => expect(() => planFees({ ...base, basis: "total", amount: 1, units: [unit("a", 1), unit("b")] })).toThrow("coefficient"));
});
describe("Import", () => {
  const have = (x: Partial<Existing> = {}): Existing => ({ units: [unit("634")], buildings: [], ownerships: [], charges: [], payments: [], ...x });
  const run = (kind: "payments" | "charges" | "owners" | "units", csv: string, h = have()) => { const [head, ...rows] = parseCsv(csv); return checkRows(kind, rows, guessMapping(kind, head), h); };
  it("liest Trennzeichen, Anführungszeichen und Windows-Umlaute", () => {
    expect(parseCsv('a;b\r\n"x;1";"sagt ""ja"""\n\n')).toEqual([["a", "b"], ["x;1", 'sagt "ja"']]);
    expect(decodeCsv(new Uint8Array([0xdc, 0x62]).buffer)).toBe("Üb");
  });
  it("erkennt deutsche und spanische Spalten", () => {
    expect(guessMapping("payments", ["Fecha", "Vivienda", "Concepto", "Importe"])).toEqual({ date: 0, unit: 1, reference: 2, amount: 3 });
    expect(guessMapping("owners", ["Einheit", "Eigentümer", "E-Mail", "Anteil"])).toEqual({ unit: 0, owner: 1, email: 2, share: 3 });
  });
  it("Datumsformate, Tag vor Monat, Unsinn abgelehnt", () => expect(["31.12.2026", "3/4/26", "2026-02-30", "x"].map(parseDay)).toEqual(["2026-12-31", "2026-04-03", null, null]));
  it("prüft Zeilen und benennt Fehler", () => {
    const r = run("payments", "Einheit;Datum;Betrag;Referenz\n634;01.02.2026;1.234,50;Q1\n999;01.02.2026;5;\n634;32.01.2026;5;\n634;01.02.2026;-5;\n634;01.02.2026;abc;\n;01.02.2026;5;");
    expect(r.map((x) => x.error ?? x.state)).toEqual(["new", "unit_unknown", "date", "amount", "amount", "unit_missing"]);
    expect(r[0].value).toMatchObject({ amount: 1234.5, paid_on: "2026-02-01" });
  });
  it("dieselbe Datei zweimal legt nichts doppelt an, echte Doppelzahlungen bleiben", () => {
    const csv = "Einheit;Datum;Betrag\n634;01.02.2026;50\n634;01.02.2026;50", first = run("payments", csv);
    expect(first.map((x) => x.state)).toEqual(["new", "new"]);
    const again = have({ payments: first.map((x) => pay(50, x.value as Partial<Payment>)) });
    expect(run("payments", csv, again).map((x) => x.state)).toEqual(["duplicate", "duplicate"]);
    const reversed = have({ payments: first.map((x) => pay(50, { reversed_at: now, source_key: `x:${crypto.randomUUID()}:${x.value!.source_key}` })) });
    expect(run("payments", csv, reversed).map((x) => x.state)).toEqual(["duplicate", "duplicate"]);
  });
  it("abweichender Betrag zur selben Forderung ist ein Fehler, keine zweite Forderung", () => {
    const key = chargeKey("634", "Q1", "2026-01-15"), h = have({ charges: [charge("Q1", 450, "2026-01-15", { source_key: key })] });
    expect(run("charges", "Einheit;Bezeichnung;Betrag;Fällig\n634;q1;450;15.01.2026\n634;Q1;460;15.01.2026", h).map((x) => x.error ?? x.state)).toEqual(["duplicate", "differs"]);
  });
  it("Anteile mit drei Nachkommastellen sind keine Tausender", () => expect(run("units", "Einheit;Miteigentumsanteil\nA1;2,345\nA2;2.345\nA3;0")[0].value).toMatchObject({ coefficient: 2.345 }));
});

describe("Zahlungserinnerung", () => {
  const owner = (x: Partial<Ownership> = {}): Ownership => ({ id: "o", community_id: "c", unit_id: "u", user_id: null, owner_name: "Eva Muster", email: "", locale: "de", share_percent: 100, valid_from: null, valid_to: null, ...x });
  const run = (charges: Charge[], payments: Payment[], ownerships = [owner()], day = now) => debtors({ units: [unit("u")], ownerships, charges, payments }, day);
  const place = { name: "Anlage", payment_info: "IBAN ES00" };
  it("nennt nur Überfälliges, mit Rest nach Teilzahlung", () => {
    const [d] = run(quarters, [pay(450), pay(450), pay(450), pay(200)]);
    expect(d).toMatchObject({ amount: 250, names: "Eva Muster", review: false }); expect(d.charges.map((c) => c.title)).toEqual(["Q4"]);
    const de = buildReminder(d, "de", place, "Verwaltung"), es = buildReminder(d, "es", place, "Verwaltung");
    expect(de.body).toMatch(/Q4, fällig am 15\.10\.2026: 250,00\s€/); expect(de.body).toContain("IBAN ES00"); expect(de.body).not.toContain("Zusammen"); expect(es.body).toMatch(/vencido el 15\/10\/2026/);
    for (const x of [de, es]) expect(x.subject + x.body).not.toMatch(/[{}]/);
  });
  it("heute fällig oder alles bezahlt: keine Erinnerung", () => { expect(run([charge("a", 10, now)], [])).toEqual([]); expect(run(quarters.slice(0, 1), [pay(450)])).toEqual([]); });
  it("Zahlung in Prüfung wird gekennzeichnet", () => expect(run(quarters.slice(0, 1), [pay(450, { status: "under_review" })])[0].review).toBe(true));
  it("Schulden des Vorbesitzers stehen nicht in der Nachricht an die neuen Eigentümer", () => {
    const change = [owner({ id: "alt", owner_name: "Alt", valid_to: "2026-06-30" }), owner({ id: "neu", owner_name: "Neu", valid_from: "2026-07-01" })];
    expect(run(quarters, [], change)[0]).toMatchObject({ names: "Neu", amount: 900 }); expect(run(quarters.slice(0, 2), [], change)).toEqual([]);
    expect(run(quarters, [], [change[0]]), "niemand zuständig").toEqual([]);
  });
  it("Pause nach der letzten Erinnerung", () => {
    const r = (released_at: string) => [{ id: "r", community_id: "c", unit_id: "u", locale: "de" as const, amount: 1, subject: "", body: "", released_at }];
    expect(lastReminder(r("2026-12-20T09:00:00Z"), "u", now)).toEqual({ at: "2026-12-20", recent: true }); expect(lastReminder(r("2026-12-01T09:00:00Z"), "u", now).recent).toBe(false); expect(lastReminder([], "u", now)).toEqual({ at: null, recent: false });
  });
  it("Die Demo ist an jedem Tag im Jahr stimmig", () => {
    for (let m = 1; m <= 12; m++) for (const day of ["01", "15", "28"]) { const at = `2027-${String(m).padStart(2, "0")}-${day}`, d = demoCommunity(at); expect(d.issues, at).toHaveLength(4); if (day !== "15") expect([d.payment_reminders.length, d.payment_notices.length], at).toEqual([1, 1]); }
  });
});

describe("Nachrichten", () => {
  const d = demoCommunity(now);
  it("ein Gespräch je Einheit und Person, neueste zuerst", () => {
    const list = threads(d, true);
    expect(list.map((x) => [x.unit.label, x.list.length, x.unread])).toEqual([["512", 1, 1], ["634", 2, 0]]);
    expect(unread(d, true)).toBe(1); expect(unread(d, false)).toBe(1);
  });
  it("Eigentümeransicht enthält nur das eigene Gespräch", () => {
    const mine = ownerView(d, "demo-owner").messages;
    expect(mine).toHaveLength(2); expect(mine.every((m) => m.owner_id === "demo-owner")).toBe(true); expect(ownerView(d, "fremd").messages).toEqual([]);
  });
});
