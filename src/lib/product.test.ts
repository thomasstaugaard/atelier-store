import { describe, expect, test } from "vitest";

import {
  LOW_STOCK_THRESHOLD,
  formatPrice,
  stockLabel,
  stockState,
} from "./product";

/**
 * `src/lib/product.ts` is the only place the storefront decides what a price
 * reads as and what counts as low stock. It has no imports, so these run with no
 * database, no DOM and no mocks.
 *
 * Boundaries are asserted against the exported `LOW_STOCK_THRESHOLD` rather than
 * a literal 5. The threshold is a merchandising decision the module's own comment
 * says should be changeable without a migration; hard-coding it here would turn
 * that change into a false failure.
 */

describe("formatPrice", () => {
  test("renders whole-dollar amounts with a symbol and no decimals", () => {
    expect(formatPrice(18_000)).toBe("$180");
    expect(formatPrice(89_000)).toBe("$890");
  });

  test("groups thousands", () => {
    expect(formatPrice(320_000)).toBe("$3,200");
    expect(formatPrice(1_000_000)).toBe("$10,000");
  });

  test("renders zero as a price, not as blank", () => {
    expect(formatPrice(0)).toBe("$0");
  });

  /**
   * CURRENT BEHAVIOUR, PINNED — NOT AN ENDORSEMENT.
   *
   * `formatPrice` sets `maximumFractionDigits: 0`, so any price that is not a
   * whole number of dollars is rounded for display: $129.50 is shown as $130,
   * and one cent is shown as $0.
   *
   * Every seeded product is a whole dollar amount, so this is latent rather than
   * live, and nothing in the schema keeps it that way — `products_price_cents_positive`
   * requires `price_cents > 0`, not a multiple of 100.
   *
   * These assertions exist to make the behaviour visible and to fail loudly if
   * anyone changes the formatter without deciding to. Thomas approved preserving
   * the current formatting for QA-01; the decision to show cents is tracked as
   * the `test.todo` below and belongs to whoever owns pricing.
   */
  test("rounds sub-dollar precision away (known, pending a product decision)", () => {
    expect(formatPrice(12_950)).toBe("$130");
    expect(formatPrice(12_999)).toBe("$130");
    expect(formatPrice(149)).toBe("$1");
    expect(formatPrice(150)).toBe("$2");
    expect(formatPrice(1)).toBe("$0");
  });

  test.todo(
    "shows two decimals when a price has non-zero cents (pending decision: $129.50, not $130)",
  );
});

describe("stockState", () => {
  test("treats zero as sold out", () => {
    expect(stockState({ stock: 0 })).toBe("sold-out");
  });

  /**
   * Defensive only: `products_stock_non_negative` forbids a negative count in
   * the database. The function still handles it, so the contract is pinned —
   * a negative must never read as purchasable.
   */
  test("treats a negative count as sold out rather than purchasable", () => {
    expect(stockState({ stock: -1 })).toBe("sold-out");
  });

  test("is low stock from one unit up to the threshold inclusive", () => {
    expect(stockState({ stock: 1 })).toBe("low-stock");
    expect(stockState({ stock: LOW_STOCK_THRESHOLD })).toBe("low-stock");
  });

  test("is in stock above the threshold", () => {
    expect(stockState({ stock: LOW_STOCK_THRESHOLD + 1 })).toBe("in-stock");
    expect(stockState({ stock: 48 })).toBe("in-stock");
  });
});

describe("stockLabel", () => {
  test("says sold out at or below zero", () => {
    expect(stockLabel({ stock: 0 })).toBe("Sold out");
    expect(stockLabel({ stock: -1 })).toBe("Sold out");
  });

  test("singularises the last unit instead of counting it", () => {
    expect(stockLabel({ stock: 1 })).toBe("Last one");
  });

  test("counts down from two units to the threshold", () => {
    expect(stockLabel({ stock: 2 })).toBe("Only 2 left");
    expect(stockLabel({ stock: LOW_STOCK_THRESHOLD })).toBe(
      `Only ${LOW_STOCK_THRESHOLD} left`,
    );
  });

  test("stops counting above the threshold", () => {
    expect(stockLabel({ stock: LOW_STOCK_THRESHOLD + 1 })).toBe("In stock");
  });

  /**
   * The label and the state are read separately by the buy column — the state
   * picks the dot colour, the label the text — so a disagreement between them
   * would show a green dot beside "Sold out".
   */
  test("agrees with stockState across the boundaries", () => {
    const expected: Record<number, string> = {
      [-1]: "Sold out",
      0: "Sold out",
      1: "Last one",
      2: "Only 2 left",
      [LOW_STOCK_THRESHOLD]: `Only ${LOW_STOCK_THRESHOLD} left`,
      [LOW_STOCK_THRESHOLD + 1]: "In stock",
    };

    for (const [stock, label] of Object.entries(expected)) {
      const product = { stock: Number(stock) };
      expect(stockLabel(product)).toBe(label);
      expect(stockState(product)).toBe(
        label === "In stock"
          ? "in-stock"
          : label === "Sold out"
            ? "sold-out"
            : "low-stock",
      );
    }
  });
});
