"use client";
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useI18n } from "./i18n";
import { DemoStore } from "./store/demo";
import { supabase, supabaseConfigured, SupabaseStore } from "./store/supabase";
import { StoreError, type Row, type Store } from "./store/types";
import type { Doc, Profile, Property, Snapshot, Tables } from "./types";

const DEMO = "micasa-mode";
export const enterDemo = () => sessionStorage.setItem(DEMO, "demo");
export const leaveDemo = () => sessionStorage.removeItem(DEMO);
export { supabaseConfigured };
/** Nur im Browser aufrufen */
export const isDemo = () => !supabaseConfigured || sessionStorage.getItem(DEMO) === "demo";

export const FILE_TYPES: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
export const MAX_FILE = 10 * 1024 * 1024;

type Data = {
  snap: Snapshot;
  store: Store;
  save<K extends keyof Tables>(table: K, row: Partial<Tables[K]>): Promise<Tables[K]>;
  remove(table: keyof Tables, id: string): Promise<void>;
  saveProfile(patch: Partial<Profile>): Promise<void>;
  addDocument(file: File, propertyId: string | null): Promise<Doc>;
  removeDocument(doc: Doc): Promise<void>;
  setPropertyImage(p: Property, file: File): Promise<void>;
  analyze(doc: Doc): Promise<void>;
  signOut(): Promise<void>;
};
const Ctx = createContext<Data | null>(null);
export function useData() {
  const v = use(Ctx);
  if (!v) throw new Error("useData außerhalb von DataProvider");
  return v;
}

const checkFile = (file: File) => {
  if (!FILE_TYPES[file.type]) throw new StoreError("file_type");
  if (file.size > MAX_FILE) throw new StoreError("file_size");
};

export function DataProvider({ children, fallback, onSignedOut }: { children: ReactNode; fallback: (state: "loading" | "error", retry: () => void) => ReactNode; onSignedOut: (reason: "none" | "mfa") => void }) {
  const [store, setStore] = useState<Store | null>(null);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const { locale, setLocale } = useI18n();

  useEffect(() => {
    let alive = true;
    (async () => {
      let s: Store;
      if (isDemo()) s = new DemoStore();
      else {
        const { data } = await supabase().auth.getSession();
        if (!data.session) return onSignedOut("none");
        const { data: aal } = await supabase().auth.mfa.getAuthenticatorAssuranceLevel();
        if (aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2") return onSignedOut("mfa");
        s = new SupabaseStore(data.session.user.id);
      }
      const loaded = await s.load();
      if (!alive) return;
      setStore(s); setSnap(loaded);
      if (s.mode === "live") setLocale(loaded.profile.locale);
    })().catch(() => alive && setError(true));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  const patch = useCallback((fn: (s: Snapshot) => Snapshot) => setSnap((s) => s && fn(s)), []);

  const value = useMemo<Data | null>(() => {
    if (!store || !snap) return null;
    const put = <K extends keyof Tables>(table: K, row: Tables[K]) => patch((s) => {
      const list = s[table] as Tables[K][];
      return { ...s, [table]: list.some((x) => x.id === row.id) ? list.map((x) => (x.id === row.id ? row : x)) : [row, ...list] };
    });
    const data: Data = {
      snap, store,
      async save(table, row) {
        const exists = row.id && (snap[table] as { id: string }[]).some((x) => x.id === row.id);
        const full = { ...row, id: row.id ?? crypto.randomUUID() } as Row<typeof table>;
        const saved = exists ? await store.update(table, full) : await store.insert(table, full);
        put(table, saved);
        return saved;
      },
      async remove(table, id) {
        await store.remove(table, id);
        // Verknüpfungen löst die Datenbank, deshalb den Stand neu laden.
        if (table === "properties" || table === "documents") setSnap(await store.load());
        else patch((s) => ({ ...s, [table]: (s[table] as { id: string }[]).filter((x) => x.id !== id) }));
      },
      async saveProfile(p) { await store.saveProfile(p); patch((s) => ({ ...s, profile: { ...s.profile, ...p } })); },
      async addDocument(file, propertyId) {
        checkFile(file);
        const path = store.newPath(FILE_TYPES[file.type]);
        // Erst der Eintrag, dann die Datei: Der Speicher nimmt nur angemeldete Dateien an.
        const doc = await store.insert("documents", {
          id: crypto.randomUUID(), property_id: propertyId, file_path: path, mime_type: file.type, size_bytes: file.size,
          title: file.name.replace(/\.[^.]+$/, "").slice(0, 200) || "Dokument",
        });
        try { await store.upload(path, file); } catch (e) { await store.remove("documents", doc.id).catch(() => {}); throw e; }
        put("documents", doc);
        return doc;
      },
      async removeDocument(doc) { await store.removeFile(doc.file_path); await data.remove("documents", doc.id); },
      async setPropertyImage(p, file) {
        checkFile(file);
        if (file.type === "application/pdf") throw new StoreError("file_type");
        const path = store.newPath(FILE_TYPES[file.type]);
        await store.update("properties", { id: p.id, image_path: path });
        try { await store.upload(path, file); } catch (e) { await store.update("properties", { id: p.id, image_path: p.image_path }); throw e; }
        if (p.image_path) await store.removeFile(p.image_path).catch(() => {});
        put("properties", { ...p, image_path: path });
      },
      async analyze(doc) {
        put("documents", { ...doc, analysis_status: "running" });
        try {
          put("documents", await store.analyze(doc.id, locale));
          patch((s) => ({ ...s, ai_used: s.ai_used + 1 }));
        } catch (e) { put("documents", { ...doc, analysis_status: doc.analysis ? "done" : "failed" }); throw e; }
      },
      async signOut() { leaveDemo(); if (store.mode === "live") await supabase().auth.signOut({ scope: "local" }); },
    };
    return data;
  }, [store, snap, patch, locale]);

  if (!value) return fallback(error ? "error" : "loading", () => { setError(false); setAttempt((n) => n + 1); });
  return <Ctx value={value}>{children}</Ctx>;
}
