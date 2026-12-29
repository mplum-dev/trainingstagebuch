"use client";
import { ArrowLeft, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Conversation } from "@/components/community/messages";
import { PageHead, useOwners } from "@/components/community/parts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/form";
import { useCommunityData } from "@/lib/community/context";
import { threadKey, threads } from "@/lib/community/messages";
import { useI18n } from "@/lib/i18n";
import { date } from "@/lib/logic";
import { cn } from "@/lib/utils";

function Page() {
  const { t, locale } = useI18n();
  const { data } = useCommunityData();
  const router = useRouter();
  const id = useSearchParams().get("id"), open = (key: string) => router.push(`/admin/messages?id=${encodeURIComponent(key)}`);
  const [create, setCreate] = useState(false), [target, setTarget] = useState("");
  const list = threads(data, true), owners = useOwners();
  // Schreiben geht nur an Eigentümer mit eigenem Zugang.
  const people = data.units.flatMap((unit) => (owners.get(unit.id) ?? []).filter((o) => o.user_id).map((owner) => ({ key: threadKey(unit.id, owner.user_id!), unit, owner }))).sort((a, b) => a.unit.label.localeCompare(b.unit.label, undefined, { numeric: true }));
  const known = list.find((x) => x.key === id), person = people.find((p) => p.key === id);
  const unit = known?.unit ?? person?.unit, owner = person?.owner ?? known?.owner, owner_id = known?.owner_id ?? person?.owner.user_id;
  return (
    <>
      <PageHead title={t("ms.title")}><Button onClick={() => setCreate(true)}><Plus aria-hidden />{t("ms.new")}</Button></PageHead>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <Card className={cn("p-2 sm:p-2", unit && "hidden lg:block")}>
          {list.length ? <ul className="grid grid-cols-[minmax(0,1fr)] gap-1">{list.map((x) => { const last = x.list.at(-1)!; return (
            <li key={x.key}><Link href={`/admin/messages?id=${encodeURIComponent(x.key)}`} aria-current={x.key === id ? "true" : undefined} className="grid grid-cols-[minmax(0,1fr)] gap-1 rounded-2xl p-4 hover:bg-sand aria-[current]:bg-tint">
              <span className="flex items-center justify-between gap-3"><b className="min-w-0 truncate font-medium">{x.unit.label} {x.owner?.owner_name}</b><span className="num shrink-0 text-sm text-muted">{date(last.created_at, locale)}</span></span>
              <span className="flex items-center justify-between gap-3"><span className="min-w-0 truncate text-muted">{last.from_manager && `${t("ms.you")}: `}{last.texts[locale] ?? last.body}</span>{x.unread > 0 && <Badge tone="danger" className="shrink-0">{t("ms.unread", { n: x.unread })}</Badge>}</span>
            </Link></li>
          ); })}</ul> : <p className="p-4 text-muted">{t("ms.none")}</p>}
        </Card>
        {unit && owner_id ? (
          <div className="min-w-0"><Link href="/admin/messages" className="mb-3 inline-flex min-h-11 items-center gap-2 text-muted lg:hidden"><ArrowLeft className="size-5" aria-hidden />{t("ms.all")}</Link>
            <Card><h2 className="text-xl">{owner?.owner_name}</h2><p className="mb-5 text-muted"><Link href={`/admin/units/view?id=${unit.id}`} className="text-green underline underline-offset-4">{t("u.unit")} {unit.label}</Link></p>
              <Conversation key={id} unit={unit.id} owner={owner_id} list={known?.list ?? []} manager to={owner?.locale} /></Card></div>
        ) : <p className="hidden py-10 text-center text-muted lg:block">{t("ms.pick")}</p>}
      </div>
      <Dialog open={create} onClose={() => setCreate(false)} title={t("ms.new")} text={t("ms.newText")}>
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); setCreate(false); open(target); }}>
          <Select label={t("u.owner")} value={target} required onChange={(e) => setTarget(e.target.value)}><option value="" disabled>{t("i.choose")}</option>{people.map((p) => <option key={p.key} value={p.key}>{p.unit.label} {p.owner.owner_name}</option>)}</Select>
          <Button type="submit" disabled={!target}>{t("ms.start")}</Button>
        </form>
      </Dialog>
    </>
  );
}
export default function Messages() { return <Suspense><Page /></Suspense>; }
