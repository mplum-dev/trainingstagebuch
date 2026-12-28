import type Stripe from "stripe";
import { planForPrice, stripeClient } from "@/server/stripe";
import { ApiError, adminClient, handle, need } from "@/server/supabase";

export const POST = handle(async (req) => {
  const stripe = stripeClient();
  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(await req.text(), req.headers.get("stripe-signature") ?? "", need("STRIPE_WEBHOOK_SECRET"));
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(400, "bad_signature");
  }
  if (event.type.startsWith("customer.subscription.")) {
    // Ereignisse können doppelt oder verdreht ankommen. Deshalb zählt immer der aktuelle Stand bei Stripe.
    const sub = await stripe.subscriptions.retrieve((event.data.object as Stripe.Subscription).id);
    const item = sub.items.data[0];
    const live = ["active", "trialing", "past_due"].includes(sub.status);
    const { error } = await adminClient().from("subscriptions").update({
      plan: live ? planForPrice(item?.price.id) : "free",
      status: sub.status,
      stripe_subscription_id: live ? sub.id : null,
      current_period_end: item?.current_period_end ? new Date(item.current_period_end * 1000).toISOString() : null,
      updated_at: new Date().toISOString(),
    }).eq("stripe_customer_id", typeof sub.customer === "string" ? sub.customer : sub.customer.id);
    if (error) throw error;
  }
  return Response.json({ received: true });
});
