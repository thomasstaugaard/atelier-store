import Link from "next/link";
import { redirect } from "next/navigation";
import { OrderSummary } from "@/components/order-summary";
import { pendingOrder } from "@/db/orders";
import { getCartView } from "@/db/queries/cart";
import { getSessionUserId } from "@/lib/dal";
import { quoteKey } from "@/lib/order";
import { testPaymentsConfigured } from "@/lib/stripe";
import { beginCheckout } from "./actions";

export const instant = false;
export const metadata = { title: "Checkout", robots: { index: false } };

export default async function CheckoutPage({ searchParams }: PageProps<"/checkout">) {
  const userId = await getSessionUserId();
  if (!userId) redirect("/login?checkout=1");
  const pending = await pendingOrder(userId);
  if (pending) redirect(`/account/orders/${pending.id}`);
  const cart = await getCartView();
  if (!cart.lines.length) redirect("/cart");
  const invalid = cart.lines.some(line => line.quantity > line.stock);
  const { notice } = await searchParams;
  const message = invalid ? "Availability has changed. Please adjust your bag."
    : !testPaymentsConfigured() ? "Test payments are not configured. Your bag is saved."
    : notice === "changed" ? "Your bag or prices changed. Review the updated total before continuing."
    : notice === "unsupported" ? "This order is outside the payment limits. Please adjust your bag."
    : notice === "unavailable" ? "Checkout is temporarily unavailable. Please try again."
    : null;

  return (
    <div className="container-prose section-sm">
      <Link href="/cart" className="link-quiet text-body-sm">Back to shopping bag</Link>
      <p className="eyebrow mb-3 mt-10">Test checkout</p>
      <h1 className="text-display-md">Review your order</h1>
      {invalid ? null : <OrderSummary lines={cart.lines} total={cart.subtotalCents} />}
      {message && <p className="text-body-sm my-5" role="status">{message}</p>}
      {!invalid && testPaymentsConfigured() && (
        <form action={beginCheckout}>
          <input type="hidden" name="quote" value={quoteKey(cart.lines)} />
          <button type="submit" className="btn btn-primary btn-block btn-lg">Continue to Stripe</button>
          <p className="field-hint mt-3">Test cards only. No charges or shipments. Items are held for one hour.</p>
        </form>
      )}
    </div>
  );
}
