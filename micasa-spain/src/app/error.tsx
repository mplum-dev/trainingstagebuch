"use client";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";

export default function ErrorPage({ reset }: { reset: () => void }) {
  const { t } = useI18n();
  return <main className="grid min-h-dvh place-content-center justify-items-center gap-5 p-6 text-center"><h1 className="text-3xl">{t("e.page")}</h1><Button onClick={reset}>{t("c.retry")}</Button></main>;
}
