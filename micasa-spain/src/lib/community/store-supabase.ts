import { supabase } from "@/lib/store/supabase";
import { StoreError } from "@/lib/store/types";
import type { Locale } from "@/lib/types";
import type { CommunityStore } from "./store";
import type { AskResult } from "./answers";
import type { Answer, Audit, Community, CommunityAccess, CommunityData, CommunityRole, CommunityTables, Company, Invitation, IssueDetail, NewIssue, NewsRead, NewsText } from "./types";
import { isManager } from "./types";

const KNOWN = /^(forbidden|invite_\w+|issue_\w+|message_\w+|answer_\w+|ledger_\w+)$/;
const fail = (e: { message?: string; code?: string }): never => { throw new StoreError(e.code === "23505" ? "duplicate" : e.code === "23503" ? "in_use" : KNOWN.test(e.message ?? "") ? e.message! : "save_failed"); };
const CONFLICT: Partial<Record<keyof CommunityTables, string>> = { charges: "community_id,source_key", payments: "community_id,source_key", units: "community_id,label", buildings: "community_id,name", ownerships: "unit_id,owner_name,email", payment_reminders: "unit_id,released_on" };

export class SupabaseCommunityStore implements CommunityStore {
  readonly mode = "live" as const;
  private db = supabase();

  private async all<T>(table: string, community: string, order = "id", columns = "*", max = Infinity): Promise<T[]> {
    const out: T[] = [];
    for (let from = 0; out.length < max; from += 1000) {
      const { data, error } = await this.db.from(table).select(columns).eq("community_id", community).order(order, { ascending: order === "id" }).range(from, from + Math.min(1000, max) - 1);
      if (error) throw new StoreError("load_failed");
      out.push(...(data as T[]));
      if (data.length < 1000) break;
    }
    return out;
  }
  private async rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
    const { data, error } = await this.db.rpc(name, args);
    if (error) fail(error);
    return data as T;
  }

  async access(): Promise<CommunityAccess> {
    const { data: s } = await this.db.auth.getSession();
    if (!s.session) throw new StoreError("unauthorized");
    const userId = s.session.user.id;
    const [members, communities, companies, platform, aal] = await Promise.all([
      this.db.from("memberships").select("company_id, community_id, role").eq("user_id", userId), this.db.from("communities").select("*").order("name"), this.db.from("companies").select("*").order("name"),
      this.db.from("platform_admins").select("user_id"), this.db.auth.mfa.getAuthenticatorAssuranceLevel(),
    ]);
    if (members.error || communities.error || companies.error || platform.error) throw new StoreError("load_failed");
    const m = members.data, staff = platform.data.length > 0 || m.some((x) => x.role !== "president");
    const role = (c: Community): CommunityRole => m.some((x) => x.company_id === c.company_id) ? "company_admin" : (["community_admin", "president"] as const).find((r) => m.some((x) => x.community_id === c.id && x.role === r)) ?? "owner";
    return {
      userId, platform: platform.data.length > 0, 
      // Eigentümer dürfen den Kontakt ihrer Hausverwaltung lesen. Anlegen darf nur, wer zu ihr gehört.
      companies: (companies.data as Company[]).filter((c) => m.some((x) => x.company_id === c.id)), needsMfa: staff && aal.data?.currentLevel !== "aal2",
      communities: (communities.data as Community[]).map((community) => ({ community, role: role(community) })),
    };
  }

  async load(id: string, role: CommunityRole): Promise<CommunityData> {
    const manage = isManager(role), none = Promise.resolve([]);
    const community = await this.db.from("communities").select("*, companies(*)").eq("id", id).single();
    if (community.error) throw new StoreError("load_failed");
    const { companies: company, ...own } = community.data as Community & { companies: Company | null };
    const [buildings, units, ownerships, charges, payments, announcements, reads, budget_lines, community_expenses, import_batches, invitations, audit, totals, metrics, payment_reminders, payment_notices, issues, issue_details, messages, answers] = await Promise.all([
      this.all<never>("buildings", id), this.all<never>("units", id), this.all<never>("ownerships", id), this.all<never>("charges", id), this.all<never>("payments", id),
      this.all<never>("announcements", id, "publish_at"), this.all<NewsRead>("announcement_reads", id, "read_at"),
      role === "owner" ? none : this.all<never>("budget_lines", id), role === "owner" ? none : this.all<never>("community_expenses", id),
      manage ? this.all<never>("import_batches", id, "created_at", "*", 20) : none,
      manage ? this.all<Invitation>("invitations", id, "created_at", "id, role, community_id, ownership_id, email, expires_at, accepted_at") : none,
      manage ? this.all<Audit>("community_audit", id, "created_at", "id, community_id, action, entity, entity_id, details, created_at", 100) : none,
      role === "president" ? this.rpc<CommunityData["totals"]>("community_totals", { p_community: id }) : null,
      manage ? this.rpc<CommunityData["metrics"]>("pilot_metrics", { p_community: id }) : null,
      this.all<never>("payment_reminders", id, "released_at"), this.all<never>("payment_notices", id, "created_at"), this.all<never>("issues", id, "created_at"), this.all<never>("issue_details", id), this.all<never>("messages", id, "created_at"),
      this.rpc<Answer[]>("community_answers", { p_community: id }),
    ]);
    return { community: own, company, role, buildings, units, ownerships, charges, payments, announcements, reads, budget_lines, community_expenses, import_batches, invitations, audit, totals, metrics, payment_reminders, payment_notices, issues, issue_details, messages, answers };
  }

  async insert<K extends keyof CommunityTables>(table: K, rows: Partial<CommunityTables[K]>[]) {
    if (!rows.length) return 0;
    const on = CONFLICT[table];
    // Nur zählen, nicht zurücklesen: Beim Anlegen einer Anlage gibt es die Leserechte erst danach.
    const { error, count } = await (on ? this.db.from(table).upsert(rows as never, { onConflict: on, ignoreDuplicates: true, count: "exact" }) : this.db.from(table).insert(rows as never, { count: "exact" }));
    if (error) fail(error);
    return count ?? 0;
  }
  async update<K extends keyof CommunityTables>(table: K, id: string, patch: Partial<CommunityTables[K]>) {
    const { data, error } = await this.db.from(table).update(patch as never).eq("id", id as never).select("id");
    if (error) fail(error);
    if (!data?.length) throw new StoreError("forbidden");
  }
  async remove(table: string, id: string) { const { error } = await this.db.from(table).delete().eq("id", id); if (error) fail(error); }
  async saveCompany(id: string, patch: { contact_email: string; contact_phone: string }) { const { error } = await this.db.from("companies").update(patch).eq("id", id); if (error) fail(error); }
  inviteOwner(p_ownership: string) { return this.rpc<string>("invite_owner", { p_ownership }); }
  inviteStaff(p_community: string, p_role: string, p_email: string) { return this.rpc<string>("invite_staff", { p_community, p_role, p_email }); }
  createCompany(p_name: string, p_email: string) { return this.rpc<string>("create_company", { p_name, p_email }); }
  accept(p_token: string) { return this.rpc<CommunityRole>("accept_invitation", { p_token }); }
  async markRead(community_id: string, announcement_id: string) { await this.db.from("announcement_reads").upsert({ community_id, announcement_id }, { ignoreDuplicates: true, onConflict: "announcement_id,user_id" }); }
  async reportIssue(i: NewIssue, photo: Blob | null) {
    const id = await this.rpc<string>("report_issue", { p_community: i.community_id, p_unit: i.unit_id, p_place: i.place, p_problem: i.problem, p_body: i.body, p_locale: i.locale, p_photo: Boolean(photo) });
    return !photo || !(await this.db.storage.from("issues").upload(`${i.community_id}/${id}.jpg`, photo, { contentType: "image/jpeg" })).error;
  }
  async readMessages(p_unit: string, p_owner: string, p_manager: boolean) { await this.rpc("read_messages", { p_unit, p_owner, p_manager }); }
  async issuePhoto(d: IssueDetail) { return d.photo ? (await this.db.storage.from("issues").createSignedUrl(`${d.community_id}/${d.id}.jpg`, 300)).data?.signedUrl ?? null : null; }
  async track(community_id: string, kind: string) { await this.db.from("community_activity").insert({ community_id, kind }); }
  async translate(community_id: string, from: Locale, text: NewsText) { return (await this.api<{ texts: Partial<Record<Locale, NewsText>> }>("translate", { community_id, from, ...text })).texts; }
  async draft(community_id: string, from: Locale, text: NewsText) { return (await this.api<{ texts: Partial<Record<Locale, NewsText>> }>("draft", { community_id, from, ...text })).texts; }
  ask(community_id: string, question: string) { return this.api<AskResult>("ask", { community_id, question }); }
  async helped(p_answer: string) { await this.rpc("answer_helped", { p_answer }); }
  private async api<T>(path: string, body: object): Promise<T> {
    const { data } = await this.db.auth.getSession();
    const r = await fetch(`/api/community/${path}`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token ?? ""}` }, body: JSON.stringify(body) }).catch(() => { throw new StoreError("offline"); });
    const json = await r.json().catch(() => ({}));
    if (!r.ok) throw new StoreError(json.error ?? "internal");
    return json as T;
  }
}
