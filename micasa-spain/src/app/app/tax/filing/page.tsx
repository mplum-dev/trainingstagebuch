"use client";
import { ArrowLeft, Check, Copy, ExternalLink, Mail, Printer } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, type ReactNode } from "react";
import { useToast } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { UploadButton } from "@/components/upload-button";
import { useData } from "@/lib/data";
import { useI18n } from "@/lib/i18n";
import { date, daysUntil, money, today } from "@/lib/logic";
import { allFiled, filingWindow, formSections, partTax, paymentOptions, type Field, type Part, type Payment, type Progress } from "@/lib/tax/filing";
import { calculate210, validate210 } from "@/lib/tax/modelo210";
import { FILING_LINKS, NEW_FORM_FROM, PORTAL_URL } from "@/lib/tax/rules";
import type { Property, TaxDeclaration } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { MessageKey } from "@/messages";

const LAST = 5;

function Page210() {
  const { snap } = useData();
  const { t } = useI18n();
  const q = useSearchParams();
  const decl = snap.tax_declarations.find((d) => d.id === q.get("id"));
  const property = snap.properties.find((p) => p.id === decl?.property_id);
  const part: Part = q.get("part") === "rental" ? "rental" : "own";
  if (!decl || !property || validate210(decl.tax_year, decl.input).length) return <div className="mx-auto grid max-w-xl justify-items-start gap-5"><p className="text-lg">{t("fil.missing")}</p><Button asChild><Link href="/app/tax">{t("tax.title")}</Link></Button></div>;
  return <Guide key={decl.id + part} decl={decl} p={property} part={part} />;
}

function Guide({ decl, p, part }: { decl: TaxDeclaration; p: Property; part: Part }) {
  const { t, locale } = useI18n();
  const { snap, save, addDocument } = useData();
  const { attempt } = useToast();
  const now = today(), year = decl.tax_year, input = decl.input;
  const r = calculate210(year, input);
  const g: Progress = input.filing?.[part] ?? {};
  const step = Math.min(LAST, g.step ?? 0), route = g.route;
  const window = filingWindow(r, part), tax = partTax(r, part);
  const back = `/app/tax/modelo-210?property=${p.id}&year=${year}`;
  const left = daysUntil(window.to, now), early = now < window.from;
  const link = FILING_LINKS[route ?? "online"];
  const options = route ? paymentOptions(route, window, now) : [];
  const payment = g.payment && options.includes(g.payment) ? g.payment : undefined;
  const sections = formSections(part, r, input, p, now, g.tenants);
  const fields = sections.flatMap((s) => s.fields);
  // Haken sofort anzeigen und gesammelt speichern, sonst gehen schnelle Klicks verloren.
  const [checked, setChecked] = useState(g.checked ?? []);
  const done = new Set(checked);
  const proof = snap.documents.find((d) => d.id === g.proof);
  const needsCertificate = part === "rental" && r.rental_expenses > 0;

  const update = (x: Progress) => {
    const filing = { ...input.filing, [part]: { ...g, checked, ...x } };
    return save("tax_declarations", { id: decl.id, input: { ...input, filing }, updated_at: new Date().toISOString() });
  };
  const mark = (list: string[]) => { setChecked(list); return update({ checked: list }); };
  const go = (to: number) => attempt(async () => { await update({ step: to }); scrollTo({ top: 0 }); });
  const setFiled = (filed: boolean) => attempt(async () => {
    const filing = { ...input.filing, [part]: { ...g, filed } };
    await save("tax_declarations", { id: decl.id, input: { ...input, filing }, status: allFiled(r, filing) ? "filed" : "prepared", updated_at: new Date().toISOString() });
    const task = part === "own" && snap.tasks.find((x) => x.source_key === `m210:${p.id}:${year}`);
    if (task) await save("tasks", { id: task.id, done_at: filed ? new Date().toISOString() : null });
  }, t("c.saved"));
  const copy = (f: Field) => attempt(async () => { await navigator.clipboard.writeText(f.value!); if (!done.has(f.id)) await mark([...checked, f.id]); }, t("fil.copied"));
  const toggle = (id: string) => attempt(() => mark(done.has(id) ? checked.filter((x) => x !== id) : [...checked, id]));

  // Spanische Nachricht für die Steuerberatung. Sie wird nur im Mailprogramm geöffnet, nie automatisch gesendet.
  const mail = `mailto:?subject=${encodeURIComponent(`Modelo 210, ejercicio ${year}: consulta`)}&body=${encodeURIComponent([
    "Buenos días:", "", `Necesito ayuda para presentar el Modelo 210 del ejercicio ${year}. Estos son mis datos, calculados de forma provisional:`, "",
    ...fields.filter((f) => f.value).map((f) => `${f.label}${f.box ? ` (${f.box})` : ""}: ${f.value}`), "", "¿Podrían revisarlos e indicarme sus honorarios antes de hacer nada?", "", "Muchas gracias.",
  ].join("\n"))}`;

  const canNext = step === 0 ? !!route : step === 3 ? fields.every((f) => done.has(f.id)) : step === 4 ? tax === 0 || !!payment : true;
  const list = (keys: MessageKey[], vars?: Record<string, string | number>) => <ol className="grid list-decimal gap-3 pl-5 marker:font-medium marker:text-green">{keys.map((k) => <li key={k} className="pl-1">{t(k, vars)}</li>)}</ol>;
  const paySteps: Record<Payment, MessageKey[]> = {
    debit: ["fil.debit1", "fil.debit2", "fil.sign"], nrc: ["fil.nrc1", "fil.nrc2", "fil.nrc3", "fil.sign"],
    transfer: route === "online" ? ["fil.trOn1", "fil.sign", "fil.trOn2", "fil.tr3", "fil.tr4"] : ["fil.tr1", "fil.tr2", "fil.tr3", "fil.tr4"], bank: ["fil.bank1", "fil.bank2", "fil.bank3"],
  };

  return (
    <div className="mx-auto max-w-2xl">
      <Link href={back} className="no-print mb-3 inline-flex min-h-11 items-center gap-2 text-muted"><ArrowLeft className="size-5" aria-hidden />{t("tax.s6")}</Link>
      <div className="no-print mb-6"><p className="mb-2 text-sm text-muted">{t(`fil.${part}`)} {year} · {t("tax.step", { n: step + 1, max: LAST + 1 })}</p><div className="h-1.5 overflow-hidden rounded-full bg-sand" aria-hidden><div className="h-full rounded-full bg-green transition-[width] duration-300" style={{ width: `${((step + 1) / (LAST + 1)) * 100}%` }} /></div></div>
      <h1 className="mb-6 text-3xl">{t(`fil.t${step}` as MessageKey)}</h1>
      {!g.filed && (early || left <= 14) && <p role="status" className={cn("mb-5 rounded-xl px-4 py-3", left < 0 ? "bg-danger-tint text-danger" : "bg-warn-tint text-warn")}>
        {left < 0 ? t("tax.missed") : early ? t("fil.early", { date: date(window.from, locale) }) : t("fil.soon", { date: date(window.to, locale) })}
      </p>}

      {step === 0 && <div className="grid gap-4">
        <p className="text-lg text-muted">{t("fil.routeIntro")}</p>
        <Choice name="route" checked={route === "online"} onChange={() => attempt(() => update({ route: "online", payment: undefined }))} title={t("fil.online")} text={t("fil.onlineText")} />
        <Choice name="route" checked={route === "paper"} onChange={() => attempt(() => update({ route: "paper", payment: undefined }))} title={t("fil.paper")} text={t("fil.paperText")} />
        {part === "rental" && <fieldset className="mt-3 grid gap-3"><legend className="mb-3 text-xl font-medium">{t("fil.tenants")}</legend>
          <Choice name="tenants" checked={g.tenants !== "several"} onChange={() => attempt(() => update({ tenants: "one" }))} title={t("fil.tenantsOne")} />
          <Choice name="tenants" checked={g.tenants === "several"} onChange={() => attempt(() => update({ tenants: "several" }))} title={t("fil.tenantsSeveral")} />
        </fieldset>}
      </div>}

      {step === 1 && <Card><ul className="grid gap-4">
        {([["fil.r1", "fil.r1t"], ["fil.r2", "fil.r2t"], ["fil.r3", "fil.r3t"], ...(tax > 0 ? [["fil.r4", "fil.r4t"]] : []), ...(route === "online" ? [["fil.r5", "fil.r5t"]] : []), ...(part === "rental" && g.tenants !== "several" ? [["fil.r6", "fil.r6t"]] : []), ...(needsCertificate ? [["fil.r7", "fil.r7t"]] : [])] as [MessageKey, MessageKey][])
          .map(([a, b]) => <li key={a} className="flex gap-3"><Check className="mt-0.5 size-5 shrink-0 text-green" aria-hidden /><div><p className="font-medium">{t(a)}</p><p className="text-muted">{t(b)}</p></div></li>)}
      </ul><p className="mt-5 border-t pt-4 text-sm text-muted">{t("fil.private")}</p></Card>}

      {step === 2 && <Card className="grid gap-5">
        {list([route === "paper" ? "fil.openPaper" : "fil.openOnline", ...(route === "online" ? ["fil.login" as const] : []), "fil.compare", "fil.keepOpen"])}
        <div className="flex flex-wrap gap-2"><Button asChild size="lg"><a href={link.form} target="_blank" rel="noopener noreferrer">{t("fil.openForm")}<ExternalLink aria-hidden /></a></Button><Button asChild variant="secondary"><a href={link.help} target="_blank" rel="noopener noreferrer">{t("fil.officialHelp")}<ExternalLink aria-hidden /></a></Button></div>
        <p className="text-sm text-muted">{t("fil.linkSafe")} <a href={PORTAL_URL} target="_blank" rel="noopener noreferrer" className="text-green underline underline-offset-4">{t("fil.portal")}</a></p>
        {now >= NEW_FORM_FROM && <p className="text-sm text-muted">{t("fil.newForm")}</p>}
      </Card>}

      {step === 3 && <div className="grid gap-5">
        <p className="text-lg text-muted">{t("fil.fillIntro")}</p>
        <p className="num font-medium" role="status">{t("fil.progress", { n: fields.filter((f) => done.has(f.id)).length, max: fields.length })}</p>
        {sections.map((s) => <Card key={s.id}>
          <h2 lang="es" className="text-xl">{s.title}</h2><p className="mt-1 text-muted">{t(s.hint)}</p>
          {s.fields.length > 0 && <ul className="mt-3 divide-y">{s.fields.map((f) => <li key={f.id} className="flex items-start gap-3 py-3">
            <input type="checkbox" aria-label={t("fil.fieldDone", { field: f.label })} checked={done.has(f.id)} onChange={() => toggle(f.id)} className="no-print mt-1 size-6 shrink-0 accent-green" />
            <div className="min-w-0 flex-1"><p className="text-sm text-muted"><span lang="es">{f.label}</span>{f.box && ` [${f.box}]`}</p>
              <p className={cn("break-words", f.value && "num text-lg font-medium")}>{f.value ?? t(f.note!)}</p>{f.hint && <p className="mt-0.5 text-sm text-muted">{t(f.hint)}</p>}</div>
            {f.value && <Button type="button" variant="ghost" size="icon" className="no-print shrink-0" aria-label={t("fil.copy", { field: f.label })} onClick={() => copy(f)}><Copy aria-hidden /></Button>}
          </li>)}</ul>}
        </Card>)}
        <Card className="bg-tint"><h2 className="text-xl">{t("fil.validate")}</h2><p className="mt-2">{t("fil.validateText")}</p><p className="mt-2">{t("fil.mismatch", { amount: money(tax, locale) })}</p></Card>
      </div>}

      {step === 4 && <div className="grid gap-4">
        {needsCertificate && <p className="rounded-xl bg-tint px-4 py-3">{t(route === "paper" ? "fil.attachPaper" : "fil.attachOnline")}</p>}
        {tax === 0 ? <Card>{list(route === "online" ? ["fil.zeroOnline", "fil.sign"] : ["fil.zero1", "fil.zero2", "fil.zero3"])}</Card> : <>
          <p className="text-lg text-muted">{t("fil.payIntro", { amount: money(tax, locale) })}</p>
          {options.map((o) => <Choice key={o} name="payment" checked={payment === o} onChange={() => attempt(() => update({ payment: o }))} title={t(`fil.pay_${o}`)} text={o === "debit" ? t("tax.debit", { date: date(window.directDebitUntil!, locale) }) : t(`fil.pay_${o}T`)} />)}
          {payment === "transfer" && !early && left >= 0 && left <= 14 && <p role="alert" className="rounded-xl bg-danger-tint px-4 py-3 text-danger">{t("fil.transferLate", { date: date(window.to, locale) })}</p>}
          {payment && <Card>{list(paySteps[payment])}</Card>}
        </>}
        <p className="text-sm text-muted">{t("fil.youSubmit")}</p>
      </div>}

      {step === 5 && <div className="grid gap-4">
        <Card>{list(route === "online" ? ["fil.doneOnline", ...(payment === "transfer" ? ["fil.doneTransfer" as const] : []), "fil.doneKeep"] : [...(payment === "transfer" ? ["fil.doneTransfer" as const] : ["fil.donePaper" as const]), "fil.doneKeep"])}
          <div className="mt-5 border-t pt-5">{proof ? <Button asChild variant="link"><Link href={`/app/documents/view?id=${proof.id}`}>{proof.title}</Link></Button>
            : <UploadButton variant="secondary" label={t("tax.proof")} onFile={(f) => attempt(async () => { const d = await addDocument(f, p.id); await save("documents", { id: d.id, category: "tax" }); await save("tax_declarations", { id: decl.id, proof_document_id: d.id, input: { ...input, filing: { ...input.filing, [part]: { ...g, proof: d.id } } } }); }, t("c.saved"))} />}</div>
        </Card>
        {g.filed ? <Card className="bg-tint"><h2 className="text-xl">{t("fil.finished")}</h2><p className="mt-2">{t("fil.finishedText")}</p><Button variant="ghost" className="mt-3" onClick={() => setFiled(false)}>{t("tax.reopen")}</Button></Card>
          : <Button size="lg" className="justify-self-start" onClick={() => setFiled(true)}><Check aria-hidden />{t("tax.markFiled")}</Button>}
      </div>}

      <div className="no-print mt-7 flex items-center justify-between gap-3">
        {step > 0 ? <Button variant="ghost" onClick={() => go(step - 1)}>{t("c.back")}</Button> : <span />}
        {step < LAST ? <Button size="lg" disabled={!canNext} onClick={() => go(step + 1)}>{t("c.next")}</Button> : <Button asChild variant="secondary"><Link href={back}>{t("tax.s6")}</Link></Button>}
      </div>
      {step === 3 && !canNext && <p className="no-print mt-3 text-right text-sm text-muted">{t("fil.checkAll")}</p>}

      <Card className="no-print mt-8"><h2 className="text-xl">{t("fil.stuck")}</h2>
        <div className="mt-3 divide-y">{HELP[step].map((n) => <details key={n} className="group py-1"><summary className="min-h-11 cursor-pointer py-2.5 font-medium">{t(`fil.q${n}` as MessageKey)}</summary><p className="pb-3 text-muted">{t(`fil.a${n}` as MessageKey)}</p></details>)}</div>
        <p className="mt-4 text-muted">{t("fil.adviser")}</p>
        <div className="mt-3 flex flex-wrap gap-2"><Button asChild variant="secondary"><a href={mail}><Mail aria-hidden />{t("fil.adviserMail")}</a></Button>{step === 3 && <Button variant="secondary" onClick={() => print()}><Printer aria-hidden />{t("tax.print")}</Button>}</div>
      </Card>
    </div>
  );
}
/** Welche Fragen bei welchem Schritt helfen */
const HELP: number[][] = [[1, 2], [3, 4], [5, 6], [6, 7, 8], [9, 10], [11, 12]];

const Choice = ({ title, text, ...props }: { name: string; checked: boolean; onChange: () => void; title: string; text?: ReactNode }) => (
  <label className={cn("flex cursor-pointer items-start gap-3 rounded-card border bg-surface p-5", props.checked && "border-green bg-tint")}>
    <input type="radio" className="mt-1 size-5 shrink-0 accent-green" {...props} /><span><span className="block text-lg font-medium">{title}</span>{text && <span className="mt-1 block text-muted">{text}</span>}</span>
  </label>
);
export default function Page() { return <Suspense><Page210 /></Suspense>; }
