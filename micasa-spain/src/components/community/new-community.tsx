"use client";
import { useToast } from "@/components/toast";
import { CountrySelect } from "@/components/country-select";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/form";
import { useCommunity } from "@/lib/community/context";
import { useI18n } from "@/lib/i18n";

export function NewCommunity() {
  const { t } = useI18n();
  const { access, run } = useCommunity();
  const { attempt } = useToast();
  if (!access.companies.length) return null;
  return (
    <Card>
      <CardTitle className="mb-4">{t("ad.newCommunity")}</CardTitle>
      <form className="grid gap-4" onSubmit={(e) => {
        e.preventDefault(); const f = new FormData(e.currentTarget), id = crypto.randomUUID();
        attempt(async () => { await run((s) => s.insert("communities", [{ id, company_id: access.companies[0].id, name: String(f.get("name")), municipality: String(f.get("town")), country: String(f.get("country")) }]), id); }, t("c.saved"));
      }}>
        <Input label={t("ad.communityName")} name="name" required maxLength={120} /><Input label={t("ad.municipality")} name="town" maxLength={120} /><CountrySelect />
        <Button type="submit" className="justify-self-start">{t("ad.newCommunity")}</Button>
      </form>
    </Card>
  );
}
