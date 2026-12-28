import { addDays, today } from "@/lib/logic";
import { chargeKey, paymentKey } from "./ledger";
import type { BudgetCategory, Charge, CommunityData, Payment } from "./types";

const uuid = (kind: number, n: number) => `00000000-0000-4000-8000-${String(kind).padStart(2, "0")}${String(n).padStart(10, "0")}`;
export const DEMO_USER = "demo-owner";
/** Name der Beispielanlage. Fürs öffentliche Repository neutral, für eine Vorführung per Umgebungsvariable änderbar. */
const NAME = process.env.NEXT_PUBLIC_DEMO_COMMUNITY || "Residencial Demo";

/** Frei erfunden: 48 Einheiten, Beträge und Mitteilungen. Kein Bezug zu echten Eigentümern oder Salden. */
export function demoCommunity(now = today()): CommunityData {
  const cid = uuid(10, 1), year = Number(now.slice(0, 4)), at = `${year}-01-05T09:00:00Z`;
  const community = { id: cid, company_id: uuid(11, 1), name: NAME, municipality: "Cala d’Or", payment_info: "Banco Ejemplo\nIBAN ES00 0000 0000 0000 0000 0000\nVerwendungszweck: Ihre Wohnungsnummer" };
  const buildings = [3, 4, 5, 6].map((b, i) => ({ id: uuid(12, i + 1), community_id: cid, name: `Edificio ${b}` }));
  // Die vier letzten Quartalstermine und der nächste
  const terms = [-2, -1, 0, 1].flatMap((d) => ["01", "04", "07", "10"].map((m) => `${year + d}-${m}-15`)), past = terms.filter((d) => d <= now).slice(-4), next = terms.find((d) => d > now)!;
  const units: CommunityData["units"] = [], ownerships: CommunityData["ownerships"] = [], charges: Charge[] = [], payments: Payment[] = [];
  let n = 0;
  for (const [bi, b] of [3, 4, 5, 6].entries()) for (const floor of [1, 2, 3]) for (const door of [1, 2, 3, 4]) {
    n++;
    const label = `${b}${floor}${door}`, unit = uuid(13, n), mine = label === "634", quarter = [360, 390, 420, 450][door - 1];
    units.push({ id: unit, community_id: cid, building_id: buildings[bi].id, label, coefficient: [1.8, 2, 2.2, 2.333333][door - 1] });
    ownerships.push({ id: uuid(14, n), community_id: cid, unit_id: unit, user_id: mine ? DEMO_USER : n % 3 ? `demo-${n}` : null, owner_name: `Demo-Eigentümer ${label}`, email: `eigentuemer${label}@example.com`, share_percent: 100, valid_from: null, valid_to: null });
    const add = (title: string, amount: number, due_date: string, kind: Charge["kind"]) => charges.push({ id: uuid(15, charges.length + 1), community_id: cid, unit_id: unit, kind, title, amount, due_date, source_key: chargeKey(unit, title, due_date), cancelled_at: null, cancel_reason: null });
    for (const d of [...past, next]) add(`Hausgeld ${d.slice(0, 4)}`, quarter, d, "regular");
    add("Sonderumlage Fassade", mine ? 640 : quarter + 190, addDays(now, 12), "extraordinary");
    past.forEach((d, i) => {
      const last = i === 3;
      // Wohnung 634 wie in der Vorgabe: 1.800 € gefordert, 1.550 € bezahlt, 250 € offen
      const amount = !last ? (n % 17 === 5 && i === 2 ? 0 : quarter) : mine ? 200 : n % 11 === 4 ? 0 : n % 13 === 6 ? 150 : quarter;
      const paid_on = [addDays(d, (n % 9) + 1), now].sort()[0], reference = `Wohnung ${label}`;
      if (amount) payments.push({ id: uuid(16, payments.length + 1), community_id: cid, unit_id: unit, charge_id: null, amount, paid_on, reference, status: last && n === 20 ? "under_review" : "confirmed", source_key: paymentKey(unit, paid_on, amount, reference), reversed_at: null, reverse_reason: null });
    });
  }
  const plan: [BudgetCategory, number, number][] = [["pool", 14500, 1190], ["garden", 12800, 1010], ["cleaning", 16200, 1340], ["energy", 9600, 870], ["insurance", 7200, 0], ["repairs", 11000, 760], ["administration", 9800, 810]];
  const text = (title: string, body: string) => ({ title, body });
  const announcements: CommunityData["announcements"] = [
    { id: uuid(17, 1), community_id: cid, category: "pool", source_locale: "es", ai_translated: false, publish_at: `${addDays(now, -2)}T08:00:00Z`, texts: {
      es: text("Mantenimiento de la piscina", "La piscina permanecerá cerrada dos días por trabajos de mantenimiento. Volverá a abrir con normalidad al terminar. Disculpen las molestias."),
      de: text("Wartung des Schwimmbads", "Das Schwimmbad bleibt wegen Wartungsarbeiten zwei Tage geschlossen. Danach ist es wieder wie gewohnt geöffnet. Wir bitten um Verständnis."),
      en: text("Swimming pool maintenance", "The pool will be closed for two days for maintenance. It will reopen as usual afterwards. We apologise for the inconvenience.") } },
    { id: uuid(17, 2), community_id: cid, category: "payment", source_locale: "es", ai_translated: false, publish_at: `${addDays(now, -9)}T08:00:00Z`, texts: {
      es: text("Derrama para la fachada", "La junta aprobó la reparación de la fachada. El importe de cada vivienda figura en su cuenta."),
      de: text("Sonderumlage für die Fassade", "Die Versammlung hat die Reparatur der Fassade beschlossen. Den Betrag für Ihre Wohnung finden Sie in Ihrem Konto."),
      en: text("Special assessment for the façade", "The owners’ meeting approved the façade repair. The amount for your apartment is shown in your account.") } },
    { id: uuid(17, 3), community_id: cid, category: "water", source_locale: "es", ai_translated: false, publish_at: `${addDays(now, 5)}T08:00:00Z`, texts: { es: text("Corte de agua", "El suministro de agua se interrumpirá por la mañana por una reparación.") } },
  ];
  const reads = ownerships.filter((o) => o.user_id && o.user_id !== DEMO_USER).slice(0, 19).map((o) => ({ announcement_id: uuid(17, 2), community_id: cid, user_id: o.user_id! }));
  return {
    community, company: { id: uuid(11, 1), name: "Administració Exemple", contact_email: "hola@example.com", contact_phone: "" }, role: "company_admin",
    buildings, units, ownerships, charges, payments, announcements, reads,
    budget_lines: plan.map(([category, planned], i) => ({ id: uuid(18, i + 1), community_id: cid, year, category, planned })),
    community_expenses: plan.flatMap(([category, , month], i) => Array.from({ length: Number(now.slice(5, 7)) }, (_, m) => ({ id: uuid(19, i * 12 + m + 1), community_id: cid, category, title: "Monatsrechnung (erfunden)", amount: Math.round(month * (0.85 + ((i * 5 + m * 7) % 10) / 33)), spent_on: `${year}-${String(m + 1).padStart(2, "0")}-01` })).filter((e) => e.amount > 0)),
    import_batches: [], invitations: [], audit: [{ id: 1, community_id: cid, action: "insert", entity: "communities", entity_id: cid, details: null, created_at: at }], totals: null,
    metrics: { invited: 41, activated: ownerships.filter((o) => o.user_id).length, active30: 24, statements: 37, reads: reads.length },
  };
}
