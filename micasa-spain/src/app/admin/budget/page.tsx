"use client";
import { Plus } from "lucide-react";
import { useState } from "react";
import { BudgetView } from "@/components/community/budget";
import { PageHead, pick } from "@/components/community/parts";
import { DeleteButton } from "@/components/delete-button";
import { useToast } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/form";
import { useCommunityData } from "@/lib/community/context";
import { BUDGET_CATEGORIES, type BudgetCategory } from "@/lib/community/types";
import { useI18n } from "@/lib/i18n";
import { date, money, parseAmount, today } from "@/lib/logic";
import { StoreError } from "@/lib/store/types";

export default function Budget() {
  const { t, locale } = useI18n();
  const { data, run } = useCommunityData();
  const { attempt } = useToast();
  const now = today(), current = Number(now.slice(0, 4));
  const [year, setYear] = useState(current), [open, setOpen] = useState<"plan" | "expense" | null>(null);
  const years = [...new Set([current + 1, current, ...data.budget_lines.map((b) => b.year), ...data.community_expenses.map((e) => Number(e.spent_on.slice(0, 4)))])].sort((a, b) => b - a);
  const spent = data.community_expenses.filter((e) => e.spent_on.startsWith(String(year))).sort((a, b) => b.spent_on.localeCompare(a.spent_on)), cid = data.community.id;
  const options = BUDGET_CATEGORIES.map((c) => <option key={c} value={c}>{t(`bc.${c}`)}</option>);
  return (
    <>
      <PageHead title={t("ad.budget")}>
        <select aria-label={t("f.year")} value={year} onChange={(e) => setYear(Number(e.target.value))} className={pick}>{years.map((y) => <option key={y}>{y}</option>)}</select>
        <Button variant="secondary" onClick={() => setOpen("plan")}>{t("b.plan")}</Button><Button onClick={() => setOpen("expense")}><Plus aria-hidden />{t("b.expense")}</Button>
      </PageHead>
      <BudgetView lines={data.budget_lines} expenses={data.community_expenses} year={year} />
      {spent.length > 0 && <Card className="mt-5"><CardTitle>{t("b.spent")}</CardTitle><ul className="mt-2 divide-y">{spent.slice(0, 100).map((e) => (
        <li key={e.id} className="flex flex-wrap items-center gap-x-4 py-2"><span className="min-w-0 flex-1"><span className="block font-medium break-words">{e.title}</span><span className="text-sm text-muted">{date(e.spent_on, locale)} · {t(`bc.${e.category}`)}</span></span><span className="num">{money(e.amount, locale)}</span><DeleteButton onDelete={async () => { await attempt(() => run((s) => s.remove("community_expenses", e.id))); }} /></li>
      ))}</ul></Card>}
      <Dialog open={open === "plan"} onClose={() => setOpen(null)} title={`${t("b.plan")} ${year}`}>
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={async (e) => {
          e.preventDefault(); const f = new FormData(e.currentTarget);
          if (await attempt(async () => {
            const wanted = BUDGET_CATEGORIES.map((category) => { const raw = String(f.get(category)).trim(), planned = raw ? parseAmount(raw) : 0; if (planned === null) throw new StoreError("amount"); return { category, planned, old: data.budget_lines.find((b) => b.year === year && b.category === category) }; });
            await run(async (s) => { await s.insert("budget_lines", wanted.filter((w) => !w.old && w.planned).map(({ category, planned }) => ({ community_id: cid, year, category, planned }))); for (const w of wanted) if (w.old && w.old.planned !== w.planned) await (w.planned ? s.update("budget_lines", w.old.id, { planned: w.planned }) : s.remove("budget_lines", w.old.id)); });
          }, t("c.saved"))) setOpen(null);
        }}>
          {BUDGET_CATEGORIES.map((c) => <Input key={c} label={`${t(`bc.${c}`)} (€)`} name={c} inputMode="decimal" defaultValue={String(data.budget_lines.find((b) => b.year === year && b.category === c)?.planned ?? "").replace(".", ",")} />)}
          <Button type="submit" className="sm:col-span-2">{t("c.save")}</Button>
        </form>
      </Dialog>
      <Dialog open={open === "expense"} onClose={() => setOpen(null)} title={t("b.expense")}>
        <form className="grid gap-4" onSubmit={async (e) => {
          e.preventDefault(); const f = new FormData(e.currentTarget);
          if (await attempt(async () => { const amount = parseAmount(String(f.get("amount"))); if (!amount) throw new StoreError("amount"); await run((s) => s.insert("community_expenses", [{ community_id: cid, category: String(f.get("category")) as BudgetCategory, title: String(f.get("title")).trim(), amount, spent_on: String(f.get("date")) }])); }, t("c.saved"))) setOpen(null);
        }}>
          <Select label={t("c.category")} name="category">{options}</Select><Input label={t("c.title")} name="title" required maxLength={160} /><Input label={t("c.amount")} name="amount" inputMode="decimal" required /><Input label={t("c.date")} name="date" type="date" defaultValue={now} required /><Button type="submit">{t("c.save")}</Button>
        </form>
      </Dialog>
    </>
  );
}
