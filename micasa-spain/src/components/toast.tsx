"use client";
import { createContext, use, useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { useI18n } from "@/lib/i18n";

const Ctx = createContext<{ say: (text: string) => void; attempt: (fn: () => Promise<unknown>, ok?: string) => Promise<boolean> } | null>(null);
export function useToast() {
  const v = use(Ctx);
  if (!v) throw new Error("useToast außerhalb von ToastProvider");
  return v;
}
export function ToastProvider({ children }: { children: ReactNode }) {
  const { errorText } = useI18n();
  const [msg, setMsg] = useState<{ text: string; bad: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = useCallback((text: string, bad = false) => { clearTimeout(timer.current); setMsg({ text, bad }); timer.current = setTimeout(() => setMsg(null), bad ? 8000 : 3500); }, []);
  const value = useMemo(() => ({
    say: (s: string) => show(s),
    /** Führt eine Aktion aus und meldet Fehler verständlich. Liefert, ob es geklappt hat. */
    async attempt(fn: () => Promise<unknown>, ok?: string) {
      try { await fn(); if (ok) show(ok); return true; } catch (e) { show(errorText(e), true); return false; }
    },
  }), [show, errorText]);
  return (
    <Ctx value={value}>
      {children}
      <div role="status" className="no-print pointer-events-none fixed inset-x-4 bottom-24 z-[60] grid justify-items-center lg:bottom-8">
        {msg && <p className={`rise max-w-md rounded-2xl px-5 py-3 shadow-lg ${msg.bad ? "bg-danger text-bg" : "bg-ink text-bg"}`}>{msg.text}</p>}
      </div>
    </Ctx>
  );
}
