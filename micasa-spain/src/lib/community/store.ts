import type { Locale } from "@/lib/types";
import type { CommunityAccess, CommunityData, CommunityRole, CommunityTables, NewsText } from "./types";

/** Eine Schnittstelle, zwei Umsetzungen, wie bei den privaten Daten. */
export interface CommunityStore {
  readonly mode: "demo" | "live";
  access(): Promise<CommunityAccess>;
  load(id: string, role: CommunityRole): Promise<CommunityData>;
  /** Legt Zeilen in einem Schritt an, ganz oder gar nicht. Schon vorhandene Schlüssel werden übersprungen. Liefert die Zahl der neuen Zeilen. */
  insert<K extends keyof CommunityTables>(table: K, rows: Partial<CommunityTables[K]>[]): Promise<number>;
  update<K extends keyof CommunityTables>(table: K, id: string, patch: Partial<CommunityTables[K]>): Promise<void>;
  remove(table: "units" | "budget_lines" | "community_expenses" | "announcements", id: string): Promise<void>;
  saveCompany(id: string, patch: { contact_email: string; contact_phone: string }): Promise<void>;
  /** Einladungscodes. Sie sind nur in diesem Moment lesbar. */
  inviteOwner(ownershipId: string): Promise<string>;
  inviteStaff(communityId: string, role: "company_admin" | "community_admin" | "president", email: string): Promise<string>;
  createCompany(name: string, email: string): Promise<string>;
  accept(token: string): Promise<CommunityRole>;
  markRead(communityId: string, announcementId: string): Promise<void>;
  track(communityId: string, kind: "visit" | "statement"): Promise<void>;
  translate(communityId: string, from: Locale, text: NewsText): Promise<Partial<Record<Locale, NewsText>>>;
}
