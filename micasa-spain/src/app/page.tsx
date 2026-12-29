"use client";
import Image from "next/image";
import Link from "next/link";
import { PlanCards } from "@/components/plan-cards";
import { PublicShell } from "@/components/public-shell";
import { Button } from "@/components/ui/button";
import { enterDemo, supabaseConfigured } from "@/lib/data";
import { useI18n } from "@/lib/i18n";
import { money } from "@/lib/logic";
import { MonthChart } from "@/components/charts";
import { demoSnapshot } from "@/lib/store/demo-data";
import { expenseSummary } from "@/lib/logic";
import { calculate210 } from "@/lib/tax/modelo210";

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const months = expenseSummary(demoSnapshot("2025-12-31").expenses, 2025).months;
const example = calculate210(2025, { tax_country: "DE", residency_confirmed: true, ownership_percent: 50, ownership_confirmed: true, cadastral_value: 98400, revision_year: 2009 });

export default function Landing() {
  const { t, locale } = useI18n();
  return (
    <PublicShell>
      <main>
        <section className="mx-auto max-w-6xl px-5 sm:px-8">
          <div className="grid gap-6 pt-6 pb-8 sm:pt-10 lg:grid-cols-[1.25fr_1fr] lg:items-end lg:gap-16">
            <h1 className="rise text-[clamp(2rem,10vw,4.25rem)] leading-[1.02] tracking-[-0.035em]">{t("l.title")}</h1>
            <div className="rise [animation-delay:80ms]">
              <p className="max-w-prose text-lg text-muted">{t("l.text")}</p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Button asChild size="lg"><Link href="/app" onClick={enterDemo}>{t("l.demo")}</Link></Button>
                <Button asChild size="lg" variant="outline"><Link href="/admin" onClick={enterDemo}>{t("l.adminDemo")}</Link></Button>
                {supabaseConfigured && <Button asChild size="lg" variant="secondary"><Link href="/auth">{t("a.signIn")}</Link></Button>}
              </div>
            </div>
          </div>
          <div className="rise aspect-[4/5] overflow-hidden rounded-[2rem] [animation-delay:140ms] sm:aspect-[16/9]">
            <picture>
              <source media="(min-width: 640px)" srcSet={`${base}/demo/anlage-pool.jpg`} width={1932} height={985} />
              { }
              <img src={`${base}/demo/anlage-abend.jpg`} alt={t("l.heroAlt")} width={1288} height={1610} fetchPriority="high" className="size-full object-cover" />
            </picture>
          </div>
        </section>

        <section className="mx-auto mt-24 max-w-6xl px-5 sm:px-8">
          <h2 className="text-3xl sm:text-4xl">{t("l.adminTitle")}</h2>
          <p className="mt-5 max-w-prose text-lg text-muted">{t("l.adminText")}</p>
          <Button asChild size="lg" variant="secondary" className="mt-6"><Link href="/admin" onClick={enterDemo}>{t("l.adminDemo")}</Link></Button>
        </section>

        <section className="mx-auto mt-24 grid max-w-6xl gap-10 px-5 sm:px-8 lg:grid-cols-2 lg:items-center lg:gap-16">
          <div>
            <h2 className="text-3xl sm:text-4xl">{t("l.mail")}</h2>
            <p className="mt-5 max-w-prose text-lg text-muted">{t("l.mailText")}</p>
          </div>
          <div className="rounded-[2rem] bg-sand p-5 sm:p-10">
            <Image src={`${base}/demo/carta-comunidad.png`} alt={t("d.original")} width={1240} height={1560} unoptimized className="mx-auto w-full max-w-sm rounded-md shadow-xl" />
          </div>
        </section>

        <section className="mt-24 bg-[#17493a] py-20 text-[#f7f4ee]">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 sm:px-8 lg:grid-cols-2 lg:items-center lg:gap-16">
            <div>
              <h2 className="text-3xl sm:text-4xl">{t("l.tax")}</h2>
              <p className="mt-5 max-w-prose text-lg opacity-85">{t("l.taxText")}</p>
            </div>
            <dl className="num grid gap-3 border-t border-white/25 pt-5 text-lg">
              {[[t("tax.lBase"), money(98400, locale)], [t("tax.lPct"), "2 %"], [t("tax.lShare"), "50 %"], [t("tax.lRate"), "19 %"]].map(([a, b]) => <div key={a} className="flex justify-between gap-4"><dt className="opacity-80">{a}</dt><dd>{b}</dd></div>)}
              <div className="mt-2 flex items-baseline justify-between gap-4 border-t border-white/25 pt-4"><dt>{t("tax.estimate")}</dt><dd className="text-4xl font-semibold tracking-tight">{money(example.total, locale)}</dd></div>
            </dl>
          </div>
        </section>

        <section className="mx-auto mt-24 grid max-w-6xl gap-10 px-5 sm:px-8 lg:grid-cols-[1fr_1.4fr] lg:items-center lg:gap-16">
          <div>
            <h2 className="text-3xl sm:text-4xl">{t("l.cost")}</h2>
            <p className="mt-5 max-w-prose text-lg text-muted">{t("l.costText")}</p>
          </div>
          <MonthChart months={months} year={2025} />
        </section>

        <section className="mx-auto mt-24 max-w-6xl px-5 sm:px-8">
          <h2 className="text-3xl sm:text-4xl">{t("l.safe")}</h2>
          <ul className="mt-8 grid gap-6 text-lg sm:grid-cols-3">{(["l.safe1", "l.safe2", "l.safe3"] as const).map((k) => <li key={k} className="border-t-2 border-green pt-4">{t(k)}</li>)}</ul>
        </section>

        <section className="mx-auto mt-24 max-w-6xl px-5 sm:px-8">
          <h2 className="text-3xl sm:text-4xl">{t("l.plans")}</h2>
          <p className="mt-3 mb-8 text-lg text-muted">{t("l.plansText")}</p>
          <PlanCards />
        </section>
      </main>
    </PublicShell>
  );
}
