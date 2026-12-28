"use client";
import { useState, type FormEvent } from "react";
import { useToast } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/form";
import { useCommunityData } from "@/lib/community/context";
import type { UnitAccount } from "@/lib/community/ledger";
import { useI18n } from "@/lib/i18n";
import { date, money, parseAmount, today } from "@/lib/logic";
import { StoreError } from "@/lib/store/types";

/** "Ich habe überwiesen". Der Saldo ändert sich erst, wenn die Verwaltung den Eingang bucht. */
export function PaidNotice({ account }: { account: UnitAccount }) {
  const { t, locale } = useI18n();
  const { data, run } = useCommunityData();
  const { attempt } = useToast();
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false);
  const last = data.payment_notices.filter((n) => n.unit_id === account.unit.id).sort((a, b) => b.created_at.localeCompare(a.created_at))[0], now = today();
  if (!account.outstanding) return null;
  if (last?.status === "open") return <p role="status" className="mt-4 rounded-2xl bg-sand p-4">{t("pn.pending", { amount: money(last.amount, locale), date: date(last.paid_on, locale) })}</p>;
  const send = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget); setBusy(true);
    if (await attempt(async () => {
      const amount = parseAmount(String(f.get("amount"))); if (!amount) throw new StoreError("amount");
      await run((s) => s.insert("payment_notices", [{ community_id: data.community.id, unit_id: account.unit.id, amount: Math.round(amount * 100) / 100, paid_on: String(f.get("date")) }]));
    }, t("pn.sent"))) setOpen(false);
    setBusy(false);
  };
  return (
    <>
      {last?.status === "not_found" && <p role="status" className="mt-4 rounded-2xl bg-warn-tint p-4 text-warn">{t("pn.notFound", { amount: money(last.amount, locale), date: date(last.paid_on, locale) })}</p>}
      <Button variant="secondary" className="mt-4" onClick={() => setOpen(true)}>{t("pn.button")}</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={t("pn.button")} text={t("pn.text")}>
        <form className="grid gap-4" onSubmit={send}>
          <Input label={t("c.amount")} name="amount" inputMode="decimal" required defaultValue={new Intl.NumberFormat(locale, { minimumFractionDigits: 2, useGrouping: false }).format(account.outstanding)} />
          <Input label={t("pn.when")} name="date" type="date" max={now} defaultValue={now} required /><Button type="submit" disabled={busy}>{t("pn.send")}</Button>
        </form>
      </Dialog>
    </>
  );
}
/** Letzte freigegebene Erinnerung, solange etwas offen ist */
export function OwnerReminder({ account }: { account: UnitAccount }) {
  const { t, locale } = useI18n();
  const { data } = useCommunityData();
  const last = data.payment_reminders.filter((r) => r.unit_id === account.unit.id).sort((a, b) => b.released_at.localeCompare(a.released_at))[0];
  if (!last || !account.outstanding) return null;
  return (
    <Card className="mb-5 border-warn/30 bg-warn-tint">
      <CardTitle>{t("rm.card")}</CardTitle><p className="mt-1 text-sm text-warn">{t("rm.cardFrom", { name: data.company?.name || data.community.name, date: date(last.released_at, locale) })}</p>
      <details className="mt-2"><summary className="min-h-11 cursor-pointer py-2.5 font-medium">{t("rm.read")}</summary><p className="mt-2 whitespace-pre-line break-words" lang={last.locale}>{last.body}</p></details>
    </Card>
  );
}
