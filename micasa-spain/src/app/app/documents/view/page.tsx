"use client";
import { ArrowLeft, ExternalLink, Sparkles, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type ReactNode } from "react";
import { DeleteButton } from "@/components/delete-button";
import { ExpenseEditor, TaskEditor } from "@/components/editors";
import { useFileUrl } from "@/components/property-image";
import { useToast } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/form";
import { useData } from "@/lib/data";
import { useI18n } from "@/lib/i18n";
import { date, money } from "@/lib/logic";
import { PLANS } from "@/lib/plans";
import { DOCUMENT_CATEGORIES, type Doc, type DocumentCategory, type Expense, type ExpenseCategory, type Task, type TaskCategory } from "@/lib/types";

const toTask: Record<DocumentCategory, TaskCategory> = { tax: "tax", community: "community", insurance: "insurance", utilities: "utilities", contract: "other", invoice: "other", official: "other", other: "other" };
const toExpense: Record<DocumentCategory, ExpenseCategory> = { tax: "tax", community: "community", insurance: "insurance", utilities: "electricity", contract: "other", invoice: "maintenance", official: "other", other: "other" };

function View() {
  const { snap } = useData();
  const { t } = useI18n();
  const id = useSearchParams().get("id");
  const doc = snap.documents.find((d) => d.id === id);
  if (!doc) return <div className="grid justify-items-start gap-4"><p className="text-lg">{t("d.notFound")}</p><Button asChild variant="secondary"><Link href="/app/documents">{t("nav.documents")}</Link></Button></div>;
  return <Detail key={doc.id} doc={doc} />;
}

function Detail({ doc }: { doc: Doc }) {
  const { t, locale } = useI18n();
  const { snap, store, analyze, save, saveProfile, removeDocument } = useData();
  const { attempt } = useToast();
  const router = useRouter();
  const { url, failed } = useFileUrl(doc.file_path);
  const [consent, setConsent] = useState(false);
  const [edit, setEdit] = useState(false);
  const [task, setTask] = useState<Partial<Task> | null>(null);
  const [expense, setExpense] = useState<Partial<Expense> | null>(null);
  const a = doc.analysis, running = doc.analysis_status === "running";
  const max = PLANS[snap.plan].aiPerMonth;

  const run = () => attempt(() => analyze(doc));
  // In der Demo gibt es keine KI, deshalb dort auch keine Einwilligung abfragen.
  const start = () => (snap.profile.ai_consent_at || store.mode === "demo" ? run() : setConsent(true));
  const base = { document_id: doc.id, property_id: doc.property_id };

  return (
    <>
      <Link href="/app/documents" className="mb-3 inline-flex min-h-11 items-center gap-2 text-muted"><ArrowLeft className="size-5" aria-hidden />{t("nav.documents")}</Link>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div><h1 className="text-3xl">{doc.title}</h1><p className="mt-1 text-muted">{date(doc.created_at, locale)} · {t(`cat.${doc.category}`)}</p></div>
        <div className="flex flex-wrap gap-2">
          {url && <Button asChild variant="outline" className="xl:hidden"><a href={url} target="_blank" rel="noopener noreferrer">{t("d.openOriginal")}</a></Button>}
          <Button variant="outline" onClick={() => setEdit(true)}>{t("c.edit")}</Button>
        </div>
      </div>
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <div className="grid gap-5 xl:order-2">
          {(!a || running) && (
            <Card>
              {running ? <p role="status" className="flex items-center gap-3"><Sparkles className="size-5 shrink-0 animate-pulse text-green" aria-hidden />{t("d.running")}</p> : (
                <><Button size="lg" onClick={start}><Sparkles aria-hidden />{t("d.analyze")}</Button>{max > 0 && <p className="mt-3 text-sm text-muted">{t("d.quota", { n: snap.ai_used, max })}</p>}</>
              )}
            </Card>
          )}
          {a && !running && (
            <>
              <Card>
                <h2 className="text-xl">{t("d.summary")}</h2>
                <p className="mt-2 text-lg">{a.summary}</p>
                {a.sender && <p className="mt-3 text-muted">{t("d.sender")}: {a.sender}</p>}
                <p className="mt-4 rounded-xl bg-sand px-4 py-3 text-sm">{t("d.check")}{a.confidence === "low" && <b> {t("d.lowConfidence")}</b>}</p>
              </Card>
              {a.warnings.length > 0 && <Card className="border-transparent bg-warn-tint text-warn"><h2 className="flex items-center gap-2 text-xl"><TriangleAlert className="size-5" aria-hidden />{t("d.warnings")}</h2><ul className="mt-2 grid gap-1.5">{a.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul></Card>}
              {a.deadlines.length > 0 && <Found title={t("d.deadlines")}>{a.deadlines.map((d, i) => (
                <Item key={i} label={d.label} value={d.date ? date(d.date, locale) : t("d.noDate")} quote={d.quote}>
                  <Button variant="secondary" onClick={() => setTask({ ...base, title: d.label, due_date: d.date, category: toTask[a.category], notes: a.summary, amount: a.amounts.length === 1 && a.amounts[0].currency === "EUR" ? a.amounts[0].value : null })}>{t("d.addTask")}</Button>
                </Item>
              ))}</Found>}
              {a.amounts.length > 0 && <Found title={t("d.amounts")}>{a.amounts.map((x, i) => (
                <Item key={i} label={x.label} value={x.currency === "EUR" ? money(x.value, locale) : `${x.value} ${x.currency}`} quote={x.quote}>
                  {x.currency === "EUR" && <Button variant="secondary" onClick={() => setExpense({ ...base, title: x.label, amount: x.value, category: toExpense[a.category] })}>{t("d.addExpense")}</Button>}
                </Item>
              ))}</Found>}
              {a.obligations.length > 0 && <Bullets title={t("d.obligations")} items={a.obligations} />}
              {a.next_steps.length > 0 && <Bullets title={t("d.steps")} items={a.next_steps} />}
              {a.important_clauses.length > 0 && <Card><h2 className="text-xl">{t("d.clauses")}</h2><dl className="mt-3 grid gap-4">{a.important_clauses.map((c, i) => <div key={i}><dt className="font-medium">{c.title}</dt><dd className="mt-0.5">{c.explanation}<Quote text={c.quote} /></dd></div>)}</dl></Card>}
              <Card><details><summary className="cursor-pointer text-xl font-semibold tracking-tight">{t("d.translation")}</summary><p className="mt-4 whitespace-pre-line">{a.translation}</p></details></Card>
              <Button variant="ghost" className="justify-self-start" onClick={start}>{t("d.again")}</Button>
            </>
          )}
        </div>
        <Card className="xl:sticky xl:top-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h2 className="text-xl">{t("d.original")}</h2>{url && <Button asChild variant="link"><a href={url} target="_blank" rel="noopener noreferrer">{t("d.openOriginal")}<ExternalLink aria-hidden /></a></Button>}</div>
          {failed ? <p className="text-danger">{t("e.load_failed")}</p> : !url ? <p className="text-muted">{t("c.loading")}</p>
            : doc.mime_type === "application/pdf" ? <iframe src={url} title={t("d.originalAlt", { title: doc.title })} className="h-[70dvh] w-full rounded-lg border bg-white" />
            // eslint-disable-next-line @next/next/no-img-element -- Private Kurzzeit-Adresse
            : <img src={url} alt={t("d.originalAlt", { title: doc.title })} className="w-full rounded-lg border bg-white" />}
        </Card>
      </div>

      <Dialog open={consent} onClose={() => setConsent(false)} title={t("d.consentTitle")} text={t("d.consent")}>
        <div className="flex flex-wrap justify-end gap-2"><Button variant="ghost" onClick={() => setConsent(false)}>{t("c.cancel")}</Button>
          <Button onClick={async () => { if (await attempt(() => saveProfile({ ai_consent_at: new Date().toISOString() }))) { setConsent(false); run(); } }}>{t("d.agree")}</Button></div>
      </Dialog>
      <Dialog open={edit} onClose={() => setEdit(false)} title={t("c.edit")}>
        <form className="grid gap-4" onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); if (await attempt(() => save("documents", { id: doc.id, title: String(f.get("title")).trim(), category: f.get("category") as DocumentCategory, property_id: String(f.get("property_id")) || null }), t("c.saved"))) setEdit(false); }}>
          <Input label={t("c.title")} name="title" required maxLength={200} defaultValue={doc.title} />
          <Select label={t("c.category")} name="category" defaultValue={doc.category}>{DOCUMENT_CATEGORIES.map((c) => <option key={c} value={c}>{t(`cat.${c}`)}</option>)}</Select>
          <Select label={t("c.property")} name="property_id" defaultValue={doc.property_id ?? ""}><option value="">{t("c.noProperty")}</option>{snap.properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
          <div className="flex justify-between gap-2 pt-2"><DeleteButton onDelete={async () => { if (await attempt(() => removeDocument(doc))) router.replace("/app/documents"); }} /><Button type="submit">{t("c.save")}</Button></div>
        </form>
      </Dialog>
      {task && <TaskEditor task={task} intro={t("d.confirm")} onClose={() => setTask(null)} />}
      {expense && <ExpenseEditor expense={expense} intro={t("d.confirm")} onClose={() => setExpense(null)} />}
    </>
  );
}
const Quote = ({ text }: { text: string }) => { const { t } = useI18n(); return text ? <span className="mt-1 block text-sm text-muted">{t("d.quote")} <q lang="es">{text}</q></span> : null; };
const Found = ({ title, children }: { title: string; children: ReactNode }) => <Card><h2 className="text-xl">{title}</h2><ul className="mt-1 divide-y">{children}</ul></Card>;
const Item = ({ label, value, quote, children }: { label: string; value: string; quote: string; children: ReactNode }) => (
  <li className="py-4 last:pb-0"><p>{label}</p><p className="num text-2xl font-semibold tracking-tight">{value}</p><Quote text={quote} /><div className="mt-3">{children}</div></li>
);
const Bullets = ({ title, items }: { title: string; items: string[] }) => <Card><h2 className="text-xl">{title}</h2><ul className="mt-3 grid list-disc gap-2 pl-5 marker:text-green">{items.map((x, i) => <li key={i}>{x}</li>)}</ul></Card>;

export default function Page() { return <Suspense><View /></Suspense>; }
