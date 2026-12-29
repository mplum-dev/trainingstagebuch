import { addDays, today } from "@/lib/logic";
import { buildReminder, debtors } from "./reminder";
import { chargeKey, paymentKey } from "./ledger";
import type { BudgetCategory, Charge, CommunityData, IssueStatus, Payment, Place, Problem } from "./types";
import type { Locale } from "@/lib/types";

const uuid = (kind: number, n: number) => `00000000-0000-4000-8000-${String(kind).padStart(2, "0")}${String(n).padStart(10, "0")}`;
export const DEMO_USER = "demo-owner";
/** Name der Beispielanlage. Fürs öffentliche Repository neutral, für eine Vorführung per Umgebungsvariable änderbar. */
const NAME = process.env.NEXT_PUBLIC_DEMO_COMMUNITY || "Residencial Demo";

/** Frei erfunden: 48 Einheiten, Beträge und Mitteilungen. Kein Bezug zu echten Eigentümern oder Salden. */
export function demoCommunity(now = today()): CommunityData {
  const cid = uuid(10, 1), year = Number(now.slice(0, 4)), at = `${year}-01-05T09:00:00Z`;
  const community = { id: cid, company_id: uuid(11, 1), name: NAME, municipality: "Cala d’Or", country: "ES", payment_info: "Banco Ejemplo\nIBAN ES00 0000 0000 0000 0000 0000\nVerwendungszweck: Ihre Wohnungsnummer" };
  const buildings = [3, 4, 5, 6].map((b, i) => ({ id: uuid(12, i + 1), community_id: cid, name: `Edificio ${b}` }));
  // Die vier letzten Quartalstermine und der nächste
  const terms = [-2, -1, 0, 1].flatMap((d) => ["01", "04", "07", "10"].map((m) => `${year + d}-${m}-15`)), past = terms.filter((d) => d <= now).slice(-4), next = terms.find((d) => d > now)!;
  const units: CommunityData["units"] = [], ownerships: CommunityData["ownerships"] = [], charges: Charge[] = [], payments: Payment[] = [];
  let n = 0;
  for (const [bi, b] of [3, 4, 5, 6].entries()) for (const floor of [1, 2, 3]) for (const door of [1, 2, 3, 4]) {
    n++;
    const label = `${b}${floor}${door}`, unit = uuid(13, n), mine = label === "634", quarter = [360, 390, 420, 450][door - 1];
    units.push({ id: unit, community_id: cid, building_id: buildings[bi].id, label, coefficient: [1.8, 2, 2.2, 2.333333][door - 1] });
    ownerships.push({ id: uuid(14, n), community_id: cid, unit_id: unit, user_id: mine ? DEMO_USER : n % 3 ? `demo-${n}` : null, owner_name: `Demo-Eigentümer ${label}`, email: `eigentuemer${label}@example.com`, locale: mine ? "de" : (["es", "en", "de"] as const)[n % 3], share_percent: 100, valid_from: null, valid_to: null });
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
  const unitOf = (label: string) => units.find((u) => u.label === label)!, time = (d: number) => `${addDays(now, d)}T09:30:00Z`;
  const owing = debtors({ units, ownerships, charges, payments }, now), // An Fälligkeitstagen gibt es weniger Rückstände, dann fehlen die Beispiele.
    [late, told] = owing.filter((d) => d.unit.label !== "634" && !d.review);
  const company = { id: uuid(11, 1), name: "Administració Exemple", contact_email: "hola@example.com", contact_phone: "" };
  const payment_reminders: CommunityData["payment_reminders"] = !late ? [] : [{ id: uuid(20, 1), community_id: cid, unit_id: late.unit.id, locale: late.locale, amount: late.amount, ...buildReminder(late, late.locale, community, company.name), released_at: time(-20) }];
  const payment_notices: CommunityData["payment_notices"] = !told ? [] : [{ id: uuid(21, 1), community_id: cid, unit_id: told.unit.id, amount: told.amount, paid_on: addDays(now, -2), status: "open", created_at: time(-1) }];
  const issues: CommunityData["issues"] = [], issue_details: CommunityData["issue_details"] = [];
  const issue = (label: string, place: Place, problem: Problem, status: IssueStatus, day: number, locale: Locale, texts: Record<Locale, string>, reply: Partial<Record<Locale, string>> = {}) => {
    const id = uuid(22, issues.length + 1), unit = unitOf(label);
    issues.push({ id, community_id: cid, place, problem, status, reply_locale: Object.keys(reply).length ? "es" : null, reply, created_at: time(day), updated_at: time(status === "new" ? day : -1) });
    issue_details.push({ id, community_id: cid, unit_id: unit.id, user_id: label === "634" ? DEMO_USER : ownerships.find((o) => o.unit_id === unit.id)!.user_id, body: texts[locale], locale, texts, photo: false });
  };
  issue("512", "garden", "light", "new", -1, "en", { en: "Two lamps on the path to the parking area are out. It is very dark there in the evening.", es: "Dos lámparas del camino al aparcamiento no funcionan. Por la noche está muy oscuro.", de: "Zwei Lampen am Weg zum Parkplatz sind aus. Abends ist es dort sehr dunkel." });
  issue("634", "apartment", "leak", "new", -2, "de", { de: "An der Decke im Bad ist ein feuchter Fleck, der größer wird.", es: "En el techo del baño hay una mancha de humedad que va creciendo.", en: "There is a damp patch on the bathroom ceiling and it is getting bigger." });
  issue("423", "pool", "broken", "progress", -3, "de", { de: "Die Pumpe am Pool ist sehr laut und läuft nur noch kurz.", es: "La bomba de la piscina hace mucho ruido y se para enseguida.", en: "The pool pump is very loud and stops after a short time." },
    { es: "El técnico viene esta semana. La piscina sigue abierta.", de: "Der Techniker kommt diese Woche. Der Pool bleibt geöffnet.", en: "The technician is coming this week. The pool stays open." });
  issue("311", "elevator", "broken", "done", -12, "es", { es: "El ascensor se para en la segunda planta.", de: "Der Aufzug bleibt im zweiten Stock stehen.", en: "The lift gets stuck on the second floor." }, { es: "Reparado.", de: "Der Aufzug fährt wieder.", en: "The lift is working again." });
  const messages: CommunityData["messages"] = [];
  const say = (label: string, from_manager: boolean, at: string, locale: Locale, texts: Partial<Record<Locale, string>>, read = true) => {
    const unit = unitOf(label), owner_id = label === "634" ? DEMO_USER : ownerships.find((o) => o.unit_id === unit.id)!.user_id!;
    messages.push({ id: uuid(23, messages.length + 1), community_id: cid, unit_id: unit.id, owner_id, from_manager, body: texts[locale]!, locale, texts, created_at: at, read_at: read ? at : null });
  };
  say("634", false, `${addDays(now, -6)}T10:12:00Z`, "de", { de: "Guten Tag, wir kommen im nächsten Monat für zwei Wochen. Kann der Schlüssel für die Garage bis dahin nachgemacht werden?", es: "Hola, vamos el mes que viene dos semanas. ¿Se puede hacer una copia de la llave del garaje para entonces?", en: "Hello, we are coming for two weeks next month. Can the garage key be copied by then?" });
  say("634", true, `${addDays(now, -5)}T08:40:00Z`, "es", { es: "Claro. La copia estará lista esta semana y la puede recoger en nuestra oficina.", de: "Gern. Der Schlüssel ist diese Woche fertig, Sie können ihn in unserem Büro abholen.", en: "Of course. The copy will be ready this week and you can collect it at our office." }, false);
  say("512", false, `${addDays(now, -1)}T16:05:00Z`, "en", { en: "Hello, when is the next owners’ meeting? We would like to book our flights.", de: "Guten Tag, wann ist die nächste Eigentümerversammlung? Wir möchten unsere Flüge buchen.", es: "Hola, ¿cuándo es la próxima junta de propietarios? Queremos reservar los vuelos." }, false);
  const reads = ownerships.filter((o) => o.user_id && o.user_id !== DEMO_USER).slice(0, 19).map((o) => ({ announcement_id: uuid(17, 2), community_id: cid, user_id: o.user_id! }));
  return {
    community, company, role: "company_admin",
    buildings, units, ownerships, charges, payments, announcements, reads, payment_reminders, payment_notices, issues, issue_details, messages,
    budget_lines: plan.map(([category, planned], i) => ({ id: uuid(18, i + 1), community_id: cid, year, category, planned })),
    community_expenses: plan.flatMap(([category, , month], i) => Array.from({ length: Number(now.slice(5, 7)) }, (_, m) => ({ id: uuid(19, i * 12 + m + 1), community_id: cid, category, title: "Monatsrechnung (erfunden)", amount: Math.round(month * (0.85 + ((i * 5 + m * 7) % 10) / 33)), spent_on: `${year}-${String(m + 1).padStart(2, "0")}-01` })).filter((e) => e.amount > 0)),
    import_batches: [], invitations: [], audit: [{ id: 1, community_id: cid, action: "insert", entity: "communities", entity_id: cid, details: null, created_at: at }], totals: null,
    metrics: { invited: 41, activated: ownerships.filter((o) => o.user_id).length, active30: 24, statements: 37, reads: reads.length },
  };
}
