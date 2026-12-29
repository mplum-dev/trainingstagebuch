import { PLANS } from "../plans";
import type { Doc, Profile, Snapshot, Tables } from "../types";
import { demoSnapshot } from "./demo-data";
import { StoreError, type Row, type Store } from "./types";

const KEY = "micasa-demo-v2";
const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

function files<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("micasa-demo", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("files");
    open.onerror = () => reject(new StoreError("save_failed"));
    open.onsuccess = () => {
      const tx = open.result.transaction("files", mode);
      const req = run(tx.objectStore("files"));
      tx.oncomplete = () => { open.result.close(); resolve(req.result); };
      tx.onerror = tx.onabort = () => { open.result.close(); reject(new StoreError("save_failed")); };
    };
  });
}

const DEFAULTS = {
  properties: { address: "", municipality: "", country: "ES", purchase_date: null, purchase_price: null, market_value: null, cadastral_reference: "", cadastral_value: null, cadastral_revision_year: null, ownership_percent: 100, size_sqm: null, ownership_structure: "sole", rental_status: "own_use", manager_contact: "", community_contact: "", image_path: null },
  documents: { property_id: null, category: "other", analysis: null, analysis_status: "none", analysis_locale: null, reviewed_at: null },
  tasks: { property_id: null, document_id: null, notes: "", category: "other", due_date: null, amount: null, remind_days: 14, source_key: null, done_at: null },
  expenses: { property_id: null, document_id: null, title: "" },
  tax_declarations: { step: 0, input: {}, result: null, rules_version: null, status: "draft", proof_document_id: null },
};

/** Demo: Alles bleibt in diesem Browser. Keine KI, keine Zahlungen, kein Konto. */
export class DemoStore implements Store {
  readonly mode = "demo" as const;
  private data: Snapshot;
  constructor() {
    let saved: Snapshot | null = null;
    try { saved = JSON.parse(localStorage.getItem(KEY) ?? "null"); } catch { /* beschädigte Demo: neu anfangen */ }
    this.data = saved ?? demoSnapshot();
  }
  private commit() {
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { throw new StoreError("save_failed"); }
  }
  async load() { return structuredClone(this.data); }
  async insert<K extends keyof Tables>(table: K, row: Row<K>) {
    const p = PLANS[this.data.plan];
    if (table === "properties" && this.data.properties.length >= p.properties) throw new StoreError("limit_properties");
    const full = { ...DEFAULTS[table], created_at: new Date().toISOString(), ...(table === "tax_declarations" ? { updated_at: new Date().toISOString() } : {}), ...row } as unknown as Tables[K];
    (this.data[table] as Tables[K][]).unshift(full);
    this.commit();
    return structuredClone(full);
  }
  async update<K extends keyof Tables>(table: K, row: Row<K>) {
    const list = this.data[table] as Tables[K][];
    const i = list.findIndex((x) => x.id === row.id);
    if (i < 0) throw new StoreError("save_failed");
    list[i] = { ...list[i], ...row };
    this.commit();
    return structuredClone(list[i]);
  }
  async remove(table: keyof Tables, id: string) {
    this.data = { ...this.data, [table]: (this.data[table] as { id: string }[]).filter((x) => x.id !== id) };
    if (table === "properties") {
      this.data.tax_declarations = this.data.tax_declarations.filter((d) => d.property_id !== id);
      for (const t of ["documents", "tasks", "expenses"] as const) for (const r of this.data[t]) if (r.property_id === id) r.property_id = null;
    }
    if (table === "documents") {
      for (const t of ["tasks", "expenses"] as const) for (const r of this.data[t]) if (r.document_id === id) r.document_id = null;
      for (const d of this.data.tax_declarations) if (d.proof_document_id === id) d.proof_document_id = null;
    }
    this.commit();
  }
  async saveProfile(patch: Partial<Profile>) { Object.assign(this.data.profile, patch); this.commit(); }
  newPath(ext: string) { return `local/${crypto.randomUUID()}.${ext}`; }
  async upload(path: string, file: Blob) { await files("readwrite", (s) => s.put(file, path)); }
  async removeFile(path: string) { if (path.startsWith("local/")) await files("readwrite", (s) => s.delete(path)); }
  async fileUrl(path: string) {
    if (path.startsWith("demo/")) return `${BASE}/${path}`;
    const blob = await files<Blob | undefined>("readonly", (s) => s.get(path));
    if (!blob) throw new StoreError("load_failed");
    return URL.createObjectURL(blob);
  }
  async analyze(): Promise<Doc> { throw new StoreError("demo_ai"); }
  async deleteAccount() {
    await files("readwrite", (s) => s.clear());
    localStorage.removeItem(KEY); localStorage.removeItem("micasa-demo-community-v3");
    this.data = demoSnapshot();
  }
  async checkout(): Promise<string> { throw new StoreError("demo_billing"); }
  async portal(): Promise<string> { throw new StoreError("demo_billing"); }
}
