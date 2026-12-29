"use client";
import Link from "next/link";
import { useState } from "react";
import { PageHead, pick, Stat, useAccounts } from "@/components/community/parts";
import { MonthChart } from "@/components/charts";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { useCommunityData } from "@/lib/community/context";
import { accounts, monthly, totals, type UnitAccount } from "@/lib/community/ledger";
import type { CommunityData } from "@/lib/community/types";
import { unread } from "@/lib/community/messages";
import { newsText } from "@/lib/community/news";
import { useI18n } from "@/lib/i18n";
import { date, money, percent, today } from "@/lib/logic";

function figures(list: UnitAccount[], data: CommunityData, year: number, now: string) {
  const ids = new Set(list.map((a) => a.unit.id)), units = list.map((a) => a.unit);
  const payments = data.payments.filter((p) => ids.has(p.unit_id) && !p.reversed_at), charges = data.charges.filter((c) => ids.has(c.unit_id));
  const open = Array.from({ length: 12 }, (_, m) => {
    const first = `${year}-${String(m + 1).padStart(2, "0")}-01`, last = new Date(Date.UTC(year, m + 1, 0)).toISOString().slice(0, 10), end = last > now ? now : last;
    return first > now ? 0 : totals(accounts(units, charges.filter((c) => c.due_date <= end), payments.filter((p) => p.paid_on <= end), end), end).outstanding;
  });
  return {
    units, payments: payments.sort((a, b) => b.paid_on.localeCompare(a.paid_on)), label: new Map(units.map((u) => [u.id, u.label])),
    received: monthly(payments.filter((p) => p.status === "confirmed"), (p) => p.paid_on, (p) => p.amount, year), open,
    years: [...new Set([Number(now.slice(0, 4)), ...data.payments.map((p) => Number(p.paid_on.slice(0, 4)))])].sort((a, b) => b - a),
  };
}

export default function AdminHome() {
  const { t, locale } = useI18n();
  const { data } = useCommunityData();
  const now = today(), thisYear = Number(now.slice(0, 4));
  const [building, setBuilding] = useState(""), [year, setYear] = useState(thisYear);
  const all = useAccounts();
  const list = building ? all.filter((a) => a.unit.building_id === building) : all;
  const sum = totals(list, now);
  const { units, payments, label, received, open, years } = figures(list, data, year, now);
  const review = payments.filter((p) => p.status === "under_review"), recent = payments.filter((p) => p.status === "confirmed").slice(0, 6);
  const fresh = data.issues.filter((i) => i.status === "new").length, told = data.payment_notices.filter((n) => n.status === "open").length, mail = unread(data, true);
  if (!data.units.length) return <><PageHead title={t("ad.home")} /><Card className="grid max-w-xl justify-items-start gap-5"><p className="text-lg">{t("ak.start")}</p><Button asChild><Link href="/admin/import">{t("ad.import")}</Link></Button></Card></>;
  const row = (p: (typeof payments)[number]) => (
    <li key={p.id}><Link href={`/admin/units/view?id=${p.unit_id}`} className="flex min-h-12 items-center justify-between gap-3 py-2"><span><b className="font-medium">{label.get(p.unit_id)}</b> <span className="text-muted">{date(p.paid_on, locale)}</span></span><span className="num">{money(p.amount, locale)}</span></Link></li>
  );
  return (
    <>
      <PageHead title={t("ad.home")}>
        {data.buildings.length > 1 && <select aria-label={t("u.building")} value={building} onChange={(e) => setBuilding(e.target.value)} className={pick}><option value="">{t("u.allBuildings")}</option>{data.buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>}
        <select aria-label={t("f.year")} value={year} onChange={(e) => setYear(Number(e.target.value))} className={pick}>{years.map((y) => <option key={y}>{y}</option>)}</select>
      </PageHead>
      {fresh + told + mail > 0 && <ul className="mb-5 flex flex-wrap gap-3">{([[mail, "/admin/messages", "ak.messages"], [fresh, "/admin/issues", "ak.issues"], [told, "/admin/reminders", "ak.told"]] as const).filter(([n]) => n > 0).map(([n, href, key]) => <li key={href}><Button asChild variant="outline"><Link href={href}><b className="num grid size-6 place-items-center rounded-full bg-danger-tint text-sm text-danger">{n}</b>{t(key)}</Link></Button></li>)}</ul>}
      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label={t("ak.outstanding")} value={money(sum.outstanding, locale)} note={t("ak.debtors", { n: sum.debtors })} tone={sum.outstanding > 0 ? "danger" : undefined} />
        <Stat label={t("ak.charged")} value={money(sum.charged, locale)} note={t("ak.units", { n: units.length })} />
        <Stat label={t("ak.received")} value={money(sum.received, locale)} note={sum.nextDue ? t("ak.next", { date: date(sum.nextDue, locale) }) : undefined} />
        <Stat label={t("ak.rate")} value={sum.rate === null ? "–" : percent(sum.rate, locale)} />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-2">
        <Card><MonthChart key={`in${year}${building}`} title={t("ak.monthIn", { year })} months={received} year={year} /></Card>
        <Card><MonthChart key={`open${year}${building}`} title={t("ak.monthOpen", { year })} months={open} year={year} /></Card>
        <Card><CardTitle>{t("ak.review")}</CardTitle>{review.length ? <ul className="mt-2 divide-y">{review.map(row)}</ul> : <p className="mt-2 text-muted">{t("ak.none")}</p>}<CardTitle className="mt-7">{t("ak.recent")}</CardTitle><ul className="mt-2 divide-y">{recent.map(row)}</ul></Card>
        <Card><CardTitle>{t("ad.news")}</CardTitle>
          <ul className="mt-2 divide-y">{data.announcements.slice(0, 4).map((a) => <li key={a.id} className="py-3"><p className="font-medium">{newsText(a, locale).text.title}</p><p className="text-sm text-muted">{a.publish_at > new Date().toISOString() ? t("n.scheduled", { date: date(a.publish_at, locale) }) : date(a.publish_at, locale)}</p></li>)}</ul>
          <Button asChild variant="secondary" className="mt-4"><Link href="/admin/news">{t("ad.news")}</Link></Button>
        </Card>
      </div>
    </>
  );
}
