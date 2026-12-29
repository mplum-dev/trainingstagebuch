import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

const errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on("pageerror", (e) => errors.push(e.message)); page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.clock.setFixedTime(new Date("2026-12-28T10:00:00+01:00"));
  await page.addInitScript(() => sessionStorage.setItem("micasa-mode", "demo"));
});
test.afterEach(() => expect(errors).toEqual([]));
const upload = (page: Page, name: string, csv: string) => page.locator("input[type=file]").setInputFiles({ name, mimeType: "text/csv", buffer: Buffer.from(csv) });

test("Eigentümer sieht nur das eigene Konto", async ({ page }) => {
  await page.goto("/app/community");
  await expect(page.getByRole("heading", { level: 1, name: "Residencial Demo" })).toBeVisible();
  await expect(page.getByText("250,00 €", { exact: true })).toBeVisible();
  await expect(page.getByText(/2026: 1\.800,00\s€ gefordert, 1\.550,00\s€ davon bezahlt/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Wartung des Schwimmbads" })).toBeVisible();
  await expect(page.getByText("Corte de agua"), "geplante Mitteilung").toHaveCount(0);
  await expect(page.locator("main")).not.toContainText("611");
  await page.locator("#news").getByRole("button", { name: "Original anzeigen" }).first().click();
  await expect(page.getByRole("heading", { name: "Mantenimiento de la piscina" })).toBeVisible();
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Kontoauszug als PDF" }).click()]);
  expect(file.suggestedFilename()).toBe("hausly-634-2026-12-28.pdf");
  expect(readFileSync(await file.path()).subarray(0, 5).toString()).toBe("%PDF-");
});

test("Verwaltung: Zahlung eintragen, stornieren, Eigentümer sieht den neuen Stand", async ({ page }) => {
  await page.goto("/admin/units/view?id=00000000-0000-4000-8000-130000000048");
  await expect(page.getByRole("heading", { name: "Einheit 634" })).toBeVisible();
  await page.getByRole("button", { name: "Zahlung eintragen" }).click();
  await page.getByLabel("Betrag in Euro").fill("250"); await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("0,00 €").first()).toBeVisible(); await expect(page.getByText("Überfällig")).toHaveCount(0);
  await page.getByRole("button", { name: "Stornieren: 250,00 €, 28.12.2026" }).click();
  await page.getByLabel("Grund").fill("Falsche Wohnung"); await page.getByRole("dialog").getByRole("button", { name: "Stornieren" }).click();
  await expect(page.getByText("Storniert: Falsche Wohnung")).toBeVisible(); await expect(page.getByText("Überfällig")).toBeVisible();
  await page.goto("/admin/settings"); await expect(page.getByText(/Zahlung geändert, 250,00\s€: Falsche Wohnung/)).toBeVisible();
});

test("Import: Fehler werden benannt, dieselbe Datei legt nichts doppelt an", async ({ page }) => {
  await page.goto("/admin/import");
  const csv = "Einheit;Datum;Betrag;Verwendungszweck\n634;27.12.2026;250,00;Rest\n999;27.12.2026;10;\n311;27.12.2026;-5;\n";
  await upload(page, "zahlungen.csv", csv);
  await expect(page.getByLabel("Einheit", { exact: true })).toHaveValue("0");
  await page.getByRole("button", { name: "Prüfen" }).click();
  await expect(page.getByText("1 neu")).toBeVisible(); await expect(page.getByText("2 mit Fehler")).toBeVisible(); await expect(page.getByText("Diese Einheit gibt es nicht")).toBeVisible();
  const go = page.getByRole("button", { name: "1 Zeilen importieren" });
  await expect(go).toBeDisabled(); await page.getByLabel(/Ich habe die Zeilen geprüft/).check(); await go.click();
  await expect(page.getByRole("status").filter({ hasText: "1 Zeilen übernommen, 2 ausgelassen." })).toBeVisible();
  await upload(page, "zahlungen.csv", csv); await page.getByRole("button", { name: "Prüfen" }).click();
  await expect(page.getByText("0 neu")).toBeVisible(); await expect(page.getByText("1 schon vorhanden")).toBeVisible();
  await expect(page.getByRole("button", { name: /importieren$/ })).toHaveCount(0);
  await page.goto("/app/community"); await expect(page.getByText("Sie haben alles bezahlt, was bisher fällig war.")).toBeVisible();
});

test("Hausgeld festlegen und Mitteilung veröffentlichen", async ({ page }) => {
  await page.goto("/admin/fees");
  await page.getByRole("button", { name: "Hausgeld festlegen" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Betrag im Jahr in Euro").fill("1.200"); await expect(dialog.getByText("192 Forderungen, zusammen 57.600,00 €")).toBeVisible();
  await dialog.getByRole("button", { name: "Hausgeld festlegen" }).click(); await expect(dialog).toHaveCount(0);
  await page.goto("/admin/news"); await page.getByRole("button", { name: "Neue Mitteilung" }).click();
  await dialog.getByLabel("Überschrift").first().fill("Tor defekt"); await dialog.getByLabel("Text").first().fill("Bitte den Seiteneingang nutzen.");
  await dialog.getByRole("button", { name: "Mit KI übersetzen" }).click(); await expect(page.getByText(/In der Demo wird nichts an eine KI geschickt/)).toBeVisible();
  await dialog.getByRole("button", { name: "Veröffentlichen" }).click(); await expect(dialog).toHaveCount(0);
  await page.goto("/app/community"); await expect(page.getByRole("heading", { name: "Tor defekt" })).toBeVisible();
});

test("Erinnerung: Verwaltung gibt frei, Eigentümer meldet Zahlung, Verwaltung bestätigt", async ({ page }) => {
  await page.goto("/admin/reminders");
  const dialog = page.getByRole("dialog"), all = page.getByRole("checkbox", { name: /^Einheit/ });
  await all.first().waitFor();
  for (let i = 0, n = await all.count(); i < n; i++) if (await all.nth(i).isEnabled()) await all.nth(i).uncheck();
  await expect(page.getByRole("button", { name: "Erinnerungen vorbereiten (0)" })).toBeDisabled();
  await page.getByRole("checkbox", { name: "Einheit 634" }).check(); await page.getByRole("button", { name: "Erinnerungen vorbereiten (1)" }).click();
  await expect(dialog.getByLabel("Nachricht")).toHaveValue(/Hausgeld 2026, fällig am 15\.10\.2026: 250,00/);
  await dialog.getByLabel("Sprache des Eigentümers").selectOption("en"); await expect(dialog.getByLabel("Nachricht")).toHaveValue(/Dear Demo-Eigentümer 634/); await dialog.getByLabel("Sprache des Eigentümers").selectOption("de");
  await dialog.getByLabel(/Ich habe Beträge und Texte geprüft/).check(); await dialog.getByRole("button", { name: "1 freigeben" }).click();
  await expect(dialog).toHaveCount(0); await expect(page.getByRole("checkbox", { name: "Einheit 634" })).toBeDisabled();
  await page.goto("/app/community");
  await expect(page.getByRole("heading", { name: "Freundliche Erinnerung" })).toBeVisible();
  await page.getByRole("button", { name: "Ich habe überwiesen" }).click(); await expect(dialog.getByLabel("Betrag in Euro")).toHaveValue("250,00");
  await dialog.getByRole("button", { name: "Melden" }).click(); await expect(page.getByText(/Sie haben 250,00\s€ vom 28\.12\.2026 gemeldet/)).toBeVisible();
  await expect(page.getByText("250,00 €", { exact: true }), "Saldo bleibt bis zur Bestätigung").toBeVisible();
  await page.goto("/admin/reminders");
  await page.getByRole("listitem").filter({ hasText: "634" }).getByRole("button", { name: "Eingang bestätigen" }).click(); await dialog.getByRole("button", { name: "Bestätigen" }).click(); await expect(dialog).toHaveCount(0);
  await page.goto("/app/community"); await expect(page.getByText("Sie haben alles bezahlt, was bisher fällig war.")).toBeVisible(); await expect(page.getByRole("heading", { name: "Freundliche Erinnerung" })).toHaveCount(0);
});

test("Schaden melden: Hinweis auf vorhandene Meldung, Foto, Antwort der Verwaltung", async ({ page }) => {
  await page.goto("/app/community");
  await expect(page.getByRole("heading", { name: "Pool: Defekt" })).toBeVisible(); await expect(page.locator("main")).not.toContainText("Die Pumpe am Pool"); await expect(page.locator("main")).not.toContainText("423");
  await page.getByRole("button", { name: "Schaden melden" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Wo?").selectOption("pool"); await expect(dialog.getByText("Hier ist schon etwas gemeldet:")).toBeVisible();
  await dialog.getByLabel("Wo?").selectOption("facade"); await dialog.getByLabel("Was ist los?").selectOption("danger"); await dialog.getByLabel("Beschreibung").fill("Ein Ziegel ist lose.");
  await dialog.locator("input[type=file]").setInputFiles("public/demo/anlage-pool.jpg"); await expect(dialog.getByRole("img", { name: "Ihr Foto" })).toBeVisible();
  await dialog.getByRole("button", { name: "Meldung senden" }).click(); await expect(page.getByText("Ihre Meldung ist angekommen.", { exact: true })).toBeVisible();
  await expect(page.getByRole("img", { name: "Dach und Fassade: Gefahrenstelle" })).toBeVisible();
  await page.goto("/admin/issues");
  const card = page.getByRole("listitem").filter({ hasText: "Ein Ziegel ist lose." });
  await expect(card.getByRole("img")).toBeVisible(); await expect(card).toContainText("Einheit 634"); await card.getByRole("button", { name: "Antworten" }).click();
  await dialog.getByLabel("Ihre Antwort").fill("Wir sichern das heute."); await dialog.getByRole("button", { name: "Speichern" }).click(); await expect(dialog).toHaveCount(0);
  await page.goto("/app/community"); const mine = page.getByRole("listitem").filter({ hasText: "Ein Ziegel ist lose." });
  await expect(mine).toContainText("Wir sichern das heute."); await expect(mine).toContainText("In Arbeit");
});

test("Nachrichten: schreiben, antworten, gelesen, mit Schnellzugriff", async ({ page }) => {
  await page.goto("/app"); await page.getByRole("navigation", { name: "Schnellzugriff" }).getByRole("link", { name: "Nachricht schreiben" }).click();
  await expect(page.getByText(/Der Schlüssel ist diese Woche fertig/)).toBeVisible(); await expect(page.locator("main")).not.toContainText("unsere Flüge");
  await page.getByLabel("Ihre Nachricht").fill("Vielen Dank, wir holen ihn ab."); await page.getByRole("button", { name: "Senden" }).click();
  await expect(page.getByText("Vielen Dank, wir holen ihn ab.")).toBeVisible();
  await page.goto("/admin/messages"); await page.getByRole("link", { name: /634 Demo-Eigentümer/ }).click();
  await expect(page.getByRole("list", { name: "Bisherige Nachrichten" }).getByText("Vielen Dank, wir holen ihn ab.")).toBeVisible();
  await page.getByLabel("Ihre Nachricht").fill("Gern, bis bald."); await page.getByRole("button", { name: "Senden" }).click(); await expect(page.getByText("Gern, bis bald.").first()).toBeVisible();
  await page.goto("/app/community?go=message"); await expect(page.getByText("Gern, bis bald.")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Vielen Dank, wir holen ihn ab." }).getByText("Gelesen")).toBeVisible();
});

test("Verwaltung schreibt in der Sprache des Eigentümers", async ({ page }) => {
  await page.goto("/admin/messages"); await page.getByRole("button", { name: "Neue Nachricht" }).click();
  const dialog = page.getByRole("dialog"); const value = await dialog.locator("option").filter({ hasText: "311" }).getAttribute("value"); await dialog.getByLabel("Eigentümer").selectOption(value!); await dialog.getByRole("button", { name: "Weiter" }).click();
  await expect(page.getByText("Diese Person liest auf English.", { exact: false })).toBeVisible();
  await page.getByLabel("Ihre Nachricht").fill("Guten Tag"); await page.getByLabel(/^English/).fill("Hello"); await page.getByRole("button", { name: "Senden" }).click();
  await expect(page.getByRole("list", { name: "Bisherige Nachrichten" }).getByText("Guten Tag")).toBeVisible();
});

test("Schnellzugriff öffnet die Schadensmeldung", async ({ page }) => {
  await page.goto("/app"); await page.getByRole("link", { name: "Schaden melden" }).click();
  await expect(page.getByRole("dialog").getByLabel("Wo?")).toBeVisible();
});

test("Frage: sofort beantwortet, sonst zum Menschen, Notfall ans Telefon", async ({ page }) => {
  await page.goto("/app"); await page.getByRole("link", { name: "Frage stellen" }).click();
  const box = page.locator("#ask"), ask = async (q: string) => { await box.getByLabel("Was möchten Sie wissen?").fill(q); await box.getByRole("button", { name: "Antwort suchen" }).click(); };
  await ask("Wann ist der Pool offen?"); await expect(box.getByText(/täglich von 9 bis 21 Uhr/)).toBeVisible(); await expect(box.getByText(/Freigegeben von Ihrer Hausverwaltung/)).toBeVisible();
  await box.getByRole("button", { name: "Das hilft mir" }).click(); await expect(box.getByText("Gern geschehen.")).toBeVisible();
  await ask("Es riecht nach Gas"); await expect(box.getByRole("link", { name: "112 anrufen" })).toHaveAttribute("href", "tel:112");
  await ask("Warum habe ich eine Mahnung bekommen?"); await expect(box.getByText("Das klärt ein Mensch mit Ihnen")).toBeVisible();
  await ask("Wann ist die nächste Versammlung?"); await expect(box.getByText("Dazu gibt es noch keine Antwort")).toBeVisible();
  // Vor dem Tipp ist nichts verschickt
  await expect(page.locator("#message")).not.toContainText("nächste Versammlung");
  await box.getByRole("button", { name: "An Hausverwaltung senden" }).click(); await expect(page.locator("#message").getByText("Wann ist die nächste Versammlung?")).toBeVisible();
  await page.goto("/admin/answers"); await expect(page.getByText("65", { exact: true })).toBeVisible();
});

test("Verwaltung macht aus einer Antwort eine für alle", async ({ page }) => {
  await page.goto("/admin/messages"); await page.getByRole("link", { name: /634 Demo-Eigentümer/ }).click();
  await page.getByRole("link", { name: "Als Antwort für alle vorbereiten" }).click();
  const dialog = page.getByRole("dialog"), release = dialog.getByRole("button", { name: "Freigeben" }), q = dialog.getByLabel("Frage", { exact: true }).first(), a = dialog.getByLabel("Antwort", { exact: true }).first();
  await expect(a).toHaveValue(/La copia estará lista/); await expect(release).toBeDisabled();
  await dialog.getByLabel("Geschrieben auf").selectOption("de"); await q.fill("Wo steht die Leiter?"); await a.fill("Im Keller, Frau Demo-Eigentümer 634 hat 20 € bezahlt.");
  await expect(dialog.getByText(/könnte persönlich sein/)).toContainText("20 €"); await dialog.getByLabel(/Ich habe geprüft/).check();
  // Jede Änderung hebt die Prüfung wieder auf
  await a.fill("Im Keller neben den Fahrrädern."); await expect(release).toBeDisabled(); await expect(dialog.getByText(/könnte persönlich sein/)).toHaveCount(0);
  await dialog.getByLabel(/Ich habe geprüft/).check(); await release.click(); await expect(dialog).toHaveCount(0);
  await page.goto("/app/community?go=ask"); const box = page.locator("#ask"); await box.getByLabel("Was möchten Sie wissen?").fill("Wo finde ich eine Leiter?"); await box.getByRole("button", { name: "Antwort suchen" }).click(); await expect(box.getByText("Im Keller neben den Fahrrädern.")).toBeVisible();
  // Zurückgezogen heißt weg
  await page.goto("/admin/answers"); const card = page.getByRole("listitem").filter({ hasText: "Wo steht die Leiter?" }); await card.getByRole("button", { name: "Zurückziehen" }).click(); await expect(card.getByText("Entwurf")).toBeVisible();
  await page.goto("/app/community"); await box.getByLabel("Was möchten Sie wissen?").fill("Wo finde ich eine Leiter?"); await box.getByRole("button", { name: "Antwort suchen" }).click(); await expect(box.getByText("Dazu gibt es noch keine Antwort")).toBeVisible();
});
