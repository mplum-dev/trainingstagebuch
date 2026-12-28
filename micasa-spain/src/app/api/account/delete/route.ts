import { stripeClient } from "@/server/stripe";
import { ApiError, adminClient, handle, requireUser } from "@/server/supabase";

/** Löscht Abo, Dateien und Konto. Die Tabellen räumt die Datenbank per "on delete cascade" auf. */
export const POST = handle(async (req) => {
  const { userId } = await requireUser(req);
  const { confirm } = (await req.json().catch(() => ({}))) as { confirm?: string };
  if (confirm !== "DELETE") throw new ApiError(400, "bad_request");
  const admin = adminClient();
  const { data: sub } = await admin.from("subscriptions").select("stripe_subscription_id").eq("user_id", userId).maybeSingle();
  if (sub?.stripe_subscription_id) await stripeClient().subscriptions.cancel(sub.stripe_subscription_id);
  for (;;) {
    const { data, error } = await admin.storage.from("documents").list(userId, { limit: 100 });
    if (error) throw error;
    if (!data.length) break;
    const { error: removeError } = await admin.storage.from("documents").remove(data.map((f) => `${userId}/${f.name}`));
    if (removeError) throw removeError;
  }
  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) throw error;
  return Response.json({ deleted: true });
});
