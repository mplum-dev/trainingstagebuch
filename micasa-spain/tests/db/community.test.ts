// Versucht gezielt, fremde Anlagen und fremde Salden zu erreichen. Läuft gegen ein echtes lokales Supabase.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { totp } from "../totp";

const url = process.env.TEST_SUPABASE_URL!, anon = process.env.TEST_SUPABASE_ANON_KEY!, service = process.env.TEST_SUPABASE_SERVICE_KEY!;
const opt = { auth: { persistSession: false, autoRefreshToken: false } };
type U = { id: string; email: string; db: SupabaseClient };
const ok = <T>(r: { data: T; error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message); return r.data as NonNullable<T>; };

describe.skipIf(!url)("Eigentümergemeinschaften", () => {
  let root: SupabaseClient, platform: U, boss: U, admin: U, rival: U, anna: U, ben: U, chair: U, heir: U;
  let company: string, rivalCompany: string, community: string, other: string, u1: string, u2: string, o1: string, o2: string;
  const user = async (name: string, mfa = false): Promise<U> => {
    const email = `${name}-${crypto.randomUUID()}@example.com`, password = "sicheres-passwort-1";
    const { data } = await root.auth.admin.createUser({ email, password, email_confirm: true });
    const db = createClient(url, anon, opt); await db.auth.signInWithPassword({ email, password });
    if (mfa) {
      const f = ok(await db.auth.mfa.enroll({ factorType: "totp" })) as { id: string; totp: { secret: string } };
      ok(await db.auth.mfa.challengeAndVerify({ factorId: f.id, code: totp(f.totp.secret) }));
    }
    return { id: data.user!.id, email, db };
  };
  const charge = (unit_id: string, amount: number, due_date: string, x = {}) => ({ community_id: community, unit_id, kind: "regular", title: "Hausgeld", amount, due_date, source_key: `c:${unit_id}:${due_date}`, ...x });
  const pay = (unit_id: string, amount: number, paid_on: string, x = {}) => ({ community_id: community, unit_id, amount, paid_on, source_key: `p:${crypto.randomUUID()}`, ...x });
  const PRIVATE = ["units", "ownerships", "charges", "payments", "budget_lines", "community_expenses", "import_batches", "community_audit", "invitations"];
  // invitations.token_hash ist nicht lesbar, deshalb keine Sternabfrage
  const rows = async (u: U, t: string) => ok(await u.db.from(t).select(t === "invitations" ? "id" : "*").limit(500)) as unknown as Record<string, unknown>[];

  beforeAll(async () => {
    root = createClient(url, service, opt);
    [platform, boss, admin, rival, anna, ben, chair, heir] = await Promise.all([user("plattform", true), user("firma", true), user("verwalter", true), user("konkurrenz", true), user("anna"), user("ben"), user("praesident"), user("erbe")]);
    ok(await root.from("platform_admins").insert({ user_id: platform.id }).select());
  });
  afterAll(async () => {
    if (!root) return;
    for (const c of [company, rivalCompany].filter(Boolean)) {
      const ids = ok(await root.from("communities").select("id").eq("company_id", c)).map((x) => x.id);
      for (const t of ["payments", "charges", "units"]) await root.from(t).delete().in("community_id", ids);
      await root.from("communities").delete().in("id", ids); await root.from("companies").delete().eq("id", c);
    }
    await Promise.all([platform, boss, admin, rival, anna, ben, chair, heir].filter(Boolean).map((u) => root.auth.admin.deleteUser(u.id)));
  });

  it("Aufbau: Plattform → Firma → Anlage → Verwalter, alles über Einladungen", async () => {
    expect((await boss.db.rpc("create_company", { p_name: "Selbst ernannt", p_email: boss.email })).error?.message).toBe("forbidden");
    const t1 = ok(await platform.db.rpc("create_company", { p_name: "Verwaltung Muster", p_email: boss.email })) as string;
    const t2 = ok(await platform.db.rpc("create_company", { p_name: "Konkurrenz", p_email: rival.email })) as string;
    expect(ok(await boss.db.rpc("accept_invitation", { p_token: t1 }))).toBe("company_admin"); ok(await rival.db.rpc("accept_invitation", { p_token: t2 }));
    company = ok(await boss.db.from("companies").select("id").single()).id; rivalCompany = ok(await rival.db.from("companies").select("id").single()).id;
    ok(await boss.db.from("communities").insert({ company_id: company, name: "Anlage A" })); ok(await rival.db.from("communities").insert({ company_id: rivalCompany, name: "Anlage B" }));
    community = ok(await boss.db.from("communities").select("id").single()).id; other = ok(await rival.db.from("communities").select("id").single()).id;
    expect((await boss.db.from("communities").insert({ company_id: rivalCompany, name: "x" })).error).toBeTruthy();
    const t3 = ok(await boss.db.rpc("invite_staff", { p_community: community, p_role: "community_admin", p_email: admin.email })) as string;
    expect(ok(await admin.db.rpc("accept_invitation", { p_token: t3 }))).toBe("community_admin");
    // Verwalter dürfen keine weiteren Verwalter ernennen.
    expect((await admin.db.rpc("invite_staff", { p_community: community, p_role: "community_admin", p_email: "x@example.com" })).error?.message).toBe("forbidden");
    expect((await admin.db.from("memberships").insert({ user_id: admin.id, company_id: company, role: "company_admin" })).error).toBeTruthy();
  });

  it("Einheiten, Eigentümer und Buchungen anlegen", async () => {
    const units = ok(await admin.db.from("units").insert([{ community_id: community, label: "1" }, { community_id: community, label: "2" }]).select());
    [u1, u2] = units.map((u) => u.id);
    const own = [{ community_id: community, unit_id: u1, owner_name: "Anna", email: anna.email }, { community_id: community, unit_id: u2, owner_name: "Ben", email: ben.email }];
    [o1, o2] = ok(await admin.db.from("ownerships").insert(own).select()).map((o) => o.id);
    ok(await admin.db.from("charges").insert([charge(u1, 450, "2026-01-15"), charge(u2, 999, "2026-01-15")]));
    ok(await admin.db.from("payments").insert([pay(u1, 200, "2026-01-20"), pay(u2, 111, "2026-01-20")]));
    ok(await admin.db.from("budget_lines").insert({ community_id: community, year: 2026, category: "pool", planned: 100 }));
    ok(await admin.db.from("community_expenses").insert({ community_id: community, category: "pool", title: "Chlor", amount: 10, spent_on: "2026-02-01" }));
    expect((await admin.db.from("ownerships").insert({ ...own[0], owner_name: "X", user_id: admin.id })).error, "Person direkt zuordnen").toBeTruthy();
    expect((await admin.db.from("ownerships").update({ user_id: admin.id }).eq("id", o1)).error).toBeTruthy();
  });

  it("vor der Einladung sieht ein Eigentümer nichts, auch nicht mit passender E-Mail", async () => {
    for (const t of [...PRIVATE, "communities", "announcements"]) expect(await rows(anna, t), t).toEqual([]);
  });

  it("Einladung: nur richtige E-Mail, nur einmal, nicht abgelaufen, nicht ratbar", async () => {
    const token = ok(await admin.db.rpc("invite_owner", { p_ownership: o1 })) as string;
    expect(token).toMatch(/^[0-9a-f]{64}$/);
    expect((await ben.db.rpc("accept_invitation", { p_token: token })).error?.message).toBe("invite_other_email");
    expect((await ben.db.rpc("accept_invitation", { p_token: "0".repeat(64) })).error?.message).toBe("invite_invalid");
    expect((await createClient(url, anon, opt).rpc("accept_invitation", { p_token: token })).error).toBeTruthy();
    expect((await admin.db.from("invitations").select("token_hash")).error, "Fingerabdruck lesen").toBeTruthy();
    const second = ok(await admin.db.rpc("invite_owner", { p_ownership: o1 })) as string;
    expect((await anna.db.rpc("accept_invitation", { p_token: token })).error?.message, "ersetzte Einladung").toBe("invite_invalid");
    await root.from("invitations").update({ expires_at: "2020-01-01" }).eq("ownership_id", o1);
    expect((await anna.db.rpc("accept_invitation", { p_token: second })).error?.message, "abgelaufen").toBe("invite_invalid");
    const third = ok(await admin.db.rpc("invite_owner", { p_ownership: o1 })) as string;
    expect(ok(await anna.db.rpc("accept_invitation", { p_token: third }))).toBe("owner");
    expect((await anna.db.rpc("accept_invitation", { p_token: third })).error?.message, "zweites Mal").toBe("invite_invalid");
    ok(await ben.db.rpc("accept_invitation", { p_token: ok(await admin.db.rpc("invite_owner", { p_ownership: o2 })) }));
    expect((await anna.db.rpc("invite_owner", { p_ownership: o2 })).error?.message).toBe("forbidden");
  });

  it("Eigentümer sehen nur das eigene Konto und ändern nichts", async () => {
    expect((await rows(anna, "charges")).map((c) => c.amount)).toEqual([450]); expect((await rows(anna, "payments")).map((c) => c.amount)).toEqual([200]);
    expect((await rows(anna, "units")).map((u) => u.id)).toEqual([u1]); expect((await rows(anna, "ownerships")).map((o) => o.owner_name)).toEqual(["Anna"]);
    expect(ok(await anna.db.from("charges").select("*").eq("unit_id", u2))).toEqual([]);
    for (const t of ["budget_lines", "community_expenses", "import_batches", "community_audit", "invitations", "memberships"]) expect(await rows(anna, t), t).toEqual([]);
    expect((await anna.db.from("payments").insert(pay(u1, 250, "2026-02-01"))).error).toBeTruthy();
    expect((await anna.db.from("charges").update({ cancelled_at: "2026-02-01", cancel_reason: "gratis" }).eq("unit_id", u1).select()).data).toEqual([]);
    expect((await anna.db.from("announcements").insert({ community_id: community, category: "other", source_locale: "de", texts: { de: {} } })).error).toBeTruthy();
    for (const f of ["community_totals", "pilot_metrics"]) expect((await anna.db.rpc(f, { p_community: community })).error?.message, f).toBe("forbidden");
    expect((await anna.db.rpc("reserve_community_ai", { p_community: community })).error).toBeTruthy();
  });

  it("Firmen sind getrennt, die Plattform sieht keine Finanzdaten", async () => {
    for (const u of [rival, platform]) for (const t of PRIVATE) expect((await rows(u, t)).filter((r) => r.community_id === community || r.id === u1), `${u.email} ${t}`).toEqual([]);
    expect(await rows(platform, "communities")).toEqual([]); expect(await rows(platform, "charges")).toEqual([]);
    expect((await rival.db.from("charges").insert(charge(u1, 1, "2026-03-01"))).error).toBeTruthy();
    // Fremde Einheit in die eigene Anlage ziehen
    expect((await rival.db.from("charges").insert({ ...charge(u1, 1, "2026-03-01"), community_id: other })).error).toBeTruthy();
    expect((await rival.db.from("units").update({ community_id: other }).eq("id", u1).select()).data).toEqual([]);
    for (const u of [rival, platform]) expect((await u.db.rpc("invite_owner", { p_ownership: o1 })).error?.message).toBe("forbidden");
    expect(ok(await rival.db.rpc("can_manage", { p_community: community }))).toBe(false);
  });

  it("Verwalter ohne zweiten Schritt haben keinen Zugriff", async () => {
    const db = createClient(url, anon, opt); await db.auth.signInWithPassword({ email: admin.email, password: "sicheres-passwort-1" });
    for (const t of ["units", "charges", "communities"]) expect((await db.from(t).select("*")).data, t).toEqual([]);
    const plain = await user("ohne-mfa");
    ok(await root.from("memberships").insert({ user_id: plain.id, community_id: community, role: "community_admin" }).select());
    expect(await rows(plain, "charges")).toEqual([]); await root.auth.admin.deleteUser(plain.id);
  });

  it("Präsident sieht Summen und Haushalt, aber keine Salden", async () => {
    ok(await chair.db.rpc("accept_invitation", { p_token: ok(await admin.db.rpc("invite_staff", { p_community: community, p_role: "president", p_email: chair.email })) }));
    expect(ok(await chair.db.rpc("community_totals", { p_community: community }))).toEqual({ units: 2, charged: 1449, received: 311 });
    expect(await rows(chair, "budget_lines")).toHaveLength(1);
    for (const t of ["units", "ownerships", "charges", "payments", "invitations", "community_audit"]) expect(await rows(chair, t), t).toEqual([]);
    expect((await chair.db.from("budget_lines").insert({ community_id: community, year: 2027, category: "pool", planned: 1 })).error).toBeTruthy();
  });

  it("Buchungen sind unveränderlich, Storno braucht einen Grund und steht im Protokoll", async () => {
    expect((await admin.db.from("charges").update({ amount: 1 }).eq("unit_id", u1)).error).toBeTruthy();
    expect((await admin.db.from("payments").update({ amount: 1 }).eq("unit_id", u1)).error).toBeTruthy();
    expect((await admin.db.from("payments").delete().eq("unit_id", u1)).error).toBeTruthy();
    const p = ok(await admin.db.from("payments").insert(pay(u1, 77, "2026-03-01", { source_key: "p:storno" })).select().single());
    expect((await admin.db.from("payments").update({ reversed_at: "2020-01-01" }).eq("id", p.id)).error?.message).toBe("ledger_reason");
    const done = ok(await admin.db.from("payments").update({ reversed_at: "2020-01-01", reverse_reason: "Falsche Einheit" }).eq("id", p.id).select().single());
    expect(done.reversed_at.startsWith("2020"), "Zeitpunkt setzt die Datenbank").toBe(false); expect(done.source_key).toBe(`x:${p.id}:p:storno`);
    expect((await admin.db.from("payments").update({ reversed_at: null }).eq("id", p.id)).error?.message).toBe("ledger_locked");
    const log = (await rows(admin, "community_audit")).filter((l) => l.entity_id === p.id);
    expect(log.map((l) => l.action)).toEqual(["insert", "update"]); expect(log[1]).toMatchObject({ actor: admin.id, details: { amount: 77, reverse_reason: "Falsche Einheit" } });
    expect((await admin.db.from("community_audit").delete().eq("entity_id", p.id)).error).toBeTruthy();
    expect((await admin.db.from("units").delete().eq("id", u1)).error, "Einheit mit Buchungen löschen").toBeTruthy();
  });

  it("doppelte Forderungen und Zahlungen weist die Datenbank ab", async () => {
    expect((await admin.db.from("charges").insert(charge(u1, 450, "2026-01-15"))).error?.code).toBe("23505");
    const again = await admin.db.from("charges").upsert([charge(u1, 450, "2026-01-15"), charge(u1, 450, "2026-04-15")], { onConflict: "community_id,source_key", ignoreDuplicates: true }).select();
    expect(ok(again)).toHaveLength(1);
  });

  it("Eigentümerwechsel: neue und alte Eigentümer sehen nur ihre Zeit", async () => {
    ok(await admin.db.from("ownerships").update({ valid_to: "2026-03-31" }).eq("id", o1).select());
    const o3 = ok(await admin.db.from("ownerships").insert({ community_id: community, unit_id: u1, owner_name: "Erbe", email: heir.email, valid_from: "2026-04-01" }).select().single());
    ok(await heir.db.rpc("accept_invitation", { p_token: ok(await admin.db.rpc("invite_owner", { p_ownership: o3.id })) }));
    expect((await rows(heir, "charges")).map((c) => c.due_date)).toEqual(["2026-04-15"]); expect(await rows(heir, "payments")).toEqual([]);
    expect((await rows(anna, "charges")).map((c) => c.due_date)).toEqual(["2026-01-15"]);
    expect(await rows(anna, "communities"), "ausgeschieden").toEqual([]); expect(await rows(heir, "communities")).toHaveLength(1);
  });

  it("Mitteilungen: geplante bleiben verborgen, Lesen zählt nur für sich selbst", async () => {
    const a = (publish_at: string) => ({ community_id: community, category: "pool", source_locale: "es", texts: { es: { title: "Piscina", body: "Cerrada" } }, publish_at });
    const [now] = ok(await admin.db.from("announcements").insert([a("2026-01-01"), a("2099-01-01")]).select());
    expect((await rows(heir, "announcements")).map((x) => x.id)).toEqual([now.id]); expect(await rows(rival, "announcements")).toEqual([]);
    expect((await heir.db.from("announcement_reads").insert({ announcement_id: now.id, community_id: community })).error).toBeNull();
    expect((await rival.db.from("announcement_reads").insert({ announcement_id: now.id, community_id: community })).error).toBeTruthy();
    expect((await heir.db.from("community_activity").insert({ community_id: community, kind: "statement" })).error).toBeNull();
    expect(ok(await admin.db.rpc("pilot_metrics", { p_community: community }))).toEqual({ invited: 3, activated: 3, active30: 1, statements: 1, reads: 1 });
  });

  it("Erinnerungen: nur die Verwaltung gibt frei, nur die eigene ist sichtbar, danach unveränderlich", async () => {
    const r = (unit_id: string, x = {}) => ({ community_id: community, unit_id, locale: "de", amount: 250, subject: "Erinnerung", body: "Text", ...x });
    ok(await admin.db.from("payment_reminders").insert([r(u1), r(u2, { amount: 777 })]).select());
    expect((await rows(heir, "payment_reminders")).map((x) => x.amount)).toEqual([250]); expect((await rows(ben, "payment_reminders")).map((x) => x.amount)).toEqual([777]);
    for (const u of [anna, rival, platform, chair]) expect(await rows(u, "payment_reminders"), u.email).toEqual([]);
    expect((await admin.db.from("payment_reminders").insert(r(u1))).error?.code, "zweite am selben Tag").toBe("23505");
    for (const u of [heir, rival, chair]) expect((await u.db.from("payment_reminders").insert(r(u2))).error, u.email).toBeTruthy();
    expect((await admin.db.from("payment_reminders").update({ amount: 1 }).eq("unit_id", u1)).error).toBeTruthy(); expect((await admin.db.from("payment_reminders").delete().eq("unit_id", u1)).error).toBeTruthy();
    ok(await admin.db.from("ownerships").update({ locale: "de" }).eq("id", o2).select()); expect((await ben.db.from("ownerships").update({ locale: "en" }).eq("id", o2).select()).data).toEqual([]);
  });

  it("Gemeldete Zahlung ist nur ein Hinweis und ändert kein Konto", async () => {
    const n = (unit_id: string, x = {}) => ({ community_id: community, unit_id, amount: 777, paid_on: "2026-05-01", ...x }), before = (await rows(admin, "payments")).length;
    expect((await ben.db.from("payment_notices").insert(n(u1))).error, "fremde Einheit").toBeTruthy(); expect((await anna.db.from("payment_notices").insert(n(u1))).error, "früherer Eigentümer").toBeTruthy();
    expect((await ben.db.from("payment_notices").insert(n(u2, { status: "confirmed" }))).error, "selbst bestätigt").toBeTruthy(); expect((await ben.db.from("payment_notices").insert(n(u2, { community_id: other }))).error).toBeTruthy();
    const mine = ok(await ben.db.from("payment_notices").insert(n(u2)).select().single());
    expect((await ben.db.from("payment_notices").insert(n(u2))).error?.code, "zweite offene").toBe("23505");
    expect((await ben.db.from("payment_notices").update({ status: "confirmed" }).eq("id", mine.id).select()).data).toEqual([]);
    for (const u of [heir, rival, chair]) expect(await rows(u, "payment_notices"), u.email).toEqual([]);
    expect(await rows(admin, "payments")).toHaveLength(before);
    ok(await admin.db.from("payment_notices").update({ status: "not_found" }).eq("id", mine.id).select().single());
    expect(ok(await admin.db.from("payment_notices").update({ status: "confirmed" }).eq("id", mine.id).select()), "schon erledigt").toEqual([]);
    expect((await rows(ben, "payment_notices"))[0].status).toBe("not_found");
  });

  it("Schäden: Nachbarn sehen nur Ort und Stand, private Meldungen gar nicht", async () => {
    const report = (u: U, x = {}) => u.db.rpc("report_issue", { p_community: community, p_unit: u2, p_place: "pool", p_problem: "broken", p_body: "Pumpe kaputt, Ben", p_locale: "de", p_photo: true, ...x });
    const pool = ok(await report(ben)) as string, flat = ok(await report(ben, { p_place: "apartment", p_photo: false })) as string;
    for (const [u, x] of [[ben, { p_unit: u1 }], [anna, { p_unit: u1 }], [anna, { p_unit: null }], [rival, { p_unit: null }], [chair, { p_unit: null, p_place: "apartment" }]] as const) expect((await report(u, x)).error?.message, u.email).toBe("forbidden");
    expect((await createClient(url, anon, opt).rpc("report_issue", { p_community: community, p_unit: u2, p_place: "pool", p_problem: "broken", p_body: "abc", p_locale: "de", p_photo: false })).error).toBeTruthy();
    expect((await report(ben, { p_place: "mond" })).error).toBeTruthy(); expect((await ben.db.from("issues").insert({ community_id: community, place: "pool", problem: "leak" })).error, "am Weg vorbei").toBeTruthy();
    expect((await rows(ben, "issues")).map((i) => i.id).sort()).toEqual([pool, flat].sort()); expect(await rows(ben, "issue_details")).toHaveLength(2);
    for (const u of [heir, chair]) { expect((await rows(u, "issues")).map((i) => i.id), u.email).toEqual([pool]); expect(await rows(u, "issue_details"), u.email).toEqual([]); }
    for (const u of [anna, rival, platform]) for (const t of ["issues", "issue_details"]) expect(await rows(u, t), `${u.email} ${t}`).toEqual([]);
    expect(await rows(admin, "issue_details")).toHaveLength(2);
    // Foto: nur wer gemeldet hat, nur zur eigenen Meldung, nur einmal
    const path = `${community}/${pool}.jpg`, photo = new Blob([new Uint8Array([255, 216, 255, 217])], { type: "image/jpeg" }), put = (u: U, p = path) => u.db.storage.from("issues").upload(p, photo, { contentType: "image/jpeg" });
    for (const u of [heir, rival, chair]) expect((await put(u)).error, u.email).toBeTruthy();
    expect((await put(ben, `${community}/${flat}.jpg`)).error, "ohne Foto gemeldet").toBeTruthy(); expect((await put(ben, `${community}/frei.jpg`)).error).toBeTruthy();
    expect((await put(ben)).error).toBeNull(); expect((await put(ben)).error, "überschreiben").toBeTruthy();
    for (const u of [ben, admin]) expect((await u.db.storage.from("issues").createSignedUrl(path, 60)).error, u.email).toBeNull();
    for (const u of [heir, rival, chair, anna]) expect((await u.db.storage.from("issues").createSignedUrl(path, 60)).error, u.email).toBeTruthy();
    // Stand und Antwort setzt nur die Verwaltung, die Beschreibung bleibt wie geschrieben.
    const reply = { status: "progress", reply_locale: "es", reply: { es: "Viene el técnico" } };
    for (const u of [ben, heir, rival]) expect((await u.db.from("issues").update(reply).eq("id", pool).select()).data, u.email).toEqual([]);
    ok(await admin.db.from("issues").update(reply).eq("id", pool).select().single()); expect((await rows(heir, "issues"))[0]).toMatchObject({ status: "progress", reply: reply.reply });
    expect((await admin.db.from("issues").update({ place: "apartment" }).eq("id", pool)).error).toBeTruthy(); expect((await admin.db.from("issue_details").update({ body: "anders" }).eq("id", pool)).error).toBeTruthy();
    ok(await admin.db.from("issue_details").update({ texts: { es: "Bomba" } }).eq("id", pool).select().single());
    for (let i = 0; i < 8; i++) ok(await report(ben, { p_photo: false }));
    expect((await report(ben)).error?.message, "Tagesgrenze").toBe("issue_limit");
    await root.storage.from("issues").remove([path]);
  });

  it("Nachrichten: nur die Person selbst und ihre Verwaltung, Wortlaut unveränderlich", async () => {
    const m = (unit_id: string, owner_id: string, from_manager: boolean, x = {}) => ({ community_id: community, unit_id, owner_id, from_manager, body: "Geheim", locale: "de", ...x }), send = (u: U, r: object) => u.db.from("messages").insert(r);
    expect((await send(ben, m(u2, ben.id, false))).error).toBeNull(); expect((await send(admin, m(u2, ben.id, true, { texts: { es: "Secreto" } }))).error).toBeNull();
    for (const [u, r, why] of [[ben, m(u1, ben.id, false), "fremde Einheit"], [ben, m(u2, heir.id, false), "fremder Name"], [ben, m(u2, ben.id, true), "als Verwaltung"], [anna, m(u1, anna.id, false), "früher Eigentümer"], [rival, m(u2, ben.id, true), "fremde Verwaltung"], [chair, m(u2, ben.id, true), "Vorsitz"], [admin, m(u2, heir.id, true), "Person ohne diese Einheit"], [ben, m(u2, ben.id, false, { community_id: other }), "fremde Anlage"], [ben, m(u2, ben.id, false, { read_at: "2026-01-01" }), "selbst gelesen"]] as const) expect((await send(u, r)).error, why).toBeTruthy();
    expect((await createClient(url, anon, opt).from("messages").select("id")).data ?? []).toEqual([]);
    for (const u of [heir, chair, anna, rival, platform]) expect(await rows(u, "messages"), u.email).toEqual([]);
    expect(await rows(ben, "messages")).toHaveLength(2); expect(await rows(admin, "messages")).toHaveLength(2);
    // Gelesen setzt nur die Gegenseite
    const read = async () => Object.fromEntries((await rows(admin, "messages")).map((x) => [x.from_manager ? "verwaltung" : "ben", Boolean(x.read_at)])), mark = (u: U, p_manager: boolean) => u.db.rpc("read_messages", { p_unit: u2, p_owner: ben.id, p_manager });
    for (const u of [heir, rival, chair]) { await mark(u, true); await mark(u, false); } await mark(ben, true);
    expect(await read()).toEqual({ verwaltung: false, ben: false });
    await mark(admin, true); expect(await read()).toEqual({ verwaltung: false, ben: true });
    await mark(ben, false); expect(await read()).toEqual({ verwaltung: true, ben: true });
    // Übersetzen darf die Verwaltung nur Eingegangenes, ändern und löschen niemand
    expect((await admin.db.from("messages").update({ texts: { es: "Hola" } }).eq("from_manager", false).select()).data).toHaveLength(1);
    expect((await admin.db.from("messages").update({ texts: { es: "x" } }).eq("from_manager", true).select()).data).toEqual([]); expect((await ben.db.from("messages").update({ texts: { es: "x" } }).eq("unit_id", u2).select()).data).toEqual([]);
    for (const u of [ben, admin]) { expect((await u.db.from("messages").update({ body: "anders" }).eq("unit_id", u2)).error, u.email).toBeTruthy(); expect((await u.db.from("messages").delete().eq("unit_id", u2)).error, u.email).toBeTruthy(); }
    expect((await send(ben, Array.from({ length: 29 }, () => m(u2, ben.id, false)))).error).toBeNull(); expect((await send(ben, m(u2, ben.id, false))).error?.message).toBe("message_limit");
  });

  it("Antworten: Entwürfe intern, Freigegebenes nur für die eigene Anlage oder Firma, zählen einmal", async () => {
    const a = (community_id: string, x = {}) => ({ community_id, company_wide: false, published: false, source_locale: "de", texts: { de: { title: "Pool?", body: "Von 9 bis 21 Uhr." } }, ...x }), add = (u: U, r: object) => u.db.from("answers").insert(r);
    const [draft, open] = ok(await admin.db.from("answers").insert([a(community), a(community, { published: true })]).select()).map((x) => x.id as string);
    for (const [u, r, why] of [[ben, a(community), "Eigentümer"], [chair, a(community), "Vorsitz"], [rival, a(community), "fremde Verwaltung"], [admin, a(other), "fremde Anlage"], [admin, a(community, { company_wide: true }), "für alle Anlagen nur die Leitung"], [admin, a(community, { helped: 99 }), "Zähler"], [admin, a(community, { texts: { en: { title: "x", body: "y" } } }), "ohne Original"]] as const) expect((await add(u, r)).error, why).toBeTruthy();
    expect((await rows(ben, "answers")).map((x) => x.id)).toEqual([open]); expect(await rows(admin, "answers")).toHaveLength(2);
    for (const u of [rival, platform]) expect(await rows(u, "answers"), u.email).toEqual([]);
    expect((await createClient(url, anon, opt).from("answers").select("id")).data ?? []).toEqual([]);
    for (const u of [ben, chair, rival]) { expect((await u.db.from("answers").update({ published: false }).eq("id", open).select()).data ?? [], u.email).toEqual([]); await u.db.from("answers").delete().eq("id", open); }
    expect(await rows(admin, "answers")).toHaveLength(2); expect((await admin.db.from("answers").update({ company_wide: true }).eq("id", open)).error).toBeTruthy();
    // Helfen zählt je Person einmal, Entwürfe und Fremde gar nicht, und wer es war, sieht niemand
    for (let i = 0; i < 3; i++) await ben.db.rpc("answer_helped", { p_answer: open });
    expect((await ben.db.rpc("answer_helped", { p_answer: draft })).error?.message).toBe("forbidden"); expect((await rival.db.rpc("answer_helped", { p_answer: open })).error?.message).toBe("forbidden");
    expect((await rows(admin, "answers")).find((x) => x.id === open)!.helped).toBe(1); for (const u of [ben, admin, boss]) expect((await u.db.from("answer_votes").select("*")).data ?? []).toEqual([]);
    // Firmenweit: gilt in der zweiten Anlage derselben Firma, nicht bei der Konkurrenz
    ok(await boss.db.from("communities").insert({ company_id: company, name: "Anlage C" })); const second = ok(await boss.db.from("communities").select("id").eq("name", "Anlage C").single()).id;
    ok(await boss.db.from("answers").insert([a(second, { company_wide: true, published: true }), a(second, { published: true }), a(second, { company_wide: true })]).select());
    const list = async (u: U, p_community: string) => (ok(await u.db.rpc("community_answers", { p_community })) as unknown[]).length;
    expect(await list(ben, community)).toBe(2); expect(await rows(ben, "answers")).toHaveLength(2); expect(await list(admin, community)).toBe(3); expect(await list(rival, community)).toBe(0); expect(await rows(rival, "answers")).toEqual([]);
    expect((await admin.db.from("answers").update({ published: false }).eq("community_id", second).select()).data).toEqual([]);
    // Kontingent nur über den Server. Dass Fragen nicht das Übersetzen verbrauchen, zeigt der Test zu den Übersetzungen weiter unten.
    expect((await ben.db.rpc("reserve_answer", { p_community: community, p_user: ben.id })).error).toBeTruthy();
    const got = await Promise.all(Array.from({ length: 22 }, () => root.rpc("reserve_answer", { p_community: community, p_user: ben.id }))); expect(got.filter((x) => x.data === true)).toHaveLength(20);
    expect((await ben.db.from("communities").update({ ai_answers: true }).eq("id", community).select()).data).toEqual([]);
  });

  it("Konto löschen entfernt den Zugang, die Buchungen der Anlage bleiben", async () => {
    await root.auth.admin.deleteUser(ben.id);
    expect(ok(await admin.db.from("ownerships").select("user_id").eq("id", o2).single()).user_id).toBeNull();
    expect(ok(await admin.db.from("charges").select("id").eq("unit_id", u2))).toHaveLength(1);
    const left = await rows(admin, "issue_details"); expect(left).toHaveLength(10); expect(left.every((d) => d.user_id === null)).toBe(true);
    expect(await rows(admin, "messages"), "Nachrichten verschwinden mit dem Konto").toEqual([]);
  });

  it("Übersetzungen sind je Anlage und Monat begrenzt", async () => {
    await root.from("community_ai_usage").insert(Array.from({ length: 99 }, () => ({ community_id: community })));
    expect([ok(await root.rpc("reserve_community_ai", { p_community: community })), ok(await root.rpc("reserve_community_ai", { p_community: community }))]).toEqual([true, false]);
  });
});
