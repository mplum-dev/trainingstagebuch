import type { Filing } from "./filing";
import { EEA, TAX_RULES } from "./rules";

export type Modelo210Input = {
  tax_country?: string;
  residency_confirmed?: boolean;
  ownership_percent?: number;
  ownership_confirmed?: boolean;
  has_cadastral_value?: boolean;
  cadastral_value?: number | null;
  /** Ersatzwert ohne Katasterwert: der höhere aus Kaufpreis und amtlich geprüftem Wert */
  acquisition_value?: number | null;
  revision_known?: boolean;
  revision_year?: number | null;
  owned_from?: string;
  owned_to?: string;
  days_rented?: number;
  rental_income?: number;
  rental_expenses?: number;
  /** Stand der begleiteten Abgabe, je Formular */
  filing?: Filing;
};

export type Modelo210Result = {
  year: number;
  rules_version: string;
  rate: number;
  eea: boolean;
  year_days: number;
  owned_days: number;
  own_use_days: number;
  imputation_rate: number;
  imputation_base: number;
  imputed_income: number;
  own_use_tax: number;
  /** Gegenrechnung mit dem anderen Satz, wenn das Revisionsjahr unbekannt ist */
  own_use_tax_alternative: number | null;
  rental_income: number;
  rental_expenses: number;
  rental_net: number;
  rental_tax: number;
  total: number;
};

export type InputError = "year" | "company" | "country" | "resident" | "ownership" | "cadastral" | "acquisition" | "revision" | "period" | "days" | "rental";

const round = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const day = (s: string) => Date.parse(s + "T00:00:00Z") / 864e5;
export const daysInYear = (y: number) => day(`${y + 1}-01-01`) - day(`${y}-01-01`);

/** Tage im Eigentum, beide Randtage mitgezählt und auf das Steuerjahr begrenzt. */
export function ownedDays(year: number, from?: string, to?: string) {
  const a = Math.max(day(from || `${year}-01-01`), day(`${year}-01-01`));
  const b = Math.min(day(to || `${year}-12-31`), day(`${year}-12-31`));
  return Number.isFinite(a) && Number.isFinite(b) ? Math.max(0, b - a + 1) : 0;
}

/** Prüft die Angaben. Leere Liste heißt: Berechnung möglich. */
export function validate210(year: number, i: Modelo210Input): InputError[] {
  const e: InputError[] = [];
  const rules = TAX_RULES[year];
  if (!rules) return ["year"];
  if (i.tax_country === "ES") e.push("resident");
  else if (!/^[A-Z]{2}$/.test(i.tax_country ?? "") || !i.residency_confirmed) e.push("country");
  if (!(Number(i.ownership_percent) > 0 && Number(i.ownership_percent) <= 100) || !i.ownership_confirmed) e.push("ownership");
  if (i.has_cadastral_value === false) {
    if (!(Number(i.acquisition_value) > 0)) e.push("acquisition");
  } else {
    if (!(Number(i.cadastral_value) > 0)) e.push("cadastral");
    if (i.revision_known !== false && !(Number(i.revision_year) >= 1900 && Number(i.revision_year) <= year)) e.push("revision");
  }
  const owned = ownedDays(year, i.owned_from, i.owned_to);
  if (owned < 1) e.push("period");
  const rented = i.days_rented ?? 0;
  if (!Number.isInteger(rented) || rented < 0 || rented > owned) e.push("days");
  if (!((i.rental_income ?? 0) >= 0) || !((i.rental_expenses ?? 0) >= 0) || (rented === 0 && (i.rental_income ?? 0) > 0)) e.push("rental");
  return e;
}

/**
 * Unverbindliche Schätzung für eine Person und eine Immobilie.
 * Mieteinnahmen und Ausgaben gelten für die ganze Immobilie und werden hier auf den Anteil umgerechnet.
 */
export function calculate210(year: number, i: Modelo210Input): Modelo210Result {
  const errors = validate210(year, i);
  if (errors.length) throw new Error("invalid:" + errors.join(","));
  const { imputation, rates, version } = TAX_RULES[year];
  const eea = EEA.has(i.tax_country!);
  const rate = eea ? rates.eea : rates.general;
  const share = i.ownership_percent! / 100;
  const yearDays = daysInYear(year);
  const owned = ownedDays(year, i.owned_from, i.owned_to);
  const ownUse = owned - (i.days_rented ?? 0);

  const noValue = i.has_cadastral_value === false;
  const base = noValue ? i.acquisition_value! * imputation.withoutCadastralShare : i.cadastral_value!;
  const unknown = !noValue && i.revision_known === false;
  const revised = noValue || (!unknown && i.revision_year! >= imputation.revisedSinceYear);
  // Unbekanntes Revisionsjahr: mit dem höheren Satz rechnen und den niedrigeren als Alternative zeigen.
  const pct = revised ? imputation.revised : imputation.standard;
  const income = (p: number) => round(base * p * share * (ownUse / yearDays));
  const imputed = income(pct);

  const gross = round((i.rental_income ?? 0) * share);
  // Ausgaben dürfen nur Einwohner von EU, Island, Norwegen und Liechtenstein abziehen.
  const expenses = eea ? round((i.rental_expenses ?? 0) * share) : 0;
  const net = Math.max(0, round(gross - expenses));
  const ownTax = round(imputed * rate);
  const rentalTax = round(net * rate);
  return {
    year, rules_version: version, rate, eea, year_days: yearDays, owned_days: owned, own_use_days: ownUse,
    imputation_rate: pct, imputation_base: round(base), imputed_income: imputed, own_use_tax: ownTax,
    own_use_tax_alternative: unknown ? round(income(imputation.revised) * rate) : null,
    rental_income: gross, rental_expenses: expenses, rental_net: net, rental_tax: rentalTax,
    total: round(ownTax + rentalTax),
  };
}

type Window = { from: string; to: string; directDebitUntil?: string };
/** Abgabefrist für Mieteinnahmen. Ohne Steuerbetrag (cuota cero) endet sie schon im Januar. */
export function rentalWindow(r: Pick<Modelo210Result, "year" | "rental_tax">): Window | null {
  const rental = TAX_RULES[r.year].rental;
  return rental && (r.rental_tax > 0 ? rental.withTax : rental.withoutTax);
}
