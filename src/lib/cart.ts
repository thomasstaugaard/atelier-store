/**
 * The rules of a shopping bag, as pure functions of rows — no database, no
 * React, no `next/headers` — mirroring `src/lib/product.ts`. Everything here is
 * safe to call from a Server Component, a Client Component, a Server Action or
 * a test.
 *
 * Money is integer cents throughout. Nothing in this file accepts a price from
 * a caller that could have come from a browser: a line is priced from the
 * product row it points at.
 */

/**
 * The most of one product a single bag line may hold. Mirrored by the
 * `cart_items_quantity_range` check in `src/db/schema/store.ts`, so a write
 * that skipped this constant would still be refused by the database.
 */
export const MAX_LINE_QUANTITY = 10;

/**
 * Limit new distinct additions. A merge preserves existing lines from both bags.
 *
 * A **soft** limit, and only on adding a product the bag does not already
 * hold: adding more of an existing line is always allowed, and the merge is a
 * documented exception that keeps every line (see `reconcileGuestCart`). A bag
 * over the cap is therefore legal; it simply accepts no new distinct products
 * until it is back under it.
 */
export const MAX_CART_LINES = 50;

/** Lifetime of a guest bag and its cookie after adding or editing a line. */
export const CART_TTL_DAYS = 30;

/** The guest bag cookie. Opaque, httpOnly, and not a session. */
export const CART_COOKIE_NAME = "atalier_cart";

/**
 * First argument to `pg_advisory_xact_lock(int4, int4)`, so cart locks cannot
 * collide with another subsystem's advisory locks.
 */
export const CART_LOCK_NAMESPACE = 0x4154; // "AT"

/**
 * A 32-bit lock key, hashed in TypeScript rather than by Postgres `hashtext`,
 * so the derivation is explicit, portable and testable.
 *
 * FNV-1a: not cryptographic, and does not need to be. A collision between two
 * keys costs two unrelated writes a little serialisation, never correctness —
 * the unique indexes are what guarantee the outcome.
 */
export function cartLockKey(value: string): number {
  let hash = 0x811c9dc5;

  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    // hash * 16777619, kept in 32 bits without overflowing a JS number.
    hash = Math.imul(hash, 0x01000193);
  }

  // `| 0` reinterprets the 32 bits as signed, which is what int4 wants.
  return hash | 0;
}

/** Serialises every write to one customer's bag, creation included. */
export function userLockKey(userId: string): number {
  return cartLockKey(`user:${userId}`);
}

/** Serialises every write to one guest bag. */
export function tokenLockKey(token: string): number {
  return cartLockKey(`token:${token}`);
}

/** `expiresAt` for a bag written now. */
export function cartExpiry(from: Date = new Date()): Date {
  return new Date(from.getTime() + CART_TTL_DAYS * 24 * 60 * 60 * 1000);
}

/**
 * What a line can say about itself beyond its quantity.
 *
 * `sold-out`   the product has no stock at all; the line is unbuyable.
 * `reduced`    stock is positive but below the quantity asked for.
 * `price-changed` the live price differs from what was shown when it was added.
 */
export type CartIssueKind = "sold-out" | "reduced" | "price-changed";

export type CartIssue = {
  kind: CartIssueKind;
  productName: string;
  /** Present on `reduced`: what the line was clamped to. */
  available?: number;
  /** Present on `price-changed`. */
  addedUnitPriceCents?: number;
  unitPriceCents?: number;
};

/** One line of a rendered bag. Every money field is derived, never stored. */
export type CartLine = {
  id: string;
  productId: string;
  slug: string;
  name: string;
  categoryName: string;
  image: { url: string; alt: string } | null;
  quantity: number;
  /** Live price. */
  unitPriceCents: number;
  compareAtPriceCents: number | null;
  addedUnitPriceCents: number;
  stock: number;
  lineTotalCents: number;
  issues: CartIssue[];
};

export type CartView = {
  /** Null when the visitor has no bag row yet. */
  id: string | null;
  lines: CartLine[];
  itemCount: number;
  subtotalCents: number;
  /** What the compare-at prices add up to against what is being charged. */
  savingsCents: number;
  issues: CartIssue[];
};

export const EMPTY_CART: CartView = {
  id: null,
  lines: [],
  itemCount: 0,
  subtotalCents: 0,
  savingsCents: 0,
  issues: [],
};

/** The row shape a line is built from: the item joined to its live product. */
export type CartLineInput = {
  id: string;
  quantity: number;
  addedUnitPriceCents: number;
  product: {
    id: string;
    slug: string;
    name: string;
    priceCents: number;
    compareAtPriceCents: number | null;
    stock: number;
    category: { name: string };
    images: { url: string; alt: string }[];
  };
};

/**
 * Builds a line and the notices it carries.
 *
 * The quantity is *displayed* clamped to stock, so the subtotal a reader is
 * shown is one they could actually be charged, while the stored quantity is
 * only ever changed by a write. A read that silently rewrote the bag would
 * make crawlers and prefetches mutate data.
 */
export function toCartLine(item: CartLineInput): CartLine {
  const { product } = item;
  const sellable = Math.max(0, Math.min(item.quantity, product.stock));
  const issues: CartIssue[] = [];

  if (product.stock <= 0) {
    issues.push({ kind: "sold-out", productName: product.name });
  } else if (product.stock < item.quantity) {
    issues.push({
      kind: "reduced",
      productName: product.name,
      available: product.stock,
    });
  }

  if (item.addedUnitPriceCents !== product.priceCents) {
    issues.push({
      kind: "price-changed",
      productName: product.name,
      addedUnitPriceCents: item.addedUnitPriceCents,
      unitPriceCents: product.priceCents,
    });
  }

  const [image] = product.images;

  return {
    id: item.id,
    productId: product.id,
    slug: product.slug,
    name: product.name,
    categoryName: product.category.name,
    image: image ? { url: image.url, alt: image.alt } : null,
    quantity: item.quantity,
    unitPriceCents: product.priceCents,
    compareAtPriceCents: product.compareAtPriceCents,
    addedUnitPriceCents: item.addedUnitPriceCents,
    stock: product.stock,
    lineTotalCents: product.priceCents * sellable,
    issues,
  };
}

/**
 * Totals a bag.
 *
 * A sold-out line contributes nothing to the count or the subtotal — it is
 * shown so it can be removed, not charged for — and an over-ordered line
 * contributes only what is in stock.
 */
export function summariseCart(id: string | null, lines: CartLine[]): CartView {
  let itemCount = 0;
  let subtotalCents = 0;
  let savingsCents = 0;

  for (const line of lines) {
    const sellable = Math.max(0, Math.min(line.quantity, line.stock));

    itemCount += sellable;
    subtotalCents += line.unitPriceCents * sellable;

    if (line.compareAtPriceCents !== null) {
      savingsCents += (line.compareAtPriceCents - line.unitPriceCents) * sellable;
    }
  }

  return {
    id,
    lines,
    itemCount,
    subtotalCents,
    savingsCents,
    issues: lines.flatMap((line) => line.issues),
  };
}

/** How many units of a product may still be added, given what is already in. */
export function headroom(current: number, stock: number): number {
  return Math.max(0, Math.min(MAX_LINE_QUANTITY, stock) - current);
}

/* -------------------------------------------------------------------------- *
 * Action state
 *
 * Shared by every bag control, and kept here rather than beside the actions
 * because a `"use server"` module may only export async functions — the same
 * reason `src/lib/form-state.ts` exists for the account forms. This file is
 * pure and client-safe, so a Client Component can import the type and the
 * initial value without pulling a server module into the bundle.
 * -------------------------------------------------------------------------- */

export type CartActionState = {
  /** Null before the control has been used. */
  ok: boolean | null;
  /** What to show under the control: a refusal, or what was adjusted. */
  message: string | null;
  /** The quantity now stored, when the action settled one. */
  quantity: number | null;
};

export const initialCartActionState: CartActionState = {
  ok: null,
  message: null,
  quantity: null,
};
