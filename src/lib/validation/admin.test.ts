// @vitest-environment node
import { expect, test } from "vitest";

import {
  MAX_PRICE_CENTS,
  createProductSchema,
  deleteProductSchema,
  editProductSchema,
  moneyToCents,
  toList,
} from "./admin";

/**
 * Product validation, as the admin actions apply it.
 *
 * The money cases are the point: a storefront that rounds a price by a cent is
 * wrong in a way no one notices until a customer is charged.
 */

const CATEGORY = "0f8e6d2c-4b1a-4c3d-9e7f-1a2b3c4d5e6f";

const valid = {
  name: "Linen Overshirt",
  slug: "linen-overshirt",
  categoryId: CATEGORY,
  description: "A soft-shouldered overshirt in washed linen.",
  price: "129.95",
  compareAtPrice: "",
  badge: "",
  colors: "Chalk\nIndigo\n",
  details: "100% linen\nMade in Portugal\n\n",
  stock: "6",
};

test("money is parsed to exact cents, or refused", () => {
  expect(moneyToCents("129.95")).toBe(12995);
  expect(moneyToCents("0.07")).toBe(7);
  expect(moneyToCents("129.5")).toBe(12950);
  expect(moneyToCents("129")).toBe(12900);
  expect(moneyToCents(" $1,299.99 ")).toBe(129999);
  // The classic float: 8.07 * 100 is 806.9999999999999.
  expect(moneyToCents("8.07")).toBe(807);

  for (const bad of ["", "12.345", "-5", "1e3", "abc", "12.", ".5", "0x10", "12 95"]) {
    expect(moneyToCents(bad)).toBeNull();
  }

  // Thousands separators are stripped wherever they sit, so a stray one reads
  // as the number without it rather than as a refusal. The value is echoed
  // back from the stored row after a save, so a misread is visible.
  expect(moneyToCents("12,")).toBe(1200);
});

test("a complete product parses into the columns the database wants", () => {
  const parsed = createProductSchema.parse(valid);

  expect(parsed).toMatchObject({
    name: "Linen Overshirt",
    slug: "linen-overshirt",
    price: 12995,
    compareAtPrice: null,
    badge: null,
    stock: 6,
  });
  // Blank lines are dropped rather than stored as empty swatches.
  expect(parsed.colors).toEqual(["Chalk", "Indigo"]);
  expect(parsed.details).toEqual(["100% linen", "Made in Portugal"]);
  expect(toList("  \n \n")).toEqual([]);
});

test("money and stock are bounded the way the table is", () => {
  const errors = (input: Record<string, string>) => {
    const result = createProductSchema.safeParse({ ...valid, ...input });

    expect(result.success).toBe(false);

    return result.error!.issues.map((issue) => issue.path.join("."));
  };

  // products_price_cents_positive
  expect(errors({ price: "0" })).toContain("price");
  expect(errors({ price: "0.00" })).toContain("price");
  expect(errors({ price: "-1" })).toContain("price");
  expect(errors({ price: "129.953" })).toContain("price");
  expect(errors({ price: String(MAX_PRICE_CENTS) })).toContain("price");

  // products_compare_at_above_price
  expect(errors({ compareAtPrice: "129.95" })).toContain("compareAtPrice");
  expect(errors({ compareAtPrice: "100.00" })).toContain("compareAtPrice");
  expect(errors({ compareAtPrice: "0" })).toContain("compareAtPrice");
  expect(
    createProductSchema.parse({ ...valid, compareAtPrice: "180" })
      .compareAtPrice,
  ).toBe(18000);

  // products_stock_non_negative, and whole units only
  expect(errors({ stock: "-1" })).toContain("stock");
  expect(errors({ stock: "1.5" })).toContain("stock");
  expect(errors({ stock: "many" })).toContain("stock");
  expect(errors({ stock: "" })).toContain("stock");
  expect(errors({ stock: "100001" })).toContain("stock");
  expect(createProductSchema.parse({ ...valid, stock: "0" }).stock).toBe(0);
});

test("identity fields are checked before anything reaches the database", () => {
  const errors = (input: Record<string, string>) => {
    const result = createProductSchema.safeParse({ ...valid, ...input });

    expect(result.success).toBe(false);

    return result.error!.issues.map((issue) => issue.path.join("."));
  };

  expect(errors({ name: "   " })).toContain("name");
  expect(errors({ description: "" })).toContain("description");
  expect(errors({ categoryId: "" })).toContain("categoryId");
  expect(errors({ categoryId: "cat-1" })).toContain("categoryId");

  for (const slug of ["", "Linen Overshirt", "linen--overshirt", "-linen", "linen-", "linen/shirt", "lin_en"]) {
    expect(errors({ slug })).toContain("slug");
  }

  // Typed in capitals, stored lowercase, so one piece cannot own two URLs.
  expect(createProductSchema.parse({ ...valid, slug: " Linen-Overshirt " }).slug)
    .toBe("linen-overshirt");
});

test("an edit carries the id and the stock the form was rendered with", () => {
  const parsed = editProductSchema.parse({
    ...valid,
    id: CATEGORY,
    expectedStock: "6",
  });

  expect(parsed).toMatchObject({ id: CATEGORY, expectedStock: 6, stock: 6 });

  // A missing or mangled expectation is refused rather than defaulted: the
  // stale-stock check is the only thing standing between an admin save and a
  // reservation taken at checkout.
  for (const expectedStock of ["", "-1", "six", "6.0"]) {
    expect(
      editProductSchema.safeParse({ ...valid, id: CATEGORY, expectedStock })
        .success,
    ).toBe(false);
  }

  expect(
    editProductSchema.safeParse({ ...valid, id: "nope", expectedStock: "6" })
      .success,
  ).toBe(false);
});

test("a delete needs an id and something typed to confirm", () => {
  expect(
    deleteProductSchema.parse({ id: CATEGORY, confirm: " linen-overshirt " }),
  ).toEqual({ id: CATEGORY, confirm: "linen-overshirt" });

  expect(deleteProductSchema.safeParse({ id: CATEGORY, confirm: "" }).success)
    .toBe(false);
  expect(deleteProductSchema.safeParse({ id: CATEGORY, confirm: "  " }).success)
    .toBe(false);
  expect(deleteProductSchema.safeParse({ id: "", confirm: "x" }).success)
    .toBe(false);
});
