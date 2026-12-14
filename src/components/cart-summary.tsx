import Link from "next/link";

import type { CartView } from "@/lib/cart";
import { formatPrice } from "@/lib/product";

/**
 * The totals column.
 *
 * Every number here is derived from the live product rows on this request —
 * there is no stored total to go stale when a price is edited. Sold-out lines
 * contribute nothing, so the subtotal is always one the customer could actually
 * be charged.
 */
export function CartSummary({ cart }: { cart: CartView }) {
  return (
    <aside
      aria-labelledby="summary-heading"
      className="border-line bg-paper-alt lg:sticky lg:top-40 lg:self-start"
    >
      <div className="flex flex-col gap-5 p-6">
        <h2 id="summary-heading" className="text-caps">
          Summary
        </h2>

        <dl className="flex flex-col gap-3">
          <div className="text-body-sm flex items-baseline justify-between gap-4">
            <dt className="text-ink-muted">
              Subtotal ({cart.itemCount === 1 ? "1 item" : `${cart.itemCount} items`})
            </dt>
            <dd className="price">{formatPrice(cart.subtotalCents)}</dd>
          </div>

          {cart.savingsCents > 0 ? (
            <div className="text-body-sm flex items-baseline justify-between gap-4">
              <dt className="text-ink-muted">Savings</dt>
              <dd className="price price-sale">
                −{formatPrice(cart.savingsCents)}
              </dd>
            </div>
          ) : null}

          <div className="text-body-sm flex items-baseline justify-between gap-4">
            <dt className="text-ink-muted">Delivery</dt>
            <dd className="text-ink-muted">Complimentary</dd>
          </div>

          <div className="border-line flex items-baseline justify-between gap-4 border-t pt-3">
            <dt className="text-caps">Total</dt>
            <dd className="price text-base">
              {formatPrice(cart.subtotalCents)}
            </dd>
          </div>
        </dl>

        <Link href="/checkout" className="btn btn-primary btn-block btn-lg">
          Review order
        </Link>
        <p className="field-hint">Sign in to check out. Test payments only.</p>

        <Link href="/" className="link-quiet text-body-sm text-center">
          Continue shopping
        </Link>
      </div>
    </aside>
  );
}
