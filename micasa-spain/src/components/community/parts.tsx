"use client";
import { Copy, FileDown, Mail } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { useToast } from "@/components/toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/form";
import { useCommunityData } from "@/lib/community/context";
import { accounts, type ChargeStatus, type UnitAccount } from "@/lib/community/ledger";
import { useI18n } from "@/lib/i18n";
import { date, money, today } from "@/lib/logic";
import { cn, download } from "@/lib/utils";

const TONE = { upcoming: "neutral", due: "warn", partial: "warn", paid: "good", overdue: "danger", review: "neutral" } as const;
export function StatusBadge({ status }: { status: ChargeStatus }) { const { t } = useI18n(); return <Badge tone={TONE[status]} className="whitespace-nowrap">{t(`cs.${status}`)}</Badge>; }

export function Stat({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: "danger" }) {
  return <Card><p className="text-muted">{label}</p><p className={cn("num mt-1 text-3xl font-semibold tracking-tight", tone === "danger" && "text-danger")}>{value}</p>{note && <p className="num mt-1 text-sm text-muted">{note}</p>}</Card>;
}
export function PageHead({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="mb-6 flex flex-wrap items-center justify-between gap-3"><h1 className="text-3xl">{title}</h1>{children && <div className="flex flex-wrap gap-2">{children}</div>}</div>;
}
/** Tabelle, die auf schmalen Bildschirmen in sich scrollt statt die Seite zu verbreitern */
export function Table({ label, head, children }: { label: string; head: { text: string; right?: boolean }[]; children: ReactNode }) {
  return (
    <div role="region" aria-label={label} tabIndex={0} className="-mx-1 overflow-x-auto px-1">
      <table className="w-full border-collapse text-left [&_td]:border-t [&_td]:px-3 [&_td]:py-2.5 [&_td:first-child]:pl-0 [&_td:last-child]:pr-0 [&_th:first-child]:pl-0 [&_th:last-child]:pr-0">
        <thead><tr>{head.map((h, i) => <th key={i} scope="col" className={cn("whitespace-nowrap px-3 pb-2 text-sm font-medium text-muted", h.right && "text-right")}>{h.text}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
export const pick = "min-h-11 rounded-full border bg-surface px-4";

export function useAccounts() {
  const { data } = useCommunityData();
  return useMemo(() => accounts(data.units, data.charges, data.payments, today()).sort((a, b) => a.unit.label.localeCompare(b.unit.label, undefined, { numeric: true })), [data.units, data.charges, data.payments]);
}
export function useOwners() {
  const { data } = useCommunityData();
  return useMemo(() => {
    const now = today(), map = new Map<string, typeof data.ownerships>();
    for (const o of data.ownerships) if ((o.valid_from ?? "") <= now && now <= (o.valid_to ?? "9999")) map.set(o.unit_id, [...(map.get(o.unit_id) ?? []), o]);
    return map;
  }, [data]);
}

export function StatementButton({ account, owner, onDone, variant = "secondary" }: { account: UnitAccount; owner: string; onDone?: () => void; variant?: "secondary" | "default" }) {
  const { t, locale } = useI18n();
  const { data, store } = useCommunityData();
  const { attempt } = useToast();
  const [busy, setBusy] = useState(false);
  const make = async () => {
    setBusy(true);
    await attempt(async () => {
      const { statementPdf } = await import("@/lib/community/statement");
      const now = today(), m = (n: number) => money(n, locale), d = (s: string) => date(s, locale);
      const bytes = await statementPdf({
        community: `${data.community.name}, ${data.community.municipality}`, unit: `${t("u.unit")} ${account.unit.label}`, owner, outstanding: m(account.outstanding), money: m, date: d,
        charges: account.charges, payments: data.payments.filter((p) => p.unit_id === account.unit.id && !p.reversed_at && p.status === "confirmed").sort((a, b) => a.paid_on.localeCompare(b.paid_on)),
        labels: { title: t("st.title"), as_of: t("o.asOf", { date: d(now) }), notice: `${store.mode === "demo" ? `${t("st.demo")} ` : ""}${t("st.notice")}`, charges: t("f.charges"), payments: t("f.payments"), due: t("f.due"), name: t("c.title"), amount: t("it.amount"), paid: t("f.paid"), open: t("f.open"), date: t("c.date"), reference: t("f.reference"), outstanding: t("ak.outstanding"), none: t("f.none") },
      });
      download(`micasa-${account.unit.label.replace(/[^\w-]+/g, "_")}-${now}.pdf`, bytes as BlobPart, "application/pdf");
      onDone?.();
    });
    setBusy(false);
  };
  return <Button variant={variant} onClick={make} disabled={busy}><FileDown aria-hidden />{t("f.statement")}</Button>;
}

export const inviteLink = (token: string) => `${location.origin}${process.env.NEXT_PUBLIC_BASE_PATH || ""}/invite#${token}`;
export function InviteDialog({ token, email, name, onClose }: { token: string; email: string; name: string; onClose: () => void }) {
  const { t } = useI18n();
  const { attempt } = useToast();
  const link = inviteLink(token);
  const mail = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(t("in.mailSubject", { name }))}&body=${encodeURIComponent(t("in.mailBody", { name, link }))}`;
  return (
    <Dialog open onClose={onClose} title={t("in.title")} text={t("in.linkText", { email })}>
      <Input label={t("in.link")} readOnly value={link} onFocus={(e) => e.target.select()} />
      <div className="mt-5 flex flex-wrap gap-3">
        <Button onClick={() => attempt(() => navigator.clipboard.writeText(link), t("in.copied"))}><Copy aria-hidden />{t("in.copy")}</Button>
        <Button variant="secondary" asChild><a href={mail}><Mail aria-hidden />{t("in.mail")}</a></Button>
      </div>
    </Dialog>
  );
}
