/**
 * Store tables — hand-written, and deliberately NOT in the file that
 * `npm run auth:generate` writes to. That command overwrites its output whole,
 * so anything sharing a file with the auth tables is lost on the next run.
 *
 * Column names are not spelled out: `casing: "snake_case"` is set on both the
 * Drizzle client and drizzle-kit, so `priceCents` becomes `price_cents` in SQL.
 * Naming a column here would only create a second source of truth.
 *
 * Scope is products, categories, stock and shopping bags. Orders live in
 * orders.ts.
 */
import { relations, sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

import { user } from "./auth.ts";

/** Every table carries these, so rows can be ordered and audited by age. */
const timestamps = {
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

export const categories = pgTable(
  "categories",
  {
    id: uuid().primaryKey().defaultRandom(),
    /** The URL segment. The header and the breadcrumb both link to `/{slug}`. */
    slug: text().notNull(),
    name: text().notNull(),
    /** Navigation order. Was the order of the array in the sample catalogue. */
    position: integer().notNull().default(0),
    ...timestamps,
  },
  (table) => [uniqueIndex("categories_slug_key").on(table.slug)],
);

export const products = pgTable(
  "products",
  {
    id: uuid().primaryKey().defaultRandom(),
    slug: text().notNull(),
    name: text().notNull(),
    /**
     * Restricted rather than cascaded: deleting a category that still has
     * products in it is a mistake, not an instruction to delete the products.
     */
    categoryId: uuid()
      .notNull()
      .references(() => categories.id, { onDelete: "restrict" }),
    description: text().notNull(),
    /** Minor units. The name carries the unit so no caller has to guess. */
    priceCents: integer().notNull(),
    /** Set only when the piece is reduced; renders as a struck was-price. */
    compareAtPriceCents: integer(),
    badge: text(),
    /**
     * Display labels, not variants: there is one photographed colourway per
     * product. A `product_variants` table replaces this when variants land.
     */
    colors: text().array().notNull().default(sql`'{}'::text[]`),
    /** Composition, origin, care — the list under the buy column. */
    details: text().array().notNull().default(sql`'{}'::text[]`),
    /**
     * Units on hand. One number per product because there are no variants;
     * the app derives in-stock / low-stock / sold-out from it.
     */
    stock: integer().notNull().default(0),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("products_slug_key").on(table.slug),
    index("products_category_id_idx").on(table.categoryId),
    index("products_created_at_idx").on(table.createdAt),
    check("products_price_cents_positive", sql`${table.priceCents} > 0`),
    check("products_stock_non_negative", sql`${table.stock} >= 0`),
    // A "was" price below the current price would render as a discount upward.
    check(
      "products_compare_at_above_price",
      sql`${table.compareAtPriceCents} is null or ${table.compareAtPriceCents} > ${table.priceCents}`,
    ),
  ],
);

export const productImages = pgTable(
  "product_images",
  {
    id: uuid().primaryKey().defaultRandom(),
    productId: uuid()
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    url: text().notNull(),
    /** Describes the garment, not the photo: this is what a screen reader reads. */
    alt: text().notNull(),
    /** Gallery order. Position 0 is the frame the listing grid shows. */
    position: integer().notNull().default(0),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("product_images_product_id_position_key").on(
      table.productId,
      table.position,
    ),
  ],
);

/* -------------------------------------------------------------------------- *
 * Shopping bags.
 *
 * A bag belongs either to a signed-in customer (`userId`) or to an anonymous
 * visitor holding the matching `token` in an httpOnly cookie. Never both: when
 * a guest signs in, their bag is absorbed into the member bag and left behind
 * as a `merged` tombstone pointing at its target.
 *
 * No totals are stored. Subtotal, count and savings are derived from the
 * current `products` row on every read, so a price edit cannot leave a stale
 * number in a bag — the cost of a denormalised total is a cache-invalidation
 * bug waiting for the next markdown.
 * -------------------------------------------------------------------------- */

export const carts = pgTable(
  "carts",
  {
    /** Internal. Never put in a cookie, a URL or a client payload. */
    id: uuid().primaryKey().defaultRandom(),
    /**
     * The opaque secret the guest cookie carries — 32 random bytes, base64url.
     * Separate from `id` on purpose: the id travels through joins, logs and
     * error messages, while the token never leaves the cookie and this column,
     * so revoking a bag is a token update rather than a row rewrite.
     */
    token: text().notNull(),
    /** Null means a guest bag. `text`, because Better Auth generates `user.id`. */
    userId: text().references(() => user.id, { onDelete: "cascade" }),
    status: text().notNull().default("active"),
    /**
     * Set when this bag was absorbed into another one.
     *
     * Cascaded, not `set null`: `carts_merged_has_target` below requires a
     * `merged` row to name its target, so nulling this column would make the
     * row illegal and the delete would fail with a check violation instead.
     * That is reachable in one line of SQL — deleting a `user` cascades into
     * their active bag, which is the target every tombstone of theirs points
     * at. A tombstone whose target is gone has nothing left to resolve to, and
     * nothing reads one, so it goes with it.
     */
    mergedIntoId: uuid().references((): AnyPgColumn => carts.id, {
      onDelete: "cascade",
    }),
    /** Refreshed on each write; matches the cookie's `maxAge`. */
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("carts_token_key").on(table.token),
    /**
     * One active bag per customer, enforced by the database rather than by
     * application discipline. This is the backstop that makes concurrent bag
     * creation safe: a lost race fails the insert instead of producing a second
     * bag, and the loser re-selects the winner's row.
     */
    uniqueIndex("carts_user_active_key")
      .on(table.userId)
      .where(sql`user_id is not null and status = 'active'`),
    /** For a future sweep of abandoned guest bags. */
    index("carts_expires_at_idx").on(table.expiresAt),
    check("carts_status_known", sql`${table.status} in ('active', 'merged')`),
    check(
      "carts_merged_has_target",
      sql`${table.status} <> 'merged' or ${table.mergedIntoId} is not null`,
    ),
  ],
);

export const cartItems = pgTable(
  "cart_items",
  {
    id: uuid().primaryKey().defaultRandom(),
    cartId: uuid()
      .notNull()
      .references(() => carts.id, { onDelete: "cascade" }),
    /**
     * Cascaded, unlike `products.categoryId`'s restrict: deleting a product
     * should empty it out of the bags holding it, not be blocked by them.
     */
    productId: uuid()
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    quantity: integer().notNull(),
    /**
     * What the price was when the line was added. A record only — it drives the
     * "was $180, now $150" notice and never the arithmetic, which always reads
     * the live `products.priceCents`.
     */
    addedUnitPriceCents: integer().notNull(),
    ...timestamps,
  },
  (table) => [
    /**
     * One line per product, because there are no variants. This is what makes
     * every write an idempotent upsert — a double-clicked add updates the
     * quantity instead of creating a second line. Becomes
     * `(cartId, variantId)` when variants land.
     */
    uniqueIndex("cart_items_cart_id_product_id_key").on(
      table.cartId,
      table.productId,
    ),
    index("cart_items_product_id_idx").on(table.productId),
    // Mirrors MAX_LINE_QUANTITY in `src/lib/cart.ts`. Change one, change both.
    check(
      "cart_items_quantity_range",
      sql`${table.quantity} > 0 and ${table.quantity} <= 10`,
    ),
    check(
      "cart_items_added_price_positive",
      sql`${table.addedUnitPriceCents} > 0`,
    ),
  ],
);

/* Relations power the `db.query.*` API: `with: { category: true, images: true }`. */

export const categoriesRelations = relations(categories, ({ many }) => ({
  products: many(products),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  category: one(categories, {
    fields: [products.categoryId],
    references: [categories.id],
  }),
  images: many(productImages),
}));

export const productImagesRelations = relations(productImages, ({ one }) => ({
  product: one(products, {
    fields: [productImages.productId],
    references: [products.id],
  }),
}));

/** Lets a bag load in one trip: `with: { items: { with: { product: ... } } }`. */
export const cartsRelations = relations(carts, ({ many }) => ({
  items: many(cartItems),
}));

export const cartItemsRelations = relations(cartItems, ({ one }) => ({
  cart: one(carts, { fields: [cartItems.cartId], references: [carts.id] }),
  product: one(products, {
    fields: [cartItems.productId],
    references: [products.id],
  }),
}));

export type CategoryRow = typeof categories.$inferSelect;
export type ProductRow = typeof products.$inferSelect;
export type ProductImageRow = typeof productImages.$inferSelect;
export type CartRow = typeof carts.$inferSelect;
export type CartItemRow = typeof cartItems.$inferSelect;
