// Echter Ablauf mit lokalem Supabase und nachgestellter KI.
import { createHmac } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";

const T = process.env, url = T.TEST_SUPABASE_URL!, mailpit = "http://127.0.0.1:54324";
test.skip(!url, "Lokales Supabase fehlt");
const admin = () => createClient(url, T.TEST_SUPABASE_SERVICE_KEY!, { auth: { persistSession: false } });
const password = "sicheres-passwort-1";

function totp(secret: string, at = Date.now()) {
  const bits = [...secret].map((c) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5, "0")).join("");
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2))), n = Buffer.alloc(8);
  n.writeBigUInt64BE(BigInt(Math.floor(at / 30000)));
  const h = createHmac("sha1", key).update(n).digest(), o = h[19] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, "0");
}
async function mailLink(to: string) {
  for (let i = 0; i < 40; i++) {
    const r = await (await fetch(`${mailpit}/api/v1/search?query=${encodeURIComponent(`to:${to}`)}`)).json();
    if (r.messages?.[0]) {
      const m = await (await fetch(`${mailpit}/api/v1/message/${r.messages[0].ID}`)).json();
      await fetch(`${mailpit}/api/v1/messages`, { method: "DELETE", body: JSON.stringify({ IDs: [r.messages[0].ID] }) });
      return m.HTML.match(/href="([^"]+)"/)[1].replaceAll("&amp;", "&") as string;
    }
    await new Promise((f) => setTimeout(f, 250));
  }
  throw new Error("Keine E-Mail");
}

test("Vom Konto bis zur Löschung", async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = []; page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && /Content Security|Refused/.test(m.text()) && errors.push(m.text()));
  const email = `e2e-${crypto.randomUUID()}@example.com`;

  await test.step("Registrieren und E-Mail bestätigen", async () => {
    await page.goto("/app"); await expect(page).toHaveURL(/\/auth/);
    await page.getByRole("button", { name: "Neues Konto erstellen" }).click();
    await page.getByLabel("E-Mail-Adresse").fill(email); await page.getByLabel("Passwort", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Konto erstellen" }).click();
    await expect(page.getByText("Fast fertig.")).toBeVisible();
    await page.goto(await mailLink(email));
    await expect(page.getByRole("heading", { name: "Willkommen" })).toBeVisible();
  });
  const db = admin();
  const id = (await db.from("audit_log").select("user_id").order("id", { ascending: false }).limit(1)).data![0].user_id;

  await test.step("Immobilie anlegen", async () => {
    await page.getByRole("link", { name: "Immobilie anlegen" }).click();
    await page.getByLabel("Name", { exact: true }).fill("Casa Prueba"); await page.getByLabel("Katasterwert in Euro").fill("100000");
    await page.getByRole("button", { name: "Speichern" }).click();
    await expect(page.getByRole("heading", { name: "Casa Prueba" })).toBeVisible();
  });
  await test.step("Kostenloser Tarif: Grenzen werden erklärt", async () => {
    await page.goto("/app/tax/modelo-210"); await expect(page.getByRole("link", { name: "Tarif" })).toBeVisible();
    await db.from("subscriptions").update({ plan: "premium" }).eq("user_id", id);
  });
  await test.step("Hochladen, einwilligen, auswerten, Aufgabe bestätigen", async () => {
    await page.goto("/app/documents");
    await page.locator("input[type=file]").setInputFiles("public/demo/carta-comunidad.png");
    await expect(page.getByRole("img", { name: /Originaldokument/ })).toBeVisible();
    expect(await page.getByRole("img", { name: /Originaldokument/ }).evaluate((i: HTMLImageElement) => i.decode().then(() => i.naturalWidth))).toBeGreaterThan(100);
    await page.getByRole("button", { name: "Übersetzen und erklären" }).click();
    await expect(page.getByRole("dialog")).toContainText("Anthropic");
    await page.getByRole("button", { name: "Zustimmen und auswerten" }).click();
    await expect(page.getByText("Sie sollen 640 Euro für die Fassade zahlen.")).toBeVisible({ timeout: 20_000 });
    await page.getByRole("button", { name: "Aufgabe anlegen" }).click();
    await expect(page.getByLabel("Fällig am")).toHaveValue("2027-02-15");
    expect((await db.from("tasks").select("id").eq("user_id", id)).data).toHaveLength(0);
    await page.getByRole("button", { name: "Speichern" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect((await db.from("tasks").select("due_date").eq("user_id", id)).data).toEqual([{ due_date: "2027-02-15" }]);
  });
  await test.step("API ohne Anmeldung und mit falschem Schlüssel gesperrt", async () => {
    for (const p of ["documents/analyze", "account/delete", "billing/checkout", "billing/portal"]) expect((await page.request.post(`/api/${p}`, { data: {} })).status(), p).toBe(401);
    expect((await page.request.get("/api/cron/daily")).status()).toBe(401);
    expect((await page.request.get("/api/cron/daily", { headers: { authorization: "Bearer cron-test" } })).ok()).toBe(true);
  });
  let secret = "";
  await test.step("Zwei-Faktor einrichten und damit anmelden", async () => {
    await page.goto("/app/settings");
    await page.getByRole("button", { name: "Einrichten" }).click();
    secret = await page.getByTestId("mfa-secret").innerText();
    await page.getByLabel("Sechsstelliger Code").fill("000000"); await page.getByRole("dialog").getByRole("button", { name: "Einrichten" }).click();
    await expect(page.getByText("Der Code stimmt nicht.")).toBeVisible();
    await page.getByLabel("Sechsstelliger Code").fill(totp(secret)); await page.getByRole("dialog").getByRole("button", { name: "Einrichten" }).click();
    await expect(page.getByText("Aktiv", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Abmelden" }).click(); await expect(page).toHaveURL("http://localhost:3000/");
    await page.goto("/auth"); await page.getByLabel("E-Mail-Adresse").fill(email); await page.getByLabel("Passwort", { exact: true }).fill("falsch-falsch"); await page.getByRole("button", { name: "Anmelden" }).click();
    await expect(page.getByText("stimmen nicht")).toBeVisible();
    await page.getByLabel("Passwort", { exact: true }).fill(password); await page.getByRole("button", { name: "Anmelden" }).click();
    await expect(page.getByRole("heading", { name: "Code eingeben" })).toBeVisible();
    await page.goto("/app"); await expect(page).toHaveURL(/\/auth/); await expect(page.getByRole("heading", { name: "Code eingeben" })).toBeVisible();
    await page.getByLabel("Sechsstelliger Code").fill(totp(secret)); await page.getByRole("button", { name: "Anmelden" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Casa Prueba" })).toBeVisible();
  });
  await test.step("Daten herunterladen und Konto löschen", async () => {
    await page.goto("/app/settings");
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Meine Daten herunterladen" }).click()]);
    expect(dl.suggestedFilename()).toBe("micasa-daten.json");
    await page.getByRole("button", { name: "Konto löschen" }).click(); await page.getByRole("button", { name: "Endgültig löschen?" }).click();
    await expect(page).toHaveURL("http://localhost:3000/");
    expect((await db.from("documents").select("id").eq("user_id", id)).data).toEqual([]);
    expect((await db.storage.from("documents").list(id)).data).toEqual([]);
  });
  expect(errors).toEqual([]);
});

test("Passwort zurücksetzen", async ({ page }) => {
  const email = `reset-${crypto.randomUUID()}@example.com`, db = admin();
  const { data } = await db.auth.admin.createUser({ email, password, email_confirm: true });
  await page.goto("/auth"); await page.getByRole("button", { name: "Passwort vergessen?" }).click();
  await page.getByLabel("E-Mail-Adresse").fill(email); await page.getByRole("button", { name: "Link senden" }).click();
  await expect(page.getByRole("status")).toBeVisible();
  await page.goto(await mailLink(email));
  await expect(page.getByRole("heading", { name: "Neues Passwort" })).toBeVisible();
  await page.getByLabel("Neues Passwort").fill("anderes-passwort-2"); await page.getByRole("button", { name: "Passwort speichern" }).click();
  await expect(page.getByRole("heading", { name: "Willkommen" })).toBeVisible();
  await db.auth.admin.deleteUser(data.user!.id);
});
