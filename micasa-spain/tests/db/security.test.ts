// Läuft gegen ein echtes lokales Supabase (npx supabase start), mit echten Konten und Tokens.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { applyRetention, sendReminders, type Mail } from "@/server/daily";

const url = process.env.TEST_SUPABASE_URL!, anon = process.env.TEST_SUPABASE_ANON_KEY!, service = process.env.TEST_SUPABASE_SERVICE_KEY!;
const opt = { auth: { persistSession: false } };
describe.skipIf(!url)("Datenbank und Speicher", () => {
  let admin: SupabaseClient;
  type U = { id: string; email: string; db: SupabaseClient };
  let a: U, b: U;
  const user = async (name: string): Promise<U> => {
    const email = `${name}-${crypto.randomUUID()}@example.com`, password = "sicheres-passwort-1";
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) throw error;
    const db = createClient(url, anon, opt);
    await db.auth.signInWithPassword({ email, password });
    return { id: data.user!.id, email, db };
  };
  const plan = (u: U, p: string) => admin.from("subscriptions").update({ plan: p }).eq("user_id", u.id);
  const doc = (u: U, x = {}) => ({ title: "Brief", file_path: `${u.id}/${crypto.randomUUID()}.pdf`, mime_type: "application/pdf", size_bytes: 20, ...x });
  const pdf = new Blob(["%PDF-1.7 test"], { type: "application/pdf" });

  beforeAll(async () => { admin = createClient(url, service, opt); [a, b] = await Promise.all([user("a"), user("b")]); });
  afterAll(async () => { for (const u of [a, b]) if (u) await admin.auth.admin.deleteUser(u.id); });

  it("legt Profil und kostenlosen Tarif an", async () => {
    expect((await a.db.from("profiles").select("*")).data).toMatchObject([{ id: a.id, locale: "de", ai_consent_at: null }]);
    expect((await a.db.from("subscriptions").select("plan")).data).toEqual([{ plan: "free" }]);
  });
  it("trennt Konten in jeder Tabelle", async () => {
    const { data: p } = await a.db.from("properties").insert({ name: "Casa A" }).select().single();
    await a.db.from("tasks").insert({ title: "T" }); await a.db.from("expenses").insert({ category: "tax", amount: 5, spent_on: "2026-01-01" });
    for (const t of ["properties", "tasks", "expenses", "documents", "tax_declarations", "ai_usage"]) expect((await b.db.from(t).select("*")).data, t).toEqual([]);
    // Das Protokoll enthält bei jedem Konto eigene Einträge, aber nie fremde.
    const log = (await b.db.from("audit_log").select("user_id")).data!;
    expect(log.length).toBeGreaterThan(0); expect(log.every((x) => x.user_id === b.id)).toBe(true);
    expect((await b.db.from("profiles").select("id")).data).toEqual([{ id: b.id }]);
    expect((await b.db.from("properties").update({ name: "gekapert" }).eq("id", p.id).select()).data).toEqual([]);
    expect((await b.db.from("properties").delete().eq("id", p.id).select()).data).toEqual([]);
    expect((await b.db.from("properties").insert({ name: "x", user_id: a.id })).error).toBeTruthy();
    expect((await b.db.from("tasks").insert({ title: "x", property_id: p.id })).error, "fremde Immobilie verknüpfen").toBeTruthy();
    expect((await a.db.from("tasks").update({ user_id: b.id }).eq("title", "T")).error, "Besitzer wechseln").toBeTruthy();
  });
  it("Besucher ohne Anmeldung sehen und schreiben nichts", async () => {
    const guest = createClient(url, anon, opt);
    for (const t of ["profiles", "properties", "documents", "subscriptions"]) expect((await guest.from(t).select("*")).data ?? [], t).toEqual([]);
    expect((await guest.from("tasks").insert({ title: "x" })).error).toBeTruthy();
  });
  it("niemand schaltet sich selbst Premium oder KI-Kontingent frei", async () => {
    await a.db.from("subscriptions").update({ plan: "premium_plus" }).eq("user_id", a.id);
    expect((await a.db.from("subscriptions").select("plan").single()).data).toEqual({ plan: "free" });
    expect((await a.db.from("audit_log").delete().eq("user_id", a.id)).error).toBeTruthy();
    expect((await a.db.rpc("reserve_ai_analysis", { uid: a.id, doc: crypto.randomUUID() })).error).toBeTruthy();
    expect((await a.db.from("profiles").update({ created_at: "2020-01-01" }).eq("id", a.id)).error).toBeTruthy();
  });
  it("setzt Tarifgrenzen durch, Bearbeiten bleibt möglich", async () => {
    expect((await a.db.from("properties").insert({ name: "Zweite" })).error?.message).toBe("limit_properties");
    expect((await a.db.from("properties").update({ name: "Casa A2" }).eq("name", "Casa A").select()).data).toHaveLength(1);
    const { data: p } = await a.db.from("properties").select("id").single();
    expect((await a.db.from("tax_declarations").insert({ property_id: p!.id, tax_year: 2025 })).error?.message).toBe("limit_tax");
    await plan(a, "premium_plus");
    expect((await a.db.from("properties").insert({ name: "Zweite" })).error).toBeNull();
    expect((await a.db.from("tax_declarations").insert({ property_id: p!.id, tax_year: 2025 })).error).toBeNull();
    await plan(a, "free");
    for (let i = 0; i < 5; i++) await a.db.from("documents").insert(doc(a, { size_bytes: 10485760 }));
    expect((await a.db.from("documents").insert(doc(a, { size_bytes: 10485760 }))).error?.message).toBe("limit_storage");
    await a.db.from("documents").delete().eq("size_bytes", 10485760);
  });
  it("Dateien: privat, nur angemeldet, nur für Eigentümer", async () => {
    const d = doc(a), files = a.db.storage.from("documents"), other = b.db.storage.from("documents");
    expect((await files.upload(d.file_path, pdf)).error, "ohne Eintrag").toBeTruthy();
    await a.db.from("documents").insert(d);
    expect((await files.upload(d.file_path, pdf)).error).toBeNull();
    expect((await other.download(d.file_path)).error).toBeTruthy();
    expect((await other.createSignedUrl(d.file_path, 60)).error).toBeTruthy();
    expect((await other.list(a.id)).data).toEqual([]);
    await other.remove([d.file_path]);
    expect((await files.download(d.file_path)).error).toBeNull();
    expect((await fetch(`${url}/storage/v1/object/public/documents/${d.file_path}`)).ok).toBe(false);
    const signed = (await files.createSignedUrl(d.file_path, 60)).data!.signedUrl;
    expect((await fetch(signed)).ok).toBe(true);
    const html = doc(a); await a.db.from("documents").insert(html);
    expect((await files.upload(html.file_path, new Blob(["<script>"], { type: "text/html" }))).error, "falscher Dateityp").toBeTruthy();
    expect((await a.db.from("documents").insert(doc(b))).error, "Pfad eines anderen").toBeTruthy();
  });
  it("Analyse lässt sich nicht fälschen; Einwilligung, Tarif und Kontingent gelten", async () => {
    const { data: d } = await a.db.from("documents").insert({ ...doc(a), analysis: { summary: "falsch" }, analysis_status: "done" }).select().single();
    expect(d).toMatchObject({ analysis: null, analysis_status: "none" });
    await a.db.from("documents").update({ analysis: { x: 1 }, file_path: `${a.id}/anders.pdf` }).eq("id", d.id);
    expect((await a.db.from("documents").select("analysis, file_path").eq("id", d.id).single()).data).toEqual({ analysis: null, file_path: d.file_path });
    const reserve = async () => (await admin.rpc("reserve_ai_analysis", { uid: a.id, doc: d.id })).data;
    expect(await reserve()).toBe("consent");
    await a.db.from("profiles").update({ ai_consent_at: new Date().toISOString() }).eq("id", a.id);
    expect(await reserve()).toBe("plan");
    await plan(a, "premium");
    expect((await Promise.all([reserve(), reserve()])).sort(), "gleichzeitig").toEqual(["busy", "ok"]);
    await admin.from("documents").update({ analysis_status: "done" }).eq("id", d.id);
    await admin.from("ai_usage").insert(Array.from({ length: 49 }, () => ({ user_id: a.id })));
    expect(await reserve()).toBe("quota");
  });
  it("mit eingerichteter Zwei-Faktor-Anmeldung reicht das Passwort nicht", async () => {
    const { data: f, error } = await b.db.auth.mfa.enroll({ factorType: "totp" });
    expect(error).toBeNull();
    await b.db.from("tasks").insert({ title: "geheim" });
    const { default: pg } = await import("pg");
    const c = new pg.Client(process.env.TEST_DB_URL); await c.connect();
    await c.query("update auth.mfa_factors set status='verified' where id=$1", [f!.id]); await c.end();
    expect((await b.db.from("tasks").select("*")).data).toEqual([]);
    expect((await b.db.from("profiles").select("*")).data).toEqual([]);
    expect((await b.db.from("tasks").insert({ title: "x" })).error).toBeTruthy();
    expect((await b.db.storage.from("documents").upload(`${b.id}/x.pdf`, pdf)).error).toBeTruthy();
  });
  it("erinnert je Aufgabe genau einmal und nur mit Premium", async () => {
    await a.db.from("profiles").update({ email_reminders: true }).eq("id", a.id);
    await a.db.from("tasks").insert({ title: "Fällig", due_date: "2026-12-30", remind_days: 5 });
    const mails: Mail[] = [], run = () => sendReminders(admin, "2026-12-28", "https://example.com", async (m) => { mails.push(m); });
    await sendReminders(admin, "2026-12-28", "x", async () => { throw new Error("Versand kaputt"); });
    await run(); await run();
    expect(mails.filter((m) => m.to === a.email)).toHaveLength(1);
    await a.db.from("tasks").update({ email_reminded_at: null }).eq("title", "Fällig"); await plan(a, "free"); await run();
    expect(mails.filter((m) => m.to === a.email)).toHaveLength(1);
  });
  it("Aufbewahrungsfrist löscht alte Dateien, aber keine Steuernachweise", async () => {
    await admin.from("documents").delete().eq("user_id", a.id);
    const mk = async () => { const d = doc(a); const { data } = await a.db.from("documents").insert(d).select().single(); await a.db.storage.from("documents").upload(d.file_path, pdf); await admin.from("documents").update({ created_at: "2015-01-01" }).eq("id", data.id); return data; };
    const old = await mk(), proof = await mk();
    await a.db.from("tax_declarations").update({ proof_document_id: proof.id }).eq("tax_year", 2025);
    await a.db.from("profiles").update({ retention_months: 60 }).eq("id", a.id);
    await applyRetention(admin);
    expect((await a.db.from("documents").select("id")).data).toEqual([{ id: proof.id }]);
    expect((await a.db.storage.from("documents").download(old.file_path)).error).toBeTruthy();
  });
  it("Kontolöschung entfernt alle Zeilen", async () => {
    const c = await user("c"); await c.db.from("tasks").insert({ title: "weg" });
    expect((await admin.auth.admin.deleteUser(c.id)).error).toBeNull();
    for (const t of ["tasks", "audit_log", "subscriptions"]) expect((await admin.from(t).select("*").eq("user_id", c.id)).data, t).toEqual([]);
  });
});
