"use client";
import { BellRing, BookOpenCheck, Building2, ChartColumn, FileUp, HandCoins, Megaphone, MessagesSquare, PiggyBank, Settings, UserRound, Wrench } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ToastProvider, useToast } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/form";
import { NewCommunity } from "@/components/community/new-community";
import { InviteDialog } from "@/components/community/parts";
import { Logo } from "@/components/villa";
import { CommunityProvider, useCommunity } from "@/lib/community/context";
import { unread } from "@/lib/community/messages";
import { isManager } from "@/lib/community/types";
import { enterDemo, isDemo, leaveDemo } from "@/lib/data";
import { COMMUNITY_LIVE } from "@/lib/flags";
import { useI18n } from "@/lib/i18n";

const NAV = [
  { group: null, items: [{ href: "/admin", key: "ad.home", icon: ChartColumn }] },
  { group: "ad.gTalk", items: [{ href: "/admin/messages", key: "ms.title", icon: MessagesSquare }, { href: "/admin/answers", key: "aw.title", icon: BookOpenCheck }, { href: "/admin/issues", key: "ad.issues", icon: Wrench }, { href: "/admin/news", key: "ad.news", icon: Megaphone }] },
  { group: "ad.gMoney", items: [{ href: "/admin/fees", key: "ad.fees", icon: HandCoins }, { href: "/admin/reminders", key: "ad.reminders", icon: BellRing }, { href: "/admin/budget", key: "ad.budget", icon: PiggyBank }] },
  { group: "ad.gBase", items: [{ href: "/admin/units", key: "ad.units", icon: Building2 }, { href: "/admin/import", key: "ad.import", icon: FileUp }, { href: "/admin/settings", key: "ad.settings", icon: Settings }] },
] as const;

function NewCompany() {
  const { t } = useI18n();
  const { run } = useCommunity();
  const { attempt } = useToast();
  const [invite, setInvite] = useState<{ token: string; email: string; name: string } | null>(null);
  return (
    <Card>
      <CardTitle className="mb-4">{t("ad.newCompany")}</CardTitle>
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget), name = String(f.get("name")), email = String(f.get("email")); attempt(async () => setInvite({ token: await run((s) => s.createCompany(name, email)), email, name })); }}>
        <Input label={t("ad.companyName")} name="name" required maxLength={120} /><Input label={t("u.email")} name="email" type="email" required maxLength={200} />
        <Button type="submit" className="justify-self-start">{t("ad.newCompany")}</Button>
      </form>
      {invite && <InviteDialog {...invite} onClose={() => setInvite(null)} />}
    </Card>
  );
}

function Shell({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const { access, data, store, select } = useCommunity();
  const path = usePathname().replace(/\/$/, "");
  const active = (href: string) => (href === "/admin" ? path === "/admin" : path.startsWith(href));
  // Auf dem Handy den aktiven Menüpunkt ins Bild holen
  const nav = useRef<HTMLElement>(null);
  useEffect(() => { const n = nav.current, a = n?.querySelector<HTMLElement>("[aria-current]"); if (n && a) n.scrollLeft = a.offsetLeft - n.offsetLeft - (n.clientWidth - a.clientWidth) / 2; }, [path]);
  const count: Record<string, number> = data ? { "/admin/messages": unread(data, true), "/admin/issues": data.issues.filter((i) => i.status === "new").length, "/admin/reminders": data.payment_notices.filter((n) => n.status === "open").length } : {};
  const managed = access.communities.filter((c) => isManager(c.role));
  const chooser = managed.length > 1 ? (
    <select aria-label={t("ad.community")} value={data?.community.id} onChange={(e) => select(e.target.value)} className="min-h-11 w-full rounded-xl border bg-surface px-3">{managed.map((c) => <option key={c.community.id} value={c.community.id}>{c.community.name}</option>)}</select>
  ) : data && <p className="font-medium">{data.community.name}</p>;
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-full focus:bg-green focus:px-4 focus:py-2 focus:text-on-green">{t("nav.skip")}</a>
      {store.mode === "demo" && (
        <aside aria-label={t("demo.banner")} className="flex flex-wrap items-center justify-center gap-x-4 bg-warn-tint px-4 py-1.5 text-center text-sm text-warn">
          <span>{t("demo.banner")}</span><Link href="/" onClick={leaveDemo} className="py-1 font-medium underline underline-offset-4">{t("demo.exit")}</Link>
        </aside>
      )}
      <div className="mx-auto max-w-[90rem] lg:grid lg:grid-cols-[15rem_1fr]">
        <aside className="sticky top-0 z-20 border-b bg-bg px-4 pt-4 lg:flex lg:h-dvh lg:flex-col lg:gap-5 lg:overflow-y-auto lg:border-0 lg:px-5 lg:py-7">
          <div className="flex items-center justify-between gap-3 lg:grid lg:justify-start lg:gap-1"><Link href="/admin" className="rounded-lg"><Logo /></Link><span className="text-sm text-muted">{t("ad.area")}</span></div>
          <div className="mt-3 lg:mt-0">{chooser}</div>
          {data && (
            <nav ref={nav} aria-label={t("nav.main")} className="-mx-4 mt-2 flex gap-1 overflow-x-auto px-4 pb-2 lg:shrink-0 lg:overflow-visible lg:mx-0 lg:mt-0 lg:grid lg:px-0">
              {NAV.map(({ group, items }) => (
                <div key={group ?? "home"} className="flex shrink-0 gap-1 lg:grid lg:gap-0.5">
                  {group && <p className="hidden px-3.5 pt-3 pb-1 text-sm text-muted lg:block">{t(group)}</p>}
                  {items.map(({ href, key, icon: Icon }) => (
                    <Link key={href} href={href} aria-current={active(href) ? "page" : undefined} className="flex min-h-11 shrink-0 items-center gap-2.5 rounded-xl px-3.5 text-muted hover:bg-sand aria-[current]:bg-tint aria-[current]:font-medium aria-[current]:text-green"><Icon className="hidden size-5 lg:block" aria-hidden />{t(key)}{count[href] > 0 && <span className="num grid h-5 min-w-5 place-items-center rounded-full bg-danger px-1.5 text-xs font-semibold text-bg lg:ml-auto" aria-label={t("ad.waiting", { n: count[href] })}>{count[href]}</span>}</Link>
                  ))}
                </div>
              ))}
            </nav>
          )}
          <Link href="/app/community" className="hidden min-h-11 shrink-0 items-center gap-2.5 rounded-xl px-3.5 text-muted hover:bg-sand lg:mt-auto lg:flex"><UserRound className="size-5" aria-hidden />{t("ad.ownerView")}</Link>
        </aside>
        <main id="main" tabIndex={-1} className="min-w-0 px-4 pt-6 pb-16 outline-none sm:px-8 lg:pt-9">
          {data ? children : (
            <div className="mx-auto grid max-w-xl gap-6">
              <h1 className="text-3xl">{t("ad.area")}</h1>
              {access.needsMfa ? <Card className="grid justify-items-start gap-5"><p>{t("ad.mfa")}</p><Button asChild><Link href="/app/settings">{t("ad.settings")}</Link></Button></Card> : <>
                {!access.platform && !access.companies.length && <p className="text-lg text-muted">{t("ad.noAccess")}</p>}
                <NewCommunity />{access.platform && <NewCompany />}
              </>}
            </div>
          )}
          {data && <Link href="/app/community" className="mt-10 inline-flex min-h-11 items-center gap-2 text-green underline underline-offset-4 lg:hidden">{t("ad.ownerView")}</Link>}
        </main>
      </div>
    </>
  );
}

const never = () => () => {};
export default function AdminLayout({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const router = useRouter();
  const demo = useSyncExternalStore(never, isDemo, () => null);
  if (demo === null) return <main className="grid min-h-dvh place-items-center text-muted"><p role="status">{t("c.loading")}</p></main>;
  if (!demo && !COMMUNITY_LIVE) return (
    <main className="mx-auto grid min-h-dvh max-w-xl content-center justify-items-start gap-6 p-6"><h1 className="text-3xl">{t("ad.area")}</h1><p className="text-lg">{t("ad.off")}</p><Button onClick={() => { enterDemo(); location.reload(); }}>{t("l.demo")}</Button></main>
  );
  return (
    <CommunityProvider view="admin" onSignedOut={() => router.replace("/auth")} fallback={(state, retry) => (
      <main className="grid min-h-dvh place-items-center p-6 text-center">
        {state === "loading" ? <p role="status" className="text-muted">{t("c.loading")}</p> : <div className="grid justify-items-center gap-4"><p role="alert" className="text-lg">{t("c.loadError")}</p><Button onClick={retry}>{t("c.retry")}</Button></div>}
      </main>
    )}>
      <ToastProvider><Shell>{children}</Shell></ToastProvider>
    </CommunityProvider>
  );
}
