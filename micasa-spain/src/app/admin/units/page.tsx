"use client";
import { MailPlus, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { inviteLink, PageHead, pick, Table, useAccounts, useOwners } from "@/components/community/parts";
import { useToast } from "@/components/toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/form";
import { useCommunityData } from "@/lib/community/context";
import { useI18n } from "@/lib/i18n";
import { money, toCsv } from "@/lib/logic";
import { download } from "@/lib/utils";
import { StoreError } from "@/lib/store/types";

export default function Units() {
  const { t, locale } = useI18n();
  const { data, run } = useCommunityData();
  const { attempt } = useToast();
  const list = useAccounts(), owners = useOwners();
  const [building, setBuilding] = useState(""), [q, setQ] = useState(""), [open, setOpen] = useState(false), [busy, setBusy] = useState(false);
  const cid = data.community.id, name = new Map(data.buildings.map((b) => [b.id, b.name]));
  const invited = new Set(data.invitations.filter((i) => !i.accepted_at && i.expires_at > new Date().toISOString()).map((i) => i.ownership_id));
  const find = q.trim().toLowerCase();
  const shown = list.filter((a) => (!building || a.unit.building_id === building) && (!find || [a.unit.label, ...(owners.get(a.unit.id) ?? []).map((o) => o.owner_name)].some((x) => x.toLowerCase().includes(find))));
  const waiting = shown.flatMap((a) => (owners.get(a.unit.id) ?? []).filter((o) => !o.user_id && o.email && !invited.has(o.id)).map((o) => ({ o, unit: a.unit.label })));
  const inviteAll = async () => {
    setBusy(true);
    await attempt(() => run(async (s) => {
      const rows: string[][] = [];
      // Auch bei einem Abbruch gehen schon erzeugte Links nicht verloren.
      try { for (const { o, unit } of waiting) rows.push([unit, o.owner_name, o.email, inviteLink(await s.inviteOwner(o.id))]); }
      finally { if (rows.length) download("micasa-einladungen.csv", toCsv([[t("u.unit"), t("u.owner"), t("u.email"), t("in.link")], ...rows]), "text/csv;charset=utf-8"); }
    }), t("u.inviteAllDone"));
    setBusy(false);
  };
  return (
    <>
      <PageHead title={t("ad.units")}>
        {waiting.length > 0 && <Button variant="secondary" onClick={inviteAll} disabled={busy}><MailPlus aria-hidden />{t("u.inviteAll", { n: waiting.length })}</Button>}
        <Button onClick={() => setOpen(true)}><Plus aria-hidden />{t("u.new")}</Button>
      </PageHead>
      <div className="mb-4 flex flex-wrap gap-2">
        <input type="search" aria-label={t("u.search")} placeholder={t("u.search")} value={q} onChange={(e) => setQ(e.target.value)} className={`${pick} w-full sm:w-80`} />
        {data.buildings.length > 1 && <select aria-label={t("u.building")} value={building} onChange={(e) => setBuilding(e.target.value)} className={pick}><option value="">{t("u.allBuildings")}</option>{data.buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>}
      </div>
      <Card>
        {!shown.length ? <p className="text-muted">{t(data.units.length ? "u.none" : "ak.start")}</p> : (
          <Table label={t("ad.units")} head={[{ text: t("u.unit") }, { text: t("u.building") }, { text: t("u.owner") }, { text: t("u.access") }, { text: t("f.open"), right: true }]}>
            {shown.map((a) => {
              const own = owners.get(a.unit.id) ?? [], active = own.some((o) => o.user_id);
              return (
                <tr key={a.unit.id}>
                  <td><Link href={`/admin/units/view?id=${a.unit.id}`} className="inline-flex min-h-8 items-center font-medium text-green underline underline-offset-4">{a.unit.label}</Link></td>
                  <td className="whitespace-nowrap text-muted">{name.get(a.unit.building_id ?? "") ?? "–"}</td>
                  <td className="min-w-40">{own.map((o) => o.owner_name).join(", ") || "–"}</td>
                  <td>{own.length > 0 && <Badge tone={active ? "good" : "neutral"} className="whitespace-nowrap">{t(active ? "u.active" : own.some((o) => invited.has(o.id)) ? "u.invited" : "u.inactive")}</Badge>}</td>
                  <td className={`num whitespace-nowrap text-right ${a.outstanding ? "font-semibold text-danger" : "text-muted"}`}>{money(a.outstanding, locale)}</td>
                </tr>
              );
            })}
          </Table>
        )}
      </Card>
      <Dialog open={open} onClose={() => setOpen(false)} title={t("u.new")}>
        <form className="grid gap-4" onSubmit={async (e) => {
          e.preventDefault(); const f = new FormData(e.currentTarget), label = String(f.get("label")).trim(), b = String(f.get("building")).trim(), c = String(f.get("coefficient")).trim();
          const ok = await attempt(() => run(async (s) => {
            const old = data.buildings.find((x) => x.name.toLowerCase() === b.toLowerCase()), id = old?.id ?? crypto.randomUUID();
            const coefficient = c ? Number(c.replace(",", ".")) : null;
            if (coefficient !== null && !(coefficient > 0 && coefficient <= 100)) throw new StoreError("save_failed");
            if (b && !old) await s.insert("buildings", [{ id, community_id: cid, name: b }]);
            if (!(await s.insert("units", [{ community_id: cid, label, building_id: b ? id : null, coefficient }]))) throw new StoreError("duplicate");
          }), t("c.saved"));
          if (ok) setOpen(false);
        }}>
          <Input label={t("u.unit")} name="label" required maxLength={60} /><Input label={`${t("u.building")} (${t("c.optional")})`} name="building" maxLength={80} list="buildings" /><datalist id="buildings">{data.buildings.map((b) => <option key={b.id} value={b.name} />)}</datalist>
          <Input label={`${t("u.coefficient")} (${t("c.optional")})`} name="coefficient" inputMode="decimal" /><Button type="submit">{t("c.save")}</Button>
        </form>
      </Dialog>
    </>
  );
}
