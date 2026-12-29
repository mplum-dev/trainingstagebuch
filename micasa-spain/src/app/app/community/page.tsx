"use client";
import { Mail, Phone } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Ask } from "@/components/community/ask";
import { BudgetView } from "@/components/community/budget";
import { OwnerIssues } from "@/components/community/issues";
import { Conversation } from "@/components/community/messages";
import { OwnerReminder, PaidNotice } from "@/components/community/owing";
import { pick, Stat, StatementButton, StatusBadge } from "@/components/community/parts";
import { Shortcuts } from "@/components/community/shortcuts";
import { useToast } from "@/components/toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { CommunityProvider, useCommunity, useCommunityData } from "@/lib/community/context";
import { accounts, cents } from "@/lib/community/ledger";
import { unread as waiting } from "@/lib/community/messages";
import { LANGUAGE, newsText } from "@/lib/community/news";
import { isManager, type Announcement } from "@/lib/community/types";
import { useI18n } from "@/lib/i18n";
import { date, money, today } from "@/lib/logic";

function NewsItem({ a, unread }: { a: Announcement; unread: boolean }) {
  const { t, locale } = useI18n();
  const { data, run } = useCommunityData();
  const { attempt } = useToast();
  const [original, setOriginal] = useState(false);
  const { text, translated } = newsText(a, locale), shown = original ? a.texts[a.source_locale]! : text, foreign = !translated && a.source_locale !== locale;
  return (
    <li className="py-5 first:pt-2 last:pb-0">
      <div className="mb-2 flex flex-wrap items-center gap-2 text-sm text-muted">{unread && <Badge tone="good">{t("n.unread")}</Badge>}<Badge>{t(`nc.${a.category}`)}</Badge>{date(a.publish_at, locale)}</div>
      <div lang={translated && !original ? locale : a.source_locale}><h3 className="text-lg">{shown.title}</h3><p className="mt-1.5 whitespace-pre-line">{shown.body}</p></div>
      <div className="flex flex-wrap items-center gap-x-5">
        {translated && <Button variant="link" onClick={() => setOriginal(!original)}>{t(original ? "n.translation" : "n.original")}</Button>}
        {unread && <Button variant="link" onClick={() => attempt(() => run((s) => s.markRead(data.community.id, a.id)))}>{t("n.markRead")}</Button>}
        {translated && !original && a.ai_translated && <span className="text-sm text-muted">{t("n.ai")}</span>}
        {foreign && <span className="mt-2 text-sm text-muted">{t("n.onlyOriginal", { lang: LANGUAGE[a.source_locale] })}</span>}
      </div>
    </li>
  );
}

function Community() {
  const { t, locale } = useI18n();
  const { access, data, store, select } = useCommunity();
  const [picked, setPicked] = useState("");
  const id = data?.community.id, go = useSearchParams().get("go");
  // Vom Schnellzugriff direkt zum richtigen Abschnitt
  useEffect(() => { if (id && go) document.getElementById(go)?.scrollIntoView({ block: "start" }); }, [id, go]);
  useEffect(() => { if (id) void store.track(id, "visit").catch(() => {}); }, [id, store]);
  if (!data) return <><h1 className="mb-6 text-3xl">{t("nav.community")}</h1><Card><p className="text-lg">{t("o.noUnit")}</p></Card></>;
  const now = today(), year = Number(now.slice(0, 4)), { community, company, totals } = data;
  const list = accounts(data.units, data.charges, data.payments, now), a = list.find((x) => x.unit.id === picked) ?? list[0];
  const ofYear = a?.charges.filter((c) => c.due_date.startsWith(String(year)) && c.due_date <= now) ?? [], sum = (k: "amount" | "paid") => money(ofYear.reduce((s, c) => s + cents(c[k]), 0) / 100, locale);
  const payments = data.payments.filter((p) => p.unit_id === a?.unit.id && !p.reversed_at).sort((x, y) => y.paid_on.localeCompare(x.paid_on));
  const read = new Set(data.reads.map((r) => r.announcement_id)), news = [...data.announcements].sort((x, y) => y.publish_at.localeCompare(x.publish_at));
  const subject = t("o.contactSubject", { unit: a?.unit.label ?? "", name: community.name });
  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-3xl">{community.name}</h1><p className="text-muted">{[community.municipality, a && `${t("u.unit")} ${a.unit.label}`].filter(Boolean).join(" · ")}</p></div>
        <div className="flex flex-wrap gap-2">
          {access.communities.length > 1 && <select aria-label={t("ad.community")} value={id} onChange={(e) => select(e.target.value)} className={pick}>{access.communities.map((c) => <option key={c.community.id} value={c.community.id}>{c.community.name}</option>)}</select>}
          {list.length > 1 && <select aria-label={t("u.unit")} value={a.unit.id} onChange={(e) => setPicked(e.target.value)} className={pick}>{list.map((x) => <option key={x.unit.id} value={x.unit.id}>{x.unit.label}</option>)}</select>}
        </div>
      </div>
      {a && <OwnerReminder account={a} />}
      <div className="mb-5"><Ask key={a?.unit.id} unit={a?.unit.id ?? null} /></div>
      <div className="mb-5"><Shortcuts count={{ message: waiting(data, false), news: news.filter((n) => !read.has(n.id)).length }} /></div>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[1.25fr_1fr]">
        {a ? (
          <Card id="account" className="scroll-mt-4">
            <p className="text-muted">{t("o.balance")}</p>
            <p className="num mt-1 text-5xl font-semibold tracking-tight">{money(a.outstanding, locale)}</p>
            <p className="mt-2">{a.outstanding === 0 ? t("o.settled") : t("o.year", { year, charged: sum("amount"), paid: sum("paid") })}</p>
            <p className="mt-1 text-sm text-muted">{t("o.asOf", { date: date(now, locale) })}</p>
            <div className="my-5 border-y py-4"><p className="text-muted">{t("o.next")}</p>{a.next ? <p className="num mt-1 text-lg"><b className="font-semibold">{money(a.next.open, locale)}</b> {a.next.title}, {date(a.next.due_date, locale)}</p> : <p>{t("o.noNext")}</p>}</div>
            <StatementButton account={a} variant="default" owner={data.ownerships.filter((o) => o.unit_id === a.unit.id).map((o) => o.owner_name).join(", ")} onDone={() => void store.track(community.id, "statement").catch(() => {})} />
            <PaidNotice key={a.unit.id} account={a} />
          </Card>
        ) : totals ? <Card><p>{t("cr.president")}</p></Card> : <Card><p className="text-lg">{t("o.noUnit")}</p></Card>}
        {a && <Card id="message" className="scroll-mt-4"><CardTitle>{t("ms.title")}</CardTitle><p className="mt-1 mb-5 text-muted">{t("ms.intro")}</p>
          <Conversation key={a.unit.id} unit={a.unit.id} owner={access.userId} list={data.messages.filter((m) => m.unit_id === a.unit.id).sort((x, y) => x.created_at.localeCompare(y.created_at))} manager={false} /></Card>}
        <Card id="news" className="scroll-mt-4"><CardTitle>{t("ad.news")}</CardTitle>{news.length ? <ul className="mt-2 divide-y">{news.slice(0, 10).map((n) => <NewsItem key={n.id} a={n} unread={!read.has(n.id)} />)}</ul> : <p className="mt-2 text-muted">{t("n.none")}</p>}</Card>
        <Card id="report" className="scroll-mt-4"><CardTitle>{t("i.title")}</CardTitle><OwnerIssues key={go} unit={a?.unit.id ?? null} start={go === "report"} /></Card>
        {a && <Card><CardTitle>{t("f.charges")}</CardTitle><ul className="mt-2 divide-y">{[...a.charges].reverse().map((c) => (
          <li key={c.id} className="flex items-center justify-between gap-4 py-3"><div className="min-w-0"><p className="font-medium">{c.title}</p><p className="num text-sm text-muted">{t("f.due")} {date(c.due_date, locale)}</p></div><div className="grid shrink-0 justify-items-end gap-1"><span className="num font-medium">{money(c.amount, locale)}</span><StatusBadge status={c.status} /></div></li>
        ))}</ul>{!a.charges.length && <p className="mt-2 text-muted">{t("f.none")}</p>}
          <CardTitle className="mt-7">{t("f.payments")}</CardTitle><ul className="mt-2 divide-y">{payments.map((p) => <li key={p.id} className="flex items-center justify-between gap-4 py-3"><span>{date(p.paid_on, locale)}{p.status === "under_review" && <Badge className="ml-2">{t("cs.review")}</Badge>}</span><span className="num">{money(p.amount, locale)}</span></li>)}</ul></Card>}
        <div className="grid gap-5">
          {community.payment_info && <Card><CardTitle>{t("o.how")}</CardTitle><p className="mt-3 whitespace-pre-line break-words">{community.payment_info}</p><p className="mt-4 text-sm text-muted">{t("o.safe")}</p></Card>}
          {company && (company.contact_email || company.contact_phone) && <Card><CardTitle>{company.name}</CardTitle><div className="mt-4 flex flex-wrap gap-3">{company.contact_email && <Button variant="secondary" asChild><a href={`mailto:${encodeURIComponent(company.contact_email)}?subject=${encodeURIComponent(subject)}`}><Mail aria-hidden />{t("o.contact")}</a></Button>}{company.contact_phone && <Button variant="secondary" asChild><a href={`tel:${company.contact_phone.replace(/[^\d+]/g, "")}`}><Phone aria-hidden />{company.contact_phone}</a></Button>}</div></Card>}
          {isManager(data.role) && <Button variant="outline" asChild className="justify-self-start"><Link href="/admin">{t("o.demoAdmin")}</Link></Button>}
        </div>
      </div>
      {totals && <section className="mt-8"><h2 className="mb-4 text-2xl">{t("o.totals")}</h2><div className="mb-5 grid gap-4 sm:grid-cols-3"><Stat label={t("ad.units")} value={String(totals.units)} /><Stat label={t("ak.charged")} value={money(totals.charged, locale)} /><Stat label={t("ak.received")} value={money(totals.received, locale)} /></div><BudgetView lines={data.budget_lines} expenses={data.community_expenses} year={year} /></section>}
    </div>
  );
}
export default function CommunityPage() {
  const { t } = useI18n();
  return <CommunityProvider view="owner" fallback={(state, retry) => state === "loading" ? <p role="status" className="text-muted">{t("c.loading")}</p> : <div className="grid justify-items-start gap-4"><p role="alert">{t("c.loadError")}</p><Button onClick={retry}>{t("c.retry")}</Button></div>}><Suspense><Community /></Suspense></CommunityProvider>;
}
