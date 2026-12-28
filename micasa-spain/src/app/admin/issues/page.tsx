"use client";
import { Languages } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { inLocale, IssuePhoto, IssueStatusBadge, useIssueTitle } from "@/components/community/issues";
import { PageHead, pick, useOwners } from "@/components/community/parts";
import { useToast } from "@/components/toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Select, Textarea } from "@/components/ui/form";
import { useCommunityData } from "@/lib/community/context";
import { LANGUAGE } from "@/lib/community/news";
import type { Issue, IssueStatus } from "@/lib/community/types";
import { useI18n } from "@/lib/i18n";
import { date } from "@/lib/logic";
import type { Locale } from "@/lib/types";
import { LOCALES } from "@/messages";

type Texts = Partial<Record<Locale, string>>;
function ReplyDialog({ issue, onClose }: { issue: Issue; onClose: () => void }) {
  const { t, locale } = useI18n();
  const { run, store } = useCommunityData();
  const { attempt } = useToast();
  const title = useIssueTitle();
  const [status, setStatus] = useState<IssueStatus>(issue.status === "new" ? "progress" : issue.status), [from, setFrom] = useState<Locale>(issue.reply_locale ?? locale), [texts, setTexts] = useState<Texts>(issue.reply), [busy, setBusy] = useState(false);
  const own = texts[from]?.trim() ?? "";
  const translate = async () => { setBusy(true); await attempt(async () => { const r = await store.translate(issue.community_id, from, { title: title(issue), body: own }); setTexts({ ...Object.fromEntries(LOCALES.map((l) => [l, r[l]?.body ?? ""])), [from]: own }); }); setBusy(false); };
  const save = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    const reply: Texts = own ? Object.fromEntries(LOCALES.map((l) => [l, texts[l]?.trim() ?? ""] as const).filter(([, x]) => x)) : {};
    if (await attempt(() => run((s) => s.update("issues", issue.id, { status, reply, reply_locale: own ? from : null })), t("c.saved"))) onClose();
    setBusy(false);
  };
  return (
    <Dialog open onClose={onClose} title={title(issue)} text={t(issue.place === "apartment" ? "ia.replyPrivate" : "ia.replyShared")}>
      <form className="grid gap-4" onSubmit={save}>
        <Select label={t("f.status")} value={status} onChange={(e) => setStatus(e.target.value as IssueStatus)}>{(["new", "progress", "done"] as const).map((s) => <option key={s} value={s}>{t(`is.${s}`)}</option>)}</Select>
        <Select label={t("n.lang")} value={from} onChange={(e) => setFrom(e.target.value as Locale)}>{LOCALES.map((l) => <option key={l} value={l}>{LANGUAGE[l]}</option>)}</Select>
        <Textarea label={t("ia.reply")} rows={3} lang={from} value={texts[from] ?? ""} maxLength={2000} onChange={(e) => setTexts({ ...texts, [from]: e.target.value })} />
        <div className="rounded-2xl bg-sand p-4"><p className="text-sm">{t("n.aiText")}</p><Button variant="outline" className="mt-3" disabled={busy || !own} onClick={translate}><Languages aria-hidden />{t(busy ? "n.translating" : "n.translate")}</Button></div>
        {LOCALES.filter((l) => l !== from).map((l) => <Textarea key={l} label={`${LANGUAGE[l]} ${t("n.optional")}`} rows={2} lang={l} value={texts[l] ?? ""} maxLength={3000} onChange={(e) => setTexts({ ...texts, [l]: e.target.value })} />)}
        <Button type="submit" size="lg" disabled={busy}>{t("c.save")}</Button>
      </form>
    </Dialog>
  );
}

export default function Issues() {
  const { t, locale } = useI18n();
  const { data, run, store } = useCommunityData();
  const { attempt } = useToast();
  const title = useIssueTitle(), owners = useOwners();
  const [show, setShow] = useState<"open" | IssueStatus>("open"), [edit, setEdit] = useState<Issue | null>(null), [busy, setBusy] = useState("");
  const count = (s: IssueStatus) => data.issues.filter((i) => i.status === s).length, rank = { new: 0, progress: 1, done: 2 };
  const list = data.issues.filter((i) => (show === "open" ? i.status !== "done" : i.status === show)).sort((a, b) => rank[a.status] - rank[b.status] || b.created_at.localeCompare(a.created_at));
  const step = (i: Issue, status: IssueStatus) => attempt(() => run((s) => s.update("issues", i.id, { status })), t("c.saved"));
  return (
    <div className="max-w-4xl">
      <PageHead title={t("ad.issues")}><select aria-label={t("f.status")} value={show} onChange={(e) => setShow(e.target.value as typeof show)} className={pick}><option value="open">{t("ia.open")} ({count("new") + count("progress")})</option>{(["new", "progress", "done"] as const).map((s) => <option key={s} value={s}>{t(`is.${s}`)} ({count(s)})</option>)}</select></PageHead>
      {!list.length ? <Card><p className="text-muted">{t("i.none")}</p></Card> : (
        <ul className="grid gap-4">{list.map((i) => {
          const d = data.issue_details.find((x) => x.id === i.id), unit = data.units.find((u) => u.id === d?.unit_id), who = owners.get(unit?.id ?? "")?.filter((o) => !d?.user_id || o.user_id === d.user_id).map((o) => o.owner_name).join(", ");
          const own = d ? d.texts[locale] ?? (d.locale === locale ? d.body : null) : null, reply = inLocale(i.reply, locale, i.reply_locale);
          const translate = async () => { if (!d) return; setBusy(i.id); await attempt(async () => { const r = await store.translate(i.community_id, d.locale, { title: title(i), body: d.body }); await run((s) => s.update("issue_details", d.id, { texts: { ...Object.fromEntries(LOCALES.map((l) => [l, r[l]?.body ?? d.body])), [d.locale]: d.body } })); }); setBusy(""); };
          return (
            <li key={i.id}><Card>
              <div className="flex flex-wrap items-center gap-2 text-sm text-muted"><IssueStatusBadge status={i.status} />{i.place === "apartment" && <Badge>{t("ia.private")}</Badge>}{date(i.created_at, locale)}</div>
              <h2 className="mt-2 text-xl">{title(i)}</h2>
              {unit && <p className="text-muted"><Link href={`/admin/units/view?id=${unit.id}`} className="text-green underline underline-offset-4">{t("u.unit")} {unit.label}</Link>{who && `, ${who}`}</p>}
              {d && <><p className="mt-3 whitespace-pre-line" lang={own ? locale : d.locale}>{own ?? d.body}</p>
                {own !== null && d.locale !== locale && <details className="mt-2 text-sm text-muted"><summary className="min-h-8 cursor-pointer py-1">{t("ia.original", { lang: LANGUAGE[d.locale] })}</summary><p className="mt-1 whitespace-pre-line" lang={d.locale}>{d.body}</p></details>}
                {own === null && <Button variant="link" disabled={busy === i.id} onClick={translate}><Languages aria-hidden />{t(busy === i.id ? "n.translating" : "n.translate")}</Button>}
                <IssuePhoto detail={d} alt={title(i)} /></>}
              {reply && <div className="mt-4 rounded-2xl bg-tint p-4"><p className="text-sm font-medium text-green">{t("ia.reply")}</p><p className="mt-1 whitespace-pre-line">{reply}</p></div>}
              <div className="mt-5 flex flex-wrap gap-2"><Button variant="secondary" onClick={() => setEdit(i)}>{t("ia.answer")}</Button>{i.status === "new" && <Button onClick={() => step(i, "progress")}>{t("ia.take")}</Button>}{i.status === "progress" && <Button onClick={() => step(i, "done")}>{t("ia.finish")}</Button>}</div>
            </Card></li>
          );
        })}</ul>
      )}
      {edit && <ReplyDialog issue={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}
