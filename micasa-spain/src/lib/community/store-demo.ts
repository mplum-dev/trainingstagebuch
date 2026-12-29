import { StoreError } from "@/lib/store/types";
import { findAnswer, gate, type AskResult } from "./answers";
import { DEMO_USER, demoCommunity } from "./demo-data";
import type { CommunityStore } from "./store";
import type { CommunityAccess, CommunityData, CommunityRole, CommunityTables, IssueDetail, NewIssue } from "./types";

export const COMMUNITY_KEY = "micasa-demo-community-v4";
const UNIQUE: Partial<Record<keyof CommunityTables, (r: never) => string>> = {
  charges: (r: CommunityTables["charges"]) => r.source_key, payments: (r: CommunityTables["payments"]) => r.source_key, units: (r: CommunityTables["units"]) => r.label,
  buildings: (r: CommunityTables["buildings"]) => r.name, ownerships: (r: CommunityTables["ownerships"]) => `${r.unit_id}|${r.owner_name}|${r.email}`,
  payment_reminders: (r: CommunityTables["payment_reminders"]) => `${r.unit_id}|${r.released_at.slice(0, 10)}`,
};
const DEFAULTS = {
  units: { building_id: null, coefficient: null }, ownerships: { user_id: null, email: "", locale: "es", share_percent: 100, valid_from: null, valid_to: null }, charges: { cancelled_at: null, cancel_reason: null },
  payments: { charge_id: null, reference: "", status: "confirmed", reversed_at: null, reverse_reason: null }, announcements: { ai_translated: false }, buildings: {}, budget_lines: {}, community_expenses: {}, import_batches: {}, communities: {}, payment_reminders: {}, payment_notices: { status: "open" }, issues: {}, issue_details: {}, messages: { texts: {}, read_at: null }, answers: { company_wide: false, ai_translated: false, published: false, helped: 0 },
};

/** Demo: dieselben Regeln wie in der Datenbank, aber alles bleibt in diesem Browser. */
export class DemoCommunityStore implements CommunityStore {
  readonly mode = "demo" as const;
  private data: CommunityData;
  constructor() {
    let saved: CommunityData | null = null;
    try { saved = JSON.parse(localStorage.getItem(COMMUNITY_KEY) ?? "null"); } catch { /* beschädigte Demo: neu anfangen */ }
    this.data = saved ?? demoCommunity();
  }
  private commit() { try { localStorage.setItem(COMMUNITY_KEY, JSON.stringify(this.data)); } catch { throw new StoreError("save_failed"); } }
  private log(action: string, entity: string, entity_id: string | null, details: CommunityData["audit"][number]["details"] = null) {
    this.data.audit = [{ id: (this.data.audit[0]?.id ?? 0) + 1, community_id: this.data.community.id, action, entity, entity_id, details, created_at: new Date().toISOString() }, ...this.data.audit].slice(0, 100);
  }
  async access(): Promise<CommunityAccess> { return { userId: DEMO_USER, platform: false, companies: [this.data.company!], communities: [{ community: this.data.community, role: "company_admin" }], needsMfa: false }; }
  async load(): Promise<CommunityData> { return structuredClone(this.data); }
  async insert<K extends keyof CommunityTables>(table: K, rows: Partial<CommunityTables[K]>[]) {
    if (table === "communities") throw new StoreError("demo_community");
    if (table === "payment_notices" && rows.some((r) => this.data.payment_notices.some((x) => x.status === "open" && x.unit_id === (r as unknown as { unit_id: string }).unit_id))) throw new StoreError("duplicate");
    const list = this.data[table as "charges"] as unknown as CommunityTables[K][], key = UNIQUE[table] as ((r: unknown) => string) | undefined, seen = new Set(key ? list.map(key) : []);
    const add = rows.map((r) => ({ ...DEFAULTS[table], id: crypto.randomUUID(), created_at: new Date().toISOString(), ...(table === "answers" ? { updated_at: new Date().toISOString() } : {}), ...(table === "payment_reminders" ? { released_at: new Date().toISOString() } : {}), ...r }) as unknown as CommunityTables[K]).filter((r) => { if (!key) return true; const k = key(r); if (seen.has(k)) return false; seen.add(k); return true; });
    (this.data as unknown as Record<string, unknown[]>)[table] = [...add, ...list];
    // Nachrichten stehen wie in der Datenbank nicht im Protokoll.
    if (add.length === 1 && table !== "messages") this.log("insert", table, (add[0] as { id: string }).id, "amount" in add[0] ? { amount: (add[0] as { amount: number }).amount } : null);
    this.commit();
    return add.length;
  }
  async update<K extends keyof CommunityTables>(table: K, id: string, patch: Partial<CommunityTables[K]>) {
    if (table === "communities") Object.assign(this.data.community, patch);
    else {
      const row = (this.data[table as "payments"] as { id: string }[]).find((x) => x.id === id) as (CommunityTables["payments"] & CommunityTables["charges"]) | undefined;
      if (!row) throw new StoreError("save_failed");
      const ledger = table === "charges" || table === "payments", undo = "cancelled_at" in patch || "reversed_at" in patch;
      if (ledger && (row.cancelled_at || row.reversed_at)) throw new StoreError("ledger_locked");
      if (table === "charges" && undo && this.data.payments.some((p) => p.charge_id === id && !p.reversed_at)) throw new StoreError("ledger_paid");
      Object.assign(row, patch, table === "issues" || table === "answers" ? { updated_at: new Date().toISOString() } : {});
      if (ledger && undo) row.source_key = `x:${id}:${row.source_key}`;
      if (table !== "messages") this.log("update", table, id, ledger ? { amount: row.amount, cancel_reason: row.cancel_reason, reverse_reason: row.reverse_reason } : null);
    }
    this.commit();
  }
  async remove(table: "units" | "budget_lines" | "community_expenses" | "announcements" | "answers", id: string) {
    if (table === "units" && (this.data.charges.some((c) => c.unit_id === id) || this.data.payments.some((p) => p.unit_id === id))) throw new StoreError("in_use");
    (this.data as unknown as Record<string, { id: string }[]>)[table] = this.data[table].filter((x) => x.id !== id);
    if (table === "units") this.data.ownerships = this.data.ownerships.filter((o) => o.unit_id !== id);
    this.log("delete", table, id); this.commit();
  }
  async saveCompany(_id: string, patch: { contact_email: string; contact_phone: string }) { Object.assign(this.data.company!, patch); this.commit(); }
  async inviteOwner(): Promise<string> { throw new StoreError("demo_invite"); }
  async inviteStaff(): Promise<string> { throw new StoreError("demo_invite"); }
  async createCompany(): Promise<string> { throw new StoreError("demo_community"); }
  async accept(): Promise<CommunityRole> { throw new StoreError("demo_invite"); }
  async markRead(community_id: string, announcement_id: string) {
    if (this.data.reads.some((r) => r.announcement_id === announcement_id && r.user_id === DEMO_USER)) return;
    this.data.reads.push({ community_id, announcement_id, user_id: DEMO_USER }); this.data.metrics!.reads++; this.commit();
  }
  async reportIssue(i: NewIssue, photo: Blob | null) {
    const id = crypto.randomUUID(), now = new Date().toISOString();
    const photo_data = photo ? await new Promise<string>((done, fail) => { const r = new FileReader(); r.onload = () => done(String(r.result)); r.onerror = () => fail(new StoreError("save_failed")); r.readAsDataURL(photo); }) : undefined;
    const detail: IssueDetail = { id, community_id: i.community_id, unit_id: i.unit_id, user_id: DEMO_USER, body: i.body, locale: i.locale, texts: {}, photo: Boolean(photo), photo_data };
    this.data.issues.unshift({ id, community_id: i.community_id, place: i.place, problem: i.problem, status: "new", reply_locale: null, reply: {}, created_at: now, updated_at: now });
    this.data.issue_details.unshift(detail); this.log("insert", "issues", id);
    try { this.commit(); return true; } catch (e) {
      // Der Speicher des Browsers ist voll: ohne Foto noch einmal
      if (!photo) throw e;
      detail.photo = false; delete detail.photo_data; this.commit(); return false;
    }
  }
  async readMessages(unit: string, owner: string, asManager: boolean) {
    for (const m of this.data.messages) if (m.unit_id === unit && m.owner_id === owner && m.from_manager !== asManager) m.read_at ??= new Date().toISOString();
    this.commit();
  }
  /** Ohne KI: sucht nur nach Stichwörtern. */
  async ask(_id: string, question: string): Promise<AskResult> {
    const stop = gate(question), hit = stop ? null : findAnswer(question, this.data.answers.filter((a) => a.published));
    return stop ? { kind: stop } : hit ? { kind: "answer", id: hit.id, by: "words" } : { kind: "none" };
  }
  async helped(id: string) { const a = this.data.answers.find((x) => x.id === id); if (a) a.helped++; this.commit(); }
  async draft(): Promise<never> { throw new StoreError("demo_translate"); }
  async issuePhoto(d: IssueDetail) { return d.photo_data ?? null; }
  async track() { /* Demo zählt keine Besuche */ }
  async translate(): Promise<never> { throw new StoreError("demo_translate"); }
}
