import { sql } from "drizzle-orm";
import {
  check, index, integer, pgTable, text, timestamp, uniqueIndex, uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import { products } from "./store";

export const orders = pgTable("orders", {
  id: uuid().primaryKey(),
  userId: text().notNull().references(() => user.id, { onDelete: "restrict" }),
  status: text({ enum: ["pending", "paid", "expired"] }).notNull().default("pending"),
  currency: text().notNull(),
  totalCents: integer().notNull(),
  stripeSessionId: text().notNull().unique(),
  createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  settledAt: timestamp({ withTimezone: true }),
}, (t) => [
  uniqueIndex("orders_one_pending").on(t.userId).where(sql`status = 'pending'`),
  index("orders_history").on(t.userId, t.createdAt),
  check("orders_total_positive", sql`${t.totalCents} > 0`),
  check("orders_status", sql`${t.status} in ('pending','paid','expired')`),
]);

export const orderItems = pgTable("order_items", {
  id: uuid().primaryKey().defaultRandom(),
  orderId: uuid().notNull().references(() => orders.id, { onDelete: "cascade" }),
  productId: uuid().notNull().references(() => products.id, { onDelete: "restrict" }),
  // The original bag line may disappear. The order must survive it.
  cartItemId: uuid().notNull(),
  name: text().notNull(),
  quantity: integer().notNull(),
  unitPriceCents: integer().notNull(),
}, (t) => [
  uniqueIndex("order_items_product").on(t.orderId, t.productId),
  check("order_items_positive", sql`${t.quantity} > 0 and ${t.unitPriceCents} > 0`),
]);
