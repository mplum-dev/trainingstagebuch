"use client";
import { CircleCheck, CreditCard, FileText, House, Landmark, Menu, Building2, Settings, UsersRound } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/villa";
import { ToastProvider } from "@/components/toast";
import { DataProvider, leaveDemo, useData } from "@/lib/data";
import { COMMUNITY_LIVE } from "@/lib/flags";
import { useI18n } from "@/lib/i18n";
import { dueReminders, today } from "@/lib/logic";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/app", key: "nav.home", icon: House, mobile: true },
  { href: "/app/community", key: "nav.community", icon: UsersRound, mobile: true },
  { href: "/app/documents", key: "nav.documents", icon: FileText, mobile: true },
  { href: "/app/tasks", key: "nav.tasks", icon: CircleCheck, mobile: true },
  { href: "/app/expenses", key: "nav.expenses", icon: CreditCard, mobile: false },
  { href: "/app/tax", key: "nav.tax", icon: Landmark, mobile: false },
  { href: "/app/properties", key: "nav.properties", icon: Building2, mobile: false },
  { href: "/app/settings", key: "nav.settings", icon: Settings, mobile: false },
] as const;

function Shell({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const { snap, store } = useData();
  const path = usePathname().replace(/\/$/, "");
  const nav = NAV.filter((n) => n.href !== "/app/community" || COMMUNITY_LIVE || store.mode === "demo");
  // Ohne Gemeinschaft rücken die Kosten in die untere Leiste nach.
  const tab = (n: (typeof NAV)[number]) => n.mobile || (n.href === "/app/expenses" && !nav.some((x) => x.href === "/app/community"));
  const active = (href: string) => (href === "/app" ? path === "/app" : path.startsWith(href));
  const count = dueReminders(snap.tasks, today()).length;
  const badge = (href: string) => href === "/app/tasks" && count > 0 && <span className="num grid h-5 min-w-5 place-items-center rounded-full bg-danger px-1.5 text-xs font-semibold text-bg" aria-label={t("t.reminders", { n: count })}>{count}</span>;
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-full focus:bg-green focus:px-4 focus:py-2 focus:text-on-green">{t("nav.skip")}</a>
      {store.mode === "demo" && (
        <aside aria-label={t("demo.banner")} className="no-print flex flex-wrap items-center justify-center gap-x-4 bg-warn-tint px-4 py-1.5 text-center text-sm text-warn">
          <span>{t("demo.banner")}</span>
          <Link href="/" onClick={leaveDemo} className="py-1 font-medium underline underline-offset-4">{t("demo.exit")}</Link>
        </aside>
      )}
      <div className="mx-auto max-w-7xl lg:grid lg:grid-cols-[15rem_1fr]">
        <aside className="no-print sticky top-0 hidden h-dvh flex-col gap-8 px-5 py-7 lg:flex">
          <Link href="/app" className="rounded-lg"><Logo /></Link>
          <nav aria-label={t("nav.main")} className="grid gap-1">
            {nav.map(({ href, key, icon: Icon }) => (
              <Link key={href} href={href} aria-current={active(href) ? "page" : undefined} className="flex min-h-11 items-center gap-3 rounded-xl px-3.5 text-muted hover:bg-sand aria-[current]:bg-tint aria-[current]:font-medium aria-[current]:text-green">
                <Icon className="size-5" aria-hidden />{t(key)}<span className="ml-auto">{badge(href)}</span>
              </Link>
            ))}
          </nav>
        </aside>
        <main id="main" tabIndex={-1} className="min-w-0 px-4 pt-6 pb-32 outline-none sm:px-8 lg:pt-9 lg:pb-16">{children}</main>
      </div>
      <nav aria-label={t("nav.main")} className="no-print fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
        {[...nav.filter((n) => tab(n)), { href: "/app/more", key: "nav.more" as const, icon: Menu }].map(({ href, key, icon: Icon }) => {
          const on = href === "/app/more" ? nav.some((n) => !tab(n) && active(n.href)) || active(href) : active(href);
          return (
            <Link key={href} href={href} aria-current={on ? "page" : undefined} className="relative grid min-h-16 justify-items-center content-center gap-1 text-xs text-muted aria-[current]:font-semibold aria-[current]:text-green">
              <Icon className="size-6" strokeWidth={on ? 2.2 : 1.7} aria-hidden />{t(key)}<span className="absolute left-1/2 top-1.5 ml-1.5">{badge(href)}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}

export default function AppLayout({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const router = useRouter();
  return (
    <DataProvider onSignedOut={() => router.replace("/auth")} fallback={(state, retry) => (
      <main className={cn("grid min-h-dvh place-items-center p-6 text-center", state === "loading" && "text-muted")}>
        {state === "loading" ? <p role="status">{t("c.loading")}</p> : <div className="grid justify-items-center gap-4"><p role="alert" className="text-lg">{t("c.loadError")}</p><Button onClick={retry}>{t("c.retry")}</Button></div>}
      </main>
    )}>
      <ToastProvider><Shell>{children}</Shell></ToastProvider>
    </DataProvider>
  );
}
