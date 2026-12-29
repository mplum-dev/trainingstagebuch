import type { Locale } from "@/lib/types";
import type { AskResult } from "./answers";
import type { CommunityAccess, CommunityData, CommunityRole, CommunityTables, IssueDetail, NewIssue, NewsText } from "./types";

/** Eine Schnittstelle, zwei Umsetzungen, wie bei den privaten Daten. */
export interface CommunityStore {
  readonly mode: "demo" | "live";
  access(): Promise<CommunityAccess>;
  load(id: string, role: CommunityRole): Promise<CommunityData>;
  /** Legt Zeilen in einem Schritt an, ganz oder gar nicht. Schon vorhandene Schlüssel werden übersprungen. Liefert die Zahl der neuen Zeilen. */
  insert<K extends keyof CommunityTables>(table: K, rows: Partial<CommunityTables[K]>[]): Promise<number>;
  update<K extends keyof CommunityTables>(table: K, id: string, patch: Partial<CommunityTables[K]>): Promise<void>;
  remove(table: "units" | "budget_lines" | "community_expenses" | "announcements" | "answers", id: string): Promise<void>;
  saveCompany(id: string, patch: { contact_email: string; contact_phone: string }): Promise<void>;
  /** Einladungscodes. Sie sind nur in diesem Moment lesbar. */
  inviteOwner(ownershipId: string): Promise<string>;
  inviteStaff(communityId: string, role: "company_admin" | "community_admin" | "president", email: string): Promise<string>;
  createCompany(name: string, email: string): Promise<string>;
  accept(token: string): Promise<CommunityRole>;
  markRead(communityId: string, announcementId: string): Promise<void>;
  /** Legt eine Schadensmeldung an. Liefert false, wenn nur das Foto nicht gespeichert werden konnte. */
  reportIssue(issue: NewIssue, photo: Blob | null): Promise<boolean>;
  /** Setzt die Nachrichten der Gegenseite auf gelesen. */
  readMessages(unitId: string, ownerId: string, asManager: boolean): Promise<void>;
  issuePhoto(detail: IssueDetail): Promise<string | null>;
  track(communityId: string, kind: "visit" | "statement"): Promise<void>;
  /** Sucht eine freigegebene Antwort. Die Frage wird dabei nicht gespeichert. */
  ask(communityId: string, question: string): Promise<AskResult>;
  helped(answerId: string): Promise<void>;
  /** Entwurf für die Sammlung aus einer Frage (title) und der Antwort der Verwaltung (body) */
  draft(communityId: string, from: Locale, text: NewsText): Promise<Partial<Record<Locale, NewsText>>>;
  translate(communityId: string, from: Locale, text: NewsText): Promise<Partial<Record<Locale, NewsText>>>;
}
