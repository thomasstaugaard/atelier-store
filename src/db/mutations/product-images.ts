import "server-only";

import { asc, eq, sql } from "drizzle-orm";

import { db } from "@/db";
import { productImages, products } from "@/db/schema";
import { coverFirst } from "@/lib/media";

/**
 * Write side of the product gallery. Two operations: append a frame, and make
 * one of them the cover.
 *
 * **Nothing existing is removed or rewritten in place.** An upload appends at
 * `max(position) + 1`, so every frame already stored keeps its file, its alt
 * text and its order. There is no delete here at all — `product_images` rows
 * cascade from `products` and that is the only way one goes.
 *
 * **Position updates are serialised per product.** Both operations lock the
 * `products` row first (`for update`, by primary key) before reading the
 * positions they are about to renumber, so two tabs choosing a cover at once
 * queue instead of racing `product_images_product_id_position_key`. One lock,
 * taken by id, exactly as `updateProduct` takes it — nothing to order it
 * against, so it cannot deadlock with checkout's product locks.
 */

export type ImageWriteResult =
  | { ok: true; slug: string }
  | { ok: false; reason: "not-found" | "image-not-found" | "rejected" };

/** The frame goes last: an upload never displaces the cover by accident. */
export async function addProductImage(input: {
  productId: string;
  url: string;
  alt: string;
}): Promise<ImageWriteResult> {
  try {
    return await db.transaction(async (tx) => {
      const [product] = await tx
        .select({ slug: products.slug })
        .from(products)
        .where(eq(products.id, input.productId))
        .for("update");

      if (!product) return { ok: false, reason: "not-found" } as const;

      const [{ next }] = await tx
        .select({
          next: sql<number>`coalesce(max(${productImages.position}), -1) + 1`,
        })
        .from(productImages)
        .where(eq(productImages.productId, input.productId));

      await tx.insert(productImages).values({
        productId: input.productId,
        url: input.url,
        alt: input.alt,
        position: next,
      });

      return { ok: true, slug: product.slug } as const;
    });
  } catch (error) {
    console.error("[product-images] insert failed", error);

    return { ok: false, reason: "rejected" };
  }
}

/**
 * Promotes one frame to position 0, keeping the rest in their relative order.
 *
 * Renumbered in two passes because the unique index on
 * `(product_id, position)` is checked row by row, not at commit: assigning the
 * new sequence directly would collide with a position still held by another
 * frame. The first pass parks every row at `-1 - position`, which is distinct,
 * negative and therefore disjoint from the `0..n-1` the second pass writes.
 */
export async function setProductCover(
  input: { productId: string; imageId: string },
): Promise<ImageWriteResult> {
  try {
    return await db.transaction(async (tx) => {
      const [product] = await tx
        .select({ slug: products.slug })
        .from(products)
        .where(eq(products.id, input.productId))
        .for("update");

      if (!product) return { ok: false, reason: "not-found" } as const;

      const rows = await tx
        .select({ id: productImages.id })
        .from(productImages)
        .where(eq(productImages.productId, input.productId))
        .orderBy(asc(productImages.position));

      // Scoped to this product's frames, so an id belonging to another piece
      // is not found rather than moved.
      if (!rows.some((row) => row.id === input.imageId)) {
        return { ok: false, reason: "image-not-found" } as const;
      }

      if (rows[0].id === input.imageId) {
        return { ok: true, slug: product.slug } as const;
      }

      await tx
        .update(productImages)
        .set({ position: sql`-1 - ${productImages.position}` })
        .where(eq(productImages.productId, input.productId));

      const order = coverFirst(
        rows.map((row) => row.id),
        input.imageId,
      );

      for (const [index, id] of order.entries()) {
        await tx
          .update(productImages)
          .set({ position: index })
          .where(eq(productImages.id, id));
      }

      return { ok: true, slug: product.slug } as const;
    });
  } catch (error) {
    console.error("[product-images] cover update failed", error);

    return { ok: false, reason: "rejected" };
  }
}
