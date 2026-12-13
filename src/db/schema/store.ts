/**
 * Store tables — hand-written, and deliberately NOT in the file that
 * `npm run auth:generate` writes to. That command overwrites its output whole,
 * so anything sharing a file with the auth tables is lost on the next run.
 *
 * Column names are not spelled out: `casing: "snake_case"` is set on both the
 * Drizzle client and drizzle-kit, so `priceCents` becomes `price_cents` in SQL.
 * Naming a column here would only create a second source of truth.
 *
 * Scope is products, categories and stock. No variants, carts or orders yet.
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
} from "drizzle-orm/pg-core";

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

export type CategoryRow = typeof categories.$inferSelect;
export type ProductRow = typeof products.$inferSelect;
export type ProductImageRow = typeof productImages.$inferSelect;
