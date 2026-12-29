import { addDays, today } from "../logic";
import type { Expense, ExpenseCategory, Snapshot } from "../types";

/** Frei erfundene Beispieldaten für eine Wohnung in Cala d'Or. Daten richten sich nach dem heutigen Tag. */
export function demoSnapshot(now = today()): Snapshot {
  const year = Number(now.slice(0, 4));
  const home = "00000000-0000-4000-8000-000000000001";
  const letter = "00000000-0000-4000-8000-000000000101";
  const created = `${year}-01-10T09:00:00Z`;
  const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  const expenses: Expense[] = [];
  let n = 1000;
  const add = (spent_on: string, category: ExpenseCategory, amount: number, title: string) => {
    if (spent_on <= now) expenses.push({ id: id(n++), property_id: home, document_id: null, title, category, amount, spent_on, created_at: created });
  };
  for (const y of [year - 1, year]) {
    const f = y === year ? 1 : 0.96;
    const r = (v: number) => Math.round(v * f * 100) / 100;
    for (let m = 1; m <= 12; m++) {
      const mm = String(m).padStart(2, "0");
      add(`${y}-${mm}-05`, "electricity", r([58, 55, 49, 46, 52, 78, 112, 118, 84, 51, 48, 56][m - 1]), "Endesa");
      add(`${y}-${mm}-12`, "internet", 34.9, "Glasfaser");
      if (m % 3 === 1) add(`${y}-${mm}-02`, "community", r(285), `Hausgeld ${(m + 2) / 3}. Quartal`);
      if (m % 2 === 0) add(`${y}-${mm}-18`, "water", r(41.6), "Wasser");
    }
    add(`${y}-03-20`, "insurance", r(312.4), "Hausrat und Gebäude");
    add(`${y}-06-08`, "maintenance", r(486), "Klimaanlage gewartet");
    add(`${y}-09-22`, "tax", r(438.9), "IBI");
    add(`${y}-10-14`, "tax", r(126.5), "Müllgebühr");
  }
  const due = addDays(now, 12);
  const amount = 640;
  return {
    plan: "premium_plus", ai_used: 1,
    profile: { id: id(0), full_name: "Demo", locale: "de", tax_country: "DE", ai_consent_at: null, email_reminders: false, retention_months: null },
    properties: [{
      id: home, name: "Apartment Cala d’Or", address: "Avinguda de Mostra 1, 07660 Cala d’Or", municipality: "Santanyí", country: "ES",
      purchase_date: "2019-05-14", purchase_price: 285000, market_value: 372000, cadastral_reference: "0000000AA0000A0000AA", cadastral_value: 98400,
      cadastral_revision_year: 2009, ownership_percent: 50, size_sqm: 82, ownership_structure: "joint", rental_status: "own_use",
      manager_contact: "", community_contact: "Administració Exemple\nhola@example.com", image_path: "demo/anlage-pool.jpg", created_at: created,
    }],
    documents: [{
      id: letter, property_id: home, title: "Sonderumlage für die Fassade", file_path: "demo/carta-comunidad.png", mime_type: "image/png", size_bytes: 180000,
      category: "community", analysis_status: "done", analysis_locale: "de", reviewed_at: null, created_at: `${addDays(now, -2)}T10:00:00Z`,
      analysis: {
        readable: true, title: "Sonderumlage für die Fassade", category: "community", sender: "Administració Exemple, Hausverwaltung",
        summary: "Die Eigentümerversammlung hat die Sanierung der Fassade beschlossen. Auf Ihre Wohnung entfallen 640 Euro. Das Geld soll auf das Konto der Gemeinschaft überwiesen werden.",
        translation: "Sehr geehrte Eigentümerin, sehr geehrter Eigentümer,\n\nwir teilen Ihnen mit, dass die außerordentliche Eigentümerversammlung die Sanierung der Fassade beschlossen hat. Zur Finanzierung wird eine Sonderumlage erhoben. Auf Ihre Einheit entfallen 640,00 Euro.\n\nWir bitten Sie, den Betrag innerhalb der genannten Frist auf das Konto der Gemeinschaft zu überweisen. Bei verspäteter Zahlung kann der in der Satzung vorgesehene Zuschlag anfallen.\n\nMit freundlichen Grüßen\nDie Verwaltung",
        amounts: [{ label: "Ihr Anteil an der Sonderumlage", value: amount, currency: "EUR", quote: "a su inmueble le corresponde una cuota de 640,00 €" }],
        deadlines: [{ label: "Zahlung der Sonderumlage", date: due, quote: "dentro del plazo indicado" }],
        obligations: ["Sonderumlage an die Eigentümergemeinschaft zahlen"],
        next_steps: ["Protokoll der Versammlung anfordern, falls Sie nicht dabei waren", "Bankverbindung mit früheren Schreiben der Verwaltung vergleichen", "Betrag fristgerecht überweisen und Beleg ablegen"],
        important_clauses: [{ title: "Zuschlag bei Verspätung", explanation: "Wer zu spät zahlt, muss mit einem Zuschlag nach der Satzung rechnen. Die Höhe steht nicht im Brief.", quote: "podrá aplicarse el recargo previsto en los estatutos" }],
        warnings: ["Beispiel mit erfundenem Inhalt. Das Zahlungsdatum passt sich dem heutigen Tag an."],
        confidence: "high",
      },
    }],
    tasks: [
      { id: id(201), property_id: home, document_id: null, title: "Hausratversicherung prüfen", notes: "Vertrag heraussuchen und Kündigungsfrist nachlesen.", category: "insurance", due_date: addDays(now, 41), amount: null, remind_days: 14, source_key: null, done_at: null, created_at: created },
      { id: id(202), property_id: home, document_id: null, title: "Hausgeld überweisen", notes: "Quartalsbeitrag an die Eigentümergemeinschaft.", category: "community", due_date: addDays(now, 5), amount: 285, remind_days: 7, source_key: null, done_at: null, created_at: created },
      { id: id(203), property_id: home, document_id: null, title: "Klimaanlage warten lassen", notes: "", category: "other", due_date: addDays(now, -60), amount: null, remind_days: 7, source_key: null, done_at: `${addDays(now, -62)}T10:00:00Z`, created_at: created },
    ],
    expenses, tax_declarations: [],
  };
}
