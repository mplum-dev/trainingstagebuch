"use client";
import { ThemeProvider } from "next-themes";
import { useEffect, type ReactNode } from "react";
import { I18nProvider } from "@/lib/i18n";

export function Providers({ children, nonce }: { children: ReactNode; nonce?: string }) {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
      navigator.serviceWorker.register(`${base}/sw.js`, { scope: `${base}/` }).catch(() => {});
    }
  }, []);
  return <ThemeProvider attribute="class" storageKey="micasa-theme" defaultTheme="system" disableTransitionOnChange nonce={nonce}><I18nProvider>{children}</I18nProvider></ThemeProvider>;
}
