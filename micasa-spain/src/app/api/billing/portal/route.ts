import { appUrl, stripeClient } from "@/server/stripe";
import { ApiError, handle, requireUser } from "@/server/supabase";

export const POST = handle(async (req) => {
  const { db, userId } = await requireUser(req);
  const { data } = await db.from("subscriptions").select("stripe_customer_id").eq("user_id", userId).single();
  if (!data?.stripe_customer_id) throw new ApiError(404, "no_customer");
  const session = await stripeClient().billingPortal.sessions.create({ customer: data.stripe_customer_id, return_url: `${appUrl()}/app/settings` });
  return Response.json({ url: session.url });
});
