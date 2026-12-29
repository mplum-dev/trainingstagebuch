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
  const community = { id: cid, company_id: uuid(11, 1), name: NAME, municipality: "Cala d’Or", country: "ES", payment_info: "Banco Ejemplo\nIBAN ES00 0000 0000 0000 0000 0000\nVerwendungszweck: Ihre Wohnungsnummer", ai_answers: false };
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
  const company = { id: uuid(11, 1), name: "Administració Exemple", contact_email: "hola@example.com", contact_phone: "+34 000 000 000" };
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
  // Frage und Antwort auf Deutsch, Englisch, Spanisch, dazu wie oft sie geholfen hat. Alles erfunden.
  const faq: [string, string, string, string, string, string, number][] = [
    ["Wann ist der Pool geöffnet?", "Von April bis Oktober täglich von 9 bis 21 Uhr. Kinder unter 12 Jahren bitte nur mit Begleitung.", "When is the pool open?", "From April to October, every day from 9 am to 9 pm. Children under 12 only with an adult, please.", "¿Qué horario tiene la piscina?", "De abril a octubre, todos los días de 9 a 21 horas. Los menores de 12 años, siempre acompañados.", 14],
    ["Wohin mit dem Müll?", "Die Container stehen neben der Einfahrt zur Garage. Gelb ist für Verpackungen, Blau für Papier, Grün für Glas, Grau für Restmüll.", "Where do I put my rubbish?", "The bins are next to the garage entrance. Yellow is for packaging, blue for paper, green for glass, grey for general waste.", "¿Dónde se tira la basura?", "Los contenedores están junto a la entrada del garaje. Amarillo para envases, azul para papel, verde para vidrio y gris para el resto.", 9],
    ["Wie bekomme ich einen zusätzlichen Schlüssel?", "Schreiben Sie uns, für welche Tür Sie den Schlüssel brauchen. Die Kopie ist nach etwa einer Woche in unserem Büro abholbereit.", "How do I get an extra key?", "Write to us and say which door you need the key for. The copy will be ready at our office after about a week.", "¿Cómo consigo una llave adicional?", "Escríbanos e indique para qué puerta la necesita. La copia estará lista en nuestra oficina en una semana, más o menos.", 6],
    ["Wo darf ich parken?", "Jede Wohnung hat einen Stellplatz mit ihrer Nummer. Gäste parken auf den drei Plätzen vor dem Eingang.", "Where can I park?", "Each apartment has a parking space with its number. Guests can use the three spaces in front of the entrance.", "¿Dónde puedo aparcar?", "Cada vivienda tiene una plaza de aparcamiento con su número. Las visitas usan las tres plazas delante de la entrada.", 7],
    ["Welche Ruhezeiten gelten?", "Bitte halten Sie von 14 bis 16 Uhr und von 22 bis 8 Uhr Ruhe, auch am Pool und auf den Terrassen.", "What are the quiet hours?", "Please keep quiet from 2 to 4 pm and from 10 pm to 8 am, including by the pool and on the terraces.", "¿Cuál es el horario de silencio?", "Rogamos silencio de 14 a 16 y de 22 a 8 horas, también en la piscina y en las terrazas.", 5],
    ["Darf ich in meiner Wohnung umbauen?", "Arbeiten in der Wohnung melden Sie uns bitte zwei Wochen vorher. Fassade, Fenster und tragende Wände dürfen Sie nur nach Zustimmung verändern.", "Can I renovate my apartment?", "Please tell us about work in your apartment two weeks in advance. Changes to the façade, windows and load-bearing walls need approval first.", "¿Puedo hacer obras en mi vivienda?", "Avísenos de las obras en su vivienda con dos semanas de antelación. Los cambios en fachada, ventanas y muros de carga necesitan autorización.", 3],
    ["Wie zahle ich das Hausgeld?", "Per Überweisung. Bankverbindung und Verwendungszweck stehen in Hausly unter Anlage, im Abschnitt „So zahlen Sie“.", "How do I pay my community fees?", "By bank transfer. The bank details and reference are in Hausly under Community, in the section on how to pay.", "¿Cómo pago la cuota de la comunidad?", "Por transferencia. Los datos bancarios y el concepto están en Hausly, en Comunidad, en el apartado sobre cómo pagar.", 8],
    ["Wie bekomme ich das WLAN am Pool?", "Das Netz heißt „Residencial Demo“. Das Passwort hängt am Schwarzen Brett im Eingang.", "How do I use the Wi-Fi by the pool?", "The network is called “Residencial Demo”. The password is on the notice board in the entrance hall.", "¿Cómo me conecto al wifi de la piscina?", "La red se llama «Residencial Demo». La contraseña está en el tablón de la entrada.", 4],
    ["Sind Haustiere erlaubt?", "Ja. Hunde bitte in der Anlage an der Leine führen und nicht mit an den Pool nehmen.", "Are pets allowed?", "Yes. Please keep dogs on a lead within the community and don't take them to the pool.", "¿Se admiten mascotas?", "Sí. Lleve a los perros con correa dentro de la comunidad y no los lleve a la piscina.", 2],
    ["Darf ich am Balkon eine Markise anbringen?", "Ja, in Beige wie bei den anderen Wohnungen. Den genauen Farbton nennen wir Ihnen gern vor der Bestellung.", "Can I put up an awning on my balcony?", "Yes, in beige like the other apartments. We are happy to give you the exact shade before you order.", "¿Puedo poner un toldo en el balcón?", "Sí, en beige como en las demás viviendas. Le indicamos el tono exacto antes de que lo encargue.", 2],
    ["Wie melde ich Handwerker oder Lieferungen an?", "Schreiben Sie uns Tag und Uhrzeit. Unser Hausmeister öffnet dann das Tor.", "How do I announce tradespeople or deliveries?", "Send us the day and time. Our caretaker will then open the gate.", "¿Cómo aviso de un técnico o una entrega?", "Escríbanos el día y la hora. Nuestro conserje abrirá la puerta de entrada.", 3],
    ["Wann kommt der Gärtner?", "Montags und donnerstags am Vormittag. Bitte lassen Sie dann keine Sachen auf dem Rasen liegen.", "When does the gardener come?", "On Monday and Thursday mornings. Please don't leave anything on the lawn then.", "¿Cuándo viene el jardinero?", "Los lunes y jueves por la mañana. No deje cosas en el césped esos días.", 1],
  ];
  const answers: CommunityData["answers"] = faq.map(([dq, da, eq, ea, sq, sa, helped], i) => ({ id: uuid(24, i + 1), community_id: cid, company_wide: false, source_locale: "es", texts: { es: text(sq, sa), de: text(dq, da), en: text(eq, ea) }, ai_translated: false, published: true, helped, updated_at: time(-60 + i * 4) }));
  const reads = ownerships.filter((o) => o.user_id && o.user_id !== DEMO_USER).slice(0, 19).map((o) => ({ announcement_id: uuid(17, 2), community_id: cid, user_id: o.user_id! }));
  return {
    community, company, role: "company_admin",
    buildings, units, ownerships, charges, payments, announcements, reads, payment_reminders, payment_notices, issues, issue_details, messages, answers,
    budget_lines: plan.map(([category, planned], i) => ({ id: uuid(18, i + 1), community_id: cid, year, category, planned })),
    community_expenses: plan.flatMap(([category, , month], i) => Array.from({ length: Number(now.slice(5, 7)) }, (_, m) => ({ id: uuid(19, i * 12 + m + 1), community_id: cid, category, title: "Monatsrechnung (erfunden)", amount: Math.round(month * (0.85 + ((i * 5 + m * 7) % 10) / 33)), spent_on: `${year}-${String(m + 1).padStart(2, "0")}-01` })).filter((e) => e.amount > 0)),
    import_batches: [], invitations: [], audit: [{ id: 1, community_id: cid, action: "insert", entity: "communities", entity_id: cid, details: null, created_at: at }], totals: null,
    metrics: { invited: 41, activated: ownerships.filter((o) => o.user_id).length, active30: 24, statements: 37, reads: reads.length },
  };
}
