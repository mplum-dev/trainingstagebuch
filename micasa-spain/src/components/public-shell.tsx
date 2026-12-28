"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { useI18n } from "@/lib/i18n";
import { LOCALES } from "@/messages";
import { Logo } from "./villa";

export function LanguagePicker() {
  const { locale, setLocale, t } = useI18n();
  return (
    <div role="group" aria-label={t("s.language")} className="flex">
      {LOCALES.map((l) => (
        <button key={l} type="button" aria-pressed={l === locale} onClick={() => setLocale(l)}
          className="min-h-11 min-w-11 rounded-full text-sm font-medium uppercase text-muted aria-pressed:bg-sand aria-pressed:text-ink">{l}</button>
      ))}
    </div>
  );
}
export function PublicShell({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  return (
    <>
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-4 sm:px-8">
        <Link href="/" className="rounded-lg"><Logo /></Link>
        <LanguagePicker />
      </header>
      {children}
      <footer className="mx-auto mt-20 grid max-w-6xl gap-3 border-t px-5 py-8 text-sm text-muted sm:px-8">
        <p className="max-w-prose">{t("l.disclaimer")}</p>
        <Link href="/legal" className="inline-flex min-h-11 items-center justify-self-start underline underline-offset-4">{t("l.legal")}</Link>
      </footer>
    </>
  );
}
