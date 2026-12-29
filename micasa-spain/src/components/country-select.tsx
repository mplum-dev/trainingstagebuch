"use client";
import { Select } from "@/components/ui/form";
import { countryList } from "@/lib/countries";
import { useI18n } from "@/lib/i18n";

export function CountrySelect({ value }: { value?: string }) {
  const { t, locale } = useI18n();
  return <Select label={t("c.country")} name="country" required defaultValue={value ?? ""}><option value="" disabled>{t("i.choose")}</option>{countryList(locale).map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</Select>;
}
