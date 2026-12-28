import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PLANS } from "@/lib/plans";
import { date, dueReminders, money } from "@/lib/logic";
import type { Locale, Plan, Task } from "@/lib/types";

export type Mail = { to: string; subject: string; text: string };

const COPY: Record<Locale, { subject: (n: number) => string; intro: string; outro: string }> = {
  de: { subject: (n) => (n === 1 ? "Eine Frist steht an" : `${n} Fristen stehen an`), intro: "Guten Tag,\n\ndiese Aufgaben sind bald fällig:", outro: "Alle Einzelheiten finden Sie in der App:" },
  en: { subject: (n) => (n === 1 ? "A deadline is coming up" : `${n} deadlines are coming up`), intro: "Hello,\n\nthese tasks are due soon:", outro: "See the details in the app:" },
  es: { subject: (n) => (n === 1 ? "Se acerca un plazo" : `Se acercan ${n} plazos`), intro: "Hola:\n\nEstas tareas vencen pronto:", outro: "Consulte los detalles en la aplicación:" },
};

export function buildMail(to: string, locale: Locale, tasks: Task[], url: string): Mail {
  const c = COPY[locale];
  const lines = tasks.map((t) => `- ${date(t.due_date!, locale)}: ${t.title.replace(/\s+/g, " ")}${t.amount ? ` (${money(t.amount, locale)})` : ""}`);
  return { to, subject: `MiCasa Spain: ${c.subject(tasks.length)}`, text: `${c.intro}\n\n${lines.join("\n")}\n\n${c.outro}\n${url}/app/tasks` };
}

/** Einmal je Aufgabe erinnern. Markiert wird erst nach erfolgreichem Versand. */
export async function sendReminders(admin: SupabaseClient, today: string, url: string, send: (m: Mail) => Promise<void>) {
  const { data: profiles, error } = await admin.from("profiles").select("id, locale").eq("email_reminders", true);
  if (error) throw error;
  let sent = 0, failed = 0;
  for (const p of profiles as { id: string; locale: Locale }[]) {
    try {
      const { data: sub } = await admin.from("subscriptions").select("plan, status").eq("user_id", p.id).single();
      const plan: Plan = sub && ["active", "trialing", "past_due"].includes(sub.status) ? sub.plan : "free";
      if (!PLANS[plan].emailReminders) continue;
      const { data: tasks } = await admin.from("tasks").select("*").eq("user_id", p.id).is("done_at", null).is("email_reminded_at", null).not("due_date", "is", null);
      const due = dueReminders((tasks ?? []) as Task[], today);
      if (!due.length) continue;
      const { data: user } = await admin.auth.admin.getUserById(p.id);
      if (!user.user?.email) continue;
      await send(buildMail(user.user.email, p.locale, due, url));
      await admin.from("tasks").update({ email_reminded_at: new Date().toISOString() }).in("id", due.map((t) => t.id));
      sent++;
    } catch { failed++; }
  }
  return { sent, failed };
}

/** Aufbewahrungsfrist des Nutzers. Steuernachweise bleiben, bis sie jemand von Hand löscht. */
export async function applyRetention(admin: SupabaseClient, now = new Date()) {
  const { data: profiles, error } = await admin.from("profiles").select("id, retention_months").not("retention_months", "is", null);
  if (error) throw error;
  let removed = 0;
  for (const p of profiles as { id: string; retention_months: number }[]) {
    const limit = new Date(now); limit.setUTCMonth(limit.getUTCMonth() - p.retention_months);
    const { data: docs } = await admin.from("documents").select("id, file_path").eq("user_id", p.id).lt("created_at", limit.toISOString());
    const { data: proofs } = await admin.from("tax_declarations").select("proof_document_id, input").eq("user_id", p.id);
    const keep = new Set(proofs?.flatMap((x) => [x.proof_document_id, x.input?.filing?.own?.proof, x.input?.filing?.rental?.proof]));
    const old = (docs ?? []).filter((d) => !keep.has(d.id));
    if (!old.length) continue;
    const { error: fileError } = await admin.storage.from("documents").remove(old.map((d) => d.file_path));
    if (fileError) continue;
    await admin.from("documents").delete().in("id", old.map((d) => d.id));
    removed += old.length;
  }
  return removed;
}
