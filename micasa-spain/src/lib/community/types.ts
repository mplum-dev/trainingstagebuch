import type { Locale } from "@/lib/types";

export const BUDGET_CATEGORIES = ["pool", "garden", "cleaning", "energy", "insurance", "repairs", "administration", "other"] as const;
export type BudgetCategory = (typeof BUDGET_CATEGORIES)[number];
export const NEWS_CATEGORIES = ["pool", "water", "electricity", "construction", "garden", "security", "meeting", "payment", "other"] as const;
export type NewsCategory = (typeof NEWS_CATEGORIES)[number];
/** Stärkste Rolle in einer Anlage. Die Datenbank setzt die Rechte durch, das hier steuert nur die Oberfläche. */
export type CommunityRole = "company_admin" | "community_admin" | "president" | "owner";

export type Company = { id: string; name: string; contact_email: string; contact_phone: string };
export type Community = { id: string; company_id: string; name: string; municipality: string; payment_info: string };
export type Building = { id: string; community_id: string; name: string };
export type Unit = { id: string; community_id: string; building_id: string | null; label: string; coefficient: number | null };
export type Ownership = { id: string; community_id: string; unit_id: string; user_id: string | null; owner_name: string; email: string; share_percent: number; valid_from: string | null; valid_to: string | null };
export type Charge = { id: string; community_id: string; unit_id: string; kind: "regular" | "extraordinary" | "opening"; title: string; amount: number; due_date: string; source_key: string; cancelled_at: string | null; cancel_reason: string | null };
export type Payment = { id: string; community_id: string; unit_id: string; charge_id: string | null; amount: number; paid_on: string; reference: string; status: "confirmed" | "under_review"; source_key: string; reversed_at: string | null; reverse_reason: string | null };
export type BudgetLine = { id: string; community_id: string; year: number; category: BudgetCategory; planned: number };
export type CommunityExpense = { id: string; community_id: string; category: BudgetCategory; title: string; amount: number; spent_on: string };
export type NewsText = { title: string; body: string };
export type Announcement = { id: string; community_id: string; category: NewsCategory; source_locale: Locale; texts: Partial<Record<Locale, NewsText>>; ai_translated: boolean; publish_at: string };
export type NewsRead = { announcement_id: string; community_id: string; user_id: string };
export type ImportKind = "units" | "owners" | "charges" | "balances" | "payments";
export type ImportBatch = { id: string; community_id: string; kind: ImportKind; file_name: string; rows_total: number; rows_imported: number; rows_skipped: number; created_at: string };
export type Invitation = { id: string; role: CommunityRole; community_id: string | null; ownership_id: string | null; email: string; expires_at: string; accepted_at: string | null };
export type Audit = { id: number; community_id: string; action: string; entity: string; entity_id: string | null; details: { amount?: number; cancel_reason?: string | null; reverse_reason?: string | null } | null; created_at: string };
export type Metrics = { invited: number; activated: number; active30: number; statements: number; reads: number };

export type CommunityTables = {
  communities: Community; buildings: Building; units: Unit; ownerships: Ownership; charges: Charge; payments: Payment;
  budget_lines: BudgetLine; community_expenses: CommunityExpense; announcements: Announcement; import_batches: ImportBatch;
};
/** Alles, was die angemeldete Person in einer Anlage sehen darf */
export type CommunityData = {
  community: Community; company: Company | null; role: CommunityRole;
  buildings: Building[]; units: Unit[]; ownerships: Ownership[]; charges: Charge[]; payments: Payment[]; announcements: Announcement[]; reads: NewsRead[];
  budget_lines: BudgetLine[]; community_expenses: CommunityExpense[]; import_batches: ImportBatch[]; invitations: Invitation[]; audit: Audit[];
  totals: { units: number; charged: number; received: number } | null; metrics: Metrics | null;
};
export type CommunityAccess = { userId: string; platform: boolean; companies: Company[]; communities: { community: Community; role: CommunityRole }[]; needsMfa: boolean };
export const isManager = (r?: CommunityRole) => r === "company_admin" || r === "community_admin";
