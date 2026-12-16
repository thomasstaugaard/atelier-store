import { expect, test } from "vitest";

import {
  MAX_LINE_QUANTITY,
  cartLockKey,
  headroom,
  summariseCart,
  toCartLine,
  tokenLockKey,
  userLockKey,
  type CartLineInput,
} from "./cart";

/**
 * The bag's arithmetic, tested without a database.
 *
 * Everything here is a pure function of rows, which is the point of keeping it
 * in `src/lib/cart.ts`: the rules about what a sold-out line contributes to a
 * subtotal are checkable without a migration, a seed or a session. The
 * database-backed behaviour — ownership, clamping, the merge — is in
 * `src/db/mutations/cart.integration.test.ts`.
 */

function makeLineInput(
  overrides: {
    quantity?: number;
    addedUnitPriceCents?: number;
    priceCents?: number;
    compareAtPriceCents?: number | null;
    stock?: number;
  } = {},
): CartLineInput {
  const priceCents = overrides.priceCents ?? 20_000;

  return {
    id: "item-1",
    quantity: overrides.quantity ?? 1,
    addedUnitPriceCents: overrides.addedUnitPriceCents ?? priceCents,
    product: {
      id: "product-1",
      slug: "fringed-knit-poncho",
      name: "Fringed Knit Poncho",
      priceCents,
      compareAtPriceCents: overrides.compareAtPriceCents ?? null,
      stock: overrides.stock ?? 6,
      category: { name: "Knitwear" },
      images: [{ url: "https://example.test/a.jpg", alt: "A poncho" }],
    },
  };
}

test("a line is priced from the live product, not from what it was added at", () => {
  const line = toCartLine(
    makeLineInput({ quantity: 2, addedUnitPriceCents: 18_000, priceCents: 15_000 }),
  );

  expect(line.unitPriceCents).toBe(15_000);
  expect(line.lineTotalCents).toBe(30_000);
  expect(line.issues).toContainEqual({
    kind: "price-changed",
    productName: "Fringed Knit Poncho",
    addedUnitPriceCents: 18_000,
    unitPriceCents: 15_000,
  });
});

test("an unchanged price raises no notice", () => {
  const line = toCartLine(makeLineInput({ quantity: 3 }));

  expect(line.issues).toEqual([]);
  expect(line.lineTotalCents).toBe(60_000);
});

test("a line beyond stock is charged for what is in stock and says so", () => {
  const line = toCartLine(makeLineInput({ quantity: 5, stock: 2 }));

  expect(line.quantity).toBe(5);
  expect(line.lineTotalCents).toBe(40_000);
  expect(line.issues).toEqual([
    { kind: "reduced", productName: "Fringed Knit Poncho", available: 2 },
  ]);
});

test("a sold-out line is charged for nothing", () => {
  const line = toCartLine(makeLineInput({ quantity: 2, stock: 0 }));

  expect(line.lineTotalCents).toBe(0);
  expect(line.issues).toEqual([
    { kind: "sold-out", productName: "Fringed Knit Poncho" },
  ]);
});

test("the subtotal counts only what can be sold", () => {
  const cart = summariseCart("cart-1", [
    toCartLine(makeLineInput({ quantity: 2, priceCents: 10_000 })),
    toCartLine(makeLineInput({ quantity: 3, priceCents: 5_000, stock: 1 })),
    toCartLine(makeLineInput({ quantity: 1, priceCents: 9_000, stock: 0 })),
  ]);

  expect(cart.itemCount).toBe(3);
  expect(cart.subtotalCents).toBe(25_000);
  expect(cart.issues).toHaveLength(2);
});

test("savings come from the compare-at price of sellable units only", () => {
  const cart = summariseCart("cart-1", [
    toCartLine(
      makeLineInput({ quantity: 2, priceCents: 8_000, compareAtPriceCents: 10_000 }),
    ),
    toCartLine(
      makeLineInput({
        quantity: 4,
        priceCents: 5_000,
        compareAtPriceCents: 6_000,
        stock: 1,
      }),
    ),
  ]);

  expect(cart.savingsCents).toBe(2 * 2_000 + 1 * 1_000);
});

test("an empty bag totals nothing", () => {
  expect(summariseCart(null, [])).toMatchObject({
    itemCount: 0,
    subtotalCents: 0,
    savingsCents: 0,
  });
});

test("headroom respects both the per-line cap and stock", () => {
  expect(headroom(0, 100)).toBe(MAX_LINE_QUANTITY);
  expect(headroom(8, 100)).toBe(2);
  expect(headroom(1, 3)).toBe(2);
  expect(headroom(5, 2)).toBe(0);
});

test("lock keys are deterministic, namespaced and fit int4", () => {
  expect(cartLockKey("user:abc")).toBe(cartLockKey("user:abc"));
  expect(userLockKey("abc")).toBe(cartLockKey("user:abc"));
  expect(tokenLockKey("abc")).toBe(cartLockKey("token:abc"));
  // The two namespaces must not collide for the same identifier, or a guest
  // write and a member write would serialise against each other by accident.
  expect(userLockKey("abc")).not.toBe(tokenLockKey("abc"));

  for (const value of ["", "a", "a".repeat(64), "🧶", "user:1234567890"]) {
    const key = cartLockKey(value);

    expect(Number.isInteger(key)).toBe(true);
    expect(key).toBeGreaterThanOrEqual(-(2 ** 31));
    expect(key).toBeLessThanOrEqual(2 ** 31 - 1);
  }
});
