import { translate } from "@/lib/i18n";
import { addDays, date, money } from "@/lib/logic";
import type { Locale } from "@/lib/types";
import { account, cents, type ChargeView } from "./ledger";
import type { Community, CommunityData, Ownership, PaymentReminder, Unit } from "./types";

export type Debtor = { unit: Unit; owners: Ownership[]; names: string; locale: Locale; amount: number; charges: ChargeView[]; /** eine Zahlung ist noch in Prüfung */ review: boolean };
/**
 * Einheiten mit überfälligen Beträgen. Gerechnet wird nur die Zeit der heutigen Eigentümer:
 * Rückstände von Vorbesitzern gehören nicht in eine Nachricht an die neuen.
 */
export function debtors(d: Pick<CommunityData, "units" | "ownerships" | "charges" | "payments">, now: string): Debtor[] {
  return d.units.flatMap((unit) => {
    const owners = d.ownerships.filter((o) => o.unit_id === unit.id && (o.valid_from ?? "") <= now && now <= (o.valid_to ?? "9999"));
    const from = owners.map((o) => o.valid_from ?? "").sort().at(-1) ?? "";
    const charges = account(d.charges.filter((c) => c.unit_id === unit.id && c.due_date >= from), d.payments.filter((p) => p.unit_id === unit.id && p.paid_on >= from), now).charges.filter((c) => c.open > 0 && c.due_date < now);
    if (!charges.length || !owners.length) return [];
    return [{ unit, owners, names: owners.map((o) => o.owner_name).join(", "), locale: owners[0].locale, amount: charges.reduce((s, c) => s + cents(c.open), 0) / 100, charges, review: charges.some((c) => c.status === "review") }];
  }).sort((a, b) => a.unit.label.localeCompare(b.unit.label, undefined, { numeric: true }));
}
/** Feste Vorlage je Sprache, ohne KI. Die Verwaltung kann den Text vor der Freigabe ändern. */
export function buildReminder(d: Debtor, locale: Locale, community: Pick<Community, "name" | "payment_info">, sender: string) {
  const t = (k: Parameters<typeof translate>[1], v?: Record<string, string | number>) => translate(locale, k, v), m = (n: number) => money(n, locale);
  const lines = d.charges.map((c) => t("rm.line", { title: c.title, date: date(c.due_date, locale), amount: m(c.open) })).join("\n");
  return {
    subject: t("rm.subject", { unit: d.unit.label, name: community.name }).slice(0, 200),
    body: [t("rm.hello", { names: d.names }), t("rm.intro", { unit: d.unit.label, name: community.name }), lines, ...(d.charges.length > 1 ? [t("rm.sum", { amount: m(d.amount) })] : []), ...(community.payment_info ? [`${t("rm.pay")}\n${community.payment_info}`] : []), t("rm.already"), `${t("rm.bye")}\n${sender || community.name}`].join("\n\n"),
  };
}
export const PAUSE = 14;
/** Zuletzt erinnert, und ob das weniger als zwei Wochen her ist */
export function lastReminder(list: PaymentReminder[], unit: string, now: string) {
  const at = list.filter((r) => r.unit_id === unit).map((r) => r.released_at.slice(0, 10)).sort().at(-1) ?? null;
  return { at, recent: at !== null && at > addDays(now, -PAUSE) };
}
