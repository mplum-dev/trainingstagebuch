"use client";
import { Check, CircleHelp, Phone, Send } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useToast } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/form";
import { answerText, type AskResult } from "@/lib/community/answers";
import { useCommunityData } from "@/lib/community/context";
import { LANGUAGE } from "@/lib/community/news";
import type { Answer } from "@/lib/community/types";
import { useI18n } from "@/lib/i18n";
import { date } from "@/lib/logic";

function Found({ a, by }: { a: Answer; by?: "ai" | "words" }) {
  const { t, locale } = useI18n();
  const { text, locale: lang } = answerText(a, locale);
  return (
    <>
      <p className="text-sm text-muted">{t(by === "ai" ? "q.byAi" : "q.byWords")}</p>
      <div lang={lang}><h3 className="mt-1 text-xl">{text.title}</h3><p className="mt-2 text-lg whitespace-pre-line">{text.body}</p></div>
      <p className="mt-3 text-sm text-muted">{t("q.source", { date: date(a.updated_at, locale) })}{lang !== locale && ` ${t("n.onlyOriginal", { lang: LANGUAGE[lang] })}`}</p>
    </>
  );
}

/** Frage stellen: erst die freigegebenen Antworten, dann ein Mensch. Verschickt wird nur auf ausdrücklichen Tipp. */
export function Ask({ unit }: { unit: string | null }) {
  const { t, locale } = useI18n();
  const { access, data, run, store } = useCommunityData();
  const { attempt } = useToast();
  const [body, setBody] = useState(""), [result, setResult] = useState<AskResult | null>(null), [busy, setBusy] = useState(false), [state, setState] = useState<"sent" | "helped" | null>(null);
  const found = result?.kind === "answer" ? data.answers.find((a) => a.id === result.id) : undefined, kind = !result ? null : result.kind === "answer" && !found ? "none" : result.kind, phone = data.company?.contact_phone;
  const reset = () => { setResult(null); setState(null); };
  const ask = async (e: FormEvent) => { e.preventDefault(); setBusy(true); reset(); await attempt(async () => setResult(await store.ask(data.community.id, body.trim()))); setBusy(false); };
  const send = async () => {
    setBusy(true);
    if (await attempt(() => run((s) => s.insert("messages", [{ community_id: data.community.id, unit_id: unit!, owner_id: access.userId, from_manager: false, body: body.trim(), locale, texts: {} }])), t("ms.sent"))) { setState("sent"); setBody(""); }
    setBusy(false);
  };
  const helped = async () => { setState("helped"); setBody(""); if (found) await store.helped(found.id).catch(() => {}); };
  return (
    <Card id="ask" className="scroll-mt-4">
      <CardTitle className="flex items-center gap-2.5"><CircleHelp className="size-6 text-green" aria-hidden />{t("q.title")}</CardTitle>
      <form className="mt-4 grid gap-3" onSubmit={ask}>
        <Textarea label={t("q.label")} hint={t(store.mode === "demo" ? "q.demo" : data.community.ai_answers ? "q.ai" : "q.words")} rows={2} required minLength={3} maxLength={500} placeholder={t("q.example")} value={body} onChange={(e) => { setBody(e.target.value); reset(); }} />
        <Button type="submit" className="justify-self-start" disabled={busy || body.trim().length < 3}>{t(busy ? "q.searching" : "q.ask")}</Button>
      </form>
      <div role="status">
        {kind && (
          <div className={`mt-5 rounded-2xl p-5 ${kind === "emergency" ? "bg-danger-tint" : "bg-sand"}`}>
            {found ? <Found a={found} by={result?.by} /> : <><h3 className="text-xl">{t(`q.${kind as "none" | "human" | "emergency"}`)}</h3><p className="mt-2">{t(`q.${kind as "none" | "human" | "emergency"}Text`)}</p></>}
            {kind === "emergency" && <div className="mt-4 flex flex-wrap gap-3"><Button asChild><a href="tel:112"><Phone aria-hidden />{t("q.call112")}</a></Button>{phone && <Button variant="outline" asChild><a href={`tel:${phone.replace(/[^\d+]/g, "")}`}><Phone aria-hidden />{t("q.callManager")}</a></Button>}</div>}
            {state ? <p className="mt-4 flex items-center gap-2 font-medium text-green"><Check className="size-5" aria-hidden />{t(state === "sent" ? "q.sent" : "q.thanks")}</p> : (
              <div className="mt-4 flex flex-wrap gap-3">
                {found && <Button onClick={helped}><Check aria-hidden />{t("q.helped")}</Button>}
                {unit && <Button variant={found || kind === "emergency" ? "outline" : "default"} disabled={busy} onClick={send}><Send aria-hidden />{t(found ? "q.notHelped" : "q.send")}</Button>}
              </div>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}
