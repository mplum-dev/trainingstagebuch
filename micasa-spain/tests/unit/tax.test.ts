import { describe, expect, it } from "vitest";
import { calculate210, daysInYear, ownedDays, rentalWindow, validate210, type Modelo210Input } from "@/lib/tax/modelo210";
import { EEA, SUPPORTED_YEARS, TAX_RULES } from "@/lib/tax/rules";

const base: Modelo210Input = { tax_country: "DE", residency_confirmed: true, ownership_percent: 100, ownership_confirmed: true, cadastral_value: 100000, revision_year: 2015 };
const calc = (x: Modelo210Input = {}, y = 2025) => calculate210(y, { ...base, ...x });

describe("Modelo 210", () => {
  it("Eigennutzung mit 1,1 Prozent und EU-Satz", () => expect(calc()).toMatchObject({ imputed_income: 1100, own_use_tax: 209, total: 209, rate: 0.19 }));
  it("2 Prozent bei alter Neubewertung", () => expect(calc({ revision_year: 2011 }).total).toBe(380));
  it("Grenze der Neubewertung liegt bei 2012", () => expect(calc({ revision_year: 2012 }).imputation_rate).toBe(0.011));
  it.each(["CH", "GB", "US"])("%s zahlt 24 Prozent", (tax_country) => expect(calc({ tax_country }).total).toBe(264));
  it.each(["AT", "NO", "IS", "LI"])("%s zahlt 19 Prozent", (tax_country) => expect(calc({ tax_country }).rate).toBe(0.19));
  it("kennt 26 EU-Länder ohne Spanien und drei weitere", () => { expect(EEA.size).toBe(29); expect(EEA.has("ES")).toBe(false); });
  it("rechnet nur den eigenen Anteil", () => expect(calc({ ownership_percent: 50 }).total).toBe(104.5));
  it("ohne Katasterwert: 1,1 Prozent auf die Hälfte des Kaufpreises", () => expect(calc({ has_cadastral_value: false, cadastral_value: null, acquisition_value: 200000 })).toMatchObject({ imputation_base: 100000, total: 209 }));
  it("unbekannte Neubewertung: höherer Satz, niedrigerer als Alternative", () => expect(calc({ revision_known: false, revision_year: null })).toMatchObject({ total: 380, own_use_tax_alternative: 209 }));
  it("zählt Tage im Schaltjahr und beide Randtage", () => {
    expect([daysInYear(2024), daysInYear(2025)]).toEqual([366, 365]);
    expect(ownedDays(2025, "2025-07-01", "2025-12-31")).toBe(184);
    expect(ownedDays(2025, "2019-01-01", "2030-01-01")).toBe(365);
    expect(ownedDays(2025, "2026-01-01", "2026-05-01")).toBe(0);
  });
  it("Vermietung: Ausgaben nur in EU und EWR abziehbar", () => {
    const rent = { days_rented: 73, rental_income: 5000, rental_expenses: 2000 };
    expect(calc(rent)).toMatchObject({ own_use_days: 292, imputed_income: 880, own_use_tax: 167.2, rental_net: 3000, rental_tax: 570, total: 737.2 });
    expect(calc({ ...rent, tax_country: "CH" })).toMatchObject({ rental_expenses: 0, rental_net: 5000, rental_tax: 1200 });
  });
  it("Verlust aus Vermietung mindert die Eigennutzung nicht", () => expect(calc({ days_rented: 10, rental_income: 100, rental_expenses: 900 })).toMatchObject({ rental_net: 0, rental_tax: 0 }));
  it("ganzjährig vermietet: keine Eigennutzung", () => expect(calc({ days_rented: 365, rental_income: 100 }).own_use_tax).toBe(0));
  it("Frist für Mieten 2026 hängt davon ab, ob Steuer anfällt", () => {
    const rent = { days_rented: 30, rental_income: 1000 };
    expect(rentalWindow(calc(rent, 2026))).toEqual({ from: "2027-04-01", to: "2027-04-20", directDebitUntil: "2027-04-15" });
    expect(rentalWindow(calc({ ...rent, rental_expenses: 1500 }, 2026))).toEqual({ from: "2027-01-01", to: "2027-01-20" });
    expect(rentalWindow(calc(rent))).toBeNull();
  });
  it("lehnt falsche oder unbestätigte Angaben ab", () => {
    const err = (x: Modelo210Input, y = 2025) => validate210(y, { ...base, ...x });
    expect(err({}, 2027)).toEqual(["year"]);
    expect(err({ tax_country: "ES" })).toContain("resident");
    expect(err({ residency_confirmed: false })).toContain("country");
    expect(err({ ownership_confirmed: false })).toContain("ownership");
    expect(err({ ownership_percent: 101 })).toContain("ownership");
    expect(err({ cadastral_value: 0 })).toContain("cadastral");
    expect(err({ revision_year: 2026 })).toContain("revision");
    expect(err({ days_rented: 366 })).toContain("days");
    expect(err({ days_rented: 5, rental_income: NaN })).toContain("rental");
    expect(err({ rental_income: 5 })).toContain("rental");
    expect(() => calc({ cadastral_value: null })).toThrow();
  });
  it("jede Regelversion hat Quellen und stimmige Fristen", () => {
    for (const y of SUPPORTED_YEARS) {
      const r = TAX_RULES[y];
      expect(r.year).toBe(y); expect(r.version.startsWith(`${y}.`)).toBe(true);
      expect(r.sources.length).toBeGreaterThan(2);
      for (const s of r.sources) expect(new URL(s.url).hostname).toMatch(/^(sede\.agenciatributaria\.gob\.es|www\.boe\.es)$/);
      expect(r.ownUse.from < r.ownUse.directDebitUntil && r.ownUse.directDebitUntil < r.ownUse.to).toBe(true);
    }
    expect(TAX_RULES[2025].ownUse.from).toBe("2026-01-01");
    expect(TAX_RULES[2026].ownUse.from).toBe("2027-04-01");
  });
});
