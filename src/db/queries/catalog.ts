import { cacheLife, cacheTag } from "next/cache";
import { count, desc, eq, ne, sql } from "drizzle-orm";

import { db } from "@/db";
import {
  categories,
  productImages,
  products,
  type CategoryRow,
  type ProductImageRow,
  type ProductRow,
} from "@/db/schema";

/**
 * Read side of the catalogue.
 *
 * Every function is a cache entry (`use cache`), which is what keeps the
 * storefront prerenderable now that it reads from Postgres: the pages still
 * build to static HTML, and the database is touched on a cache miss rather
 * than on a request. Tags, not timeouts, are the intended way to refresh —
 * call `revalidateTag("products")` when a write lands.
 *
 * Nothing here takes a request-scoped argument (no cookies, no headers), so
 * these entries are shared across all visitors.
 */

export const CATEGORIES_TAG = "categories";
export const PRODUCTS_TAG = "products";

/** A product with everything the cards and the detail page need, in one trip. */
export type CatalogProduct = ProductRow & {
  category: CategoryRow;
  images: ProductImageRow[];
};

/** Loads the gallery in display order; position 0 is the listing thumbnail. */
const withCategoryAndImages = {
  category: true as const,
  images: { orderBy: [productImages.position] },
};

export async function getCategories(): Promise<CategoryRow[]> {
  "use cache";
  cacheTag(CATEGORIES_TAG);
  cacheLife("hours");

  return db.query.categories.findMany({
    orderBy: [categories.position, categories.name],
  });
}

/** Newest first — what the homepage grid means by "New arrivals". */
export async function getNewArrivals(limit = 8): Promise<CatalogProduct[]> {
  "use cache";
  cacheTag(PRODUCTS_TAG);
  cacheLife("hours");

  return db.query.products.findMany({
    with: withCategoryAndImages,
    // `slug` breaks ties: two products created in the same transaction share
    // a timestamp, and an unordered tie makes the grid shuffle between reads.
    orderBy: [desc(products.createdAt), products.slug],
    limit,
  });
}

/** Everything in one category, newest first — what a category page lists. */
export async function getProductsByCategory(
  categoryId: string,
  limit = 48,
): Promise<CatalogProduct[]> {
  "use cache";
  cacheTag(PRODUCTS_TAG);
  cacheLife("hours");

  return db.query.products.findMany({
    where: eq(products.categoryId, categoryId),
    with: withCategoryAndImages,
    // Same tie-break as getNewArrivals, so a product holds its place.
    orderBy: [desc(products.createdAt), products.slug],
    limit,
  });
}

/** A category plus the frame and the tally a category index renders. */
export type CategoryIndexEntry = {
  category: CategoryRow;
  /**
   * The newest product's first image, standing in for a category picture:
   * `categories` holds a name, a slug and a position, and nothing to
   * illustrate itself with. Null where the category is empty.
   */
  cover: ProductImageRow | null;
  productCount: number;
};

/**
 * Every category, in nav order, with a cover frame and a product count.
 *
 * Two round trips rather than one: the cover needs the newest row per
 * category and the tally needs all of them, and a single query doing both
 * would be a lateral join to save a trip this page makes once an hour.
 */
export async function getCategoryIndex(): Promise<CategoryIndexEntry[]> {
  "use cache";
  cacheTag(CATEGORIES_TAG, PRODUCTS_TAG);
  cacheLife("hours");

  const [rows, totals] = await Promise.all([
    db.query.categories.findMany({
      orderBy: [categories.position, categories.name],
      with: {
        products: {
          // Same ordering as the category page, so the frame is the piece
          // that leads that page's grid.
          orderBy: [desc(products.createdAt), products.slug],
          limit: 1,
          with: { images: { orderBy: [productImages.position], limit: 1 } },
        },
      },
    }),
    db
      .select({ categoryId: products.categoryId, total: count() })
      .from(products)
      .groupBy(products.categoryId),
  ]);

  const totalByCategory = new Map(
    totals.map((row) => [row.categoryId, row.total]),
  );

  return rows.map(({ products: newest, ...category }) => ({
    category,
    cover: newest[0]?.images[0] ?? null,
    productCount: totalByCategory.get(category.id) ?? 0,
  }));
}

export async function getProductBySlug(
  slug: string,
): Promise<CatalogProduct | undefined> {
  "use cache";
  cacheTag(PRODUCTS_TAG, `product:${slug}`);
  cacheLife("hours");

  return db.query.products.findFirst({
    where: eq(products.slug, slug),
    with: withCategoryAndImages,
  });
}

/**
 * Same category first, then anything else, so the rail is full even where a
 * category holds a single piece.
 *
 * One query rather than two: in Postgres a boolean sorts false before true, so
 * ordering by the match descending floats the same-category rows to the top.
 */
export async function getRelatedProducts(
  productId: string,
  categoryId: string,
  limit = 4,
): Promise<CatalogProduct[]> {
  "use cache";
  cacheTag(PRODUCTS_TAG);
  cacheLife("hours");

  return db.query.products.findMany({
    where: ne(products.id, productId),
    with: withCategoryAndImages,
    orderBy: [
      desc(sql`${products.categoryId} = ${categoryId}`),
      desc(products.createdAt),
      products.slug,
    ],
    limit,
  });
}

/** Drives `generateStaticParams`, so every product page prerenders. */
export async function getProductSlugs(): Promise<string[]> {
  "use cache";
  cacheTag(PRODUCTS_TAG);
  cacheLife("hours");

  const rows = await db
    .select({ slug: products.slug })
    .from(products)
    .orderBy(products.slug);

  return rows.map((row) => row.slug);
}
