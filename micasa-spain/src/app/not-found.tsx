"use client";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";

export default function NotFound() {
  const { t } = useI18n();
  return <main className="grid min-h-dvh place-content-center justify-items-center gap-5 p-6 text-center"><h1 className="text-3xl">{t("e.notFound")}</h1><Button asChild><Link href="/">{t("nav.home")}</Link></Button></main>;
}
