"use client";
import { Building2, ChevronRight, CreditCard, Landmark, Settings } from "lucide-react";
import Link from "next/link";
import { useI18n } from "@/lib/i18n";

export default function More() {
  const { t } = useI18n();
  return (
    <>
      <h1 className="mb-6 text-3xl">{t("nav.more")}</h1>
      <ul className="divide-y rounded-card border bg-surface">
        {([["/app/expenses", "nav.expenses", CreditCard], ["/app/tax", "nav.tax", Landmark], ["/app/properties", "nav.properties", Building2], ["/app/settings", "nav.settings", Settings]] as const).map(([href, key, Icon]) => (
          <li key={href}><Link href={href} className="flex min-h-16 items-center gap-4 px-5 text-lg"><Icon className="size-6 text-green" aria-hidden />{t(key)}<ChevronRight className="ml-auto size-5 text-muted" aria-hidden /></Link></li>
        ))}
      </ul>
    </>
  );
}
