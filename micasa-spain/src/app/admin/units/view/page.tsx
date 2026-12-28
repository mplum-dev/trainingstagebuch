"use client";
import { ArrowLeft, Plus } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { InviteDialog, StatementButton, StatusBadge, Table, useAccounts } from "@/components/community/parts";
import { useToast } from "@/components/toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Checkbox, Input, Select } from "@/components/ui/form";
import { useCommunityData } from "@/lib/community/context";
import { chargeKey, originalKey, paymentKey } from "@/lib/community/ledger";
import type { Charge, Ownership } from "@/lib/community/types";
import { useI18n } from "@/lib/i18n";
import { date, money, parseAmount, today } from "@/lib/logic";
import { StoreError } from "@/lib/store/types";

type Open = "payment" | "charge" | "owner" | { cancel: "charges" | "payments"; id: string } | { end: Ownership } | null;
function View() {
  const { t, locale } = useI18n();
  const id = useSearchParams().get("id");
  const { data, run } = useCommunityData();
  const { attempt } = useToast();
  const account = useAccounts().find((a) => a.unit.id === id);
  const [open, setOpen] = useState<Open>(null), [invite, setInvite] = useState<{ token: string; email: string } | null>(null), [busy, setBusy] = useState(false);
  if (!account) return <p>{t("e.notFound")}</p>;
  const { unit } = account, cid = data.community.id, now = today();
  const owners = data.ownerships.filter((o) => o.unit_id === unit.id).sort((a, b) => (b.valid_from ?? "").localeCompare(a.valid_from ?? ""));
  const current = owners.filter((o) => (o.valid_to ?? "9999") >= now);
  const payments = data.payments.filter((p) => p.unit_id === unit.id).sort((a, b) => b.paid_on.localeCompare(a.paid_on));
  const cancelled = data.charges.filter((c) => c.unit_id === unit.id && c.cancelled_at);
  const building = data.buildings.find((b) => b.id === unit.building_id)?.name;
  const submit = (fn: (f: FormData) => Promise<unknown>) => async (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const f = new FormData(e.currentTarget); setBusy(true); if (await attempt(() => fn(f), t("c.saved"))) setOpen(null); setBusy(false); };
  const amountOf = (f: FormData) => { const n = parseAmount(String(f.get("amount"))); if (!n) throw new StoreError("amount"); return Math.round(n * 100) / 100; };
  const addPayment = submit(async (f) => {
    const amount = amountOf(f), paid_on = String(f.get("date")), reference = String(f.get("reference")).trim(), used = new Set(data.payments.map((p) => originalKey(p.source_key)));
    let n = 1; while (used.has(paymentKey(unit.id, paid_on, amount, reference, n))) n++;
    await run((s) => s.insert("payments", [{ community_id: cid, unit_id: unit.id, charge_id: String(f.get("charge")) || null, amount, paid_on, reference, status: f.get("unsure") ? "under_review" : "confirmed", source_key: paymentKey(unit.id, paid_on, amount, reference, n) }]));
  });
  const addCharge = submit(async (f) => {
    const title = String(f.get("title")).trim(), due_date = String(f.get("date"));
    if (!(await run((s) => s.insert("charges", [{ community_id: cid, unit_id: unit.id, kind: String(f.get("kind")) as Charge["kind"], title, amount: amountOf(f), due_date, source_key: chargeKey(unit.id, title, due_date) }])))) throw new StoreError("duplicate");
  });
  const addOwner = submit(async (f) => {
    const share = Number(String(f.get("share")).replace(",", "."));
    if (!(share > 0 && share <= 100)) throw new StoreError("save_failed");
    if (!(await run((s) => s.insert("ownerships", [{ community_id: cid, unit_id: unit.id, owner_name: String(f.get("name")).trim(), email: String(f.get("email")).trim().toLowerCase(), share_percent: share, valid_from: String(f.get("from")) || null }])))) throw new StoreError("duplicate");
  });
  return (
    <>
      <Link href="/admin/units" className="mb-3 inline-flex min-h-11 items-center gap-2 text-muted"><ArrowLeft className="size-5" aria-hidden />{t("ad.units")}</Link>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="text-3xl">{t("u.unit")} {unit.label}</h1><p className="text-muted">{[building, current.map((o) => o.owner_name).join(", ")].filter(Boolean).join(" · ")}</p></div>
        <div className="flex flex-wrap gap-2"><StatementButton account={account} owner={current.map((o) => o.owner_name).join(", ")} /><Button variant="secondary" onClick={() => setOpen("charge")}>{t("f.single")}</Button><Button onClick={() => setOpen("payment")}><Plus aria-hidden />{t("f.record")}</Button></div>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-[1.6fr_1fr]">
        <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-5">
          <Card>
            <div className="mb-5 flex flex-wrap items-baseline justify-between gap-3"><CardTitle>{t("f.charges")}</CardTitle><p className="num text-lg"><span className="text-muted">{t("ak.outstanding")}</span> <b className={`font-semibold ${account.outstanding ? "text-danger" : ""}`}>{money(account.outstanding, locale)}</b>{account.credit > 0 && <span className="ml-3 text-base text-muted">{t("f.credit", { amount: money(account.credit, locale) })}</span>}</p></div>
            {!account.charges.length && !cancelled.length ? <p className="text-muted">{t("f.none")}</p> : (
              <Table label={t("f.charges")} head={[{ text: t("f.due") }, { text: t("c.title") }, { text: t("it.amount"), right: true }, { text: t("f.open"), right: true }, { text: t("f.status") }, { text: "" }]}>
                {[...account.charges].reverse().map((c) => <tr key={c.id}><td className="num whitespace-nowrap">{date(c.due_date, locale)}</td><td className="min-w-36">{c.title}</td><td className="num whitespace-nowrap text-right">{money(c.amount, locale)}</td><td className="num whitespace-nowrap text-right">{money(c.open, locale)}</td><td><StatusBadge status={c.status} /></td><td className="text-right"><button type="button" onClick={() => setOpen({ cancel: "charges", id: c.id })} className="min-h-8 whitespace-nowrap text-sm text-muted underline underline-offset-4" aria-label={`${t("f.cancel")}: ${c.title}, ${date(c.due_date, locale)}`}>{t("f.cancel")}</button></td></tr>)}
                {cancelled.map((c) => <tr key={c.id} className="text-muted"><td className="num whitespace-nowrap">{date(c.due_date, locale)}</td><td colSpan={5}><s>{c.title}, {money(c.amount, locale)}</s> · {t("f.cancelled", { reason: c.cancel_reason ?? "" })}</td></tr>)}
              </Table>
            )}
          </Card>
          <Card>
            <CardTitle className="mb-5">{t("f.payments")}</CardTitle>
            {!payments.length ? <p className="text-muted">{t("f.none")}</p> : (
              <Table label={t("f.payments")} head={[{ text: t("c.date") }, { text: t("f.reference") }, { text: t("it.amount"), right: true }, { text: "" }]}>
                {payments.map((p) => p.reversed_at
                  ? <tr key={p.id} className="text-muted"><td className="num whitespace-nowrap">{date(p.paid_on, locale)}</td><td colSpan={3}><s>{money(p.amount, locale)}</s> · {t("f.cancelled", { reason: p.reverse_reason ?? "" })}</td></tr>
                  : <tr key={p.id}><td className="num whitespace-nowrap">{date(p.paid_on, locale)}</td><td className="min-w-36">{p.reference || "–"} {p.status === "under_review" && <Badge>{t("cs.review")}</Badge>}</td><td className="num whitespace-nowrap text-right">{money(p.amount, locale)}</td><td className="whitespace-nowrap text-right">
                    {p.status === "under_review" && <Button variant="secondary" className="mr-3 min-h-9 px-4 py-1" onClick={() => attempt(() => run((s) => s.update("payments", p.id, { status: "confirmed" })), t("c.saved"))}>{t("f.confirm")}</Button>}
                    <button type="button" onClick={() => setOpen({ cancel: "payments", id: p.id })} className="min-h-8 text-sm text-muted underline underline-offset-4" aria-label={`${t("f.cancel")}: ${money(p.amount, locale)}, ${date(p.paid_on, locale)}`}>{t("f.cancel")}</button></td></tr>)}
              </Table>
            )}
          </Card>
        </div>
        <Card className="self-start">
          <CardTitle>{t("u.owners")}</CardTitle>
          <ul className="mt-2 divide-y">{owners.map((o) => {
            const ended = (o.valid_to ?? "9999") < now;
            return (
              <li key={o.id} className={`py-4 ${ended ? "text-muted" : ""}`}>
                <div className="flex flex-wrap items-start justify-between gap-2"><p className="font-medium">{o.owner_name}</p>{!ended && <Badge tone={o.user_id ? "good" : "neutral"}>{t(o.user_id ? "u.active" : "u.inactive")}</Badge>}</div>
                <p className="text-sm break-words text-muted">{[o.email, o.share_percent < 100 ? `${o.share_percent} %` : "", o.valid_from && `${t("u.from")} ${date(o.valid_from, locale)}`, o.valid_to && `${t("u.to")} ${date(o.valid_to, locale)}`].filter(Boolean).join(" · ")}</p>
                {!ended && <div className="mt-1 flex flex-wrap gap-x-5">{!o.user_id && <Button variant="link" onClick={() => attempt(async () => setInvite({ token: await run((s) => s.inviteOwner(o.id)), email: o.email }))}>{t("u.invite")}</Button>}<Button variant="link" onClick={() => setOpen({ end: o })}>{t("u.end")}</Button></div>}
              </li>
            );
          })}</ul>
          <Button variant="secondary" className="mt-3" onClick={() => setOpen("owner")}><Plus aria-hidden />{t("u.newOwner")}</Button>
        </Card>
      </div>

      <Dialog open={open === "payment"} onClose={() => setOpen(null)} title={t("f.record")} text={t("f.recordText")}>
        <form className="grid gap-4" onSubmit={addPayment}>
          <Input label={t("c.amount")} name="amount" inputMode="decimal" required /><Input label={t("c.date")} name="date" type="date" defaultValue={now} max={now} required />
          <Select label={t("f.assign")} name="charge"><option value="">{t("f.oldest")}</option>{account.charges.filter((c) => c.open > 0).map((c) => <option key={c.id} value={c.id}>{c.title}, {date(c.due_date, locale)}, {money(c.open, locale)}</option>)}</Select>
          <Input label={`${t("f.reference")} (${t("c.optional")})`} name="reference" maxLength={200} /><Checkbox label={t("f.unsure")} name="unsure" /><Button type="submit" disabled={busy}>{t("c.save")}</Button>
        </form>
      </Dialog>
      <Dialog open={open === "charge"} onClose={() => setOpen(null)} title={t("f.single")}>
        <form className="grid gap-4" onSubmit={addCharge}>
          <Select label={t("f.kind")} name="kind"><option value="extraordinary">{t("f.extraordinary")}</option><option value="regular">{t("f.regular")}</option><option value="opening">{t("f.opening")}</option></Select>
          <Input label={t("c.title")} name="title" required maxLength={160} /><Input label={t("c.amount")} name="amount" inputMode="decimal" required /><Input label={t("f.due")} name="date" type="date" required /><Button type="submit" disabled={busy}>{t("c.save")}</Button>
        </form>
      </Dialog>
      <Dialog open={open === "owner"} onClose={() => setOpen(null)} title={t("u.newOwner")}>
        <form className="grid gap-4" onSubmit={addOwner}>
          <Input label={t("u.ownerName")} name="name" required maxLength={160} /><Input label={`${t("u.email")} (${t("c.optional")})`} name="email" type="email" maxLength={200} /><Input label={t("u.share")} name="share" inputMode="decimal" defaultValue="100" required /><Input label={`${t("u.from")} (${t("c.optional")})`} name="from" type="date" /><Button type="submit" disabled={busy}>{t("c.save")}</Button>
        </form>
      </Dialog>
      {open && typeof open === "object" && "cancel" in open && (
        <Dialog open onClose={() => setOpen(null)} title={t("f.cancel")} text={t("f.cancelText")}>
          <form className="grid gap-4" onSubmit={submit((f) => { const reason = String(f.get("reason")).trim(), at = new Date().toISOString(); if (reason.length < 3) throw new StoreError("ledger_reason"); return run((s) => (open.cancel === "charges" ? s.update("charges", open.id, { cancelled_at: at, cancel_reason: reason }) : s.update("payments", open.id, { reversed_at: at, reverse_reason: reason }))); })}>
            <Input label={t("f.reason")} name="reason" required minLength={3} maxLength={300} /><Button type="submit" variant="danger" disabled={busy}>{t("f.cancel")}</Button>
          </form>
        </Dialog>
      )}
      {open && typeof open === "object" && "end" in open && (
        <Dialog open onClose={() => setOpen(null)} title={t("u.end")} text={t("u.endText")}>
          <form className="grid gap-4" onSubmit={submit((f) => run((s) => s.update("ownerships", open.end.id, { valid_to: String(f.get("to")) })))}><Input label={t("u.to")} name="to" type="date" min={open.end.valid_from ?? undefined} required /><Button type="submit" disabled={busy}>{t("c.save")}</Button></form>
        </Dialog>
      )}
      {invite && <InviteDialog {...invite} name={data.community.name} onClose={() => setInvite(null)} />}
    </>
  );
}
export default function UnitPage() { return <Suspense><View /></Suspense>; }
