import { cacheLife, cacheTag } from "next/cache";
import { desc, eq, ne, sql } from "drizzle-orm";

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
    orderBy: [desc(products.createdAt)],
    limit,
  });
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
