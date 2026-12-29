"use client";
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { isDemo } from "@/lib/data";
import { StoreError } from "@/lib/store/types";
import type { CommunityStore } from "./store";
import { DemoCommunityStore } from "./store-demo";
import { SupabaseCommunityStore } from "./store-supabase";
import type { CommunityAccess, CommunityData } from "./types";

type View = "admin" | "owner";
type Value = { store: CommunityStore; access: CommunityAccess; data: CommunityData | null; select: (id: string) => Promise<void>; /** Führt eine Änderung aus und lädt den Stand neu, auf Wunsch gleich mit einer anderen Anlage */ run: <T>(fn: (s: CommunityStore) => Promise<T>, next?: string) => Promise<T> };
const Ctx = createContext<Value | null>(null);
export function useCommunity() { const v = use(Ctx); if (!v) throw new Error("useCommunity außerhalb von CommunityProvider"); return v; }
/** Für Seiten, die sicher eine Anlage geladen haben */
export function useCommunityData() { const v = useCommunity(); if (!v.data) throw new Error("Keine Anlage geladen"); return { ...v, data: v.data }; }

const KEY = "micasa-community";
/** Eigentümeransicht: nur eigene Einheiten und eigene Zeit, auch wenn jemand zusätzlich Verwalter ist oder die Demo läuft. */
export function ownerView(d: CommunityData, userId: string): CommunityData {
  const mine = d.ownerships.filter((o) => o.user_id === userId);
  const own = (unit: string, day: string) => mine.some((o) => o.unit_id === unit && (o.valid_from ?? "") <= day && day <= (o.valid_to ?? "9999"));
  const reported = new Set(d.issue_details.filter((x) => x.user_id === userId).map((x) => x.id));
  return {
    ...d, ownerships: mine, units: d.units.filter((u) => mine.some((o) => o.unit_id === u.id)), charges: d.charges.filter((c) => own(c.unit_id, c.due_date)), payments: d.payments.filter((p) => own(p.unit_id, p.paid_on)),
    announcements: d.announcements.filter((a) => a.publish_at <= new Date().toISOString()), reads: d.reads.filter((r) => r.user_id === userId), payment_reminders: d.payment_reminders.filter((r) => own(r.unit_id, r.released_at.slice(0, 10))), payment_notices: d.payment_notices.filter((n) => own(n.unit_id, n.created_at.slice(0, 10))),
    issues: d.issues.filter((i) => i.place !== "apartment" || reported.has(i.id)), issue_details: d.issue_details.filter((x) => reported.has(x.id)), messages: d.messages.filter((m) => m.owner_id === userId), answers: d.answers.filter((a) => a.published),
    invitations: [], audit: [], import_batches: [], metrics: null,
    ...(d.role === "president" ? {} : { budget_lines: [], community_expenses: [] }),
  };
}

export function CommunityProvider({ view, children, fallback, onSignedOut }: { view: View; children: ReactNode; fallback: (state: "loading" | "error", retry: () => void) => ReactNode; onSignedOut?: () => void }) {
  const [state, setState] = useState<Omit<Value, "select" | "run"> | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const open = useCallback(async (store: CommunityStore, access: CommunityAccess, wanted?: string | null) => {
    const list = view === "admin" ? access.communities.filter((c) => c.role === "company_admin" || c.role === "community_admin") : access.communities;
    const pick = list.find((c) => c.community.id === wanted) ?? list[0];
    if (!pick || access.needsMfa && view === "admin") return setState({ store, access, data: null });
    const data = await store.load(pick.community.id, pick.role);
    setState({ store, access, data: view === "owner" ? ownerView(data, access.userId) : data });
  }, [view]);

  useEffect(() => {
    let alive = true;
    (async () => {
      const store = isDemo() ? new DemoCommunityStore() : new SupabaseCommunityStore();
      const access = await store.access();
      if (alive) await open(store, access, localStorage.getItem(KEY));
    })().catch((e) => { if (!alive) return; if (e instanceof StoreError && e.code === "unauthorized" && onSignedOut) onSignedOut(); else setError(true); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  const value = useMemo<Value | null>(() => state && {
    ...state,
    async select(id) { localStorage.setItem(KEY, id); await open(state.store, state.access, id); },
    async run(fn, next) { const r = await fn(state.store); if (next) localStorage.setItem(KEY, next); await open(state.store, await state.store.access(), localStorage.getItem(KEY) ?? state.data?.community.id); return r; },
  }, [state, open]);
  if (!value) return fallback(error ? "error" : "loading", () => { setError(false); setAttempt((n) => n + 1); });
  return <Ctx value={value}>{children}</Ctx>;
}
