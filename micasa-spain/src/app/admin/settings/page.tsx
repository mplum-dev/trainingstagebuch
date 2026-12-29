"use client";
import { useState } from "react";
import { CountrySelect } from "@/components/country-select";
import { NewCommunity } from "@/components/community/new-community";
import { InviteDialog, PageHead } from "@/components/community/parts";
import { useToast } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/form";
import { useCommunityData } from "@/lib/community/context";
import { useI18n } from "@/lib/i18n";
import { money } from "@/lib/logic";
import type { MessageKey } from "@/messages";

export default function AdminSettings() {
  const { t, locale } = useI18n();
  const { data, run } = useCommunityData();
  const { attempt } = useToast();
  const [invite, setInvite] = useState<{ token: string; email: string } | null>(null);
  const { community: c, company, metrics } = data, boss = data.role === "company_admin";
  const stamp = new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "short" });
  return (
    <>
      <PageHead title={t("ad.settings")} />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-2">
        <Card><CardTitle className="mb-4">{t("ad.community")}</CardTitle>
          <form key={c.id} className="grid gap-4" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); attempt(() => run((s) => s.update("communities", c.id, { name: String(f.get("name")).trim(), country: String(f.get("country")), municipality: String(f.get("town")).trim(), payment_info: String(f.get("pay")).trim() })), t("c.saved")); }}>
            <Input label={t("ad.communityName")} name="name" defaultValue={c.name} required maxLength={120} /><Input label={t("ad.municipality")} name="town" defaultValue={c.municipality} maxLength={120} /><CountrySelect value={c.country} /><Textarea label={t("cg.payment")} hint={t("cg.paymentHint")} name="pay" rows={4} defaultValue={c.payment_info} maxLength={1000} /><Button type="submit" className="justify-self-start">{t("c.save")}</Button>
          </form>
        </Card>
        {metrics && <Card><CardTitle>{t("cg.metrics")}</CardTitle><dl className="mt-2 divide-y">{(["invited", "activated", "active30", "statements", "reads"] as const).map((k) => <div key={k} className="flex justify-between gap-4 py-3"><dt>{t(`cg.${k}`)}</dt><dd className="num font-semibold">{metrics[k]}</dd></div>)}</dl></Card>}
        {boss && company && <Card><CardTitle className="mb-4">{t("cg.contact")}</CardTitle>
          <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); attempt(() => run((s) => s.saveCompany(company.id, { contact_email: String(f.get("email")).trim(), contact_phone: String(f.get("phone")).trim() })), t("c.saved")); }}>
            <Input label={t("u.email")} name="email" type="email" defaultValue={company.contact_email} maxLength={200} /><Input label={t("cg.phone")} name="phone" type="tel" defaultValue={company.contact_phone} maxLength={60} /><Button type="submit" className="justify-self-start">{t("c.save")}</Button>
          </form></Card>}
        <Card><CardTitle className="mb-4">{t("cg.staff")}</CardTitle>
          <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget), email = String(f.get("email")).trim(); attempt(async () => setInvite({ token: await run((s) => s.inviteStaff(c.id, String(f.get("role")) as "president", email)), email })); }}>
            <Select label={t("cg.role")} name="role">{(boss ? (["community_admin", "president", "company_admin"] as const) : (["president"] as const)).map((r) => <option key={r} value={r}>{t(`cr.${r}`)}</option>)}</Select><Input label={t("u.email")} name="email" type="email" required maxLength={200} /><Button type="submit" className="justify-self-start">{t("u.invite")}</Button>
          </form></Card>
        {boss && <NewCommunity />}
        <Card className="xl:col-span-2"><CardTitle>{t("cg.audit")}</CardTitle><p className="mt-1 text-muted">{t("cg.auditText")}</p>
          <ul className="mt-3 max-h-96 divide-y overflow-y-auto" tabIndex={0} aria-label={t("cg.audit")}>{data.audit.map((a) => <li key={a.id} className="flex flex-wrap justify-between gap-x-4 py-2"><span>{t(`au.${a.entity}` as MessageKey)} {t(`au.${a.action}` as MessageKey)}{a.details?.amount ? `, ${money(a.details.amount, locale)}` : ""}{a.details?.cancel_reason || a.details?.reverse_reason ? `: ${a.details.cancel_reason ?? a.details.reverse_reason}` : ""}</span><span className="num text-sm text-muted">{stamp.format(new Date(a.created_at))}</span></li>)}</ul></Card>
      </div>
      {invite && <InviteDialog {...invite} name={c.name} onClose={() => setInvite(null)} />}
    </>
  );
}
