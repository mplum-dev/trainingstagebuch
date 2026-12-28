"use client";
import { Download, Plus } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { PageHead, pick, Table, useAccounts, useOwners } from "@/components/community/parts";
import { useToast } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/form";
import { useCommunityData } from "@/lib/community/context";
import { cents, planFees, totals } from "@/lib/community/ledger";
import type { Charge } from "@/lib/community/types";
import { useI18n } from "@/lib/i18n";
import { money, parseAmount, toCsv, today } from "@/lib/logic";
import { download } from "@/lib/utils";

function PlanDialog({ onClose }: { onClose: () => void }) {
  const { t, locale } = useI18n();
  const { data, run } = useCommunityData();
  const { attempt, say } = useToast();
  const year = Number(today().slice(0, 4));
  const [v, setV] = useState({ kind: "regular" as Charge["kind"], title: "", year: year + 1, rhythm: 3, day: 15, basis: "each" as "each" | "total", amount: "", building: "" }), [busy, setBusy] = useState(false);
  const set = (x: Partial<typeof v>) => setV({ ...v, ...x });
  const title = v.title || `${t(v.kind === "regular" ? "ad.fees" : "f.extraordinary")} ${v.year}`;
  const amount = parseAmount(v.amount), units = data.units.filter((u) => !v.building || u.building_id === v.building);
  let rows: ReturnType<typeof planFees> = [], problem = "";
  if (amount) try { rows = planFees({ title, year: v.year, rhythm: v.rhythm as 1 | 3 | 12, day: Math.min(28, Math.max(1, v.day)), basis: v.basis, amount, units, kind: v.kind }); } catch { problem = t("f.noCoefficient"); }
  const save = async (e: FormEvent) => {
    e.preventDefault(); if (!rows.length) return;
    setBusy(true);
    if (await attempt(async () => { const n = await run((s) => s.insert("charges", rows.map((r) => ({ ...r, community_id: data.community.id })))); say(t("f.created", { n })); })) onClose();
    setBusy(false);
  };
  return (
    <Dialog open onClose={onClose} title={t("f.plan")}>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={save}>
        <Select label={t("f.kind")} value={v.kind} onChange={(e) => set({ kind: e.target.value as Charge["kind"] })}><option value="regular">{t("f.regular")}</option><option value="extraordinary">{t("f.extraordinary")}</option></Select>
        <Input label={t("f.year")} type="number" min={2000} max={2100} value={v.year} onChange={(e) => set({ year: Number(e.target.value) })} />
        <Input wrap="sm:col-span-2" label={t("c.title")} value={v.title} placeholder={title} maxLength={160} onChange={(e) => set({ title: e.target.value })} />
        <Select wrap="sm:col-span-2" label={t("f.basis")} value={v.basis} onChange={(e) => set({ basis: e.target.value as "each" | "total" })}><option value="each">{t("f.each")}</option><option value="total">{t("f.total")}</option></Select>
        <Input label={t("f.amountYear")} inputMode="decimal" value={v.amount} required onChange={(e) => set({ amount: e.target.value })} />
        <Select label={t("f.for")} value={v.building} onChange={(e) => set({ building: e.target.value })}><option value="">{t("u.allBuildings")}</option>{data.buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select>
        <Select label={t("f.rhythm")} value={v.rhythm} onChange={(e) => set({ rhythm: Number(e.target.value) })}>{[1, 3, 12].map((r) => <option key={r} value={r}>{t(`f.r${r as 1 | 3 | 12}`)}</option>)}</Select>
        <Input label={t("f.day")} type="number" min={1} max={28} value={v.day} onChange={(e) => set({ day: Number(e.target.value) })} />
        <p aria-live="polite" className={`sm:col-span-2 ${problem ? "text-danger" : "text-muted"}`}>{problem || (rows.length > 0 && t("f.preview", { n: rows.length, amount: money(rows.reduce((s, r) => s + cents(r.amount), 0) / 100, locale) }))}</p>
        <Button type="submit" className="sm:col-span-2" disabled={busy || !rows.length}>{t("f.plan")}</Button>
      </form>
    </Dialog>
  );
}

export default function Fees() {
  const { t, locale } = useI18n();
  const { data } = useCommunityData();
  const all = useAccounts(), owners = useOwners(), now = today();
  const [status, setStatus] = useState<"" | "behind" | "settled">("behind"), [building, setBuilding] = useState(""), [plan, setPlan] = useState(false);
  const list = all.filter((a) => (!building || a.unit.building_id === building) && (!status || (status === "behind") === a.outstanding > 0));
  const row = (a: (typeof list)[number]) => { const due = a.charges.filter((c) => c.due_date <= now); return { charged: due.reduce((s, c) => s + cents(c.amount), 0) / 100, paid: due.reduce((s, c) => s + cents(c.paid), 0) / 100, names: (owners.get(a.unit.id) ?? []).map((o) => o.owner_name).join(", ") }; };
  const sum = totals(list, now);
  const csv = () => download(`micasa-${now}.csv`, toCsv([[t("u.unit"), t("u.owner"), t("ak.charged"), t("f.paid"), t("f.open")], ...list.map((a) => { const r = row(a); return [a.unit.label, r.names, r.charged, r.paid, a.outstanding]; })]), "text/csv;charset=utf-8");
  return (
    <>
      <PageHead title={t("ad.fees")}><Button variant="secondary" onClick={csv} disabled={!list.length}><Download aria-hidden />{t("f.export")}</Button><Button onClick={() => setPlan(true)} disabled={!data.units.length}><Plus aria-hidden />{t("f.plan")}</Button></PageHead>
      <div className="mb-4 flex flex-wrap gap-2">
        <select aria-label={t("f.status")} value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className={pick}><option value="behind">{t("u.behind")}</option><option value="settled">{t("u.settled")}</option><option value="">{t("u.allStatus")}</option></select>
        {data.buildings.length > 1 && <select aria-label={t("u.building")} value={building} onChange={(e) => setBuilding(e.target.value)} className={pick}><option value="">{t("u.allBuildings")}</option>{data.buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>}
      </div>
      <Card>
        <p className="num mb-5 text-lg">{t("ak.units", { n: list.length })} · <b className="font-semibold">{money(sum.outstanding, locale)}</b> <span className="text-muted">{t("ak.outstanding")}</span></p>
        {!list.length ? <p className="text-muted">{t("u.none")}</p> : (
          <Table label={t("ad.fees")} head={[{ text: t("u.unit") }, { text: t("u.owner") }, { text: t("ak.charged"), right: true }, { text: t("f.paid"), right: true }, { text: t("f.open"), right: true }]}>
            {list.map((a) => { const r = row(a); return <tr key={a.unit.id}><td><Link href={`/admin/units/view?id=${a.unit.id}`} className="inline-flex min-h-8 items-center font-medium text-green underline underline-offset-4">{a.unit.label}</Link></td><td className="min-w-40">{r.names || "–"}</td><td className="num whitespace-nowrap text-right">{money(r.charged, locale)}</td><td className="num whitespace-nowrap text-right">{money(r.paid, locale)}</td><td className={`num whitespace-nowrap text-right ${a.outstanding ? "font-semibold text-danger" : ""}`}>{money(a.outstanding, locale)}</td></tr>; })}
          </Table>
        )}
      </Card>
      {plan && <PlanDialog onClose={() => setPlan(false)} />}
    </>
  );
}
