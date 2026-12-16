import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { managePayment } from "@/app/checkout/actions";
import { OrderSummary } from "@/components/order-summary";
import { memberOrder } from "@/db/orders";
import { requireSession } from "@/lib/dal";

export const instant = false;
export const metadata = { title: "Test order", robots: { index: false } };

export default async function OrderPage({ params, searchParams }: PageProps<"/account/orders/[id]">) {
  const { user } = await requireSession();
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const order = await memberOrder(user.id, id.data);
  if (!order) notFound();
  const title = { pending: "Awaiting payment", paid: "Payment confirmed", expired: "Reservation released" };
  return (
    <div className="container-prose section-sm">
      <Link className="link-quiet text-body-sm" href="/account">My account</Link>
      <p className="eyebrow mb-3 mt-10">Test order · {order.id.slice(0, 8)}</p>
      <h1 className="text-display-md">{title[order.status]}</h1>
      <OrderSummary lines={order.lines} total={order.totalCents} />
      {order.status === "pending" && (
        <form action={managePayment} className="flex flex-col gap-4">
          <input type="hidden" name="order" value={order.id} />
          {(await searchParams).notice === "unavailable" && (
            <p role="alert">We could not confirm the payment status. Please try again.</p>
          )}
          <p className="text-body-sm text-ink-muted">
            Already completed test checkout? Check your payment status before trying again.
          </p>
          <button className="btn btn-primary btn-block" name="intent" value="resume">Check or resume payment</button>
          <button className="btn btn-outline btn-block" name="intent" value="cancel">Cancel reservation</button>
        </form>
      )}
      <Link href="/cart" className="link-quiet mt-6 inline-block">Return to bag</Link>
    </div>
  );
}
