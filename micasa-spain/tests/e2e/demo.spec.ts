import { expect, test, type Page } from "@playwright/test";

const errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.clock.setFixedTime(new Date("2026-12-28T10:00:00+01:00"));
  await page.goto("/");
  await page.getByRole("link", { name: "Demo ansehen" }).or(page.getByRole("link", { name: /Demo/ })).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Apartment Cala d’Or" })).toBeVisible();
});
test.afterEach(() => expect(errors).toEqual([]));
const box = (page: Page, name: string | RegExp) => page.getByLabel(name).check();
const next = (page: Page) => page.getByRole("button", { name: "Weiter" }).click();

test("Übersicht zeigt Aufgaben und kennzeichnet die Demo", async ({ page }) => {
  await expect(page.getByText("Demo mit erfundenen Daten")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Was muss ich erledigen?" })).toBeVisible();
  await expect(page.getByText("Modelo 210 für 2025: Eigennutzung")).toBeVisible();
  await page.getByRole("button", { name: "Als Aufgabe merken" }).click();
  await expect(page.getByRole("link", { name: "Vorbereiten" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "„Modelo 210 für 2025: Eigennutzung“ als erledigt markieren" })).toBeVisible();
});

test("Modelo 210 von Anfang bis Zusammenfassung", async ({ page }) => {
  await page.getByRole("link", { name: "Vorbereiten" }).click();
  await expect(page.getByRole("heading", { name: "Wo waren Sie steuerlich ansässig?" })).toBeVisible();
  await expect(page.getByText(/19\s?%/)).toBeVisible();
  await next(page);
  await expect(page.locator("form [role=alert]")).toBeVisible();
  await box(page, /nicht in Spanien/); await next(page);
  await box(page, /Der Anteil stimmt/); await next(page);
  await expect(page.getByLabel("Katasterwert in Euro")).not.toHaveValue("");
  await page.getByLabel("Katasterwert in Euro").fill("100.000");
  await page.getByLabel("Jahr der letzten Neubewertung", { exact: true }).fill("2009"); await next(page);
  await expect(page.getByText("Das sind 365 Tage im Steuerjahr.")).toBeVisible(); await next(page);
  await page.getByLabel("Vermietete Tage").fill("0"); await next(page);
  await expect(page.getByRole("heading", { name: "Ihre Zusammenfassung" })).toBeVisible();
  // 100.000 × 2 % × 50 % × 19 %
  await expect(page.getByTestId("total")).toHaveText(/^190,00\s€$/);
  await expect(page.getByText(/bis 31\.12\.2026/)).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("total")).toHaveText(/^190,00\s€$/);

  // Begleitete Abgabe ohne elektronische Anmeldung, mit Überweisung aus dem Ausland
  await page.getByRole("link", { name: /Eigennutzung: Schritt für Schritt/ }).click();
  await expect(page.getByRole("button", { name: "Weiter" })).toBeDisabled();
  await box(page, /Ohne elektronische Anmeldung/); await next(page);
  await expect(page.getByText("Ihre spanische Steuernummer")).toBeVisible(); await next(page);
  await expect(page.getByRole("link", { name: "Formular öffnen" })).toHaveAttribute("href", /^https:\/\/www2\.agenciatributaria\.gob\.es\//); await next(page);
  await expect(page.getByText("Base imponible [4]").locator("..")).toContainText("1000,00");
  const ticks = page.getByRole("checkbox");
  for (let i = 0, n = await ticks.count(); i < n; i++) await ticks.nth(i).check();
  await next(page);
  await expect(page.getByText("Lastschrift", { exact: true })).toHaveCount(0);
  await box(page, /Überweisung aus dem Ausland/);
  await expect(page.getByText(/muss bis 31\.12\.2026 angekommen sein/)).toBeVisible();
  await next(page);
  await page.reload();
  await page.getByRole("button", { name: "Als abgegeben markieren" }).click();
  await expect(page.getByRole("heading", { name: "Geschafft" })).toBeVisible();
  await page.goto("/app/tax");
  await expect(page.getByText("Abgegeben", { exact: true })).toBeVisible();
});

test("Wohnsitz Spanien wird nicht durchgewinkt", async ({ page }) => {
  await page.getByRole("link", { name: "Vorbereiten" }).click();
  await page.getByLabel("Land im Steuerjahr").selectOption("ES");
  await expect(page.getByRole("button", { name: "Weiter" })).toBeDisabled();
});

test("Aus dem Brief wird erst nach Bestätigung eine Ausgabe", async ({ page }) => {
  await page.goto("/app/documents");
  await page.getByRole("link", { name: /Sonderumlage für die Fassade/ }).click();
  await expect(page.getByRole("img", { name: /Originaldokument/ })).toBeVisible();
  await page.getByRole("button", { name: "Als Ausgabe eintragen" }).first().click();
  await expect(page.getByLabel("Betrag in Euro")).toHaveValue("640,00");
  await page.getByRole("button", { name: "Abbrechen" }).click();
  await page.goto("/app/expenses"); await expect(page.getByText(/^640,00/)).toHaveCount(0);
  await page.goBack();
  await page.getByRole("button", { name: "Als Ausgabe eintragen" }).first().click();
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.goto("/app/expenses"); await expect(page.getByText(/^640,00/).first()).toBeVisible();
});

test("Hochladen klappt, KI bleibt in der Demo ehrlich aus", async ({ page }) => {
  await page.goto("/app/documents");
  await page.locator("input[type=file]").setInputFiles({ name: "Rechnung.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64") });
  await expect(page.getByRole("heading", { name: "Rechnung" })).toBeVisible();
  await page.getByRole("button", { name: "Übersetzen und erklären" }).click();
  await expect(page.getByText(/Demo/).last()).toBeVisible();
  await expect(page.getByText("Worum es geht")).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("img", { name: /Originaldokument/ })).toBeVisible();
});

test("Aufgabe anlegen, prüfen, erledigen, löschen", async ({ page }) => {
  await page.goto("/app/tasks");
  await page.getByRole("button", { name: "Neue Aufgabe" }).click();
  await page.getByLabel("Bezeichnung").fill("Pool prüfen"); await page.getByLabel("Fällig am").fill("2026-12-29"); await page.getByLabel("Betrag in Euro").fill("abc");
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByLabel("Betrag in Euro")).toHaveAttribute("aria-invalid", "true");
  await page.getByLabel("Betrag in Euro").fill("45,5"); await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("Morgen fällig")).toBeVisible(); await expect(page.getByText(/45,50/)).toBeVisible();
  await page.getByRole("button", { name: "„Pool prüfen“ als erledigt markieren" }).click();
  await page.getByRole("button", { name: /^Pool prüfen/ }).click();
  await page.getByRole("button", { name: "Löschen" }).click(); await page.getByRole("button", { name: "Endgültig löschen?" }).click();
  await expect(page.getByText("Pool prüfen")).toHaveCount(0);
});

test("Immobilie anlegen und Sprache wechseln", async ({ page }) => {
  await page.goto("/app/properties?edit=new");
  await page.getByLabel("Name", { exact: true }).fill("Finca Muster"); await page.getByLabel("Land", { exact: true }).selectOption("PT"); await page.getByLabel("Ihr Anteil in Prozent").fill("33,33"); await page.getByLabel("Katasterwert in Euro").fill("120.500");
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByRole("heading", { name: "Finca Muster" })).toBeVisible(); await expect(page.getByText(/120\.500/)).toBeVisible();
  // Außerhalb Spaniens keine spanische Steuerhilfe
  await page.goto("/app/tax/modelo-210"); const choice = page.getByLabel("Immobilie", { exact: true }); await expect(choice).toBeVisible(); await expect(choice).not.toContainText("Finca Muster");
  await page.goto("/app/settings");
  await page.getByLabel("Sprache", { exact: true }).selectOption("es");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ajustes"); await expect(page.locator("html")).toHaveAttribute("lang", "es");
});
