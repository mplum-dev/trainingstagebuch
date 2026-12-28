import type { Property } from "@/lib/types";
import type { MessageKey } from "@/messages";
import { rentalWindow, type Modelo210Input, type Modelo210Result } from "./modelo210";
import { NEW_FORM_FROM, TAX_RULES } from "./rules";

/** Eigennutzung und Vermietung sind zwei getrennte Formulare. */
export type Part = "own" | "rental";
export type Route = "online" | "paper";
export type Payment = "debit" | "nrc" | "transfer" | "bank";
export type Progress = { route?: Route; payment?: Payment; step?: number; checked?: string[]; tenants?: "one" | "several"; filed?: boolean; proof?: string };
export type Filing = Partial<Record<Part, Progress>>;

export const filingParts = (r: Modelo210Result): Part[] => [
  ...(r.own_use_days > 0 ? ["own" as const] : []),
  // Ohne hinterlegte Fristen (Mieten vor 2026) gibt es keine Anleitung, sondern den Rat zur Steuerberatung.
  ...(r.rental_income > 0 && TAX_RULES[r.year].rental ? ["rental" as const] : []),
];
export const allFiled = (r: Modelo210Result, f: Filing = {}) => filingParts(r).every((p) => f[p]?.filed);
export const partTax = (r: Modelo210Result, part: Part) => (part === "own" ? r.own_use_tax : r.rental_tax);
export const filingWindow = (r: Modelo210Result, part: Part): { from: string; to: string; directDebitUntil?: string } => (part === "own" ? TAX_RULES[r.year].ownUse : rentalWindow(r)!);

export function paymentOptions(route: Route, window: { directDebitUntil?: string }, now: string): Payment[] {
  if (route === "paper") return ["transfer", "bank"];
  return [...(window.directDebitUntil && now <= window.directDebitUntil ? ["debit" as const] : []), "nrc", "transfer"];
}

/** value = zum Übernehmen, note = selbst einzutragen oder leer zu lassen */
export type Field = { id: string; label: string; box?: string; value?: string; note?: MessageKey; hint?: MessageKey };
export type Section = { id: string; title: string; hint: MessageKey; fields: Field[] };

const num = (n: number) => n.toFixed(2).replace(".", ",");

/** Feldwerte für das amtliche Formular. Feldnamen und Nummern stammen aus den Instrucciones und der Nota zum neuen Formular ab 2027. */
export function formSections(part: Part, r: Modelo210Result, i: Modelo210Input, p: Property, now: string, tenants?: Progress["tenants"]): Section[] {
  const own = part === "own", several = tenants === "several", tax = num(partTax(r, part));
  const empty: MessageKey = "fil.empty", yours: MessageKey = "fil.yours";
  return [
    { id: "who", title: "Persona que realiza la autoliquidación", hint: "fil.s.who", fields: [
      { id: "nif", label: "NIF", note: yours, hint: "fil.f.nif" }, { id: "name", label: "Apellidos y nombre", note: yours, hint: "fil.f.name" }, { id: "role", label: "Contribuyente", value: "X", hint: "fil.f.role" },
    ] },
    { id: "when", title: "Devengo", hint: "fil.s.when", fields: [
      own ? { id: "group", label: "Agrupación", note: empty } : { id: "group", label: "Agrupación", value: "X", hint: "fil.f.group" },
      { id: "period", label: "Período / año", value: `0A / ${r.year}`, hint: "fil.f.period" },
      ...(own ? [{ id: "accrual", label: "Fecha de devengo", value: `31/12/${r.year}`, hint: "fil.f.accrual" as const }] : []),
    ] },
    { id: "income", title: "Renta obtenida", hint: "fil.s.income", fields: [
      { id: "type", label: "Tipo de renta", box: "2", value: own ? "02" : several ? "35" : "01", hint: own ? "fil.f.type02" : several ? "fil.f.type35" : "fil.f.type01" },
      { id: "currency", label: "Clave de divisa", box: "3", note: "fil.f.currency" },
    ] },
    { id: "payer", title: "Contribuyente", hint: "fil.s.payer", fields: [
      { id: "fj", label: "F/J", value: "F", hint: "fil.f.fj" }, { id: "homeNif", label: "NIF en el país de residencia", note: yours, hint: "fil.f.homeNif" },
      { id: "birth", label: "Fecha y lugar de nacimiento", note: yours }, { id: "country", label: "Residencia fiscal: Código País", box: "1", value: i.tax_country!, hint: "fil.f.country" },
      { id: "address", label: now >= NEW_FORM_FROM ? "Dirección actual en el país de residencia" : "Dirección en el país de residencia", note: yours, hint: "fil.f.address" },
    ] },
    { id: "tenant", title: "Pagador / Retenedor / Emisor / Adquirente", hint: own || several ? "fil.s.tenantNone" : "fil.s.tenant", fields: own || several ? [] : [{ id: "tenant", label: "NIF, apellidos y nombre", note: yours, hint: "fil.f.tenant" }] },
    { id: "property", title: "Situación del inmueble", hint: "fil.s.property", fields: [
      { id: "place", label: "Domicilio", value: p.address || undefined, note: p.address ? undefined : yours }, { id: "town", label: "Municipio", value: p.municipality || undefined, note: p.municipality ? undefined : yours },
      ...(now >= NEW_FORM_FROM ? [{ id: "refKey", label: "Clave de referencia catastral", value: "1", hint: "fil.f.refKey" as const }] : []),
      { id: "ref", label: "Referencia catastral", box: "60", value: p.cadastral_reference || undefined, note: p.cadastral_reference ? undefined : yours, hint: "fil.f.ref" },
    ] },
    { id: "base", title: own ? "210 I Renta inmobiliaria imputada" : "210 R Rendimientos", hint: own ? "fil.s.baseOwn" : "fil.s.baseRental", fields: [
      ...(now >= NEW_FORM_FROM ? [
        { id: "days", label: "Nº de días", value: String(own ? r.own_use_days : i.days_rented ?? 0), hint: own ? "fil.f.daysOwn" as const : "fil.f.daysRental" as const },
        { id: "share", label: "Cuota participación", value: num(i.ownership_percent!), hint: "fil.f.share" as const },
      ] : []),
      ...(own ? [{ id: "b4", label: "Base imponible", box: "4", value: num(r.imputed_income) }] : [
        { id: "b5", label: "Rendimientos íntegros", box: "5", value: num(r.rental_income) }, { id: "b7", label: "Gastos deducibles", box: "7", value: num(r.rental_expenses), hint: r.rental_expenses > 0 && now >= NEW_FORM_FROM ? "fil.f.annex" as const : undefined },
        { id: "b8", label: "Base imponible", box: "8", value: num(r.rental_income - r.rental_expenses) },
      ]),
    ] },
    { id: "result", title: "Liquidación", hint: "fil.s.result", fields: [
      { id: "b21", label: "Tipo de gravamen Ley IRNR", box: "21", value: num(r.rate * 100) }, { id: "b22", label: "Cuota íntegra", box: "22", value: tax },
      { id: "b24", label: "Cuota Ley IRNR", box: "24", value: tax }, { id: "b25", label: "Convenio", box: "25–27", note: empty, hint: "fil.f.treaty" },
      { id: "b28", label: "Cuota íntegra reducida", box: "28", value: tax }, { id: "b29", label: "Retenciones / ingresos a cuenta", box: "29", value: "0,00", hint: "fil.f.withheld" },
      { id: "b31", label: "Resultado de la autoliquidación", box: "31", value: tax, hint: "fil.f.total" },
    ] },
  ];
}
