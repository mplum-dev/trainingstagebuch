import type { DocumentAnalysis } from "./analysis";
import type { Modelo210Input, Modelo210Result } from "./tax/modelo210";

export type Plan = "free" | "premium" | "premium_plus";
export type Locale = "de" | "en" | "es";

export const EXPENSE_CATEGORIES = ["community", "tax", "insurance", "electricity", "water", "internet", "maintenance", "mortgage", "other"] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];
export const TASK_CATEGORIES = ["tax", "community", "insurance", "utilities", "vehicle", "appointment", "other"] as const;
export type TaskCategory = (typeof TASK_CATEGORIES)[number];
export const DOCUMENT_CATEGORIES = ["tax", "community", "insurance", "utilities", "contract", "invoice", "official", "other"] as const;
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];

export type Profile = {
  id: string;
  full_name: string;
  locale: Locale;
  tax_country: string;
  ai_consent_at: string | null;
  email_reminders: boolean;
  retention_months: number | null;
};

export type Property = {
  id: string;
  name: string;
  address: string;
  municipality: string;
  /** Zweistelliger Ländercode. Steuerhilfe gibt es nur für ES. */
  country: string;
  purchase_date: string | null;
  purchase_price: number | null;
  market_value: number | null;
  cadastral_reference: string;
  cadastral_value: number | null;
  cadastral_revision_year: number | null;
  ownership_percent: number;
  size_sqm: number | null;
  ownership_structure: "sole" | "joint" | "company";
  rental_status: "own_use" | "mixed" | "rented";
  manager_contact: string;
  community_contact: string;
  image_path: string | null;
  created_at: string;
};

export type Doc = {
  id: string;
  property_id: string | null;
  title: string;
  file_path: string;
  mime_type: string;
  size_bytes: number;
  category: DocumentCategory;
  analysis: DocumentAnalysis | null;
  analysis_status: "none" | "running" | "done" | "failed";
  analysis_locale: string | null;
  reviewed_at: string | null;
  created_at: string;
};

export type Task = {
  id: string;
  property_id: string | null;
  document_id: string | null;
  title: string;
  notes: string;
  category: TaskCategory;
  due_date: string | null;
  amount: number | null;
  remind_days: number;
  source_key: string | null;
  done_at: string | null;
  created_at: string;
};

export type Expense = {
  id: string;
  property_id: string | null;
  document_id: string | null;
  title: string;
  category: ExpenseCategory;
  amount: number;
  spent_on: string;
  created_at: string;
};

export type TaxDeclaration = {
  id: string;
  property_id: string;
  tax_year: number;
  step: number;
  input: Modelo210Input;
  result: Modelo210Result | null;
  rules_version: string | null;
  status: "draft" | "prepared" | "filed";
  proof_document_id: string | null;
  updated_at: string;
  created_at: string;
};

export type Tables = {
  properties: Property;
  documents: Doc;
  tasks: Task;
  expenses: Expense;
  tax_declarations: TaxDeclaration;
};

export type Snapshot = Tables extends infer T ? { [K in keyof T]: T[K][] } & { profile: Profile; plan: Plan; ai_used: number } : never;
