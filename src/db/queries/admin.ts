import "server-only";

import { asc, count, desc, eq, sql } from "drizzle-orm";
import { cache } from "react";

import { db } from "@/db";
import {
  categories,
  orderItems,
  orders,
  productImages,
  products,
  user,
  type CategoryRow,
  type ProductImageRow,
  type ProductRow,
} from "@/db/schema";

/**
 * Read side of the admin screens.
 *
 * Deliberately **not** `use cache`, for the same reason as
 * `src/db/queries/cart.ts`: an administrator edits what they are looking at, so
 * these reads must be read-your-writes, and the stock number on the edit form
 * is the value the update is checked against — an hours-old copy would make
 * every save look stale. `src/db/queries/catalog.ts` stays the cached,
 * customer-facing read path and is untouched by this file.
 *
 * React's `cache()` gives per-request dedupe only. Every caller is a page that
 * has already passed `requireAdminSession()`; nothing here checks
 * authorisation, and nothing here is reachable from a route that skips it.
 */

/** One row of the product table: enough to find a piece, not to render it. */
export type AdminProductRow = {
  id: string;
  slug: string;
  name: string;
  priceCents: number;
  compareAtPriceCents: number | null;
  stock: number;
  categoryName: string;
  imageCount: number;
  updatedAt: Date;
};

export const adminProducts = cache(async (): Promise<AdminProductRow[]> => {
  return db
    .select({
      id: products.id,
      slug: products.slug,
      name: products.name,
      priceCents: products.priceCents,
      compareAtPriceCents: products.compareAtPriceCents,
      stock: products.stock,
      categoryName: categories.name,
      // Counted rather than loaded: the list shows only that a piece has
      // frames. The frames themselves are read on the edit screen.
      imageCount: sql<number>`(
        select count(*)::int from ${productImages}
        where ${productImages.productId} = ${products.id}
      )`,
      updatedAt: products.updatedAt,
    })
    .from(products)
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .orderBy(asc(categories.position), asc(products.name));
});

/** The full row, which is what the edit form is populated from. */
export const adminProduct = cache(
  async (id: string): Promise<ProductRow | undefined> => {
    const [row] = await db.select().from(products).where(eq(products.id, id));

    return row;
  },
);

/**
 * The gallery as the edit screen lists it, display order first.
 *
 * Uncached like the rest of this file: an administrator who has just uploaded
 * a frame or moved the cover is looking at the result of their own write.
 */
export const adminProductImages = cache(
  async (productId: string): Promise<ProductImageRow[]> => {
    return db
      .select()
      .from(productImages)
      .where(eq(productImages.productId, productId))
      .orderBy(asc(productImages.position));
  },
);

export const adminCategories = cache(async (): Promise<CategoryRow[]> => {
  return db
    .select()
    .from(categories)
    .orderBy(asc(categories.position), asc(categories.name));
});

/** An order as the shop sees it, with who placed it and what it is worth. */
export type AdminOrderRow = {
  id: string;
  status: string;
  currency: string;
  totalCents: number;
  createdAt: Date;
  settledAt: Date | null;
  customerEmail: string;
  lineCount: number;
  unitCount: number;
};

/**
 * Every order, newest first. Read-only by construction: this module exports no
 * writes, so there is no administrative path that can change a payment, and
 * the lifecycle in `docs/plans/ORD-01.md` stays the only one.
 */
export const adminOrders = cache(async (): Promise<AdminOrderRow[]> => {
  return db
    .select({
      id: orders.id,
      status: orders.status,
      currency: orders.currency,
      totalCents: orders.totalCents,
      createdAt: orders.createdAt,
      settledAt: orders.settledAt,
      customerEmail: user.email,
      lineCount: count(orderItems.id),
      unitCount: sql<number>`coalesce(sum(${orderItems.quantity}), 0)::int`,
    })
    .from(orders)
    .innerJoin(user, eq(user.id, orders.userId))
    .leftJoin(orderItems, eq(orderItems.orderId, orders.id))
    .groupBy(orders.id, user.email)
    .orderBy(desc(orders.createdAt));
});
