import type { Doc, Plan, Profile, Snapshot, Tables } from "../types";

export type Row<K extends keyof Tables> = Partial<Tables[K]> & { id: string };
export class StoreError extends Error {
  constructor(public code: string) { super(code); }
}

/** Eine Schnittstelle, zwei Umsetzungen: Supabase (echtes Konto) und Demo (nur in diesem Browser). */
export interface Store {
  readonly mode: "demo" | "live";
  load(): Promise<Snapshot>;
  insert<K extends keyof Tables>(table: K, row: Row<K>): Promise<Tables[K]>;
  update<K extends keyof Tables>(table: K, row: Row<K>): Promise<Tables[K]>;
  remove(table: keyof Tables, id: string): Promise<void>;
  saveProfile(patch: Partial<Profile>): Promise<void>;
  /** Dateipfad für eine neue Datei dieses Nutzers */
  newPath(ext: string): string;
  upload(path: string, file: Blob): Promise<void>;
  removeFile(path: string): Promise<void>;
  /** Kurzlebige Adresse zum Anzeigen */
  fileUrl(path: string): Promise<string>;
  analyze(id: string, locale: string): Promise<Doc>;
  deleteAccount(): Promise<void>;
  checkout(plan: Exclude<Plan, "free">): Promise<string>;
  portal(): Promise<string>;
}
