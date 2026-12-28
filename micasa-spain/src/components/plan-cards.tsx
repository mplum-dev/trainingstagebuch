"use client";
import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { useI18n } from "@/lib/i18n";
import { money } from "@/lib/logic";
import { PLANS } from "@/lib/plans";
import type { Plan } from "@/lib/types";
import { cn, fileSize } from "@/lib/utils";

export function PlanCards({ current, action }: { current?: Plan; action?: (p: Plan) => ReactNode }) {
  const { t, locale } = useI18n();
  const size = (p: Plan) => t("plan.f3", { size: fileSize(PLANS[p].storageBytes, locale) });
  const features: Record<Plan, string[]> = {
    free: [t("plan.f1"), t("plan.f2"), size("free")],
    premium: [t("plan.f4"), t("plan.p1", { n: PLANS.premium.aiPerMonth }), t("plan.p2"), t("plan.p3"), size("premium")],
    premium_plus: [t("plan.x2"), t("plan.x1"), t("plan.p1", { n: PLANS.premium_plus.aiPerMonth }), size("premium_plus")],
  };
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {(Object.keys(PLANS) as Plan[]).map((p) => (
        <section key={p} className={cn("flex flex-col rounded-card border bg-surface p-6", p === current && "border-green ring-1 ring-green")}>
          <h3 className="text-xl">{t(`plan.${p}`)}</h3>
          <p className="num mt-3 text-3xl font-semibold tracking-tight">{money(PLANS[p].price, locale, PLANS[p].price ? 2 : 0)} <span className="text-base font-normal tracking-normal text-muted">{t("plan.month")}</span></p>
          <ul className="mt-5 mb-6 grid gap-2.5">{features[p].map((f) => <li key={f} className="flex gap-2.5"><Check className="mt-0.5 size-5 shrink-0 text-green" aria-hidden />{f}</li>)}</ul>
          <div className="mt-auto">{p === current ? <p className="py-2.5 font-medium text-green">{t("plan.current")}</p> : action?.(p)}</div>
        </section>
      ))}
    </div>
  );
}
