"use client";
import { Camera, HandCoins, Megaphone, MessagesSquare } from "lucide-react";
import Link from "next/link";
import { useI18n } from "@/lib/i18n";

const ITEMS = [["report", "i.report", Camera], ["message", "ms.toManager", MessagesSquare], ["account", "sc.account", HandCoins], ["news", "ad.news", Megaphone]] as const;
/** Die vier häufigsten Anliegen. Von überall ein Tippen bis zum Ziel. */
export function Shortcuts({ count = {} }: { count?: Partial<Record<(typeof ITEMS)[number][0], number>> }) {
  const { t } = useI18n();
  return (
    <nav aria-label={t("sc.title")}><ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">{ITEMS.map(([go, key, Icon]) => (
      <li key={go}><Link href={`/app/community?go=${go}`} className="flex h-full min-h-24 flex-col justify-between gap-3 rounded-card border bg-surface p-4 font-medium hover:bg-tint">
        <span className="flex items-center justify-between"><Icon className="size-6 text-green" aria-hidden />{(count[go] ?? 0) > 0 && <span className="num grid h-6 min-w-6 place-items-center rounded-full bg-danger px-1.5 text-sm font-semibold text-bg" aria-label={t("ad.waiting", { n: count[go]! })}>{count[go]}</span>}</span>{t(key)}
      </Link></li>
    ))}</ul></nav>
  );
}
