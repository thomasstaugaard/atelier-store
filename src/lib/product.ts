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

export function formatPrice(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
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
