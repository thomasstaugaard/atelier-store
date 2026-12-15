/**
 * Presentation rules for a product. Pure functions of a row — no database, no
 * React — so they stay usable from a server component, a client component or a
 * future admin screen.
 *
 * Availability is derived here rather than stored. The database holds a single
 * number; what counts as "low" is a merchandising decision that should be
 * changeable without a migration.
 */

export const currency = "USD";

/**
 * Below this many units the buy column stops saying "In stock" and starts
 * counting down. Low enough to stay credible, high enough to be useful.
 */
export const LOW_STOCK_THRESHOLD = 5;

/** What the buy column tells the customer about availability. */
export type StockState = "in-stock" | "low-stock" | "sold-out";

/** Narrow on purpose: anything carrying a stock count can be passed in. */
type HasStock = { stock: number };

/**
 * A price, with cents only when there are any.
 *
 * `$180`, not `$180.00`: the storefront's typography treats a whole-dollar
 * price as one unbroken number, and that stays. But a price that is not a whole
 * number of dollars is shown in full — rounding `$12.99` to `$13` on a card and
 * charging `$12.99` at checkout is a lie about the price, and nothing in the
 * schema keeps prices whole (`products_price_cents_positive` requires only that
 * they are positive). Admin can now set any amount, so this is no longer
 * latent.
 *
 * `src/lib/order.ts`'s `exactPrice` is still the one to use where cents must
 * always show — an order, an invoice, the admin tables.
 */
export function formatPrice(cents: number): string {
  const digits = cents % 100 === 0 ? 0 : 2;

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(cents / 100);
}

export function stockState({ stock }: HasStock): StockState {
  if (stock <= 0) return "sold-out";
  if (stock <= LOW_STOCK_THRESHOLD) return "low-stock";
  return "in-stock";
}

/** Short enough to sit on one line next to the price. */
export function stockLabel(product: HasStock): string {
  switch (stockState(product)) {
    case "sold-out":
      return "Sold out";
    case "low-stock":
      return product.stock === 1 ? "Last one" : `Only ${product.stock} left`;
    case "in-stock":
      return "In stock";
  }
}
