"use client";
import { PublicShell } from "@/components/public-shell";
import { useI18n } from "@/lib/i18n";

export default function Legal() {
  const { t } = useI18n();
  return <PublicShell><main className="mx-auto max-w-3xl px-5 py-10 sm:px-8"><h1 className="text-4xl">{t("legal.title")}</h1><p className="mt-6 rounded-card bg-warn-tint p-5 text-lg text-warn">{t("legal.text")}</p></main></PublicShell>;
}
