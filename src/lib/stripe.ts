import Stripe from "stripe";
import type { StartPayment } from "@/db/orders";
import { currency } from "./product";
import { env } from "./env";

export function testPaymentsConfigured() {
  return Boolean(process.env.STRIPE_SECRET_KEY?.startsWith("sk_test_") &&
    process.env.STRIPE_WEBHOOK_SECRET?.startsWith("whsec_"));
}

export function stripeClient() {
  if (!testPaymentsConfigured()) throw new Error("Stripe test configuration required");
  return new Stripe(process.env.STRIPE_SECRET_KEY!, { timeout: 5000, maxNetworkRetries: 0 });
}

export const startTestPayment: StartPayment = async (id, lines) => {
  const orderUrl = new URL(`/account/orders/${id}`, env.appUrl).href;
  return stripeClient().checkout.sessions.create({
    mode: "payment",
    allowed_payment_method_types: ["card"],
    client_reference_id: id,
    success_url: orderUrl,
    cancel_url: orderUrl,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    line_items: lines.map(line => ({
      price_data: {
        currency: currency.toLowerCase(),
        product_data: { name: line.name },
        unit_amount: line.unitPriceCents,
      },
      quantity: line.quantity,
    })),
  }, { idempotencyKey: id });
};

export function verifiedEvent(raw: string, signature: string) {
  const event = stripeClient().webhooks.constructEvent(raw, signature, process.env.STRIPE_WEBHOOK_SECRET!);
  if (event.livemode) throw new Error("Test events only");
  return event;
}
