"use server";

import { revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { memberOrder, reserveOrder, settleOrder } from "@/db/orders";
import { requireSession } from "@/lib/dal";
import { startTestPayment, stripeClient, testPaymentsConfigured } from "@/lib/stripe";

export async function beginCheckout(form: FormData) {
  const { user } = await requireSession();
  const key = z.string().regex(/^[a-f0-9]{64}$/).safeParse(form.get("quote"));
  if (!key.success || !testPaymentsConfigured()) redirect("/checkout?notice=unavailable");

  let result;
  try {
    result = await reserveOrder(user.id, key.data, startTestPayment);
  } catch {
    redirect("/checkout?notice=unavailable");
  }
  if (result.kind === "pending") redirect(`/account/orders/${result.id}`);
  if (result.kind !== "created") redirect(`/checkout?notice=${result.kind}`);
  revalidateTag("products", { expire: 0 });
  redirect(result.url);
}

// The customer can safely recover if a webhook has been delayed. A URL
// parameter from the return page is never accepted as proof of payment.
export async function managePayment(form: FormData) {
  const { user } = await requireSession();
  const id = z.uuid().safeParse(form.get("order"));
  if (!id.success) redirect("/account");
  const order = await memberOrder(user.id, id.data);
  if (!order) redirect("/account");
  const page = `/account/orders/${order.id}`;
  if (order.status !== "pending") redirect(page);
  let next = page;
  try {
    const stripe = stripeClient();
    let session = await stripe.checkout.sessions.retrieve(order.stripeSessionId);
    if (session.livemode || session.client_reference_id !== order.id) throw new Error();
    if (session.status === "open" && form.get("intent") === "cancel") {
      session = await stripe.checkout.sessions.expire(session.id);
    }
    if (session.status === "open" && session.url) next = session.url;
    else if (await settleOrder(session)) revalidateTag("products", { expire: 0 });
  } catch {
    next = page + "?notice=unavailable";
  }
  redirect(next);
}
