import type { CatalogProduct } from "@/db/queries/catalog";
import type { CategoryRow, ProductImageRow } from "@/db/schema";

/**
 * Synthetic catalogue rows for tests. Nothing here touches Postgres: these are
 * plain objects shaped like what `src/db/queries/catalog.ts` returns, so a test
 * can describe one condition — no images, a sale price, zero stock — without a
 * database, a migration or a seed.
 *
 * Shapes are derived from the real row types, so a schema change that renames or
 * drops a column fails `pnpm typecheck` here rather than passing a stale fixture
 * into a green test.
 *
 * Values are deliberately unremarkable. A test that depends on a specific price
 * or stock level passes it explicitly, which keeps what is under test visible in
 * the test itself rather than buried in this file.
 */

/** Fixed, so nothing in a test or a snapshot depends on when it ran. */
const EPOCH = new Date("2026-01-01T00:00:00.000Z");

const timestamps = { createdAt: EPOCH, updatedAt: EPOCH };

export function makeCategory(overrides: Partial<CategoryRow> = {}): CategoryRow {
  return {
    id: "category-knitwear",
    slug: "knitwear",
    name: "Knitwear",
    position: 0,
    ...timestamps,
    ...overrides,
  };
}

export function makeImage(
  overrides: Partial<ProductImageRow> = {},
): ProductImageRow {
  return {
    id: "image-1",
    productId: "product-1",
    url: "https://images.unsplash.com/photo-test?w=1400&h=1867",
    alt: "A cream knitted poncho on a wooden hanger.",
    position: 0,
    ...timestamps,
    ...overrides,
  };
}

/**
 * A product with one image, in stock, not reduced.
 *
 * `images` defaults to a single frame because that is what every seeded product
 * has; the interesting cases — `images: []`, or several — are passed in by the
 * test that cares.
 */
export function makeProduct(
  overrides: Partial<CatalogProduct> = {},
): CatalogProduct {
  const category = overrides.category ?? makeCategory();

  return {
    id: "product-1",
    slug: "fringed-knit-poncho",
    name: "Fringed Knit Poncho",
    categoryId: category.id,
    description: "Knitted in one piece on a hand frame.",
    priceCents: 89_000,
    compareAtPriceCents: null,
    badge: null,
    colors: ["Ecru"],
    details: ["70% wool, 30% alpaca"],
    stock: 6,
    ...timestamps,
    ...overrides,
    category,
    images: overrides.images ?? [makeImage()],
  };
}

/** `n` frames in display order, which is what the gallery renders by. */
export function makeImages(count: number): ProductImageRow[] {
  return Array.from({ length: count }, (_, position) =>
    makeImage({
      id: `image-${position + 1}`,
      position,
      alt: `Frame ${position + 1}`,
    }),
  );
}
