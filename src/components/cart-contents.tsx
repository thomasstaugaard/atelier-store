import Link from "next/link";

import { emptyBag } from "@/app/cart/actions";
import { getCartView } from "@/db/queries/cart";

import { CartLineItem } from "./cart-line-item";
import { CartSummary } from "./cart-summary";

/**
 * The bag itself, in whichever of its two states applies.
 *
 * A Server Component: it resolves the bag from the session and the httpOnly
 * cookie, prices every line from the live `products` row, and sends the browser
 * only what it needs to draw. Both reads are request reads, so the page renders
 * this inside `<Suspense>`.
 */
export async function CartContents() {
  const cart = await getCartView();

  if (cart.lines.length === 0) {
    return (
      <div className="border-line border-t py-16 text-center">
        <h2 className="text-display-sm">Your bag is empty</h2>
        <p className="text-body-sm text-ink-muted mx-auto mt-4 max-w-measure">
          Pieces you add are kept here for thirty days, and follow you across
          devices once you are signed in.
        </p>
        <Link href="/" className="btn btn-primary btn-lg mt-8">
          Browse the collection
        </Link>
      </div>
    );
  }

  return (
    <div className="gap-grid grid grid-cols-1 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-12">
      <section aria-labelledby="lines-heading">
        <h2 id="lines-heading" className="sr-only">
          Pieces in your bag
        </h2>

        <ul className="border-line border-t">
          {cart.lines.map((line) => (
            <CartLineItem key={line.id} line={line} />
          ))}
        </ul>

        <form action={emptyBag} className="mt-6">
          <button type="submit" className="btn btn-ghost btn-sm -ml-3">
            Empty bag
          </button>
        </form>
      </section>

      <CartSummary cart={cart} />
    </div>
  );
}

/**
 * Streaming placeholder. Reserves the shape of a two-line bag so the page does
 * not jump when the rows land, and says nothing a screen reader has to hear —
 * the heading above the boundary already names the region.
 */
export function CartContentsFallback() {
  return (
    <div
      aria-hidden
      className="gap-grid grid grid-cols-1 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-12"
    >
      <div className="border-line border-t">
        {[0, 1].map((row) => (
          <div
            key={row}
            className="border-line grid grid-cols-[5rem_minmax(0,1fr)] gap-4 border-b py-6 sm:grid-cols-[6rem_minmax(0,1fr)] sm:gap-6"
          >
            <div className="aspect-product" />
            <div className="flex flex-col gap-3">
              <div className="bg-paper-inset h-3 w-24" />
              <div className="bg-paper-inset h-3 w-40" />
              <div className="bg-paper-inset h-8 w-28" />
            </div>
          </div>
        ))}
      </div>
      <div className="bg-paper-alt h-72" />
    </div>
  );
}
