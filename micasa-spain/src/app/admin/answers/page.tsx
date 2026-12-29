"use client";
import { Languages, Plus, Sparkles } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { PageHead } from "@/components/community/parts";
import { DeleteButton } from "@/components/delete-button";
import { useToast } from "@/components/toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Checkbox, Input, Select, SwitchRow, Textarea } from "@/components/ui/form";
import { answerText, personal, plain } from "@/lib/community/answers";
import { useCommunityData } from "@/lib/community/context";
import { LANGUAGE } from "@/lib/community/news";
import type { Answer, NewsText } from "@/lib/community/types";
import { useI18n } from "@/lib/i18n";
import { date } from "@/lib/logic";
import type { Locale } from "@/lib/types";
import { LOCALES } from "@/messages";

const empty: NewsText = { title: "", body: "" };

function Editor({ item, fromMessage, onClose }: { item: Partial<Answer>; fromMessage: boolean; onClose: () => void }) {
  const { t, locale } = useI18n();
  const { data, run, store } = useCommunityData();
  const { attempt } = useToast();
  const [from, setFrom] = useState<Locale>(item.source_locale ?? locale), [texts, setTexts] = useState<Partial<Record<Locale, NewsText>>>(item.texts ?? {});
  const [ai, setAi] = useState(item.ai_translated ?? false), [wide, setWide] = useState(item.company_wide ?? false), [checked, setChecked] = useState(false), [busy, setBusy] = useState(false);
  const own = texts[from] ?? empty, ready = Boolean(own.title.trim() && own.body.trim()), found = [...new Set(LOCALES.flatMap((l) => (texts[l] ? personal(texts[l], data.ownerships, data.units) : [])))];
  // Jede Änderung am Text verlangt eine neue Prüfung.
  const write = (l: Locale, x: Partial<NewsText>) => { setChecked(false); setTexts({ ...texts, [l]: { ...(texts[l] ?? empty), ...x } }); };
  const help = async (how: "translate" | "draft") => { setBusy(true); await attempt(async () => { setTexts(await store[how](data.community.id, from, { title: own.title.trim(), body: own.body.trim() })); setAi(true); setChecked(false); }); setBusy(false); };
  const save = async (e: FormEvent, published: boolean) => {
    e.preventDefault(); if (!ready) return; setBusy(true);
    const clean = Object.fromEntries(LOCALES.map((l) => [l, { title: texts[l]?.title.trim() ?? "", body: texts[l]?.body.trim() ?? "" }] as const).filter(([l, x]) => l === from || (x.title && x.body)));
    const row = { source_locale: from, texts: clean, ai_translated: ai, company_wide: wide, published };
    if (await attempt(() => run(async (s) => { if (item.id) await s.update("answers", item.id, row); else await s.insert("answers", [{ ...row, community_id: data.community.id }]); }), t(published ? "aw.released" : "aw.draftSaved"))) onClose();
    setBusy(false);
  };
  return (
    <Dialog open onClose={onClose} title={item.id ? t("c.edit") : t("aw.new")} text={fromMessage ? t("aw.fromMessage") : undefined}>
      <form className="grid gap-4" onSubmit={(e) => save(e, true)}>
        <Select label={t("n.lang")} value={from} onChange={(e) => setFrom(e.target.value as Locale)}>{LOCALES.map((l) => <option key={l} value={l}>{LANGUAGE[l]}</option>)}</Select>
        <Textarea label={t("aw.question")} rows={2} value={own.title} required maxLength={200} onChange={(e) => write(from, { title: e.target.value })} />
        <Textarea label={t("aw.answer")} rows={4} value={own.body} required maxLength={2000} onChange={(e) => write(from, { body: e.target.value })} />
        <div className="rounded-2xl bg-sand p-4"><p className="text-sm">{t("aw.aiText")}</p><div className="mt-3 flex flex-wrap gap-3">
          {fromMessage && <Button variant="outline" disabled={busy || !ready} onClick={() => help("draft")}><Sparkles aria-hidden />{t("aw.generalise")}</Button>}
          <Button variant="outline" disabled={busy || !ready} onClick={() => help("translate")}><Languages aria-hidden />{t(busy ? "n.translating" : "n.translate")}</Button></div></div>
        {LOCALES.filter((l) => l !== from).map((l) => (
          <fieldset key={l} className="grid gap-3 border-t pt-4"><legend className="sr-only">{LANGUAGE[l]}</legend><p className="font-semibold">{LANGUAGE[l]} <span className="font-normal text-muted">{t("n.optional")}</span></p>
            <Input label={t("aw.question")} lang={l} value={texts[l]?.title ?? ""} maxLength={200} onChange={(e) => write(l, { title: e.target.value })} /><Textarea label={t("aw.answer")} lang={l} rows={3} value={texts[l]?.body ?? ""} maxLength={2000} onChange={(e) => write(l, { body: e.target.value })} /></fieldset>
        ))}
        {data.role === "company_admin" && <SwitchRow label={t("aw.wide")} text={t("aw.wideText")} checked={wide} onChange={setWide} />}
        {found.length > 0 && <p role="alert" className="rounded-2xl bg-warn-tint p-4 text-warn">{t("aw.found", { list: found.join(", ") })}</p>}
        <Checkbox label={t("aw.check")} checked={checked} onChange={(e) => setChecked(e.target.checked)} />
        <div className="flex flex-wrap gap-3"><Button type="submit" size="lg" disabled={busy || !ready || !checked}>{t("aw.release")}</Button><Button variant="ghost" disabled={busy || !ready} onClick={(e) => save(e, false)}>{t("aw.saveDraft")}</Button></div>
      </form>
    </Dialog>
  );
}

function Page() {
  const { t, locale } = useI18n();
  const { data, run, store } = useCommunityData();
  const { attempt } = useToast();
  const router = useRouter(), from = useSearchParams().get("from");
  // Aus einem Gespräch: Antwort der Verwaltung und die letzte Frage davor als Vorlage
  const said = data.messages.find((m) => m.id === from && m.from_manager), asked = said && data.messages.filter((m) => !m.from_manager && m.unit_id === said.unit_id && m.owner_id === said.owner_id && m.created_at < said.created_at).sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  const [edit, setEdit] = useState<Partial<Answer> | null>(said ? { source_locale: said.locale, texts: { [said.locale]: { title: (asked?.texts[said.locale] ?? (asked?.locale === said.locale ? asked.body : "")).slice(0, 200), body: said.body.slice(0, 2000) } } } : null);
  const [search, setSearch] = useState("");
  const total = data.answers.reduce((s, a) => s + a.helped, 0), needle = plain(search.trim());
  const list = data.answers.filter((a) => !needle || plain(JSON.stringify(Object.values(a.texts))).includes(needle)).sort((a, b) => Number(a.published) - Number(b.published) || b.helped - a.helped || a.id.localeCompare(b.id));
  const mine = (a: Answer) => a.community_id === data.community.id && (!a.company_wide || data.role === "company_admin");
  const close = () => { setEdit(null); if (from) router.replace("/admin/answers"); };
  return (
    <div className="max-w-4xl">
      <PageHead title={t("aw.title")}><Button onClick={() => setEdit({})}><Plus aria-hidden />{t("aw.new")}</Button></PageHead>
      <p className="mb-5 max-w-prose text-muted">{t("aw.intro")}</p>
      <div className="mb-5 grid gap-5 sm:grid-cols-2">
        <Card><p className="num text-4xl font-semibold tracking-tight">{total}</p><p className="mt-1 text-muted">{t("aw.total")}</p></Card>
        <Card><SwitchRow label={t("aw.ai")} text={t(store.mode === "demo" ? "aw.aiDemo" : "aw.aiSwitch")} checked={data.community.ai_answers} disabled={store.mode === "demo"} onChange={(ai_answers) => attempt(() => run((s) => s.update("communities", data.community.id, { ai_answers })), t("c.saved"))} /></Card>
      </div>
      {data.answers.length > 5 && <Input label={t("aw.search")} type="search" wrap="mb-5" value={search} onChange={(e) => setSearch(e.target.value)} />}
      {!list.length ? <Card><p className="text-muted">{t(data.answers.length ? "aw.noMatch" : "aw.none")}</p></Card> : (
        <ul className="grid gap-4">{list.map((a) => { const { text, locale: lang } = answerText(a, locale); return (
          <li key={a.id}><Card>
            <div className="mb-3 flex flex-wrap items-center gap-2 text-sm text-muted"><Badge tone={a.published ? "good" : "warn"}>{t(a.published ? "aw.on" : "aw.off")}</Badge>{a.company_wide && <Badge>{t("aw.wide")}</Badge>}<span>{t("aw.count", { n: a.helped })} · {date(a.updated_at, locale)}</span></div>
            <div lang={lang}><h2 className="text-xl">{text.title}</h2><p className="mt-2 whitespace-pre-line">{text.body}</p></div>
            {mine(a) && <div className="mt-4 flex flex-wrap items-center gap-2"><Button variant="ghost" onClick={() => setEdit(a)}>{t("c.edit")}</Button>{a.published && <Button variant="ghost" onClick={() => attempt(() => run((s) => s.update("answers", a.id, { published: false })), t("aw.hidden"))}>{t("aw.hide")}</Button>}<DeleteButton onDelete={async () => { await attempt(() => run((s) => s.remove("answers", a.id))); }} /></div>}
          </Card></li>
        ); })}</ul>
      )}
      {edit && <Editor item={edit} fromMessage={Boolean(said && !edit.id)} onClose={close} />}
    </div>
  );
}
export default function Answers() { return <Suspense><Page /></Suspense>; }
