"use client";
import { Camera, X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useToast } from "@/components/toast";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Select, Textarea } from "@/components/ui/form";
import { useCommunityData } from "@/lib/community/context";
import { PLACES, PROBLEMS, type Issue, type IssueDetail, type IssueStatus, type Place, type Problem } from "@/lib/community/types";
import { useI18n } from "@/lib/i18n";
import { shrinkPhoto } from "@/lib/image";
import { addDays, date, today } from "@/lib/logic";
import type { Locale } from "@/lib/types";
import { cn } from "@/lib/utils";

const TONE = { new: "danger", progress: "warn", done: "good" } as const;
export function IssueStatusBadge({ status }: { status: IssueStatus }) { const { t } = useI18n(); return <Badge tone={TONE[status]}>{t(`is.${status}`)}</Badge>; }
export const useIssueTitle = () => { const { t } = useI18n(); return (i: Pick<Issue, "place" | "problem">) => `${t(`ip.${i.place}`)}: ${t(`iq.${i.problem}`)}`; };
/** Text in der gewünschten Sprache, sonst das Original */
export const inLocale = (texts: Partial<Record<Locale, string>>, locale: Locale, source: Locale | null) => texts[locale] ?? (source && texts[source]) ?? "";

export function IssuePhoto({ detail, alt }: { detail: IssueDetail; alt: string }) {
  const { store } = useCommunityData();
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => { let on = true; if (detail.photo) store.issuePhoto(detail).then((u) => on && setUrl(u)).catch(() => {}); return () => { on = false; }; }, [detail, store]);
  // eslint-disable-next-line @next/next/no-img-element -- kurzlebiger Link in einen privaten Speicher
  return url && <img src={url} alt={alt} className="mt-3 max-h-72 w-auto max-w-full rounded-2xl" />;
}

function ReportDialog({ unit, onClose }: { unit: string | null; onClose: () => void }) {
  const { t, locale } = useI18n();
  const { data, run, store } = useCommunityData();
  const { attempt, say } = useToast();
  const title = useIssueTitle();
  const [place, setPlace] = useState<Place | "">(""), [file, setFile] = useState<File | null>(null), [preview, setPreview] = useState(""), [busy, setBusy] = useState(false);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const choose = (f: File | null) => { setFile(f); setPreview(f ? URL.createObjectURL(f) : ""); };
  const same = place && place !== "apartment" ? data.issues.filter((i) => i.place === place && i.status !== "done") : [];
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); if (!place) return;
    const f = new FormData(e.currentTarget); setBusy(true);
    let complete = true;
    if (await attempt(async () => {
      const photo = file && await shrinkPhoto(file, store.mode === "demo" ? 900 : 1600);
      complete = await run((s) => s.reportIssue({ community_id: data.community.id, unit_id: unit, place, problem: String(f.get("problem")) as Problem, body: String(f.get("body")).trim(), locale }, photo));
    })) { say(t(complete ? "i.sent" : "i.sentNoPhoto")); onClose(); }
    setBusy(false);
  };
  return (
    <Dialog open onClose={onClose} title={t("i.report")}>
      <form className="grid gap-4" onSubmit={submit}>
        <Select label={t("i.where")} value={place} required onChange={(e) => setPlace(e.target.value as Place)}><option value="" disabled>{t("i.choose")}</option>{PLACES.filter((p) => unit || p !== "apartment").map((p) => <option key={p} value={p}>{t(`ip.${p}`)}</option>)}</Select>
        {same.length > 0 && <div role="status" className="rounded-2xl bg-warn-tint p-4 text-warn"><p className="font-medium">{t("i.already")}</p><ul className="mt-1 grid gap-1">{same.map((i) => <li key={i.id}>{title(i)}, {date(i.created_at, locale)}, {t(`is.${i.status}`)}</li>)}</ul></div>}
        <Select label={t("i.what")} name="problem" defaultValue="broken">{PROBLEMS.map((p) => <option key={p} value={p}>{t(`iq.${p}`)}</option>)}</Select>
        <Textarea label={t("i.describe")} name="body" rows={3} required minLength={3} maxLength={2000} />
        {file && preview ? (
          // eslint-disable-next-line @next/next/no-img-element -- lokale Vorschau
          <div className="relative justify-self-start"><img src={preview} alt={t("i.photo")} className="max-h-48 rounded-2xl" /><Button variant="secondary" size="icon" className="absolute top-2 right-2" aria-label={t("i.photoRemove")} onClick={() => choose(null)}><X /></Button></div>
        ) : (
          <label className={cn(buttonVariants({ variant: "secondary" }), "justify-self-start focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-green")}><Camera aria-hidden />{t("i.photoAdd")}<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => choose(e.target.files?.[0] ?? null)} /></label>
        )}
        <p className="text-sm text-muted">{t(place === "apartment" ? "i.private" : "i.shared")}</p>
        <Button type="submit" size="lg" disabled={busy || !place}>{t(busy ? "i.sending" : "i.send")}</Button>
      </form>
    </Dialog>
  );
}

/** Liste für Eigentümer. Fremde Meldungen zeigen nur Ort, Art, Stand und die Antwort der Verwaltung. */
export function OwnerIssues({ unit, start }: { unit: string | null; start?: boolean }) {
  const { t, locale } = useI18n();
  const { data } = useCommunityData();
  const title = useIssueTitle();
  const [open, setOpen] = useState(Boolean(start));
  const limit = addDays(today(), -30), mine = new Map(data.issue_details.map((d) => [d.id, d]));
  const list = data.issues.filter((i) => i.status !== "done" || i.updated_at >= limit).sort((a, b) => Number(a.status === "done") - Number(b.status === "done") || b.created_at.localeCompare(a.created_at));
  return (
    <>
      <p className="mt-1 text-muted">{t("i.intro")}</p>
      <Button className="mt-4" onClick={() => setOpen(true)}><Camera aria-hidden />{t("i.report")}</Button>
      <ul className="mt-4 divide-y">{list.map((i) => { const d = mine.get(i.id), reply = inLocale(i.reply, locale, i.reply_locale); return (
        <li key={i.id} className="py-4 last:pb-0">
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted"><IssueStatusBadge status={i.status} />{d && <Badge>{t("i.mine")}</Badge>}{date(i.created_at, locale)}</div>
          <h3 className="mt-2 text-lg">{title(i)}</h3>
          {d && <p className="mt-1 whitespace-pre-line text-muted" lang={d.locale}>{d.body}</p>}
          {d && <IssuePhoto detail={d} alt={title(i)} />}
          {reply && <div className="mt-3 rounded-2xl bg-tint p-4"><p className="text-sm font-medium text-green">{t("i.reply")}</p><p className="mt-1 whitespace-pre-line">{reply}</p></div>}
        </li>
      ); })}</ul>
      {!list.length && <p className="mt-4 text-muted">{t("i.none")}</p>}
      {open && <ReportDialog unit={unit} onClose={() => setOpen(false)} />}
    </>
  );
}
