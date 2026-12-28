"use client";
import { useState } from "react";
import { useI18n } from "@/lib/i18n";
import { money, monthName } from "@/lib/logic";

const nice = (v: number) => {
  const p = 10 ** Math.floor(Math.log10(v || 1));
  return [1, 2, 2.5, 5, 10].map((f) => f * p).find((x) => x >= v)!;
};

/** Säulen je Monat. Ein Wert je Säule, der gewählte Monat steht im Klartext darüber. */
export function MonthChart({ months, year, title }: { months: number[]; year: number; title?: string }) {
  const { t, locale } = useI18n();
  const top = months.indexOf(Math.max(...months));
  const [picked, setPicked] = useState<number | null>(null);
  const active = picked ?? top;
  const max = nice(Math.max(...months));
  return (
    <figure>
      <figcaption className="flex items-baseline justify-between gap-4">
        <span className="font-medium">{title ?? t("x.byMonth")}</span>
        <span className="num text-muted" aria-live="polite">{monthName(active, locale, "long")}: <b className="font-semibold text-ink">{money(months[active], locale)}</b></span>
      </figcaption>
      <div className="mt-4 grid grid-cols-[auto_1fr] gap-x-3">
        <div className="num flex h-44 flex-col justify-between text-right text-xs text-muted" aria-hidden><span className="-translate-y-1/2">{money(max, locale, 0)}</span><span>{money(max / 2, locale, 0)}</span><span className="translate-y-1/2">0</span></div>
        <div className="relative h-44">
          <div className="absolute inset-0 flex flex-col justify-between" aria-hidden><i className="border-t" /><i className="border-t" /><i className="border-t border-muted/60" /></div>
          <div className="absolute inset-0 flex gap-0.5" onMouseLeave={() => setPicked(null)}>
            {months.map((v, m) => (
              <button key={m} type="button" onMouseEnter={() => setPicked(m)} onFocus={() => setPicked(m)} onClick={() => setPicked(m)} aria-label={`${monthName(m, locale, "long")} ${year}: ${money(v, locale)}`} className="flex h-full flex-1 items-end justify-center">
                <span className={`block w-full max-w-6 rounded-t bg-green transition-opacity ${m === active ? "" : "opacity-45"}`} style={{ height: `${(v / max) * 100}%`, minHeight: v ? 3 : 0 }} />
              </button>
            ))}
          </div>
        </div>
        <span />
        <div className="mt-2 flex gap-0.5 text-center text-xs text-muted" aria-hidden>{months.map((_, m) => <span key={m} className="flex-1">{monthName(m, locale, "narrow")}</span>)}</div>
      </div>
    </figure>
  );
}

/** Waagerechte Balken mit Betrag, nach Größe sortiert */
export function Breakdown({ rows }: { rows: { label: string; value: number }[] }) {
  const { locale } = useI18n();
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul className="grid gap-4">
      {rows.map((r) => (
        <li key={r.label}>
          <div className="mb-1.5 flex justify-between gap-4"><span>{r.label}</span><span className="num font-medium">{money(r.value, locale)}</span></div>
          <div className="h-2.5"><div className="h-full rounded-r bg-green" style={{ width: `${Math.max(1, (r.value / max) * 100)}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}
