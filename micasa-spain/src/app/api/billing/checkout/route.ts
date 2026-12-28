import { z } from "zod";
import { appUrl, priceFor, stripeClient } from "@/server/stripe";
import { ApiError, adminClient, handle, requireUser } from "@/server/supabase";

export const POST = handle(async (req) => {
  const { userId, email } = await requireUser(req);
  const parsed = z.object({ plan: z.enum(["premium", "premium_plus"]) }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "bad_request");
  const stripe = stripeClient();
  const admin = adminClient();
  const { data: sub } = await admin.from("subscriptions").select("stripe_customer_id, stripe_subscription_id, plan").eq("user_id", userId).single();
  // Ein zweites Abo wäre eine doppelte Abbuchung. Wechsel laufen über das Kundenportal.
  if (sub?.stripe_subscription_id && sub.plan !== "free") throw new ApiError(409, "already_subscribed");
  let customer = sub?.stripe_customer_id as string | null | undefined;
  if (!customer) {
    customer = (await stripe.customers.create({ email, metadata: { user_id: userId } }, { idempotencyKey: `customer-${userId}` })).id;
    const { error } = await admin.from("subscriptions").update({ stripe_customer_id: customer }).eq("user_id", userId);
    if (error) throw error;
  }
  const session = await stripe.checkout.sessions.create({
    mode: "subscription", customer, line_items: [{ price: priceFor(parsed.data.plan), quantity: 1 }],
    subscription_data: { metadata: { user_id: userId } },
    success_url: `${appUrl()}/app/settings?billing=success`, cancel_url: `${appUrl()}/app/settings`,
  });
  return Response.json({ url: session.url });
});
