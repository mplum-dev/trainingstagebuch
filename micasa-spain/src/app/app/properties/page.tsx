"use client";
import { Plus } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { CountrySelect } from "@/components/country-select";
import { DeleteButton } from "@/components/delete-button";
import { amountText } from "@/components/editors";
import { PropertyImage } from "@/components/property-image";
import { useToast } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/form";
import { UploadButton } from "@/components/upload-button";
import { useData } from "@/lib/data";
import { useI18n } from "@/lib/i18n";
import { money, parseAmount, percent } from "@/lib/logic";
import type { Property } from "@/lib/types";

function Page() {
  const { t, locale } = useI18n();
  const { snap } = useData();
  const router = useRouter();
  const id = useSearchParams().get("edit");
  const open = (x: string) => router.push(`/app/properties?edit=${x}`);
  const current = snap.properties.find((p) => p.id === id);
  if (id === "new" || current) return <Editor key={id} property={current} onClose={() => router.push("/app/properties")} />;
  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3"><h1 className="text-3xl">{t("nav.properties")}</h1><Button onClick={() => open("new")}><Plus aria-hidden />{t("p.new")}</Button></div>
      {!snap.properties.length && <Card><p className="text-muted">{t("p.none")}</p></Card>}
      <div className="grid gap-5 md:grid-cols-2">
        {snap.properties.map((p) => (
          <article key={p.id} className="overflow-hidden rounded-card border bg-surface">
            <PropertyImage property={p} className="h-44" />
            <div className="p-5">
              <h2 className="text-xl">{p.name}</h2><p className="text-muted">{p.address || p.municipality}</p>
              <dl className="num my-4 grid gap-2">
                {([["p.marketValue", p.market_value && money(p.market_value, locale, 0)], ["p.cadValue", p.cadastral_value && money(p.cadastral_value, locale, 0)], ["p.percent", percent(p.ownership_percent / 100, locale)], ["p.rental", t(`p.${p.rental_status}`)]] as const).map(([k, v]) => <div key={k} className="flex justify-between gap-4"><dt className="text-muted">{t(k)}</dt><dd className="text-right">{v || t("c.unknown")}</dd></div>)}
              </dl>
              <Button variant="secondary" onClick={() => open(p.id)}>{t("c.edit")}</Button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

const AMOUNTS = ["purchase_price", "market_value", "cadastral_value", "size_sqm"] as const;

function Editor({ property: p, onClose }: { property?: Property; onClose: () => void }) {
  const { t } = useI18n();
  const { save, remove, setPropertyImage, store } = useData();
  const { attempt } = useToast();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), s = (k: string) => String(f.get(k) ?? "").trim();
    const bad: Record<string, string> = {}, nums: Record<string, number | null> = {};
    for (const k of AMOUNTS) { nums[k] = s(k) ? parseAmount(s(k)) : null; if (s(k) && nums[k] === null) bad[k] = t("e.amount"); }
    if (nums.size_sqm === 0) bad.size_sqm = t("e.amount");
    // Anteile sind nie über 100, deshalb ist ein Punkt hier immer ein Dezimalzeichen.
    const share = Number(s("ownership_percent").replace(",", "."));
    if (!(share > 0 && share <= 100)) bad.ownership_percent = t("e.amount");
    setErrors(bad);
    const first = Object.keys(bad)[0];
    if (first) return (e.currentTarget.elements.namedItem(first) as HTMLElement)?.focus();
    setBusy(true);
    const ok = await attempt(() => save("properties", {
      ...(p ? { id: p.id } : {}), ...nums, ownership_percent: share,
      name: s("name"), address: s("address"), municipality: s("municipality"), country: s("country"), purchase_date: s("purchase_date") || null,
      cadastral_reference: s("cadastral_reference").toUpperCase(), cadastral_revision_year: Number(s("cadastral_revision_year")) || null,
      ownership_structure: s("ownership_structure") as Property["ownership_structure"], rental_status: s("rental_status") as Property["rental_status"],
      manager_contact: s("manager_contact"), community_contact: s("community_contact"),
    }), t("c.saved"));
    setBusy(false);
    if (ok) onClose();
  }
  const amount = (k: (typeof AMOUNTS)[number], label: string) => <Input label={label} name={k} inputMode="decimal" defaultValue={amountText(p?.[k]).replace(/,00$/, "")} error={errors[k]} />;
  const grid = "mt-4 grid gap-4 sm:grid-cols-2";
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-6 text-3xl">{t(p ? "p.edit" : "p.new")}</h1>
      {p && <div className="mb-5"><PropertyImage property={p} className="mb-3 h-52 rounded-card" /><UploadButton images variant="secondary" label={t("p.photo")} onFile={(f) => attempt(() => setPropertyImage(p, f), t("c.saved"))} /></div>}
      <form onSubmit={submit} className="grid gap-5">
        <Card><CardTitle>{t("p.basics")}</CardTitle><div className={grid}>
          <Input wrap="sm:col-span-2" label={t("p.name")} name="name" required maxLength={120} hint={t("p.nameHint")} defaultValue={p?.name} />
          <Input wrap="sm:col-span-2" label={t("p.address")} name="address" maxLength={300} defaultValue={p?.address} />
          <Input label={t("p.municipality")} name="municipality" maxLength={120} defaultValue={p?.municipality} /><CountrySelect value={p?.country} />{amount("size_sqm", t("p.size"))}
        </div></Card>
        <Card><CardTitle>{t("p.ownership")}</CardTitle><div className={grid}>
          <Input label={t("p.percent")} name="ownership_percent" inputMode="decimal" required defaultValue={String(p?.ownership_percent ?? 100).replace(".", ",")} error={errors.ownership_percent} />
          <Select label={t("p.structure")} name="ownership_structure" defaultValue={p?.ownership_structure}>{(["sole", "joint", "company"] as const).map((x) => <option key={x} value={x}>{t(`p.${x}`)}</option>)}</Select>
          <Select label={t("p.rental")} name="rental_status" defaultValue={p?.rental_status}>{(["own_use", "mixed", "rented"] as const).map((x) => <option key={x} value={x}>{t(`p.${x}`)}</option>)}</Select>
        </div></Card>
        <Card><CardTitle>{t("p.value")}</CardTitle><div className={grid}>
          <Input label={t("p.purchaseDate")} name="purchase_date" type="date" defaultValue={p?.purchase_date ?? ""} />{amount("purchase_price", t("p.purchasePrice"))}{amount("market_value", t("p.marketValue"))}
        </div></Card>
        <Card><CardTitle>{t("p.cadastre")}</CardTitle><p className="mt-1 text-muted">{t("p.cadastreHint")}</p><div className={grid}>
          <Input label={t("p.ref")} name="cadastral_reference" maxLength={30} autoCapitalize="characters" defaultValue={p?.cadastral_reference} />{amount("cadastral_value", t("p.cadValue"))}
          <Input label={t("p.revision")} name="cadastral_revision_year" type="number" min={1900} max={2100} defaultValue={p?.cadastral_revision_year ?? ""} />
        </div></Card>
        <Card><CardTitle>{t("p.contacts")}</CardTitle><div className={grid}>
          <Textarea label={t("p.manager")} name="manager_contact" maxLength={500} defaultValue={p?.manager_contact} /><Textarea label={t("p.community")} name="community_contact" maxLength={500} defaultValue={p?.community_contact} />
        </div></Card>
        <div className="flex flex-wrap justify-end gap-2"><Button variant="ghost" onClick={onClose}>{t("c.cancel")}</Button><Button type="submit" size="lg" disabled={busy}>{t("c.save")}</Button></div>
      </form>
      {p && <div className="mt-10 border-t pt-5"><p className="mb-2 text-muted">{t("p.deleteHint")}</p><DeleteButton onDelete={async () => { if (await attempt(async () => { if (p.image_path) await store.removeFile(p.image_path); await remove("properties", p.id); })) onClose(); }} /></div>}
    </div>
  );
}
export default function Wrapped() { return <Suspense><Page /></Suspense>; }
