import type { Locale } from "./types";

/** Länder mit Euro. Alle Beträge in der App sind in Euro, andere Währungen gibt es noch nicht. */
export const COUNTRIES = ["AT", "BE", "CY", "DE", "ES", "FR", "GR", "HR", "IE", "IT", "LU", "MT", "NL", "PT", "SI"] as const;
export const countryName = (code: string, locale: Locale) => new Intl.DisplayNames([locale], { type: "region" }).of(code) ?? code;
export const countryList = (locale: Locale) => COUNTRIES.map((code) => ({ code, name: countryName(code, locale) })).sort((a, b) => a.name.localeCompare(b.name, locale));
