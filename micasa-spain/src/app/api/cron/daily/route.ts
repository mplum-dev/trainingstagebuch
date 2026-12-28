import { createHash, timingSafeEqual } from "node:crypto";
import { applyRetention, sendReminders, type Mail } from "@/server/daily";
import { appUrl } from "@/server/stripe";
import { ApiError, adminClient, handle, need } from "@/server/supabase";

export const maxDuration = 300;
const hash = (s: string) => createHash("sha256").update(s).digest();

async function sendWithResend(m: Mail) {
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${need("RESEND_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: need("EMAIL_FROM"), to: [m.to], subject: m.subject, text: m.text }),
  });
  if (!r.ok) throw new Error(`mail_${r.status}`);
}

export const GET = handle(async (req) => {
  if (!timingSafeEqual(hash(req.headers.get("authorization") ?? ""), hash(`Bearer ${need("CRON_SECRET")}`))) throw new ApiError(401, "unauthorized");
  const admin = adminClient();
  const removed = await applyRetention(admin);
  const mail = process.env.RESEND_API_KEY
    ? await sendReminders(admin, new Date().toISOString().slice(0, 10), appUrl(), sendWithResend)
    : "not_configured";
  return Response.json({ removed, mail });
});
