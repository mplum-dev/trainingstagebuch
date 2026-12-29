"use client";
import { Download, Plus } from "lucide-react";
import { useState } from "react";
import { Breakdown, MonthChart } from "@/components/charts";
import { ExpenseEditor } from "@/components/editors";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { useData } from "@/lib/data";
import { useI18n } from "@/lib/i18n";
import { date, expenseSummary, money, toCsv, today } from "@/lib/logic";
import type { Expense } from "@/lib/types";
import { download } from "@/lib/utils";

export default function Expenses() {
  const { t, locale } = useI18n();
  const { snap } = useData();
  const thisYear = Number(today().slice(0, 4));
  const [year, setYear] = useState(thisYear);
  const [property, setProperty] = useState("");
  const [edit, setEdit] = useState<Partial<Expense> | null>(null);
  const years = [...new Set([thisYear, ...snap.expenses.map((e) => Number(e.spent_on.slice(0, 4)))])].sort((a, b) => b - a);
  const s = expenseSummary(property ? snap.expenses.filter((e) => e.property_id === property) : snap.expenses, year);
  const list = [...s.list].sort((a, b) => b.spent_on.localeCompare(a.spent_on));
  const name = (id: string | null) => snap.properties.find((p) => p.id === id)?.name ?? "";
  const csv = () => download(`hausly-${year}.csv`, toCsv([[t("c.date"), t("c.category"), t("c.title"), t("c.property"), t("c.amount")], ...list.map((e) => [e.spent_on, t(`cat.${e.category}`), e.title, name(e.property_id), e.amount])]), "text/csv;charset=utf-8");
  const pick = "min-h-11 rounded-full border bg-surface px-4";
  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><h1 className="text-3xl">{t("nav.expenses")}</h1><Button onClick={() => setEdit({})}><Plus aria-hidden />{t("x.new")}</Button></div>
      <div className="mb-5 flex flex-wrap gap-2">
        <select aria-label={t("x.year")} value={year} onChange={(e) => setYear(Number(e.target.value))} className={pick}>{years.map((y) => <option key={y}>{y}</option>)}</select>
        {snap.properties.length > 1 && <select aria-label={t("c.property")} value={property} onChange={(e) => setProperty(e.target.value)} className={pick}><option value="">{t("nav.properties")}</option>{snap.properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}
      </div>
      {!list.length ? <Card><p className="text-muted">{t("x.none", { year })}</p></Card> : (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card className="lg:col-span-2"><p className="text-muted">{t("x.total", { year })}</p><p className="num mt-1 mb-7 text-5xl font-semibold tracking-tight">{money(s.total, locale)}</p><MonthChart key={year + property} months={s.months} year={year} /></Card>
          <Card className="self-start"><CardTitle className="mb-5">{t("x.byCategory")}</CardTitle><Breakdown rows={s.categories.map(([c, value]) => ({ label: t(`cat.${c}`), value }))} /></Card>
          <Card>
            <CardTitle>{t("x.list")}</CardTitle>
            <ul className="mt-2 divide-y">{list.map((e) => (
              <li key={e.id}><button type="button" onClick={() => setEdit(e)} className="flex min-h-14 w-full items-center justify-between gap-3 py-2.5 text-left">
                <span className="min-w-0"><span className="block truncate font-medium">{e.title || t(`cat.${e.category}`)}</span><span className="text-sm text-muted">{date(e.spent_on, locale)} · {t(`cat.${e.category}`)}</span></span><span className="num shrink-0">{money(e.amount, locale)}</span>
              </button></li>
            ))}</ul>
            <Button variant="secondary" className="mt-4" onClick={csv}><Download aria-hidden />{t("x.csv")}</Button>
          </Card>
        </div>
      )}
      {edit && <ExpenseEditor expense={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}
