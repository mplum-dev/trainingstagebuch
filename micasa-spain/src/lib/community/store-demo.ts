import { StoreError } from "@/lib/store/types";
import { DEMO_USER, demoCommunity } from "./demo-data";
import type { CommunityStore } from "./store";
import type { CommunityAccess, CommunityData, CommunityRole, CommunityTables } from "./types";

export const COMMUNITY_KEY = "micasa-demo-community-v1";
const UNIQUE: Partial<Record<keyof CommunityTables, (r: never) => string>> = {
  charges: (r: CommunityTables["charges"]) => r.source_key, payments: (r: CommunityTables["payments"]) => r.source_key, units: (r: CommunityTables["units"]) => r.label,
  buildings: (r: CommunityTables["buildings"]) => r.name, ownerships: (r: CommunityTables["ownerships"]) => `${r.unit_id}|${r.owner_name}|${r.email}`,
};
const DEFAULTS = {
  units: { building_id: null, coefficient: null }, ownerships: { user_id: null, email: "", share_percent: 100, valid_from: null, valid_to: null }, charges: { cancelled_at: null, cancel_reason: null },
  payments: { charge_id: null, reference: "", status: "confirmed", reversed_at: null, reverse_reason: null }, announcements: { ai_translated: false }, buildings: {}, budget_lines: {}, community_expenses: {}, import_batches: {}, communities: {},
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
    const list = this.data[table as "charges"] as unknown as CommunityTables[K][], key = UNIQUE[table] as ((r: unknown) => string) | undefined, seen = new Set(key ? list.map(key) : []);
    const add = rows.map((r) => ({ ...DEFAULTS[table], id: crypto.randomUUID(), created_at: new Date().toISOString(), ...r }) as unknown as CommunityTables[K]).filter((r) => { if (!key) return true; const k = key(r); if (seen.has(k)) return false; seen.add(k); return true; });
    (this.data as unknown as Record<string, unknown[]>)[table] = [...add, ...list];
    if (add.length === 1) this.log("insert", table, (add[0] as { id: string }).id, "amount" in add[0] ? { amount: (add[0] as { amount: number }).amount } : null);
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
      Object.assign(row, patch);
      if (ledger && undo) row.source_key = `x:${id}:${row.source_key}`;
      this.log("update", table, id, ledger ? { amount: row.amount, cancel_reason: row.cancel_reason, reverse_reason: row.reverse_reason } : null);
    }
    this.commit();
  }
  async remove(table: "units" | "budget_lines" | "community_expenses" | "announcements", id: string) {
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
  async track() { /* Demo zählt keine Besuche */ }
  async translate(): Promise<never> { throw new StoreError("demo_translate"); }
}
