// @vitest-environment node
import { expect, test } from "vitest";

import { SEARCH_QUERY_MAX_LENGTH } from "@/lib/search";

import { parseSearch } from "./search";

const CATEGORIES = [
  { id: "category-knitwear", slug: "knitwear" },
  { id: "category-bags", slug: "bags" },
];

const parse = (params: Record<string, string | string[] | undefined>) =>
  parseSearch(params, CATEGORIES);

test("no parameters filter nothing", () => {
  const { filters, active, errors } = parse({});

  expect(filters).toEqual({
    q: "",
    categoryId: null,
    minPriceCents: null,
    maxPriceCents: null,
    inStockOnly: false,
  });
  expect(active).toBe(false);
  expect(errors).toEqual({});
});

test("a term is trimmed, collapsed and bounded", () => {
  expect(parse({ q: "  linen   overshirt " }).filters.q).toBe(
    "linen overshirt",
  );
  expect(parse({ q: "x".repeat(200) }).filters.q).toHaveLength(
    SEARCH_QUERY_MAX_LENGTH,
  );
  // Whitespace only is no term, so the page lists the catalogue instead of
  // searching for a space.
  expect(parse({ q: "   " }).active).toBe(false);
});

test("a repeated parameter takes the first value", () => {
  expect(parse({ q: ["knit", "bag"] }).filters.q).toBe("knit");
  expect(parse({ category: ["bags", "knitwear"] }).filters.categoryId).toBe(
    "category-bags",
  );
});

test("a category is resolved to an id, and an unknown slug is dropped", () => {
  const known = parse({ category: "knitwear" });

  expect(known.filters.categoryId).toBe("category-knitwear");
  expect(known.values.category).toBe("knitwear");
  expect(known.active).toBe(true);

  const unknown = parse({ category: "fish" });

  expect(unknown.filters.categoryId).toBeNull();
  // The select falls back to "All categories" rather than showing a slug it
  // has no option for.
  expect(unknown.values.category).toBe("");
  expect(unknown.active).toBe(false);
});

test("prices are read as dollars and converted to cents", () => {
  const { filters } = parse({ minPrice: "129.95", maxPrice: " $1,200 " });

  expect(filters.minPriceCents).toBe(12_995);
  expect(filters.maxPriceCents).toBe(120_000);
});

test("an empty box is no bound, but zero is a bound", () => {
  expect(parse({ minPrice: "" }).filters.minPriceCents).toBeNull();
  expect(parse({ minPrice: "0" }).filters.minPriceCents).toBe(0);
  expect(parse({ minPrice: "0" }).active).toBe(true);
});

test("an equal minimum and maximum is a valid exact price", () => {
  const { filters, errors } = parse({ minPrice: "890", maxPrice: "890" });

  expect(filters).toMatchObject({ minPriceCents: 89_000, maxPriceCents: 89_000 });
  expect(errors).toEqual({});
});

test("an inverted range reports and drops both bounds", () => {
  const { filters, errors, values } = parse({
    minPrice: "900",
    maxPrice: "100",
  });

  expect(errors.maxPrice).toBe("The maximum must be above the minimum.");
  expect(filters.minPriceCents).toBeNull();
  expect(filters.maxPriceCents).toBeNull();
  // What was typed stays on screen so it can be corrected.
  expect(values).toMatchObject({ minPrice: "900", maxPrice: "100" });
});

test("an amount that is not money is refused rather than guessed at", () => {
  for (const input of ["abc", "12.345", "-5", "1e3"]) {
    const { filters, errors } = parse({ minPrice: input });

    expect(errors.minPrice).toBeDefined();
    expect(filters.minPriceCents).toBeNull();
  }

  // Parsable money, but above the ceiling `validation/admin.ts` sets for a
  // price, so no product could ever sit under it.
  expect(parse({ maxPrice: "1000000" }).errors.maxPrice).toBe(
    "That amount is too high.",
  );
});

test("the stock filter is on only for the checkbox's own value", () => {
  expect(parse({ inStock: "1" }).filters.inStockOnly).toBe(true);
  expect(parse({ inStock: "1" }).active).toBe(true);
  expect(parse({ inStock: "on" }).filters.inStockOnly).toBe(false);
  expect(parse({ inStock: "" }).filters.inStockOnly).toBe(false);
});

test("filters combine, and every one of them is reported as active", () => {
  const { filters, values, errors, active } = parse({
    q: "Overshirt",
    category: "knitwear",
    minPrice: "100",
    maxPrice: "900",
    inStock: "1",
  });

  expect(filters).toEqual({
    q: "Overshirt",
    categoryId: "category-knitwear",
    minPriceCents: 10_000,
    maxPriceCents: 90_000,
    inStockOnly: true,
  });
  expect(values).toEqual({
    q: "Overshirt",
    category: "knitwear",
    minPrice: "100",
    maxPrice: "900",
    inStock: true,
  });
  expect(errors).toEqual({});
  expect(active).toBe(true);
});
