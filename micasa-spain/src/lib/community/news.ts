import type { Locale } from "@/lib/types";
import type { Announcement, NewsText } from "./types";

/** Text in der gewünschten Sprache, sonst das Original */
export function newsText(a: Announcement, locale: Locale): { text: NewsText; translated: boolean } {
  const own = a.texts[locale], original = a.texts[a.source_locale]!;
  return own?.title && own.body && locale !== a.source_locale ? { text: own, translated: true } : { text: original, translated: false };
}
/** Alle Sprachen untereinander, damit die Verwaltung den Text selbst weiterschicken kann */
export const shareText = (a: Announcement, link: string) =>
  [a.source_locale, ...(["es", "de", "en"] as const).filter((l) => l !== a.source_locale)].map((l) => a.texts[l]).filter((x) => x?.title).map((x) => `${x!.title}\n${x!.body}`).join("\n\n—\n\n") + `\n\n${link}`;
export const LANGUAGE: Record<Locale, string> = { de: "Deutsch", en: "English", es: "Español" };
