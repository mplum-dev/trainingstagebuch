import type { Locale } from "@/lib/types";

export const BUDGET_CATEGORIES = ["pool", "garden", "cleaning", "energy", "insurance", "repairs", "administration", "other"] as const;
export type BudgetCategory = (typeof BUDGET_CATEGORIES)[number];
export const NEWS_CATEGORIES = ["pool", "water", "electricity", "construction", "garden", "security", "meeting", "payment", "other"] as const;
export type NewsCategory = (typeof NEWS_CATEGORIES)[number];
export const PLACES = ["apartment", "pool", "elevator", "stairs", "garden", "garage", "facade", "other"] as const;
export type Place = (typeof PLACES)[number];
export const PROBLEMS = ["broken", "leak", "light", "dirt", "danger", "other"] as const;
export type Problem = (typeof PROBLEMS)[number];
export type IssueStatus = "new" | "progress" | "done";
/** Stärkste Rolle in einer Anlage. Die Datenbank setzt die Rechte durch, das hier steuert nur die Oberfläche. */
export type CommunityRole = "company_admin" | "community_admin" | "president" | "owner";

export type Company = { id: string; name: string; contact_email: string; contact_phone: string };
export type Community = { id: string; company_id: string; name: string; municipality: string; country: string; payment_info: string; /** Suche mit KI für Eigentümer, von der Verwaltung eingeschaltet */ ai_answers: boolean };
export type Building = { id: string; community_id: string; name: string };
export type Unit = { id: string; community_id: string; building_id: string | null; label: string; coefficient: number | null };
export type Ownership = { id: string; community_id: string; unit_id: string; user_id: string | null; owner_name: string; email: string; locale: Locale; share_percent: number; valid_from: string | null; valid_to: string | null };
export type Charge = { id: string; community_id: string; unit_id: string; kind: "regular" | "extraordinary" | "opening"; title: string; amount: number; due_date: string; source_key: string; cancelled_at: string | null; cancel_reason: string | null };
export type Payment = { id: string; community_id: string; unit_id: string; charge_id: string | null; amount: number; paid_on: string; reference: string; status: "confirmed" | "under_review"; source_key: string; reversed_at: string | null; reverse_reason: string | null };
export type BudgetLine = { id: string; community_id: string; year: number; category: BudgetCategory; planned: number };
export type CommunityExpense = { id: string; community_id: string; category: BudgetCategory; title: string; amount: number; spent_on: string };
export type NewsText = { title: string; body: string };
export type Announcement = { id: string; community_id: string; category: NewsCategory; source_locale: Locale; texts: Partial<Record<Locale, NewsText>>; ai_translated: boolean; publish_at: string };
/** Antwort der Verwaltung auf eine häufige Frage. title ist die Frage, body die Antwort. Eigentümer sehen nur freigegebene. */
export type Answer = { id: string; community_id: string; company_wide: boolean; source_locale: Locale; texts: Partial<Record<Locale, NewsText>>; ai_translated: boolean; published: boolean; helped: number; updated_at: string };
export type NewsRead = { announcement_id: string; community_id: string; user_id: string };
/** Von der Verwaltung geprüfte und freigegebene Nachricht. Danach unveränderlich. */
export type PaymentReminder = { id: string; community_id: string; unit_id: string; locale: Locale; amount: number; subject: string; body: string; released_at: string };
/** "Ich habe überwiesen": nur ein Hinweis, kein Zahlungseingang */
export type PaymentNotice = { id: string; community_id: string; unit_id: string; amount: number; paid_on: string; status: "open" | "confirmed" | "not_found"; created_at: string };
/** Was bei Gemeinschaftsflächen alle sehen. "apartment" sehen nur die meldende Person und die Verwaltung. */
export type Issue = { id: string; community_id: string; place: Place; problem: Problem; status: IssueStatus; reply_locale: Locale | null; reply: Partial<Record<Locale, string>>; created_at: string; updated_at: string };
/** Nur für die meldende Person und die Verwaltung. id ist die der Meldung. */
export type IssueDetail = { id: string; community_id: string; unit_id: string | null; user_id: string | null; body: string; locale: Locale; texts: Partial<Record<Locale, string>>; photo: boolean; /** nur Demo */ photo_data?: string };
export type NewIssue = { community_id: string; unit_id: string | null; place: Place; problem: Problem; body: string; locale: Locale };
/** Eine Nachricht im Gespräch zwischen einer Person (owner_id) und der Hausverwaltung */
export type Message = { id: string; community_id: string; unit_id: string; owner_id: string; from_manager: boolean; body: string; locale: Locale; texts: Partial<Record<Locale, string>>; created_at: string; read_at: string | null };
export type ImportKind = "units" | "owners" | "charges" | "balances" | "payments";
export type ImportBatch = { id: string; community_id: string; kind: ImportKind; file_name: string; rows_total: number; rows_imported: number; rows_skipped: number; created_at: string };
export type Invitation = { id: string; role: CommunityRole; community_id: string | null; ownership_id: string | null; email: string; expires_at: string; accepted_at: string | null };
export type Audit = { id: number; community_id: string; action: string; entity: string; entity_id: string | null; details: { amount?: number; cancel_reason?: string | null; reverse_reason?: string | null } | null; created_at: string };
export type Metrics = { invited: number; activated: number; active30: number; statements: number; reads: number };

export type CommunityTables = {
  communities: Community; buildings: Building; units: Unit; ownerships: Ownership; charges: Charge; payments: Payment;
  budget_lines: BudgetLine; community_expenses: CommunityExpense; announcements: Announcement; import_batches: ImportBatch;
  payment_reminders: PaymentReminder; payment_notices: PaymentNotice; issues: Issue; issue_details: IssueDetail; messages: Message; answers: Answer;
};
/** Alles, was die angemeldete Person in einer Anlage sehen darf */
export type CommunityData = {
  community: Community; company: Company | null; role: CommunityRole;
  buildings: Building[]; units: Unit[]; ownerships: Ownership[]; charges: Charge[]; payments: Payment[]; announcements: Announcement[]; reads: NewsRead[];
  budget_lines: BudgetLine[]; community_expenses: CommunityExpense[]; import_batches: ImportBatch[]; invitations: Invitation[]; audit: Audit[];
  payment_reminders: PaymentReminder[]; payment_notices: PaymentNotice[]; issues: Issue[]; issue_details: IssueDetail[]; messages: Message[]; answers: Answer[];
  totals: { units: number; charged: number; received: number } | null; metrics: Metrics | null;
};
export type CommunityAccess = { userId: string; platform: boolean; companies: Company[]; communities: { community: Community; role: CommunityRole }[]; needsMfa: boolean };
export const isManager = (r?: CommunityRole) => r === "company_admin" || r === "community_admin";
