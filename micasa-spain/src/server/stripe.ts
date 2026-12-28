import "server-only";
import Stripe from "stripe";
import type { Plan } from "@/lib/types";
import { ApiError, need } from "./supabase";

/** Bis zur ausdrücklichen Freigabe nur Testschlüssel: Echte Zahlungen müssen bewusst eingeschaltet werden. */
export function stripeClient() {
  const key = need("STRIPE_SECRET_KEY");
  if (!/^(sk|rk)_test_/.test(key) && process.env.STRIPE_ALLOW_LIVE !== "true") throw new ApiError(503, "stripe_live_blocked");
  return new Stripe(key);
}
export const priceFor = (plan: Exclude<Plan, "free">) => need(plan === "premium" ? "STRIPE_PRICE_PREMIUM" : "STRIPE_PRICE_PREMIUM_PLUS");
export const planForPrice = (price?: string): Plan =>
  price && price === process.env.STRIPE_PRICE_PREMIUM ? "premium" : price && price === process.env.STRIPE_PRICE_PREMIUM_PLUS ? "premium_plus" : "free";
export const appUrl = () => need("NEXT_PUBLIC_APP_URL").replace(/\/$/, "");
