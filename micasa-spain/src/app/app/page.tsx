"use client";
import { ChevronRight, FileText } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Shortcuts } from "@/components/community/shortcuts";
import { MonthChart } from "@/components/charts";
import { TaskEditor } from "@/components/editors";
import { PropertyImage } from "@/components/property-image";
import { dueText, TaskRow } from "@/components/task-row";
import { useToast } from "@/components/toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { UploadButton } from "@/components/upload-button";
import { useData } from "@/lib/data";
import { COMMUNITY_LIVE } from "@/lib/flags";
import { useI18n } from "@/lib/i18n";
import { date, expenseSummary, money, percent, prioritize, suggestDeclarations, today, urgency } from "@/lib/logic";
import type { Task } from "@/lib/types";

export default function Dashboard() {
  const { t, locale } = useI18n();
  const { snap, save, addDocument, store } = useData();
  const router = useRouter();
  const { attempt } = useToast();
  const [edit, setEdit] = useState<Partial<Task> | null>(null);
  const upload = (f: File) => attempt(async () => {
    const doc = await addDocument(f, snap.properties.length === 1 ? snap.properties[0].id : null);
    router.push(`/app/documents/view?id=${doc.id}`);
  });
  const now = today(), year = Number(now.slice(0, 4));

  if (!snap.properties.length) return (
    <div className="mx-auto max-w-xl py-10">
      <h1 className="text-4xl">{t("home.welcome")}</h1>
      <p className="mt-4 mb-7 text-lg text-muted">{t("home.start")}</p>
      <Button asChild size="lg"><Link href="/app/properties?edit=new">{t("p.new")}</Link></Button>
    </div>
  );

  const main = snap.properties.at(-1)!;
  const open = prioritize(snap.tasks, now);
  const suggestions = suggestDeclarations(snap.properties, snap.tax_declarations, snap.tasks, now);
  const cost = expenseSummary(snap.expenses, year);
  const sameDay = `${year - 1}${now.slice(4)}`;
  const before = expenseSummary(snap.expenses.filter((e) => e.spent_on <= sameDay), year - 1);
  const values = snap.properties.map((p) => p.market_value ?? 0).reduce((a, b) => a + b, 0);
  const status = (["tax", "insurance", "community"] as const).map((c) => {
    const n = open.filter((x) => x.category === c).length + (c === "tax" ? suggestions.length : 0);
    return { c, n, paid: cost.categories.find(([k]) => k === c)?.[1] ?? 0 };
  });

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <header className="relative isolate overflow-hidden rounded-[1.75rem] xl:col-span-2">
        <PropertyImage property={main} className="h-56 sm:h-72" />
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2 bg-[#17493a] px-5 py-5 text-[#f7f4ee] sm:px-7">
          <div>
            <h1 className="text-2xl sm:text-3xl">{main.name}</h1>
            <p className="mt-1 opacity-80">{snap.properties.length > 1 ? t("home.properties", { n: snap.properties.length, value: money(values, locale, 0) }) : `${main.address || main.municipality}${main.ownership_percent < 100 ? ` · ${t("home.share", { p: percent(main.ownership_percent / 100, locale) })}` : ""}`}</p>
          </div>
          {main.market_value != null && snap.properties.length === 1 && <p className="sm:text-right"><span className="num block text-2xl font-semibold tracking-tight">{money(main.market_value, locale, 0)}</span><span className="text-sm opacity-80">{t("home.value")}</span></p>}
        </div>
      </header>
      {(COMMUNITY_LIVE || store.mode === "demo") && <div className="xl:col-span-2"><Shortcuts ask /></div>}

      <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-5">
      <Card>
        <div className="flex items-baseline justify-between gap-3"><h2 className="text-2xl">{t("home.todo")}</h2><Link href="/app/tasks" className="shrink-0 py-2 text-green underline underline-offset-4">{t("c.all")}</Link></div>
        {suggestions.map((s) => (
          <div key={s.key} className="mt-4 rounded-2xl bg-tint p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-lg">{t("sug.title", { year: s.year })}</h3>{s.opens <= now && <Badge tone={urgency({ due_date: s.due, remind_days: 60 }, now) === "urgent" ? "danger" : "warn"}>{dueText(t, s.due, now)}</Badge>}</div>
            <p className="num mt-1 text-sm text-muted">{t("tax.period", { from: date(s.opens, locale), to: date(s.due, locale) })}</p>
            <p className="mt-2 text-ink/80">{snap.properties.length > 1 && <b>{s.property.name}. </b>}{t("sug.text")}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button asChild><Link href={`/app/tax/modelo-210?property=${s.property.id}&year=${s.year}`}>{t("sug.prepare")}</Link></Button>
              <Button variant="ghost" onClick={() => attempt(() => save("tasks", { title: t("sug.title", { year: s.year }), notes: t("sug.text"), category: "tax", due_date: s.due, remind_days: 60, property_id: s.property.id, source_key: s.key }), t("c.saved"))}>{t("sug.remember")}</Button>
            </div>
          </div>
        ))}
        {open.length ? <ul className="mt-2 divide-y">{open.slice(0, 5).map((x) => <TaskRow key={x.id} task={x} onOpen={() => setEdit(x)} />)}</ul> : !suggestions.length && <p className="mt-4 text-muted">{t("home.empty")}</p>}
      </Card>
        <Card>
          <div className="flex items-baseline justify-between"><CardTitle>{t("home.docs")}</CardTitle><Link href="/app/documents" className="py-2 text-green underline underline-offset-4">{t("c.all")}</Link></div>
          {snap.documents.length ? (
            <ul className="mt-1 divide-y">{snap.documents.slice(0, 4).map((d) => <li key={d.id}><Link href={`/app/documents/view?id=${d.id}`} className="flex min-h-14 items-center gap-3 py-2"><FileText className="size-5 shrink-0 text-green" aria-hidden /><span className="min-w-0 flex-1 truncate">{d.title}</span><ChevronRight className="size-5 text-muted" aria-hidden /></Link></li>)}</ul>
          ) : <p className="mt-2 text-muted">{t("d.none")}</p>}
          <div className="mt-4"><UploadButton variant="secondary" label={t("d.upload")} onFile={upload} /></div>
        </Card>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-5">
        <Card>
          <CardTitle>{t("home.costs", { year })}</CardTitle>
          <p className="num mt-2 text-4xl font-semibold tracking-tight">{money(cost.total, locale)}</p>
          {before.total > 0 && <p className="mt-1 mb-6 text-muted">{t("home.costsPrev", { year: year - 1, amount: money(before.total, locale) })}</p>}
          {cost.total > 0 && <MonthChart months={cost.months} year={year} />}
        </Card>
        <Card>
          <CardTitle>{t("home.status")}</CardTitle>
          <ul className="mt-2 divide-y">
            {status.map(({ c, n, paid }) => (
              <li key={c} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0 hyphens-auto"><p className="font-medium">{t(`home.${c}`)}</p><p className="num text-sm text-muted">{t("home.paid", { amount: money(paid, locale) })}</p></div>
                <Badge className="shrink-0" tone={n ? "warn" : "good"}>{n ? t("home.openCount", { n }) : t("home.nothingOpen")}</Badge>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      {edit && <TaskEditor task={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}
