import { revalidateTag } from "next/cache";
import { settleOrder } from "@/db/orders";
import { verifiedEvent, testPaymentsConfigured } from "@/lib/stripe";

export async function POST(request: Request) {
  if (!testPaymentsConfigured()) return new Response(null, { status: 503 });
  let event;
  try {
    event = verifiedEvent(await request.text(), request.headers.get("stripe-signature") ?? "");
  } catch {
    return new Response(null, { status: 400 });
  }
  if (event.type === "checkout.session.completed" || event.type === "checkout.session.expired") {
    try {
      if (await settleOrder(event.data.object)) revalidateTag("products", { expire: 0 });
    } catch {
      return new Response(null, { status: 500 });
    }
  }
  return Response.json({ received: true });
}
