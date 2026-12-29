"use client";
import { Camera, CircleHelp, HandCoins, Megaphone, MessagesSquare } from "lucide-react";
import Link from "next/link";
import { useI18n } from "@/lib/i18n";

const ITEMS = [["report", "i.report", Camera], ["message", "ms.toManager", MessagesSquare], ["account", "sc.account", HandCoins], ["news", "ad.news", Megaphone]] as const;
/** Die vier häufigsten Anliegen. Von überall ein Tippen bis zum Ziel. */
export function Shortcuts({ count = {}, ask }: { /** Frage stellen als breite Kachel, wo das Fragefeld nicht schon da ist */ ask?: boolean; count?: Partial<Record<(typeof ITEMS)[number][0], number>> }) {
  const { t } = useI18n();
  return (
    <nav aria-label={t("sc.title")}><ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">{ask && <li className="col-span-full"><Link href="/app/community?go=ask" className="flex min-h-16 items-center gap-3 rounded-card bg-green p-4 text-lg font-medium text-on-green"><CircleHelp className="size-6 shrink-0" aria-hidden />{t("q.title")}</Link></li>}{ITEMS.map(([go, key, Icon]) => (
      <li key={go}><Link href={`/app/community?go=${go}`} className="flex h-full min-h-24 flex-col justify-between gap-3 rounded-card border bg-surface p-4 font-medium hover:bg-tint">
        <span className="flex items-center justify-between"><Icon className="size-6 text-green" aria-hidden />{(count[go] ?? 0) > 0 && <span className="num grid h-6 min-w-6 place-items-center rounded-full bg-danger px-1.5 text-sm font-semibold text-bg" aria-label={t("ad.waiting", { n: count[go]! })}>{count[go]}</span>}</span>{t(key)}
      </Link></li>
    ))}</ul></nav>
  );
}
