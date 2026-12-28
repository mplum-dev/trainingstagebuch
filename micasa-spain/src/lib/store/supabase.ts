import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Doc, Plan, Profile, Snapshot, Tables } from "../types";
import { StoreError, type Row, type Store } from "./types";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const supabaseConfigured = Boolean(url && key);

let client: SupabaseClient | null = null;
export function supabase() {
  if (!url || !key) throw new StoreError("not_configured");
  return (client ??= createClient(url, key, { auth: { flowType: "pkce" } }));
}

const fail = (e: { message?: string } | null) => {
  const m = e?.message ?? "";
  throw new StoreError(/^limit_\w+$/.test(m) ? m : "save_failed");
};

export class SupabaseStore implements Store {
  readonly mode = "live" as const;
  constructor(private userId: string) {}
  private db = supabase();

  /** PostgREST liefert höchstens 1000 Zeilen je Abruf, deshalb seitenweise. */
  private async all<K extends keyof Tables>(table: K): Promise<Tables[K][]> {
    const out: Tables[K][] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await this.db.from(table).select("*").order("created_at", { ascending: false }).order("id").range(from, from + 999);
      if (error) throw new StoreError("load_failed");
      out.push(...(data as unknown as Tables[K][]));
      if (data.length < 1000) return out;
    }
  }

  async load(): Promise<Snapshot> {
    const month = new Date(); month.setUTCDate(1); month.setUTCHours(0, 0, 0, 0);
    const [properties, documents, tasks, expenses, tax_declarations, profile, sub, usage] = await Promise.all([
      this.all("properties"), this.all("documents"), this.all("tasks"), this.all("expenses"), this.all("tax_declarations"),
      this.db.from("profiles").select("*").single(),
      this.db.from("subscriptions").select("plan, status").single(),
      this.db.from("ai_usage").select("id", { count: "exact", head: true }).gte("created_at", month.toISOString()),
    ]);
    if (profile.error || sub.error) throw new StoreError("load_failed");
    const plan: Plan = ["active", "trialing", "past_due"].includes(sub.data.status) ? sub.data.plan : "free";
    return { properties, documents, tasks, expenses, tax_declarations, profile: profile.data as Profile, plan, ai_used: usage.count ?? 0 };
  }

  async insert<K extends keyof Tables>(table: K, row: Row<K>) {
    const { data, error } = await this.db.from(table).insert(row as never).select().single();
    if (error) fail(error);
    return data as Tables[K];
  }
  async update<K extends keyof Tables>(table: K, { id, ...patch }: Row<K>) {
    const { data, error } = await this.db.from(table).update(patch as never).eq("id", id as never).select().single();
    if (error) fail(error);
    return data as Tables[K];
  }
  async remove(table: keyof Tables, id: string) {
    const { error } = await this.db.from(table).delete().eq("id", id);
    if (error) fail(error);
  }
  async saveProfile(patch: Partial<Profile>) {
    const { error } = await this.db.from("profiles").update(patch).eq("id", this.userId);
    if (error) fail(error);
  }
  newPath(ext: string) { return `${this.userId}/${crypto.randomUUID()}.${ext}`; }
  async upload(path: string, file: Blob) {
    const { error } = await this.db.storage.from("documents").upload(path, file, { contentType: file.type });
    if (error) throw new StoreError("upload_failed");
  }
  async removeFile(path: string) {
    const { error } = await this.db.storage.from("documents").remove([path]);
    if (error) throw new StoreError("save_failed");
  }
  async fileUrl(path: string) {
    const { data, error } = await this.db.storage.from("documents").createSignedUrl(path, 300);
    if (error) throw new StoreError("load_failed");
    return data.signedUrl;
  }

  private async api<T>(path: string, body: unknown): Promise<T> {
    const { data } = await this.db.auth.getSession();
    const r = await fetch(`/api/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token ?? ""}` },
      body: JSON.stringify(body),
    }).catch(() => { throw new StoreError("offline"); });
    const json = await r.json().catch(() => ({}));
    if (!r.ok) throw new StoreError(json.error ?? "internal");
    return json as T;
  }
  async analyze(id: string, locale: string) { return (await this.api<{ document: Doc }>("documents/analyze", { document_id: id, locale })).document; }
  async deleteAccount() { await this.api("account/delete", { confirm: "DELETE" }); await this.db.auth.signOut({ scope: "local" }); }
  async checkout(plan: Exclude<Plan, "free">) { return (await this.api<{ url: string }>("billing/checkout", { plan })).url; }
  async portal() { return (await this.api<{ url: string }>("billing/portal", {})).url; }
}
