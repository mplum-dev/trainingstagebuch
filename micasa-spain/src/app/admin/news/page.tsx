"use client";
import { Copy, Languages, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { DeleteButton } from "@/components/delete-button";
import { PageHead } from "@/components/community/parts";
import { useToast } from "@/components/toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select, Textarea } from "@/components/ui/form";
import { useCommunityData } from "@/lib/community/context";
import { LANGUAGE, newsText, shareText } from "@/lib/community/news";
import { NEWS_CATEGORIES, type Announcement, type NewsCategory, type NewsText } from "@/lib/community/types";
import { useI18n } from "@/lib/i18n";
import { date, today } from "@/lib/logic";
import type { Locale } from "@/lib/types";
import { LOCALES } from "@/messages";

const empty: NewsText = { title: "", body: "" };

function Editor({ item, onClose }: { item: Partial<Announcement>; onClose: () => void }) {
  const { t, locale } = useI18n();
  const { data, run, store } = useCommunityData();
  const { attempt } = useToast();
  const [from, setFrom] = useState<Locale>(item.source_locale ?? locale), [category, setCategory] = useState<NewsCategory>(item.category ?? "other");
  const [texts, setTexts] = useState<Partial<Record<Locale, NewsText>>>(item.texts ?? {}), [ai, setAi] = useState(item.ai_translated ?? false), [busy, setBusy] = useState(false);
  const now = today(), [day, setDay] = useState(item.publish_at?.slice(0, 10) ?? now);
  const own = texts[from] ?? empty, write = (l: Locale, x: Partial<NewsText>) => setTexts({ ...texts, [l]: { ...(texts[l] ?? empty), ...x } });
  const translate = async () => { setBusy(true); await attempt(async () => { setTexts(await store.translate(data.community.id, from, { title: own.title.trim(), body: own.body.trim() })); setAi(true); }); setBusy(false); };
  const save = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    // Halbe Übersetzungen werden nicht gezeigt, also auch nicht gespeichert.
    const clean = Object.fromEntries(LOCALES.map((l) => [l, { title: texts[l]?.title.trim() ?? "", body: texts[l]?.body.trim() ?? "" }] as const).filter(([l, x]) => l === from || (x.title && x.body)));
    const same = item.publish_at?.slice(0, 10) === day;
    const row = { category, source_locale: from, texts: clean, ai_translated: ai, publish_at: same ? item.publish_at! : day <= now ? new Date().toISOString() : new Date(`${day}T08:00:00`).toISOString() };
    if (await attempt(() => run(async (s) => { if (item.id) await s.update("announcements", item.id, row); else await s.insert("announcements", [{ ...row, community_id: data.community.id }]); }), t("c.saved"))) onClose();
    setBusy(false);
  };
  return (
    <Dialog open onClose={onClose} title={item.id ? t("c.edit") : t("n.new")}>
      <form className="grid gap-4" onSubmit={save}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label={t("c.category")} value={category} onChange={(e) => setCategory(e.target.value as NewsCategory)}>{NEWS_CATEGORIES.map((c) => <option key={c} value={c}>{t(`nc.${c}`)}</option>)}</Select>
          <Select label={t("n.lang")} value={from} disabled={Boolean(item.id)} onChange={(e) => setFrom(e.target.value as Locale)}>{LOCALES.map((l) => <option key={l} value={l}>{LANGUAGE[l]}</option>)}</Select>
        </div>
        <Input label={t("n.headline")} value={own.title} required maxLength={160} onChange={(e) => write(from, { title: e.target.value })} />
        <Textarea label={t("n.body")} rows={5} value={own.body} required maxLength={4000} onChange={(e) => write(from, { body: e.target.value })} />
        <div className="rounded-2xl bg-sand p-4"><p className="text-sm">{t("n.aiText")}</p><Button variant="outline" className="mt-3" disabled={busy || !own.title.trim() || !own.body.trim()} onClick={translate}><Languages aria-hidden />{t(busy ? "n.translating" : "n.translate")}</Button></div>
        {LOCALES.filter((l) => l !== from).map((l) => (
          <fieldset key={l} className="grid gap-3 border-t pt-4"><legend className="sr-only">{LANGUAGE[l]}</legend><p className="font-semibold">{LANGUAGE[l]} <span className="font-normal text-muted">{t("n.optional")}</span></p>
            <Input label={t("n.headline")} lang={l} value={texts[l]?.title ?? ""} maxLength={160} onChange={(e) => write(l, { title: e.target.value })} /><Textarea label={t("n.body")} lang={l} rows={4} value={texts[l]?.body ?? ""} maxLength={6000} onChange={(e) => write(l, { body: e.target.value })} /></fieldset>
        ))}
        <Input label={t("n.when")} type="date" value={day} min={item.id ? undefined : now} required onChange={(e) => setDay(e.target.value)} />
        <Button type="submit" size="lg" disabled={busy}>{t(day > now ? "n.schedule" : "n.publish")}</Button>
      </form>
    </Dialog>
  );
}

export default function News() {
  const { t, locale } = useI18n();
  const { data, run } = useCommunityData();
  const { attempt } = useToast();
  const [edit, setEdit] = useState<Partial<Announcement> | null>(null);
  const list = [...data.announcements].sort((a, b) => b.publish_at.localeCompare(a.publish_at)), at = new Date().toISOString();
  const share = (a: Announcement) => attempt(() => navigator.clipboard.writeText(shareText(a, `${location.origin}${process.env.NEXT_PUBLIC_BASE_PATH || ""}/app/community`)), t("n.shareText"));
  return (
    <div className="max-w-4xl">
      <PageHead title={t("ad.news")}><Button onClick={() => setEdit({})}><Plus aria-hidden />{t("n.new")}</Button></PageHead>
      {!list.length ? <Card><p className="text-muted">{t("n.none")}</p></Card> : (
        <ul className="grid gap-4">{list.map((a) => { const { text } = newsText(a, locale), later = a.publish_at > at; return (
          <li key={a.id}><Card>
            <div className="mb-3 flex flex-wrap items-center gap-2 text-sm text-muted"><Badge>{t(`nc.${a.category}`)}</Badge>{later ? <Badge tone="warn">{t("n.scheduled", { date: date(a.publish_at, locale) })}</Badge> : <span>{date(a.publish_at, locale)} · {t("n.reads", { n: data.reads.filter((r) => r.announcement_id === a.id).length })}</span>}<span className="uppercase">{LOCALES.filter((l) => a.texts[l]).join(" · ")}</span></div>
            <h2 className="text-xl">{text.title}</h2><p className="mt-2 whitespace-pre-line">{text.body}</p>
            <div className="mt-4 flex flex-wrap items-center gap-2">{!later && <Button variant="secondary" onClick={() => share(a)}><Copy aria-hidden />{t("n.share")}</Button>}<Button variant="ghost" onClick={() => setEdit(a)}>{t("c.edit")}</Button><DeleteButton onDelete={async () => { await attempt(() => run((s) => s.remove("announcements", a.id))); }} /></div>
          </Card></li>
        ); })}</ul>
      )}
      {edit && <Editor item={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}
