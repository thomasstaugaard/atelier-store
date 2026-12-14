import "server-only";

import { and, eq } from "drizzle-orm";
import { cache } from "react";

import { db } from "@/db";
import { activeGuestCart } from "@/db/guest-cart";
import { cartItems, carts, productImages } from "@/db/schema";
import { EMPTY_CART, summariseCart, toCartLine, type CartView } from "@/lib/cart";
import { readCartToken } from "@/lib/cart-session";
import { getOptionalUser } from "@/lib/dal";

/**
 * Read side of the shopping bag.
 *
 * Deliberately **not** `use cache`, unlike `src/db/queries/catalog.ts`. Two
 * reasons, and both matter:
 *
 *   Freshness   stock and price are read from `products` in the same query as
 *               the lines, uncached, because a bag has to be read-your-writes
 *               and because an hours-old stock number would let the page
 *               promise something that is gone.
 *   Correctness a bag is per visitor. A shared server cache keyed on nothing
 *               request-scoped would hand one shopper another's bag; and a
 *               `use cache: private` entry contributes its `stale` time to the
 *               route's client cache, which would show a stale count straight
 *               after an add.
 *
 * React's `cache()` gives the per-request dedupe that is actually wanted: the
 * header badge and the page body both call `getCartView()` on the same request
 * and the database is queried once. Every caller must therefore sit inside a
 * `<Suspense>` boundary — `cookies()` and the session are both request reads.
 *
 * A read never writes. No bag row and no cookie are created here, so a crawler,
 * a prefetch or a bot creates nothing.
 */

/**
 * The bag this visitor can see: a member's active bag, otherwise the active
 * unclaimed bag the cookie's token names.
 *
 * Resolution order matters. A signed-in customer looks at their own bag even
 * while a stale guest cookie is still in the jar — that cookie is cleared by
 * the merge, and until it is, the member bag is the one that counts.
 */
async function findVisibleCartId(
  userId: string | null,
  token: string | null,
): Promise<string | null> {
  if (userId) {
    const row = await db.query.carts.findFirst({
      columns: { id: true },
      where: and(eq(carts.userId, userId), eq(carts.status, "active")),
    });

    if (row) return row.id;

    return null;
  }

  if (!token) return null;

  const row = await db.query.carts.findFirst({
    columns: { id: true },
    where: activeGuestCart(token),
  });

  return row?.id ?? null;
}

/**
 * The bag, as the page and the badge render it: lines priced from the live
 * product row, totals derived, and a notice per line that needs one.
 */
export const getCartView = cache(async function getCartView(): Promise<CartView> {
  const [user, token] = await Promise.all([getOptionalUser(), readCartToken()]);

  const cartId = await findVisibleCartId(user?.id ?? null, token);

  if (!cartId) return EMPTY_CART;

  const rows = await db.query.cartItems.findMany({
    columns: { id: true, quantity: true, addedUnitPriceCents: true },
    where: eq(cartItems.cartId, cartId),
    with: {
      product: {
        columns: {
          id: true,
          slug: true,
          name: true,
          priceCents: true,
          compareAtPriceCents: true,
          stock: true,
        },
        with: {
          category: { columns: { name: true } },
          // Position 0 is the frame the grid shows; the bag shows the same one.
          images: {
            columns: { url: true, alt: true },
            orderBy: [productImages.position],
            limit: 1,
          },
        },
      },
    },
    // Oldest line first, so adding something does not reshuffle the bag.
    orderBy: [cartItems.createdAt, cartItems.id],
  });

  return summariseCart(cartId, rows.map(toCartLine));
});

/**
 * What the header badge shows. Backed by the same request-deduped query, so the
 * badge and the page cost one round trip between them rather than two.
 */
export async function getCartCount(): Promise<number> {
  const { itemCount } = await getCartView();

  return itemCount;
}
