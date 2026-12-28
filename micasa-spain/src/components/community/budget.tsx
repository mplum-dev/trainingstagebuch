"use client";
import { MonthChart } from "@/components/charts";
import { Table } from "@/components/community/parts";
import { Card, CardTitle } from "@/components/ui/card";
import { cents, monthly } from "@/lib/community/ledger";
import { BUDGET_CATEGORIES, type BudgetLine, type CommunityExpense } from "@/lib/community/types";
import { useI18n } from "@/lib/i18n";
import { money } from "@/lib/logic";

/** Geplant gegen ausgegeben. Der Balken zeigt den verbrauchten Teil, die Zahlen stehen daneben. */
export function BudgetView({ lines, expenses, year }: { lines: BudgetLine[]; expenses: CommunityExpense[]; year: number }) {
  const { t, locale } = useI18n();
  const spent = expenses.filter((e) => e.spent_on.startsWith(String(year)));
  const rows = BUDGET_CATEGORIES.map((c) => ({ c, planned: lines.find((l) => l.year === year && l.category === c)?.planned ?? 0, used: spent.reduce((s, e) => s + (e.category === c ? cents(e.amount) : 0), 0) / 100 })).filter((r) => r.planned || r.used);
  if (!rows.length) return <Card><p className="text-muted">{t("b.none", { year })}</p></Card>;
  const sum = (k: "planned" | "used") => rows.reduce((s, r) => s + cents(r[k]), 0) / 100;
  const cells = (planned: number, used: number) => <><td className="num whitespace-nowrap text-right">{money(planned, locale, 0)}</td><td className="num whitespace-nowrap text-right">{money(used, locale, 0)}</td><td className={`num whitespace-nowrap text-right ${planned < used ? "font-semibold text-danger" : ""}`}>{money(planned - used, locale, 0)}</td></>;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-2">
      <Card><CardTitle className="mb-5">{t("b.compare", { year })}</CardTitle>
        <Table label={t("b.compare", { year })} head={[{ text: t("c.category") }, { text: t("b.planned"), right: true }, { text: t("b.spent"), right: true }, { text: t("b.left"), right: true }]}>
          {rows.map((r) => <tr key={r.c}><td className="min-w-36">{t(`bc.${r.c}`)}<div className="mt-1.5 h-1.5 rounded-r bg-sand" aria-hidden><div className={`h-full rounded-r ${r.used > r.planned ? "bg-danger" : "bg-green"}`} style={{ width: `${r.planned ? Math.min(100, (r.used / r.planned) * 100) : 100}%` }} /></div></td>{cells(r.planned, r.used)}</tr>)}
          <tr className="font-semibold"><td>{t("f.sum")}</td>{cells(sum("planned"), sum("used"))}</tr>
        </Table>
      </Card>
      {spent.length > 0 && <Card className="self-start"><MonthChart key={year} title={t("b.months", { year })} months={monthly(spent, (e) => e.spent_on, (e) => e.amount, year)} year={year} /></Card>}
    </div>
  );
}
