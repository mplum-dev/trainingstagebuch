"use client";
import { ChevronRight, ExternalLink, Plus } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { useData } from "@/lib/data";
import { useI18n } from "@/lib/i18n";
import { money } from "@/lib/logic";

export default function Tax() {
  const { t, locale } = useI18n();
  const { snap } = useData();
  const list = [...snap.tax_declarations].sort((a, b) => b.tax_year - a.tax_year);
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-3xl">{t("tax.title")}</h1>
      <p className="mt-3 mb-6 max-w-prose text-lg text-muted">{t("tax.intro")}</p>
      <p className="mb-6 rounded-2xl bg-sand p-4">{t("tax.onlySpain")}</p>
      <Button asChild size="lg"><Link href="/app/tax/modelo-210"><Plus aria-hidden />{t("tax.new")}</Link></Button>
      <Card className="mt-6">
        <CardTitle>{t("tax.mine")}</CardTitle>
        {list.length ? <ul className="mt-2 divide-y">{list.map((d) => (
          <li key={d.id}><Link href={`/app/tax/modelo-210?property=${d.property_id}&year=${d.tax_year}`} className="flex min-h-16 items-center gap-3 py-3">
            <span className="min-w-0 flex-1"><span className="block font-medium">Modelo 210, {d.tax_year}</span><span className="block truncate text-sm text-muted">{snap.properties.find((p) => p.id === d.property_id)?.name}</span></span>
            {d.result && <span className="num">{money(d.result.total, locale)}</span>}<Badge tone={d.status === "filed" ? "good" : d.status === "prepared" ? "warn" : "neutral"}>{t(`tax.${d.status}`)}</Badge><ChevronRight className="size-5 text-muted" aria-hidden />
          </Link></li>
        ))}</ul> : <p className="mt-3 text-muted">{t("tax.none")}</p>}
      </Card>
      <Card className="mt-5">
        <CardTitle>{t("tax.others")}</CardTitle>
        <dl className="mt-4 grid gap-5"><div><dt className="font-medium">{t("tax.ibi")}</dt><dd className="mt-1 text-muted">{t("tax.ibiText")}</dd></div><div><dt className="font-medium">{t("tax.waste")}</dt><dd className="mt-1 text-muted">{t("tax.wasteText")}</dd></div></dl>
        <Button asChild variant="link" className="mt-3"><a href="https://www.atib.es" target="_blank" rel="noopener noreferrer">{t("tax.atib")}<ExternalLink aria-hidden /></a></Button>
      </Card>
    </div>
  );
}
