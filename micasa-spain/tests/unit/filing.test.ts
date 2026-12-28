import { describe, expect, it } from "vitest";
import { allFiled, filingParts, filingWindow, formSections, paymentOptions, type Part } from "@/lib/tax/filing";
import { calculate210, type Modelo210Input } from "@/lib/tax/modelo210";
import type { Property } from "@/lib/types";

const p = { address: "Calle Ejemplo 1", municipality: "Málaga", cadastral_reference: "0000000AA0000A0000AA" } as Property;
const base: Modelo210Input = { tax_country: "PT", residency_confirmed: true, ownership_percent: 100, ownership_confirmed: true, cadastral_value: 60100, revision_year: 2015 };
const fields = (part: Part, x: Modelo210Input, year: number, now: string, tenants?: "one" | "several") => {
  const input = { ...base, ...x };
  return Object.fromEntries(formSections(part, calculate210(year, input), input, p, now, tenants).flatMap((s) => s.fields).map((f) => [f.id, f.value]));
};
const rent = { days_rented: 73, rental_income: 5000, rental_expenses: 2000 };

describe("Begleitete Abgabe", () => {
  it("trifft das amtliche Beispiel 2 der Instrucciones", () =>
    expect(fields("own", {}, 2025, "2026-12-28")).toMatchObject({ type: "02", period: "0A / 2025", accrual: "31/12/2025", b4: "661,10", b21: "19,00", b22: "125,61", b31: "125,61" }));
  it("neue Felder erst bei Abgabe ab 2027", () => {
    expect(fields("own", {}, 2025, "2026-12-31")).not.toHaveProperty("days");
    expect(fields("own", { ownership_percent: 50 }, 2026, "2027-04-02")).toMatchObject({ days: "365", share: "50,00", refKey: "1" });
  });
  it("Vermietung nutzt Abschnitt R und den passenden Typ", () => {
    expect(fields("rental", rent, 2026, "2027-04-02")).toMatchObject({ type: "01", group: "X", days: "73", b5: "5000,00", b7: "2000,00", b8: "3000,00", b31: "570,00" });
    const several = fields("rental", rent, 2026, "2027-04-02", "several");
    expect(several.type).toBe("35"); expect(several).not.toHaveProperty("tenant"); expect(several).not.toHaveProperty("accrual");
  });
  it("Verlust: negative Basis, aber keine Steuer", () => expect(fields("rental", { ...rent, rental_expenses: 9000 }, 2026, "2027-01-05")).toMatchObject({ b8: "-4000,00", b22: "0,00", b31: "0,00" }));
  it("trennt die Formulare und gilt erst als abgegeben, wenn beide fertig sind", () => {
    const r = calculate210(2026, { ...base, ...rent });
    expect(filingParts(r)).toEqual(["own", "rental"]);
    expect(allFiled(r, { own: { filed: true } })).toBe(false);
    expect(allFiled(r, { own: { filed: true }, rental: { filed: true } })).toBe(true);
    expect(filingWindow(r, "rental").to).toBe("2027-04-20");
    expect(filingParts(calculate210(2024, { ...base, ...rent }))).toEqual(["own"]);
  });
  it("Lastschrift nur online und nur bis zum Stichtag", () => {
    const w = { directDebitUntil: "2026-12-23" };
    expect(paymentOptions("online", w, "2026-12-23")).toContain("debit");
    expect(paymentOptions("online", w, "2026-12-24")).toEqual(["nrc", "transfer"]);
    expect(paymentOptions("paper", w, "2026-12-01")).toEqual(["transfer", "bank"]);
  });
});
