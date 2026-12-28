"use client";
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { LOCALES, messages, type MessageKey } from "@/messages";
import type { Locale } from "./types";

const KEY = "micasa-locale";
export type T = (key: MessageKey, vars?: Record<string, string | number>) => string;

export const translate = (locale: Locale, key: MessageKey, vars?: Record<string, string | number>) =>
  messages[key][LOCALES.indexOf(locale)].replace(/\{(\w+)\}/g, (all, name) => String(vars?.[name] ?? all));

const Ctx = createContext<{ locale: Locale; setLocale: (l: Locale) => void; t: T; errorText: (e: unknown) => string } | null>(null);
export function useI18n() {
  const v = use(Ctx);
  if (!v) throw new Error("useI18n außerhalb von I18nProvider");
  return v;
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, set] = useState<Locale>("de");
  useEffect(() => {
    const saved = localStorage.getItem(KEY) as Locale | null;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Der Server kennt die gespeicherte Sprache nicht.
    if (saved && LOCALES.includes(saved)) set(saved);
  }, []);
  useEffect(() => { document.documentElement.lang = locale; }, [locale]);
  const setLocale = useCallback((l: Locale) => { set(l); localStorage.setItem(KEY, l); }, []);
  const value = useMemo(() => {
    const t: T = (k, v) => translate(locale, k, v);
    return { locale, setLocale, t, errorText: (e: unknown) => {
      const key = `e.${(e as { code?: string })?.code}` as MessageKey;
      return t(key in messages ? key : "e.generic");
    } };
  }, [locale, setLocale]);
  return <Ctx value={value}>{children}</Ctx>;
}
