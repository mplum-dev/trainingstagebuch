"use client";
import { Copy, Mail, Send } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { PageHead, Table } from "@/components/community/parts";
import { useToast } from "@/components/toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/form";
import { useCommunityData } from "@/lib/community/context";
import { cents, paymentKey } from "@/lib/community/ledger";
import { LANGUAGE } from "@/lib/community/news";
import { buildReminder, debtors, lastReminder, PAUSE, type Debtor } from "@/lib/community/reminder";
import type { PaymentNotice } from "@/lib/community/types";
import { useI18n } from "@/lib/i18n";
import { date, money, parseAmount, today } from "@/lib/logic";
import { StoreError } from "@/lib/store/types";
import type { Locale } from "@/lib/types";
import { LOCALES } from "@/messages";

function ReleaseDialog({ list, onClose }: { list: Debtor[]; onClose: () => void }) {
  const { t, locale } = useI18n();
  const { data, run } = useCommunityData();
  const { attempt, say } = useToast();
  const text = (d: Debtor, l: Locale) => ({ locale: l, ...buildReminder(d, l, data.community, data.company?.name ?? "") });
  const [drafts, setDrafts] = useState(() => list.map((d) => text(d, d.locale))), [busy, setBusy] = useState(false);
  const set = (i: number, x: Partial<(typeof drafts)[number]>) => setDrafts(drafts.map((d, k) => (k === i ? { ...d, ...x } : d)));
  const release = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    let n = 0;
    if (await attempt(async () => {
      n = await run(async (s) => {
        const done = await s.insert("payment_reminders", list.map((d, i) => ({ community_id: data.community.id, unit_id: d.unit.id, amount: d.amount, locale: drafts[i].locale, subject: drafts[i].subject, body: drafts[i].body.trim() })));
        // Die gewählte Sprache gilt auch beim nächsten Mal.
        for (const [i, d] of list.entries()) if (d.owners[0].locale !== drafts[i].locale) await s.update("ownerships", d.owners[0].id, { locale: drafts[i].locale });
        return done;
      });
    })) { say(t("ra.released", { n })); onClose(); }
    setBusy(false);
  };
  return (
    <Dialog open onClose={onClose} title={t("ra.check")} text={t("ra.checkText")}>
      <form className="grid gap-6" onSubmit={release}>
        {list.map((d, i) => (
          <fieldset key={d.unit.id} className="grid gap-3 border-t pt-4 first:border-0 first:pt-0"><legend className="sr-only">{t("u.unit")} {d.unit.label}</legend>
            <p className="num text-lg"><b className="font-semibold">{d.unit.label}</b> {d.names}, {money(d.amount, locale)}</p>
            <Select label={t("ra.lang")} value={drafts[i].locale} onChange={(e) => set(i, text(d, e.target.value as Locale))}>{LOCALES.map((l) => <option key={l} value={l}>{LANGUAGE[l]}</option>)}</Select>
            <Textarea label={t("ra.text")} rows={9} required maxLength={4000} lang={drafts[i].locale} value={drafts[i].body} onChange={(e) => set(i, { body: e.target.value })} />
          </fieldset>
        ))}
        <div className="grid gap-3 border-t pt-3"><Checkbox label={t("ra.confirm")} required /><Button type="submit" size="lg" disabled={busy}><Send aria-hidden />{t("ra.release", { n: list.length })}</Button></div>
      </form>
    </Dialog>
  );
}

function NoticeDialog({ notice, onClose }: { notice: PaymentNotice; onClose: () => void }) {
  const { t, locale } = useI18n();
  const { data, run } = useCommunityData();
  const { attempt } = useToast();
  const [busy, setBusy] = useState(false), unit = data.units.find((u) => u.id === notice.unit_id)!;
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget); setBusy(true);
    if (await attempt(async () => {
      const amount = Math.round((parseAmount(String(f.get("amount"))) ?? 0) * 100) / 100, paid_on = String(f.get("date")), reference = String(f.get("reference")).trim();
      if (!f.get("booked") && !amount) throw new StoreError("amount");
      await run(async (s) => {
        // Derselbe Schlüssel wie beim Import: Eine schon gebuchte Zahlung entsteht nicht doppelt.
        if (!f.get("booked")) await s.insert("payments", [{ community_id: notice.community_id, unit_id: notice.unit_id, charge_id: null, amount, paid_on, reference, status: "confirmed", source_key: paymentKey(notice.unit_id, paid_on, amount, reference) }]);
        await s.update("payment_notices", notice.id, { status: "confirmed" });
      });
    }, t("c.saved"))) onClose();
    setBusy(false);
  };
  return (
    <Dialog open onClose={onClose} title={t("ra.received")} text={t("f.recordText")}>
      <form className="grid gap-4" onSubmit={save}>
        <p className="font-medium">{t("u.unit")} {unit.label}</p>
        <Input label={t("c.amount")} name="amount" inputMode="decimal" defaultValue={new Intl.NumberFormat(locale, { minimumFractionDigits: 2, useGrouping: false }).format(notice.amount)} /><Input label={t("c.date")} name="date" type="date" defaultValue={notice.paid_on} max={today()} required /><Input label={`${t("f.reference")} (${t("c.optional")})`} name="reference" maxLength={200} />
        <Checkbox label={t("ra.booked")} name="booked" /><Button type="submit" disabled={busy}>{t("f.confirm")}</Button>
      </form>
    </Dialog>
  );
}

export default function Reminders() {
  const { t, locale } = useI18n();
  const { data, run } = useCommunityData();
  const { attempt } = useToast();
  const now = today(), list = debtors(data, now), notices = data.payment_notices.filter((n) => n.status === "open"), told = new Set(notices.map((n) => n.unit_id));
  const rows = list.map((d) => { const last = lastReminder(data.payment_reminders, d.unit.id, now); return { d, last, wait: d.review || told.has(d.unit.id) || last.recent }; });
  const [changed, setChanged] = useState<Record<string, boolean>>({}), [release, setRelease] = useState<Debtor[] | null>(null), [settle, setSettle] = useState<PaymentNotice | null>(null);
  const chosen = rows.filter((r) => (changed[r.d.unit.id] ?? !r.wait) && r.last.at !== now).map((r) => r.d);
  const label = new Map(data.units.map((u) => [u.id, u.label])), history = [...data.payment_reminders].sort((a, b) => b.released_at.localeCompare(a.released_at)).slice(0, 50);
  const mails = (unit: string) => data.ownerships.filter((o) => o.unit_id === unit && o.email && (o.valid_from ?? "") <= now && now <= (o.valid_to ?? "9999")).map((o) => o.email);
  return (
    <>
      <PageHead title={t("ad.reminders")} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
        {notices.length > 0 && <Card><CardTitle>{t("ra.notices")}</CardTitle><p className="mt-1 text-muted">{t("ra.noticesText")}</p>
          <ul className="mt-2 divide-y">{notices.map((n) => (
            <li key={n.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><p className="num"><Link href={`/admin/units/view?id=${n.unit_id}`} className="font-medium text-green underline underline-offset-4">{label.get(n.unit_id)}</Link> {t("ra.says", { amount: money(n.amount, locale), date: date(n.paid_on, locale) })}</p>
              <div className="flex flex-wrap gap-2"><Button variant="secondary" onClick={() => attempt(() => run((s) => s.update("payment_notices", n.id, { status: "not_found" })), t("c.saved"))}>{t("ra.notFound")}</Button><Button onClick={() => setSettle(n)}>{t("ra.received")}</Button></div></li>
          ))}</ul></Card>}
        <Card>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div><CardTitle>{t("ra.open")}</CardTitle><p className="num mt-1 text-muted">{t("ak.units", { n: list.length })}, {money(list.reduce((s, d) => s + cents(d.amount), 0) / 100, locale)}</p></div>
            <Button disabled={!chosen.length} onClick={() => setRelease(chosen)}>{t("ra.prepare", { n: chosen.length })}</Button>
          </div>
          {!list.length ? <p className="text-muted">{t("ra.none")}</p> : (
            <Table label={t("ra.open")} head={[{ text: "" }, { text: t("u.unit") }, { text: t("f.open"), right: true }, { text: t("u.owner") }, { text: t("ra.since") }, { text: t("ra.last") }]}>
              {rows.map(({ d, last, wait }) => <tr key={d.unit.id}>
                <td><label className="grid size-8 place-items-center"><input type="checkbox" className="size-5 accent-green" aria-label={`${t("u.unit")} ${d.unit.label}`} disabled={last.at === now} checked={last.at !== now && (changed[d.unit.id] ?? !wait)} onChange={(e) => setChanged({ ...changed, [d.unit.id]: e.target.checked })} /></label></td>
                <td><Link href={`/admin/units/view?id=${d.unit.id}`} className="inline-flex min-h-8 items-center font-medium text-green underline underline-offset-4">{d.unit.label}</Link></td>
                <td className="num whitespace-nowrap text-right font-semibold">{money(d.amount, locale)}</td><td className="min-w-40">{d.names} <span className="text-sm text-muted uppercase">{d.locale}</span></td><td className="num whitespace-nowrap">{date(d.charges[0].due_date, locale)}</td>
                <td className="num whitespace-nowrap">{last.at ? date(last.at, locale) : "–"}{(d.review || told.has(d.unit.id)) && <Badge className="ml-2">{t(told.has(d.unit.id) ? "ra.told" : "cs.review")}</Badge>}</td>
              </tr>)}
            </Table>
          )}
          <p className="mt-5 text-sm text-muted">{t("ra.hint", { n: PAUSE })}</p>
        </Card>
        {history.length > 0 && <Card><CardTitle>{t("ra.history")}</CardTitle><p className="mt-1 text-muted">{t("ra.historyText")}</p>
          <ul className="mt-2 divide-y">{history.map((r) => { const to = mails(r.unit_id); return (
            <li key={r.id} className="py-3"><details><summary className="num min-h-8 cursor-pointer py-1"><b className="font-medium">{label.get(r.unit_id)}</b> {money(r.amount, locale)} <span className="text-muted">{date(r.released_at, locale)}</span></summary>
              <p className="mt-3 whitespace-pre-line break-words rounded-2xl bg-sand p-4" lang={r.locale}>{r.body}</p>
              <div className="mt-3 flex flex-wrap gap-2">{to.length > 0 && <Button variant="secondary" asChild><a href={`mailto:${to.map(encodeURIComponent).join(",")}?subject=${encodeURIComponent(r.subject)}&body=${encodeURIComponent(r.body)}`}><Mail aria-hidden />{t("in.mail")}</a></Button>}<Button variant="ghost" onClick={() => attempt(() => navigator.clipboard.writeText(r.body), t("in.copied"))}><Copy aria-hidden />{t("ra.copy")}</Button></div></details></li>
          ); })}</ul></Card>}
      </div>
      {release && <ReleaseDialog list={release} onClose={() => { setRelease(null); setChanged({}); }} />}
      {settle && <NoticeDialog notice={settle} onClose={() => setSettle(null)} />}
    </>
  );
}
