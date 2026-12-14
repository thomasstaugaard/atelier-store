import { and, eq, sql } from "drizzle-orm";

import { db, type Database } from "@/db";
import { activeGuestCart } from "@/db/guest-cart";
import { cartItems, carts, products } from "@/db/schema";
import {
  CART_LOCK_NAMESPACE,
  MAX_CART_LINES,
  MAX_LINE_QUANTITY,
  cartExpiry,
  tokenLockKey,
  userLockKey,
} from "@/lib/cart";

/**
 * Write side of the shopping bag.
 *
 * Deliberately free of `next/headers`: nothing here reads a cookie or a
 * session, so the same functions are callable from a Server Action today and
 * from a job or an admin screen later. The caller resolves *who* is writing and
 * passes it in; this module decides *what* happens to the rows.
 *
 * Three rules hold the whole file together.
 *
 * 1. **Every write takes a transaction-scoped advisory lock first.** The key is
 *    hashed in TypeScript (`src/lib/cart.ts`) from either the user id or the
 *    guest token, so one bag's writes are serialised — bag creation included.
 *    The lock is released by commit or rollback, so nothing leaks on error.
 *    When both keys are needed, the user key is locked first. The merge is the
 *    only operation taking two, which makes deadlock structurally impossible
 *    rather than merely unlikely.
 *
 * 2. **Quantities are computed in SQL, never read into JavaScript and written
 *    back.** Every write is an `insert … on conflict do update`, an
 *    `update … from` or a `delete … using`, so contention is resolved by the
 *    database. Quantities read here are read for *reporting* ("adjusted to 3"),
 *    never as the basis of the new value.
 *
 * 3. **Stock and price come from a fresh `products` read inside the same
 *    transaction as the write.** Never from `src/db/queries/catalog.ts`, whose
 *    entries are `use cache` with an hours-long life. The button on a
 *    prerendered product page is a hint; these functions are the authority.
 *
 * No stock is reserved or decremented. A bag is a holding area, not a contract
 * — holding inventory is checkout's problem, and checkout does not exist.
 */

/** The handle inside `db.transaction(...)`. */
type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

/** Who is writing. Resolved by the caller from the session and the cookie. */
export type CartOwner = {
  /** From `getSessionUserId()`. Never from a client payload. */
  userId: string | null;
  /** The guest cookie's token, if the request carried one. */
  token: string | null;
  /**
   * A freshly minted token, used only if a guest bag has to be created. Minted
   * by the caller because `src/lib/cart-session.ts` owns the shape of the
   * cookie's value and this module may not import `next/headers`.
   */
  newToken: string;
};

/** What a line write ended up doing. */
export type CartWriteResult =
  | {
      ok: true;
      cartId: string;
      /** Set when a guest bag was created and its cookie must be written. */
      issuedToken?: string;
      /** The quantity actually stored, after clamping. */
      quantity: number;
      /** Why the stored quantity is lower than what was asked for. */
      clamped?: "stock" | "max";
      productName?: string;
    }
  | {
      ok: false;
      reason: "not-found" | "sold-out" | "cart-full" | "empty";
      /** Known for `sold-out`; absent when the product itself is missing. */
      productName?: string;
      issuedToken?: string;
    };

/** What the merge had to change to fit the bag inside current stock. */
export type CartAdjustment = {
  productName: string;
  /** Null when the line was dropped entirely. */
  quantity: number | null;
};

export type MergeResult = {
  /** False when there was nothing to merge — the common case. */
  merged: boolean;
  cartId: string | null;
  adjustments: CartAdjustment[];
};

/* -------------------------------------------------------------------------- *
 * Locks
 * -------------------------------------------------------------------------- */

async function lock(tx: Tx, key: number): Promise<void> {
  await tx.execute(
    sql`select pg_advisory_xact_lock(${CART_LOCK_NAMESPACE}, ${key})`,
  );
}

/**
 * Locks the one key that identifies this bag. A signed-in customer is locked by
 * user id even when they also hold a guest cookie, because that is the bag
 * being written to.
 */
async function lockOwner(tx: Tx, owner: CartOwner): Promise<void> {
  if (owner.userId) {
    await lock(tx, userLockKey(owner.userId));

    return;
  }

  await lock(tx, tokenLockKey(owner.token ?? owner.newToken));
}

/* -------------------------------------------------------------------------- *
 * Resolving the bag to write to
 * -------------------------------------------------------------------------- */

/**
 * The customer's active bag, created if there is none.
 *
 * `onConflictDoNothing` plus a re-select rather than a bare insert: the partial
 * unique index `carts_user_active_key` is the backstop for a creation that
 * slipped past the advisory lock, and a lost race should degrade to a no-op
 * rather than a 23505 in front of a shopper.
 */
async function findOrCreateUserCart(tx: Tx, userId: string): Promise<string> {
  const existing = await tx.query.carts.findFirst({
    columns: { id: true },
    where: and(eq(carts.userId, userId), eq(carts.status, "active")),
  });

  if (existing) return existing.id;

  const [created] = await tx
    .insert(carts)
    .values({
      token: `user:${userId}:${crypto.randomUUID()}`,
      userId,
      expiresAt: cartExpiry(),
    })
    .onConflictDoNothing()
    .returning({ id: carts.id });

  if (created) return created.id;

  const winner = await tx.query.carts.findFirst({
    columns: { id: true },
    where: and(eq(carts.userId, userId), eq(carts.status, "active")),
  });

  // Unreachable in practice: the insert either created the row or lost to
  // another transaction that created it. Throwing beats returning a wrong id.
  if (!winner) throw new Error("Could not resolve the cart for this account");

  return winner.id;
}

/**
 * The bag a write should land in, created if there is none.
 *
 * A member bag is keyed by user id; a guest bag by the cookie's token, and only
 * one that is still `active` and still unclaimed — a token naming a merged bag
 * is treated as no token at all, so a stale cookie starts a new bag instead of
 * writing into a tombstone.
 */
async function resolveCartForWrite(
  tx: Tx,
  owner: CartOwner,
): Promise<{ cartId: string; issuedToken?: string }> {
  if (owner.userId) {
    return { cartId: await findOrCreateUserCart(tx, owner.userId) };
  }

  if (owner.token) {
    const existing = await tx.query.carts.findFirst({
      columns: { id: true },
      where: activeGuestCart(owner.token),
    });

    if (existing) return { cartId: existing.id, issuedToken: owner.token };
  }

  const [created] = await tx
    .insert(carts)
    .values({ token: owner.newToken, expiresAt: cartExpiry() })
    .returning({ id: carts.id });

  if (!created) throw new Error("Could not create a cart");

  return { cartId: created.id, issuedToken: owner.newToken };
}

/** Pushes a bag's expiry out, so an active shopper's bag does not lapse. */
async function touchCart(tx: Tx, cartId: string): Promise<void> {
  await tx
    .update(carts)
    .set({ expiresAt: cartExpiry() })
    .where(eq(carts.id, cartId));
}

/* -------------------------------------------------------------------------- *
 * Stock reconciliation
 *
 * Two statements, reusable wherever a bag has to be made to fit current stock:
 * drop what is gone, clamp what is short. Ordered that way on purpose — an
 * update that tried to set a quantity of zero would be refused by the
 * `cart_items_quantity_range` check rather than silently emptying the line.
 * -------------------------------------------------------------------------- */

export async function clampToStock(
  tx: Tx,
  cartId: string,
): Promise<CartAdjustment[]> {
  // Raw SQL, because the builder has no `delete … using` and the notice needs
  // the product name the join carries. One statement either way.
  const removed = await tx.execute<{ product_name: string }>(sql`
    delete from ${cartItems}
     using ${products} p
     where p.id = ${cartItems}.product_id
       and ${cartItems}.cart_id = ${cartId}::uuid
       and p.stock <= 0
    returning p.name as product_name
  `);

  const reduced = await tx
    .update(cartItems)
    .set({ quantity: sql`${products.stock}`, updatedAt: new Date() })
    .from(products)
    .where(
      and(
        eq(cartItems.cartId, cartId),
        eq(products.id, cartItems.productId),
        sql`${cartItems.quantity} > ${products.stock}`,
      ),
    )
    .returning({ productName: products.name, quantity: cartItems.quantity });

  return [
    ...removed.rows.map((row) => ({
      productName: row.product_name,
      quantity: null,
    })),
    ...reduced.map((row) => ({
      productName: row.productName,
      quantity: row.quantity,
    })),
  ];
}

/* -------------------------------------------------------------------------- *
 * Line writes
 * -------------------------------------------------------------------------- */

/**
 * Adds units of a product, summing with whatever the line already holds and
 * clamping to both the per-line cap and current stock.
 *
 * The quantity is settled by `least(…)` inside the upsert, so two fast clicks
 * cannot lose an increment and the unique index on `(cart_id, product_id)`
 * means they cannot create a second line either.
 */
export async function addItemToCart(params: {
  owner: CartOwner;
  productId: string;
  quantity: number;
}): Promise<CartWriteResult> {
  const { owner, productId, quantity } = params;

  return db.transaction(async (tx) => {
    await lockOwner(tx, owner);

    const product = await tx.query.products.findFirst({
      columns: { id: true, name: true, priceCents: true, stock: true },
      where: eq(products.id, productId),
    });

    if (!product) return { ok: false, reason: "not-found" } as const;

    if (product.stock <= 0) {
      return {
        ok: false,
        reason: "sold-out",
        productName: product.name,
      } as const;
    }

    const { cartId, issuedToken } = await resolveCartForWrite(tx, owner);
    const line = await tx.query.cartItems.findFirst({
      columns: { quantity: true },
      where: and(
        eq(cartItems.cartId, cartId),
        eq(cartItems.productId, productId),
      ),
    });

    if (!line) {
      const [{ lines }] = await tx
        .select({ lines: sql<number>`count(*)::int` })
        .from(cartItems)
        .where(eq(cartItems.cartId, cartId));

      if (lines >= MAX_CART_LINES) {
        return {
          ok: false,
          reason: "cart-full",
          productName: product.name,
        } as const;
      }
    }

    const ceiling = Math.min(MAX_LINE_QUANTITY, product.stock);
    const requested = (line?.quantity ?? 0) + quantity;

    const [stored] = await tx
      .insert(cartItems)
      .values({
        cartId,
        productId,
        quantity: Math.min(quantity, ceiling),
        addedUnitPriceCents: product.priceCents,
      })
      .onConflictDoUpdate({
        target: [cartItems.cartId, cartItems.productId],
        set: {
          // `excluded.quantity` is the already-clamped value above, and
          // `cart_items.quantity` is the row as it stands in the database — so
          // the sum is computed where the row is locked, not here.
          quantity: sql`least(${cartItems.quantity} + excluded.quantity, ${ceiling})`,
          updatedAt: new Date(),
        },
      })
      .returning({ quantity: cartItems.quantity });

    await touchCart(tx, cartId);

    return {
      ok: true,
      cartId,
      issuedToken,
      quantity: stored.quantity,
      productName: product.name,
      ...(stored.quantity < requested
        ? { clamped: product.stock < MAX_LINE_QUANTITY ? "stock" : "max" }
        : {}),
    } as const;
  });
}

/**
 * Sets one line to an absolute quantity, clamped to stock.
 *
 * Scoped by `(id, cartId)`, so an item id belonging to someone else's bag
 * addresses nothing: the update matches no row and the caller is told the line
 * does not exist, which is all a stolen id is worth.
 */
export async function setCartItemQuantity(params: {
  owner: CartOwner;
  itemId: string;
  quantity: number;
}): Promise<CartWriteResult> {
  const { owner, itemId, quantity } = params;

  return db.transaction(async (tx) => {
    await lockOwner(tx, owner);

    const cartId = await findOwnedCart(tx, owner);

    if (!cartId) return { ok: false, reason: "not-found" } as const;

    const line = await tx
      .select({
        stock: products.stock,
        productName: products.name,
      })
      .from(cartItems)
      .innerJoin(products, eq(products.id, cartItems.productId))
      .where(and(eq(cartItems.id, itemId), eq(cartItems.cartId, cartId)))
      .limit(1);

    const target = line[0];

    if (!target) return { ok: false, reason: "not-found" } as const;

    if (target.stock <= 0) {
      return {
        ok: false,
        reason: "sold-out",
        productName: target.productName,
      } as const;
    }

    const [stored] = await tx
      .update(cartItems)
      .set({
        quantity: sql`least(${quantity}, ${products.stock})`,
        updatedAt: new Date(),
      })
      .from(products)
      .where(
        and(
          eq(cartItems.id, itemId),
          eq(cartItems.cartId, cartId),
          eq(products.id, cartItems.productId),
          sql`${products.stock} > 0`,
        ),
      )
      .returning({ quantity: cartItems.quantity });

    if (!stored) return { ok: false, reason: "not-found" } as const;

    await touchCart(tx, cartId);

    return {
      ok: true,
      cartId,
      quantity: stored.quantity,
      productName: target.productName,
      issuedToken: owner.userId ? undefined : owner.token ?? undefined,
      ...(stored.quantity < quantity ? { clamped: "stock" } : {}),
    } as const;
  });
}

export async function removeCartItem(params: {
  owner: CartOwner;
  itemId: string;
}): Promise<CartWriteResult> {
  const { owner, itemId } = params;

  return db.transaction(async (tx) => {
    await lockOwner(tx, owner);

    const cartId = await findOwnedCart(tx, owner);

    if (!cartId) return { ok: false, reason: "not-found" } as const;

    const [removed] = await tx
      .delete(cartItems)
      .where(and(eq(cartItems.id, itemId), eq(cartItems.cartId, cartId)))
      .returning({ id: cartItems.id });

    if (!removed) return { ok: false, reason: "not-found" } as const;

    await touchCart(tx, cartId);
    return {
      ok: true,
      cartId,
      quantity: 0,
      issuedToken: owner.userId ? undefined : owner.token ?? undefined,
    } as const;
  });
}

export async function clearCart(params: {
  owner: CartOwner;
}): Promise<CartWriteResult> {
  return db.transaction(async (tx) => {
    await lockOwner(tx, params.owner);

    const cartId = await findOwnedCart(tx, params.owner);

    if (!cartId) return { ok: false, reason: "empty" } as const;

    await tx.delete(cartItems).where(eq(cartItems.cartId, cartId));

    return { ok: true, cartId, quantity: 0 } as const;
  });
}

/**
 * The bag this visitor already owns, or null. Unlike `resolveCartForWrite` this
 * never creates one: changing or removing a line that does not exist is not a
 * reason to hand the caller an empty bag.
 */
async function findOwnedCart(tx: Tx, owner: CartOwner): Promise<string | null> {
  if (owner.userId) {
    const row = await tx.query.carts.findFirst({
      columns: { id: true },
      where: and(eq(carts.userId, owner.userId), eq(carts.status, "active")),
    });

    return row?.id ?? null;
  }

  if (!owner.token) return null;

  const row = await tx.query.carts.findFirst({
    columns: { id: true },
    where: activeGuestCart(owner.token),
  });

  return row?.id ?? null;
}

/* -------------------------------------------------------------------------- *
 * The merge
 * -------------------------------------------------------------------------- */

/**
 * Absorbs a guest bag into the signing-in customer's bag.
 *
 * Idempotent by construction: step 2 bails out unless the guest bag is still
 * `active` and still unclaimed, so a repeat — a second tab, a retried action,
 * the belt-and-braces call at the top of every bag action — finds a `merged`
 * tombstone and returns without touching a quantity. Deleting the cookie and
 * calling `refresh()` afterwards are therefore safe to repeat.
 *
 * Direction is fixed: guest → member. A bag whose `userId` is already set is
 * never adopted, and nothing in this file reassigns a member bag.
 */
export async function reconcileGuestCart(params: {
  userId: string;
  token: string;
}): Promise<MergeResult> {
  try {
    return await runMerge(params);
  } catch (error) {
    // One retry, and only for the two outcomes a concurrent merge can produce:
    // a unique violation that slipped past the locks, or a serialisation
    // failure. The operation is idempotent, so the retry either finds the work
    // already done or completes it. Anything else is a real error and is
    // rethrown untouched.
    if (!isTransientWriteError(error)) throw error;

    return runMerge(params);
  }
}

export function isTransientWriteError(error: unknown): boolean {
  // Drizzle wraps PostgreSQL errors. Stop if a cause chain cycles.
  const seen = new Set<object>();
  while (error && typeof error === "object" && !seen.has(error)) {
    seen.add(error);
    if ("code" in error && ["23505", "40001", "40P01"].includes(String(error.code))) {
      return true;
    }
    error = "cause" in error ? error.cause : null;
  }
  return false;
}

async function runMerge(params: {
  userId: string;
  token: string;
}): Promise<MergeResult> {
  const { userId, token } = params;

  return db.transaction(async (tx) => {
    // The one place two keys are taken. User first, always.
    await lock(tx, userLockKey(userId));
    await lock(tx, tokenLockKey(token));

    const guest = await tx
      .select({ id: carts.id })
      .from(carts)
      .where(activeGuestCart(token))
      .limit(1)
      .for("update");

    const guestCart = guest[0];

    if (!guestCart) return { merged: false, cartId: null, adjustments: [] };

    const userCartId = await findOrCreateUserCart(tx, userId);

    // Everything in one statement: the summing rule is the `least(...)` in the
    // conflict branch, and nothing is read into JavaScript on the way.
    await tx.execute(sql`
      insert into ${cartItems} (cart_id, product_id, quantity, added_unit_price_cents)
      select ${userCartId}::uuid, product_id, quantity, added_unit_price_cents
        from ${cartItems}
       where cart_id = ${guestCart.id}::uuid
      on conflict (cart_id, product_id) do update
         set quantity = least(
               ${cartItems}.quantity + excluded.quantity,
               ${MAX_LINE_QUANTITY}
             ),
             updated_at = now()
    `);

    const adjustments = await clampToStock(tx, userCartId);

    await tx.delete(cartItems).where(eq(cartItems.cartId, guestCart.id));

    await tx
      .update(carts)
      .set({ status: "merged", mergedIntoId: userCartId })
      .where(eq(carts.id, guestCart.id));

    await touchCart(tx, userCartId);

    return { merged: true, cartId: userCartId, adjustments };
  });
}
