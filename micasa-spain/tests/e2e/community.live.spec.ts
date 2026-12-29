// Der ganze Weg mit lokalem Supabase: Plattform, Hausverwaltung, Import, Einladung, Eigentümer.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import { totp } from "../totp";

const T = process.env, url = T.TEST_SUPABASE_URL!, password = "sicheres-passwort-1", opt = { auth: { persistSession: false, autoRefreshToken: false } };
test.skip(!url, "Lokales Supabase fehlt");
type U = { id: string; email: string; db: SupabaseClient; secret: string };

test("Von der Einladung der Hausverwaltung bis zum Konto des Eigentümers", async ({ browser }) => {
  test.setTimeout(90_000);
  const root = createClient(url, T.TEST_SUPABASE_SERVICE_KEY!, opt);
  const user = async (mfa: boolean): Promise<U> => {
    const email = `e2e-${crypto.randomUUID()}@example.com`, { data } = await root.auth.admin.createUser({ email, password, email_confirm: true });
    const db = createClient(url, T.TEST_SUPABASE_ANON_KEY!, opt); await db.auth.signInWithPassword({ email, password });
    let secret = "";
    if (mfa) { const f = (await db.auth.mfa.enroll({ factorType: "totp" })).data as { id: string; totp: { secret: string } }; secret = f.totp.secret; await db.auth.mfa.challengeAndVerify({ factorId: f.id, code: totp(secret) }); }
    return { id: data.user!.id, email, db, secret };
  };
  const open = async (u: U, invite: string) => {
    const page = await (await browser.newContext({ baseURL: "http://localhost:3000", locale: "de-DE" })).newPage();
    await page.goto(`/invite#${invite}`); await expect(page).toHaveURL(/\/invite$/);
    await page.getByRole("link", { name: "Anmelden oder Konto erstellen" }).click();
    await page.getByLabel("E-Mail-Adresse").fill(u.email); await page.getByLabel("Passwort", { exact: true }).fill(password); await page.getByRole("button", { name: "Anmelden" }).click();
    if (u.secret) { await page.locator("input[name=code]").fill(totp(u.secret)); await page.getByRole("button", { name: "Anmelden" }).click(); }
    await expect(page.getByText("Ihr Zugang ist eingerichtet.")).toBeVisible(); await page.getByRole("link", { name: "Öffnen" }).click();
    return page;
  };
  const load = async (page: Page, kind: string, csv: string) => {
    await page.goto("/admin/import"); await page.getByText(kind, { exact: true }).and(page.locator("label")).click();
    await page.locator("input[type=file]").setInputFiles({ name: `${kind}.csv`, mimeType: "text/csv", buffer: Buffer.from(csv) });
    await page.getByRole("button", { name: "Prüfen" }).click(); await page.getByLabel(/Ich habe die Zeilen geprüft/).check(); await page.getByRole("button", { name: /importieren$/ }).click();
    await expect(page.getByText(/2 Zeilen übernommen, 0 ausgelassen/).first()).toBeVisible();
  };
  const [platform, boss, owner] = await Promise.all([user(true), user(true), user(false)]);
  let company = "";
  try {
    await root.from("platform_admins").insert({ user_id: platform.id });
    const first = (await platform.db.rpc("create_company", { p_name: "Verwaltung Test", p_email: boss.email })).data as string;
    const page = await open(boss, first);
    company = (await root.from("companies").select("id").eq("contact_email", boss.email).single()).data!.id;
    await page.getByLabel("Name der Anlage").fill("Anlage Test"); await page.getByLabel("Land", { exact: true }).selectOption("ES"); await page.getByRole("button", { name: "Anlage anlegen" }).click();
    await expect(page.getByText("Noch keine Einheiten.")).toBeVisible();
    await load(page, "Einheiten", "Einheit;Gebäude\n1A;Haus 1\n1B;Haus 1");
    await load(page, "Eigentümer", `Einheit;Name;E-Mail\n1A;Eva Muster;${owner.email}\n1B;Otto Fremd;otto@example.com`);
    await load(page, "Offene Salden", "Einheit;Betrag;Datum\n1A;250,00;01.12.2026\n1B;777,00;01.12.2026");
    // Mitteilung mit nachgestellter KI übersetzen, das Original bleibt unverändert
    await page.goto("/admin/news"); await page.getByRole("button", { name: "Neue Mitteilung" }).click();
    const dialog = page.getByRole("dialog"); await dialog.getByLabel("Geschrieben auf").selectOption("es");
    await dialog.getByLabel("Überschrift").first().fill("Piscina cerrada"); await dialog.getByLabel("Text").first().fill("Cerrada dos días.");
    await dialog.getByRole("button", { name: "Mit KI übersetzen" }).click(); await expect(dialog.getByLabel("Überschrift").nth(1)).toHaveValue("Schwimmbad geschlossen", { timeout: 15_000 });
    await expect(dialog.getByLabel("Überschrift").first()).toHaveValue("Piscina cerrada");
    await dialog.getByRole("button", { name: "Veröffentlichen" }).click(); await expect(dialog).toHaveCount(0);
    await page.goto("/admin/units"); await page.getByRole("link", { name: "1A" }).click(); await page.getByRole("button", { name: "Einladen", exact: true }).click();
    const link = await page.getByLabel("Einladungslink").inputValue();
    const mine = await open(owner, link.split("#")[1]);
    await expect(mine.getByRole("heading", { level: 1, name: "Anlage Test" })).toBeVisible(); await expect(mine.getByText("250,00 €", { exact: true }).first()).toBeVisible();
    await expect(mine.getByRole("heading", { name: "Schwimmbad geschlossen" })).toBeVisible();
    for (const secret of ["777", "Otto", "1B"]) await expect(mine.locator("main")).not.toContainText(secret);
    // Erinnerung in der Sprache des Eigentümers, Zahlung melden, Schaden mit Foto
    await page.goto("/admin/reminders"); await page.getByRole("checkbox", { name: "Einheit 1B" }).uncheck(); await page.getByRole("button", { name: "Erinnerungen vorbereiten (1)" }).click();
    await dialog.getByLabel("Sprache des Eigentümers").selectOption("de"); await dialog.getByLabel(/Ich habe Beträge/).check(); await dialog.getByRole("button", { name: "1 freigeben" }).click(); await expect(dialog).toHaveCount(0);
    await mine.reload(); await mine.getByText("Nachricht lesen").click(); await expect(mine.getByText(/Guten Tag Eva Muster/)).toBeVisible();
    const box = mine.getByRole("dialog"); await mine.getByRole("button", { name: "Ich habe überwiesen" }).click(); await box.getByRole("button", { name: "Melden" }).click(); await expect(mine.getByText(/Ihre Hausverwaltung prüft den Eingang\./)).toBeVisible();
    await mine.getByRole("button", { name: "Schaden melden" }).click(); await box.getByLabel("Wo?").selectOption("apartment"); await box.getByLabel("Beschreibung").fill("Fleck an der Decke");
    await box.locator("input[type=file]").setInputFiles("public/demo/anlage-pool.jpg"); await box.getByRole("button", { name: "Meldung senden" }).click(); await expect(mine.getByRole("img", { name: "Meine Wohnung: Defekt" })).toBeVisible();
    await page.goto("/admin/issues"); await expect(page.getByText("Fleck an der Decke")).toBeVisible(); await expect(page.getByRole("img", { name: "Meine Wohnung: Defekt" })).toBeVisible();
    // Direkte Nachricht hin und zurück
    await mine.goto("/app/community?go=message"); await mine.getByLabel("Ihre Nachricht").fill("Wann kommt der Maler?"); await mine.getByRole("button", { name: "Senden" }).click(); await expect(mine.getByText("Wann kommt der Maler?")).toBeVisible();
    await page.goto("/admin/messages"); await page.getByRole("link", { name: /Eva Muster/ }).click(); await expect(page.getByRole("list", { name: "Bisherige Nachrichten" }).getByText("Wann kommt der Maler?")).toBeVisible();
    await page.getByLabel("Ihre Nachricht").fill("Am Montag."); await page.getByRole("button", { name: "Senden" }).click(); await expect(page.getByText("Nachricht gesendet")).toBeVisible();
    await mine.reload(); await expect(mine.getByText("Am Montag.")).toBeVisible();
    // Frage: ohne Sammlung an die Verwaltung, danach sofort beantwortet, erst über Stichwörter, dann mit (nachgestellter) KI
    const box2 = mine.locator("#ask"), ask = async (q: string) => { await box2.getByLabel("Was möchten Sie wissen?").fill(q); await box2.getByRole("button", { name: "Antwort suchen" }).click(); };
    await ask("Wann ist der Pool offen?"); await expect(box2.getByText("Dazu gibt es noch keine Antwort")).toBeVisible();
    await page.goto("/admin/answers"); await page.getByRole("button", { name: "Neue Antwort" }).click(); await dialog.getByLabel("Frage", { exact: true }).first().fill("Wann ist der Pool geöffnet?"); await dialog.getByLabel("Antwort", { exact: true }).first().fill("Von 9 bis 21 Uhr.");
    await dialog.getByLabel(/Ich habe geprüft/).check(); await dialog.getByRole("button", { name: "Freigeben" }).click(); await expect(dialog).toHaveCount(0);
    await mine.reload(); await ask("Wann ist der Pool offen?"); await expect(box2.getByText("Von 9 bis 21 Uhr.")).toBeVisible(); await expect(box2.getByText("Über Stichwörter gefunden")).toBeVisible(); await box2.getByRole("button", { name: "Das hilft mir" }).click();
    await page.getByRole("switch", { name: "Suche mit KI" }).click(); await expect(page.getByRole("switch", { name: "Suche mit KI" })).toBeChecked();
    await mine.reload(); await ask("Badezeiten?"); await expect(box2.getByText("Von der KI aus den freigegebenen Antworten ausgesucht")).toBeVisible();
    await page.reload(); await expect(page.getByText("1-mal geholfen", { exact: false })).toBeVisible();
    // Eigentümer kommen weder über die Oberfläche noch über die Schnittstelle in die Verwaltung.
    await mine.goto("/admin"); await expect(mine.getByText("Sie verwalten noch keine Anlage.")).toBeVisible();
    const token = (await owner.db.auth.getSession()).data.session!.access_token, cid = (await root.from("communities").select("id").eq("company_id", company).single()).data!.id;
    const body = { community_id: cid, from: "es", title: "a", body: "b" };
    expect((await mine.request.post("/api/community/translate", { data: body })).status()).toBe(401);
    expect((await mine.request.post("/api/community/translate", { data: body, headers: { authorization: `Bearer ${token}` } })).status()).toBe(403);
    expect((await mine.request.post("/api/community/draft", { data: body, headers: { authorization: `Bearer ${token}` } })).status()).toBe(403);
    expect((await mine.request.post("/api/community/ask", { data: { community_id: cid, question: "Pool?" } })).status()).toBe(401);
    expect((await mine.request.post("/api/community/ask", { data: { community_id: crypto.randomUUID(), question: "Pool?" }, headers: { authorization: `Bearer ${token}` } })).status()).toBe(403);
  } finally {
    if (company) {
      const ids = (await root.from("communities").select("id").eq("company_id", company)).data!.map((c) => c.id);
      for (const t of ["payments", "charges", "units"]) await root.from(t).delete().in("community_id", ids);
      await root.from("communities").delete().in("id", ids); await root.from("companies").delete().eq("id", company);
    }
    for (const u of [platform, boss, owner]) await root.auth.admin.deleteUser(u.id);
  }
});
