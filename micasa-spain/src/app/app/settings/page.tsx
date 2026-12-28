"use client";
import { useTheme } from "next-themes";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { DeleteButton } from "@/components/delete-button";
import { PlanCards } from "@/components/plan-cards";
import { useToast } from "@/components/toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select, SwitchRow } from "@/components/ui/form";
import { useData } from "@/lib/data";
import { useI18n } from "@/lib/i18n";
import { PLANS } from "@/lib/plans";
import { supabase } from "@/lib/store/supabase";
import { COUNTRIES } from "@/lib/tax/rules";
import type { Locale, Plan } from "@/lib/types";
import { download, fileSize } from "@/lib/utils";

function SettingsPage() {
  const { t, locale, setLocale } = useI18n();
  const { snap, store, saveProfile, signOut } = useData();
  const { attempt } = useToast();
  const { theme, setTheme } = useTheme();
  const router = useRouter();
  const success = useSearchParams().get("billing") === "success";
  const { profile, plan } = snap, live = store.mode === "live";
  const names = new Intl.DisplayNames([locale], { type: "region" });
  const used = snap.documents.reduce((n, d) => n + d.size_bytes, 0);
  const go = (p: Plan) => attempt(async () => { location.href = plan !== "free" ? await store.portal() : await store.checkout(p as Exclude<Plan, "free">); });

  return (
    <div className="mx-auto grid max-w-4xl gap-5">
      <h1 className="text-3xl">{t("nav.settings")}</h1>
      {success && <p role="status" className="rounded-card bg-tint p-4 text-green">{t("s.billingSuccess")}</p>}
      <Card>
        <CardTitle>{t("s.look")}</CardTitle>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Select label={t("s.language")} value={locale} onChange={(e) => { const l = e.target.value as Locale; setLocale(l); attempt(() => saveProfile({ locale: l })); }}><option value="de">Deutsch</option><option value="en">English</option><option value="es">Español</option></Select>
          <Select label={t("s.theme")} value={theme ?? "system"} onChange={(e) => setTheme(e.target.value)}><option value="system">{t("s.system")}</option><option value="light">{t("s.light")}</option><option value="dark">{t("s.dark")}</option></Select>
        </div>
      </Card>
      <Card>
        <CardTitle>{t("s.account")}</CardTitle>
        <form className="mt-4 grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); attempt(() => saveProfile({ full_name: String(f.get("name")).trim(), tax_country: String(f.get("country")) }), t("c.saved")); }}>
          <Input label={t("s.name")} name="name" maxLength={120} autoComplete="name" defaultValue={profile.full_name} />
          <Select label={t("s.country")} name="country" defaultValue={profile.tax_country}>{["ES", ...COUNTRIES].map((c) => ({ c, n: names.of(c) ?? c })).sort((a, b) => a.n.localeCompare(b.n, locale)).map(({ c, n }) => <option key={c} value={c}>{n}</option>)}</Select>
          <Button type="submit" variant="secondary" className="justify-self-start">{t("c.save")}</Button>
        </form>
        <div className="mt-4 border-t pt-2"><SwitchRow label={t("s.reminders")} text={t("s.remindersText")} checked={profile.email_reminders && PLANS[plan].emailReminders} disabled={!live || !PLANS[plan].emailReminders} onChange={(v) => attempt(() => saveProfile({ email_reminders: v }))} /></div>
      </Card>
      {live && <Security />}
      <Card>
        <CardTitle>{t("s.privacy")}</CardTitle>
        <SwitchRow label={t("s.ai")} text={t("s.aiText")} checked={Boolean(profile.ai_consent_at)} disabled={!live} onChange={(v) => attempt(() => saveProfile({ ai_consent_at: v ? new Date().toISOString() : null }))} />
        {live && <Select wrap="max-w-sm py-3" label={t("s.retention")} hint={t("s.retentionText")} value={profile.retention_months ?? ""} onChange={(e) => attempt(() => saveProfile({ retention_months: Number(e.target.value) || null }), t("c.saved"))}><option value="">{t("s.never")}</option>{[5, 7, 10].map((n) => <option key={n} value={n * 12}>{t("s.years", { n })}</option>)}</Select>}
        <div className="py-3"><Button variant="secondary" onClick={() => download("micasa-daten.json", JSON.stringify({ exported_at: new Date().toISOString(), ...snap }, null, 2), "application/json")}>{t("s.export")}</Button><p className="mt-2 text-sm text-muted">{t("s.exportText")}</p></div>
        <div className="border-t pt-4"><p className="mb-2 text-sm text-muted">{t(live ? "s.deleteText" : "s.resetText")}</p><DeleteButton label={t(live ? "s.delete" : "s.resetDemo")} onDelete={() => attempt(async () => { await store.deleteAccount(); if (live) router.replace("/"); else location.reload(); })} /></div>
      </Card>
      <section>
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-2xl">{t("s.plan")}</h2><p className="num text-muted">{t("s.storage", { used: fileSize(used, locale), max: fileSize(PLANS[plan].storageBytes, locale) })}</p></div>
        <PlanCards current={plan} action={live ? (p) => p !== "free" && <Button className="w-full" variant="secondary" onClick={() => go(p)}>{t("plan.choose", { plan: t(`plan.${p}`) })}</Button> : undefined} />
        {live && plan !== "free" && <Button variant="outline" className="mt-4" onClick={() => go(plan)}>{t("s.manage")}</Button>}
      </section>
      <Button variant="outline" className="justify-self-start" onClick={async () => { await signOut(); router.replace("/"); }}>{t(live ? "s.signOut" : "demo.exit")}</Button>
    </div>
  );
}

function Security() {
  const { t } = useI18n();
  const { attempt } = useToast();
  const [factor, setFactor] = useState<string | null | undefined>(undefined);
  const [setup, setSetup] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [error, setError] = useState("");
  const mfa = supabase().auth.mfa;
  const refresh = async () => { const { data } = await mfa.listFactors(); setFactor(data?.totp[0]?.id ?? null); };
  // eslint-disable-next-line react-hooks/exhaustive-deps, react-hooks/set-state-in-effect -- einmal beim Öffnen laden
  useEffect(() => { refresh(); }, []);
  const begin = () => attempt(async () => {
    // Abgebrochene Einrichtungen aufräumen, sonst lehnt Supabase eine neue ab.
    const { data: list } = await mfa.listFactors();
    for (const f of list?.all ?? []) if (f.status === "unverified") await mfa.unenroll({ factorId: f.id });
    const { data, error } = await mfa.enroll({ factorType: "totp", issuer: "MiCasa Spain" });
    if (error) throw error;
    setSetup({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
  });
  return (
    <Card>
      <CardTitle>{t("s.security")}</CardTitle>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
        <div className="max-w-md"><p className="flex items-center gap-2 font-medium">{t("s.mfa")}{factor && <Badge tone="good">{t("s.mfaOn")}</Badge>}</p><p className="text-sm text-muted">{t("s.mfaText")}</p></div>
        {factor === null && <Button variant="secondary" onClick={begin}>{t("s.mfaSetup")}</Button>}
        {factor && <DeleteButton label={t("s.mfaOff")} onDelete={() => attempt(async () => { const { error } = await mfa.unenroll({ factorId: factor }); if (error) throw error; await refresh(); })} />}
      </div>
      <Dialog open={Boolean(setup)} onClose={() => setSetup(null)} title={t("s.mfa")} text={t("s.mfaScan")}>
        {setup && <form className="grid gap-4" onSubmit={async (e) => {
          e.preventDefault();
          const { error } = await mfa.challengeAndVerify({ factorId: setup.id, code: String(new FormData(e.currentTarget).get("code")).replace(/\s/g, "") });
          if (error) return setError(t("s.mfaWrong"));
          setSetup(null); setError(""); await refresh();
        }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- Data-URL aus der Anmeldung */}
          <img src={setup.qr} alt="" className="mx-auto size-48 rounded-lg bg-white p-2" /><code className="break-all text-center" data-testid="mfa-secret">{setup.secret}</code>
          <Input label={t("s.mfaCode")} name="code" inputMode="numeric" autoComplete="one-time-code" required error={error || undefined} /><Button type="submit">{t("s.mfaSetup")}</Button>
        </form>}
      </Dialog>
    </Card>
  );
}
export default function Page() { return <Suspense><SettingsPage /></Suspense>; }
