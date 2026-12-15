import "server-only";

import { eq } from "drizzle-orm";

import { db } from "@/db";
import { products } from "@/db/schema";
import type { CreateProductInput, EditProductInput } from "@/lib/validation/admin";

/**
 * Write side of the admin screens: products only.
 *
 * Three rules this file keeps.
 *
 * **Nothing is overwritten that the form did not send.** An update sets the
 * columns the form owns and no others, so `createdAt`, the gallery in
 * `product_images` and every order line already pointing at the piece survive
 * an edit untouched.
 *
 * **Stock is optimistic, not last-write-wins.** An edit carries the number the
 * form was rendered with and is refused if the stored value has moved —
 * checkout reserves stock under a lock (`src/db/orders.ts`), and an admin save
 * that blindly set a remembered figure would hand back units a customer has
 * already paid for.
 *
 * **A refusal is a result, not an exception.** Duplicate slugs, blocked deletes
 * and stale stock are ordinary outcomes of running a shop, so they come back as
 * a `reason` the form can render, in the spirit of `src/db/mutations/cart.ts`.
 * Postgres is what detects the first two — the unique index on `products.slug`
 * and the `restrict` from `order_items.product_id` — because only the database
 * can check them without a race.
 */

export type AdminWriteFailure =
  | "not-found"
  /** `products_slug_key`: another piece already uses that URL. */
  | "duplicate-slug"
  /** The category was deleted between loading the form and saving it. */
  | "unknown-category"
  /** The stored stock moved since the form was rendered. */
  | "stale-stock"
  /** `order_items.product_id` is `restrict`: an ordered piece cannot be deleted. */
  | "in-use"
  /** A constraint fired that validation was meant to have caught. */
  | "rejected";

export type AdminWriteResult =
  | { ok: true; id: string; slug: string; previousSlug: string | null }
  | { ok: false; reason: AdminWriteFailure; stock?: number };

/**
 * The `code` of a Postgres error, if that is what this is.
 *
 * Walks `cause`: Drizzle rethrows a driver error as its own `DrizzleQueryError`
 * ("Failed query: …") and hangs the original `pg` error — the one carrying
 * `code` — off `cause`. Reading only the top-level object found no code, so
 * every constraint violation fell through to the rethrow and surfaced as a
 * crash instead of a message under the input. Confirmed in the browser on a
 * blocked delete.
 *
 * Depth-bounded rather than `while (true)`: a cause chain is short, and a cyclic
 * one must not hang a request.
 */
function pgCode(error: unknown): string | undefined {
  let current: unknown = error;

  for (let depth = 0; depth < 5; depth += 1) {
    if (typeof current !== "object" || current === null) return undefined;

    const { code, cause } = current as { code?: unknown; cause?: unknown };

    // `pg` codes are five characters; Node's own `code` values ("ECONNRESET")
    // are not, and must not be read as constraint violations.
    if (typeof code === "string" && /^[0-9A-Z]{5}$/.test(code)) return code;

    current = cause;
  }

  return undefined;
}

/**
 * Maps a constraint violation to a reason, and rethrows anything else.
 *
 * A dropped connection or a syntax error must not come back as "that slug is
 * taken": an unknown failure is a bug, and the action turns it into a generic
 * message rather than a confident wrong one.
 */
function failureFrom(error: unknown): AdminWriteFailure {
  switch (pgCode(error)) {
    case "23505":
      return "duplicate-slug";
    // 23001 is `restrict_violation`, 23503 `foreign_key_violation`. Both reach
    // here: an insert or update violates
    // `products_category_id_categories_id_fk`, while a blocked delete is
    // reported by Postgres 18 as 23001 against
    // `order_items_product_id_products_id_fk` — confirmed in the browser —
    // rather than as the 23503 a `no action` reference would raise. Matching
    // only one of the two let a blocked delete through to the rethrow.
    case "23001":
    case "23503":
      return "in-use";
    case "23514":
      return "rejected";
    default:
      throw error;
  }
}

/** The columns an administrator owns. Everything else is left as it stands. */
function columnsFrom(input: CreateProductInput) {
  return {
    slug: input.slug,
    name: input.name,
    categoryId: input.categoryId,
    description: input.description,
    priceCents: input.price,
    compareAtPriceCents: input.compareAtPrice,
    badge: input.badge,
    colors: input.colors,
    details: input.details,
    stock: input.stock,
  };
}

export async function createProduct(
  input: CreateProductInput,
): Promise<AdminWriteResult> {
  try {
    const [row] = await db
      .insert(products)
      .values(columnsFrom(input))
      .returning({ id: products.id, slug: products.slug });

    return { ok: true, id: row.id, slug: row.slug, previousSlug: null };
  } catch (error) {
    const reason = failureFrom(error);

    // On an insert a foreign key violation can only be the category.
    return { ok: false, reason: reason === "in-use" ? "unknown-category" : reason };
  }
}

/**
 * Saves an edit, or says why it was refused.
 *
 * The row is locked before its stock is compared so the check and the write
 * cannot straddle a checkout reservation. One row, one lock, taken by primary
 * key — there is no second lock to order it against, so this cannot deadlock
 * with the stable-order product locks checkout takes.
 *
 * The previous slug comes back because the caller has a cache entry keyed on
 * it (`product:${slug}`) that a rename would otherwise strand.
 */
export async function updateProduct(
  input: EditProductInput,
): Promise<AdminWriteResult> {
  try {
    return await db.transaction(async (tx) => {
      const [current] = await tx
        .select({ slug: products.slug, stock: products.stock })
        .from(products)
        .where(eq(products.id, input.id))
        .for("update");

      if (!current) return { ok: false, reason: "not-found" } as const;

      if (current.stock !== input.expectedStock) {
        return { ok: false, reason: "stale-stock", stock: current.stock } as const;
      }

      const [row] = await tx
        .update(products)
        .set(columnsFrom(input))
        .where(eq(products.id, input.id))
        .returning({ id: products.id, slug: products.slug });

      return {
        ok: true,
        id: row.id,
        slug: row.slug,
        previousSlug: current.slug,
      } as const;
    });
  } catch (error) {
    const reason = failureFrom(error);

    return { ok: false, reason: reason === "in-use" ? "unknown-category" : reason };
  }
}

/**
 * Deletes a piece, or reports that an order holds it.
 *
 * `order_items.product_id` is `restrict`, so a sold piece cannot be removed and
 * the order history keeps its reference — that refusal is the database's, and
 * is reported rather than worked around. Bags and gallery frames cascade, so
 * deleting a piece empties it out of every bag holding it.
 */
export async function deleteProduct(id: string): Promise<AdminWriteResult> {
  try {
    const [row] = await db
      .delete(products)
      .where(eq(products.id, id))
      .returning({ id: products.id, slug: products.slug });

    if (!row) return { ok: false, reason: "not-found" };

    return { ok: true, id: row.id, slug: row.slug, previousSlug: row.slug };
  } catch (error) {
    return { ok: false, reason: failureFrom(error) };
  }
}
