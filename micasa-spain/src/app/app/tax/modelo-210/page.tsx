"use client";
import { ArrowLeft, ExternalLink, Printer } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type ReactNode } from "react";
import { amountText } from "@/components/editors";
import { useToast } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox, Input, Select } from "@/components/ui/form";
import { UploadButton } from "@/components/upload-button";
import { useData } from "@/lib/data";
import { useI18n } from "@/lib/i18n";
import { date, money, parseAmount, percent, today } from "@/lib/logic";
import { PLANS } from "@/lib/plans";
import { calculate210, ownedDays, rentalWindow, validate210, type InputError, type Modelo210Input } from "@/lib/tax/modelo210";
import { COUNTRIES, EEA, PORTAL_URL, SUPPORTED_YEARS, TAX_RULES } from "@/lib/tax/rules";
import type { Property, TaxDeclaration } from "@/lib/types";
import type { MessageKey } from "@/messages";

const LAST = 6;
/** Welche Fehler gehören zu welchem Schritt */
const STEP_ERRORS: InputError[][] = [[], ["country", "resident"], ["ownership"], ["cadastral", "acquisition", "revision"], ["period"], ["days", "rental"], []];

function Wizard() {
  const { snap } = useData();
  const { t } = useI18n();
  const q = useSearchParams();
  const property = snap.properties.find((p) => p.id === q.get("property"));
  const year = Number(q.get("year"));
  if (!PLANS[snap.plan].tax) return <Notice text={t("e.limit_tax")} href="/app/settings" label={t("s.plan")} />;
  if (!snap.properties.length) return <Notice text={t("p.none")} href="/app/properties?edit=new" label={t("p.new")} />;
  if (!property || !TAX_RULES[year] || property.ownership_structure === "company") return <Choose />;
  const saved = snap.tax_declarations.find((d) => d.property_id === property.id && d.tax_year === year);
  return <Steps key={property.id + year} property={property} year={year} saved={saved} />;
}
const Notice = ({ text, href, label }: { text: string; href: string; label: string }) => <div className="mx-auto grid max-w-xl justify-items-start gap-5"><p className="text-lg">{text}</p><Button asChild><Link href={href}>{label}</Link></Button></div>;

function Frame({ step, title, children }: { step: number; title: string; children: ReactNode }) {
  const { t } = useI18n();
  return (
    <div className="mx-auto max-w-2xl">
      <Link href="/app/tax" className="no-print mb-3 inline-flex min-h-11 items-center gap-2 text-muted"><ArrowLeft className="size-5" aria-hidden />{t("tax.title")}</Link>
      <div className="no-print mb-6"><p className="mb-2 text-sm text-muted">Modelo 210 · {t("tax.step", { n: step + 1, max: LAST + 1 })}</p><div className="h-1.5 overflow-hidden rounded-full bg-sand" aria-hidden><div className="h-full rounded-full bg-green transition-[width] duration-300" style={{ width: `${((step + 1) / (LAST + 1)) * 100}%` }} /></div></div>
      <h1 className="mb-6 text-3xl">{title}</h1>
      {children}
    </div>
  );
}

function Choose() {
  const { t } = useI18n();
  const { snap } = useData();
  const router = useRouter();
  const [property, setProperty] = useState(snap.properties[0].id);
  // Vorschlag: das jüngste Jahr, dessen Frist läuft
  const now = today();
  const [year, setYear] = useState(SUPPORTED_YEARS.find((y) => now >= TAX_RULES[y].ownUse.from) ?? SUPPORTED_YEARS[0]);
  const company = snap.properties.find((p) => p.id === property)?.ownership_structure === "company";
  const exists = snap.tax_declarations.some((d) => d.property_id === property && d.tax_year === year);
  return (
    <Frame step={0} title={t("tax.s0")}>
      <form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); if (!company) router.push(`/app/tax/modelo-210?property=${property}&year=${year}`); }}>
        <Select label={t("c.property")} value={property} onChange={(e) => setProperty(e.target.value)}>{snap.properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
        <Select label={t("tax.year")} value={year} hint={t("tax.year2027")} onChange={(e) => setYear(Number(e.target.value))}>{SUPPORTED_YEARS.map((y) => <option key={y}>{y}</option>)}</Select>
        {company && <p role="alert" className="text-danger">{t("tax.company")}</p>}
        {exists && <p className="rounded-xl bg-tint px-4 py-3">{t("tax.exists")}</p>}
        <Button type="submit" size="lg" disabled={company} className="justify-self-end">{t("c.next")}</Button>
      </form>
    </Frame>
  );
}

function Steps({ property: p, year, saved }: { property: Property; year: number; saved?: TaxDeclaration }) {
  const { t, locale } = useI18n();
  const { snap, save } = useData();
  const { attempt } = useToast();
  const router = useRouter();
  const [input, setInput] = useState<Modelo210Input>(() => ({
    tax_country: snap.profile.tax_country, residency_confirmed: false, ownership_percent: p.ownership_percent, ownership_confirmed: false,
    has_cadastral_value: true, cadastral_value: p.cadastral_value, acquisition_value: p.purchase_price,
    revision_known: true, revision_year: p.cadastral_revision_year,
    owned_from: p.purchase_date && p.purchase_date > `${year}-01-01` ? p.purchase_date : `${year}-01-01`, owned_to: `${year}-12-31`,
    days_rented: 0, rental_income: 0, rental_expenses: 0, ...saved?.input,
  }));
  const [step, setStep] = useState(Math.max(1, Math.min(LAST, saved?.step ?? 1)));
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (x: Modelo210Input) => setInput((i) => ({ ...i, ...x }));
  const errors = validate210(year, input);
  const here = errors.filter((e) => STEP_ERRORS[step].includes(e));
  const rules = TAX_RULES[year];
  const country = input.tax_country ?? "";
  const names = new Intl.DisplayNames([locale], { type: "region" });
  const countries = ["ES", ...COUNTRIES].map((c) => ({ c, n: names.of(c) ?? c })).sort((a, b) => a.n.localeCompare(b.n, locale));

  async function next() {
    if (here.length) return setShow(true);
    setShow(false); setBusy(true);
    const to = step + 1;
    const result = to === LAST && !errors.length ? calculate210(year, input) : null;
    // Jeder Schritt wird gespeichert, damit man später weitermachen kann.
    const ok = await attempt(() => save("tax_declarations", {
      ...(saved ? { id: saved.id } : { property_id: p.id, tax_year: year }), step: to, input, result,
      rules_version: result?.rules_version ?? null, status: result ? "prepared" : "draft", updated_at: new Date().toISOString(),
    }));
    setBusy(false);
    if (ok) { setStep(to); scrollTo({ top: 0 }); }
  }
  const back = () => { setShow(false); if (step === 1) router.push("/app/tax/modelo-210"); else setStep(step - 1); };

  // Ergebnis immer aus den gespeicherten Angaben neu rechnen, damit nie ein veralteter Stand angezeigt wird.
  if (step === LAST && saved && !errors.length) return <Summary p={p} year={year} input={input} saved={saved} onBack={() => setStep(1)} />;
  const title = `tax.s${Math.min(step, 5)}` as MessageKey;
  return (
    <Frame step={step} title={t(title)}>
      <form key={step} noValidate className="grid gap-5" onSubmit={(e) => { e.preventDefault(); next(); }}>
        {step === 1 && <>
          <Select label={t("tax.country")} value={country} onChange={(e) => set({ tax_country: e.target.value })}>{countries.map(({ c, n }) => <option key={c} value={c}>{n}</option>)}</Select>
          {country === "ES" ? <p role="alert" className="rounded-xl bg-warn-tint px-4 py-3 text-warn">{t("tax.resident")}</p> : <>
            <p className="rounded-xl bg-tint px-4 py-3">{t("tax.rateInfo", { rate: percent(EEA.has(country) ? rules.rates.eea : rules.rates.general, locale) })}</p>
            <Checkbox label={t("tax.confirmResidency")} checked={input.residency_confirmed} onChange={(e) => set({ residency_confirmed: e.target.checked })} /></>}
        </>}
        {step === 2 && <>
          <NumberInput label={t("p.percent")} hint={t("tax.ownerHint")} value={input.ownership_percent} decimal onValue={(v) => set({ ownership_percent: v ?? 0 })} />
          <Checkbox label={t("tax.confirmShare")} checked={input.ownership_confirmed} onChange={(e) => set({ ownership_confirmed: e.target.checked })} />
        </>}
        {step === 3 && <>
          <Checkbox label={t("tax.hasValue")} checked={input.has_cadastral_value !== false} onChange={(e) => set({ has_cadastral_value: e.target.checked })} />
          {input.has_cadastral_value === false ? <NumberInput label={t("tax.acquisition")} value={input.acquisition_value} onValue={(v) => set({ acquisition_value: v })} /> : <>
            <NumberInput label={t("p.cadValue")} hint={t("p.cadastreHint")} value={input.cadastral_value} onValue={(v) => set({ cadastral_value: v })} />
            <Checkbox label={t("tax.revisionKnown")} checked={input.revision_known !== false} onChange={(e) => set({ revision_known: e.target.checked })} />
            {input.revision_known !== false && <Input label={t("p.revision")} type="number" min={1900} max={year} value={input.revision_year ?? ""} onChange={(e) => set({ revision_year: Number(e.target.value) || null })} />}
            <p className="text-muted">{t("tax.revisionHint", { year: rules.imputation.revisedSinceYear })}</p></>}
        </>}
        {step === 4 && <>
          <div className="grid grid-cols-2 gap-3">
            <Input label={t("tax.from")} type="date" min={`${year}-01-01`} max={`${year}-12-31`} value={input.owned_from} onChange={(e) => set({ owned_from: e.target.value })} />
            <Input label={t("tax.to")} type="date" min={`${year}-01-01`} max={`${year}-12-31`} value={input.owned_to} onChange={(e) => set({ owned_to: e.target.value })} />
          </div>
          <p className="text-muted">{t("tax.ownedDays", { n: ownedDays(year, input.owned_from, input.owned_to) })}</p>
        </>}
        {step === 5 && <>
          <NumberInput label={t("tax.daysRented")} value={input.days_rented} integer onValue={(v) => set({ days_rented: v ?? 0, ...(v ? {} : { rental_income: 0, rental_expenses: 0 }) })} />
          {(input.days_rented ?? 0) > 0 && <>
            <NumberInput label={t("tax.income")} value={input.rental_income} onValue={(v) => set({ rental_income: v ?? 0 })} />
            {EEA.has(country) ? <NumberInput label={t("tax.expenses")} hint={t("tax.expensesHint")} value={input.rental_expenses} onValue={(v) => set({ rental_expenses: v ?? 0 })} /> : <p className="text-muted">{t("tax.noExpenses")}</p>}
            <p className="rounded-xl bg-warn-tint px-4 py-3 text-warn">{t(rules.rental ? "tax.rental2026" : "tax.rentalLegacy")}</p></>}
        </>}
        {show && here.filter((e) => e !== "resident").map((e) => <p key={e} role="alert" className="text-danger">{t(`tax.err.${e}` as MessageKey)}</p>)}
        <div className="flex justify-between gap-3 pt-3"><Button variant="ghost" onClick={back}>{t("c.back")}</Button><Button type="submit" size="lg" disabled={busy || country === "ES"}>{t("c.next")}</Button></div>
      </form>
    </Frame>
  );
}

function NumberInput({ value, onValue, decimal, integer, ...props }: { label: string; hint?: string; value?: number | null; decimal?: boolean; integer?: boolean; onValue: (v: number | null) => void }) {
  const { t } = useI18n();
  const [text, setText] = useState(value == null ? "" : integer || decimal ? String(value).replace(".", ",") : amountText(value).replace(/,00$/, ""));
  const parse = (s: string) => { if (!s.trim()) return null; if (!decimal) return parseAmount(s); const n = Number(s.replace(",", ".")); return Number.isFinite(n) ? n : null; };
  const bad = text.trim() !== "" && parse(text) === null;
  // NaN hält einen Tippfehler als ungültig fest, statt still mit 0 zu rechnen.
  return <Input {...props} inputMode={integer ? "numeric" : "decimal"} value={text} error={bad ? t("e.amount") : undefined} onChange={(e) => { const s = e.target.value; setText(s); onValue(s.trim() && parse(s) === null ? NaN : parse(s)); }} />;
}

function Summary({ p, year, input, saved, onBack }: { p: Property; year: number; input: Modelo210Input; saved: TaxDeclaration; onBack: () => void }) {
  const { t, locale } = useI18n();
  const { snap, save, addDocument } = useData();
  const { attempt } = useToast();
  const r = calculate210(year, input), rules = TAX_RULES[year], now = today();
  const m = (n: number) => money(n, locale), pct = (n: number) => percent(n, locale);
  const proof = snap.documents.find((d) => d.id === saved.proof_document_id);
  const rows: [string, string][] = [
    [t("tax.lBase"), m(r.imputation_base)], [t("tax.lPct"), pct(r.imputation_rate)], [t("tax.lShare"), pct(input.ownership_percent! / 100)],
    [t("tax.lDays"), `${r.own_use_days} / ${r.year_days}`], [t("tax.lIncome"), m(r.imputed_income)], [t("tax.lRate"), pct(r.rate)], [t("tax.lOwnTax"), m(r.own_use_tax)],
    ...(r.rental_income > 0 ? [[t("tax.lRental"), m(r.rental_income)], [t("tax.lExpenses"), m(r.rental_expenses)], [t("tax.lRentalTax"), m(r.rental_tax)]] as [string, string][] : []),
  ];
  const setStatus = (status: "filed" | "prepared") => attempt(async () => {
    await save("tax_declarations", { id: saved.id, status, updated_at: new Date().toISOString() });
    const task = snap.tasks.find((x) => x.source_key === `m210:${p.id}:${year}`);
    if (task) await save("tasks", { id: task.id, done_at: status === "filed" ? new Date().toISOString() : null });
  }, t("c.saved"));
  const rental = r.rental_income > 0 ? rentalWindow(r) : null;
  const debit = (until?: string) => until && now <= until && <p className="mt-1 text-muted">{t("tax.debit", { date: date(until, locale) })}</p>;
  const period = (label: string, w: { from: string; to: string }, extra?: ReactNode) => <div><p className="text-muted">{label}</p><p className="num text-lg font-medium">{t("tax.period", { from: date(w.from, locale), to: date(w.to, locale) })}</p>{now > w.to && saved.status !== "filed" ? <p className="mt-1 text-danger">{t("tax.missed")}</p> : extra}</div>;
  return (
    <Frame step={LAST} title={t("tax.s6")}>
      <div className="grid gap-5">
        <Card>
          <p className="text-muted">{p.name} · {p.cadastral_reference} · {year}</p>
          <p className="mt-4">{t("tax.estimate")}</p><p data-testid="total" className="num text-5xl font-semibold tracking-tight">{m(r.total)}</p>
          <p className="mt-3 text-sm text-muted">{t("tax.estimateNote", { version: r.rules_version })}</p>
          {r.own_use_tax_alternative !== null && <p className="mt-4 rounded-xl bg-warn-tint px-4 py-3 text-warn">{t("tax.alternative", { amount: m(r.own_use_tax_alternative) })}</p>}
        </Card>
        <Card className="grid gap-4">{r.own_use_days > 0 && period(t("tax.deadline"), rules.ownUse, debit(rules.ownUse.directDebitUntil))}{rental && period(t("tax.deadlineRental"), rental, debit(rental.directDebitUntil))}{r.rental_income > 0 && !rules.rental && <p className="text-warn">{t("tax.rentalLegacy")}</p>}</Card>
        <Card><h2 className="text-xl">{t("tax.how")}</h2><dl className="num mt-3 divide-y">{rows.map(([a, b]) => <div key={a} className="flex justify-between gap-4 py-2.5"><dt className="text-muted">{a}</dt><dd className="font-medium">{b}</dd></div>)}</dl></Card>
        <Card className="no-print">
          <h2 className="text-xl">{t("tax.portalTitle")}</h2><ol className="mt-3 grid list-decimal gap-2 pl-5 marker:text-green">{(["tax.p1", "tax.p2", "tax.p3"] as const).map((k) => <li key={k}>{t(k)}</li>)}</ol>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button asChild><a href={PORTAL_URL} target="_blank" rel="noopener noreferrer">{t("tax.portal")}<ExternalLink aria-hidden /></a></Button>
            <Button variant="secondary" onClick={() => print()}><Printer aria-hidden />{t("tax.print")}</Button>
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-2 border-t pt-5">
            {proof ? <Button asChild variant="link"><Link href={`/app/documents/view?id=${proof.id}`}>{proof.title}</Link></Button> : <UploadButton variant="secondary" label={t("tax.proof")} onFile={(f) => attempt(async () => { const d = await addDocument(f, p.id); await save("documents", { id: d.id, category: "tax" }); await save("tax_declarations", { id: saved.id, proof_document_id: d.id }); }, t("c.saved"))} />}
            {saved.status === "filed" ? <Button variant="ghost" onClick={() => setStatus("prepared")}>{t("tax.reopen")}</Button> : <Button variant="secondary" onClick={() => setStatus("filed")}>{t("tax.markFiled")}</Button>}
          </div>
        </Card>
        <Card><h2 className="text-xl">{t("tax.sources")}</h2><ul className="mt-2">{rules.sources.map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center py-1 text-green underline underline-offset-4">{s.title}</a></li>)}</ul></Card>
        <Button variant="ghost" className="no-print justify-self-start" onClick={onBack}>{t("c.edit")}</Button>
      </div>
    </Frame>
  );
}
export default function Page() { return <Suspense><Wizard /></Suspense>; }
