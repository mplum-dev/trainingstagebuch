"use client";
import { Languages, Send } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useToast } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/form";
import { useCommunityData } from "@/lib/community/context";
import { LANGUAGE } from "@/lib/community/news";
import type { Message } from "@/lib/community/types";
import { useI18n } from "@/lib/i18n";
import type { Locale } from "@/lib/types";
import { cn } from "@/lib/utils";
import { LOCALES } from "@/messages";

function Bubble({ m, mine, manager }: { m: Message; mine: boolean; manager: boolean }) {
  const { t, locale } = useI18n();
  const { run, store } = useCommunityData();
  const { attempt } = useToast();
  const [original, setOriginal] = useState(false), [busy, setBusy] = useState(false);
  const foreign = !mine && m.locale !== locale, other = foreign ? m.texts[locale] : undefined, shown = other && !original ? other : m.body;
  const translate = async () => { setBusy(true); await attempt(async () => { const r = await store.translate(m.community_id, m.locale, { title: t("ms.title"), body: m.body }); await run((s) => s.update("messages", m.id, { texts: { ...Object.fromEntries(LOCALES.map((l) => [l, r[l]?.body ?? ""] as const).filter(([, x]) => x)), [m.locale]: m.body } })); }); setBusy(false); };
  const when = new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(m.created_at));
  return (
    <li className={cn("max-w-[88%] rounded-2xl px-4 py-3 sm:max-w-[75%]", mine ? "justify-self-end bg-tint" : "justify-self-start bg-sand")}>
      <p className="text-sm text-muted">{t(mine ? "ms.you" : m.from_manager ? "ms.manager" : "ms.owner")}, <time dateTime={m.created_at}>{when}</time></p>
      <p className="mt-1 whitespace-pre-line break-words" lang={other && !original ? locale : m.locale}>{shown}</p>
      {other && <Button variant="link" onClick={() => setOriginal(!original)}>{t(original ? "n.translation" : "n.original")}</Button>}
      {foreign && !other && (manager ? <Button variant="link" disabled={busy} onClick={translate}><Languages aria-hidden />{t(busy ? "n.translating" : "n.translate")}</Button> : <p className="mt-1 text-sm text-muted">{t("n.onlyOriginal", { lang: LANGUAGE[m.locale] })}</p>)}
      {mine && manager && <Link href={`/admin/answers?from=${m.id}`} className="inline-flex min-h-11 items-center text-green underline underline-offset-4">{t("aw.fromHere")}</Link>}
      {mine && m.read_at && <p className="mt-1 text-sm text-muted">{t("ms.read")}</p>}
    </li>
  );
}

/** Verlauf und Eingabe, für beide Seiten gleich. to ist die Sprache der Gegenseite, falls bekannt. */
export function Conversation({ unit, owner, list, manager, to, focus }: { unit: string; owner: string; list: Message[]; manager: boolean; to?: Locale; focus?: boolean }) {
  const { t, locale } = useI18n();
  const { data, run, store } = useCommunityData();
  const { attempt } = useToast();
  const [body, setBody] = useState(""), [other, setOther] = useState(""), [busy, setBusy] = useState(false);
  const open = list.some((m) => m.from_manager !== manager && !m.read_at), foreign = manager && to && to !== locale ? to : null, box = useRef<HTMLUListElement>(null);
  // Gelesen gilt erst, wenn der Verlauf wirklich im Bild ist.
  useEffect(() => {
    if (!open || !box.current) return;
    const eye = new IntersectionObserver(([e]) => { if (e.isIntersecting) { eye.disconnect(); void run((s) => s.readMessages(unit, owner, manager)).catch(() => {}); } }, { threshold: 0.3 });
    eye.observe(box.current);
    return () => eye.disconnect();
  }, [open, run, unit, owner, manager]);
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [list.length]);
  const translate = async () => { setBusy(true); await attempt(async () => { const r = await store.translate(data.community.id, locale, { title: t("ms.title"), body: body.trim() }); setOther(r[foreign!]?.body ?? ""); }); setBusy(false); };
  const send = async (e: FormEvent) => {
    e.preventDefault(); if (!body.trim()) return;
    setBusy(true);
    if (await attempt(() => run((s) => s.insert("messages", [{ community_id: data.community.id, unit_id: unit, owner_id: owner, from_manager: manager, body: body.trim(), locale, texts: foreign && other.trim() ? { [foreign]: other.trim() } : {} }])), t("ms.sent"))) { setBody(""); setOther(""); }
    setBusy(false);
  };
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      {list.length > 0 && <ul ref={box} tabIndex={0} aria-label={t("ms.history")} className="grid max-h-[28rem] gap-3 overflow-y-auto">{list.map((m) => <Bubble key={m.id} m={m} mine={m.from_manager === manager} manager={manager} />)}</ul>}
      <form className="grid gap-3" onSubmit={send}>
        <Textarea label={t("ms.write")} rows={3} required maxLength={4000} autoFocus={focus} value={body} onChange={(e) => setBody(e.target.value)} />
        {foreign && <div className="grid gap-3 rounded-2xl bg-sand p-4"><p className="text-sm">{t("ms.foreign", { lang: LANGUAGE[foreign] })}</p><Button variant="outline" className="justify-self-start" disabled={busy || !body.trim()} onClick={translate}><Languages aria-hidden />{t(busy ? "n.translating" : "n.translate")}</Button><Textarea label={`${LANGUAGE[foreign]} ${t("n.optional")}`} lang={foreign} rows={2} maxLength={6000} value={other} onChange={(e) => setOther(e.target.value)} /></div>}
        <Button type="submit" className="justify-self-start" disabled={busy || !body.trim()}><Send aria-hidden />{t("ms.send")}</Button>
      </form>
    </div>
  );
}
