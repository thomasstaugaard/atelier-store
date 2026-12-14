import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { db, type Database } from "@/db";
import { cartItems, carts, orderItems, orders, products } from "@/db/schema";
import { CART_LOCK_NAMESPACE, userLockKey } from "@/lib/cart";
import { currency } from "@/lib/product";
import { quoteKey, type QuoteLine, type PaymentEvidence } from "@/lib/order";

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

async function lockBag(tx: Tx, userId: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(${CART_LOCK_NAMESPACE}, ${userLockKey(userId)})`);
}

export function orderHistory(userId: string) {
  return db.select().from(orders).where(eq(orders.userId, userId)).orderBy(desc(orders.createdAt));
}

export async function memberOrder(userId: string, id: string) {
  const [order] = await db.select().from(orders)
    .where(and(eq(orders.userId, userId), eq(orders.id, id)));
  if (!order) return null;
  const lines = await db.select().from(orderItems).where(eq(orderItems.orderId, id))
    .orderBy(asc(orderItems.name));
  return { ...order, lines };
}

export async function pendingOrder(userId: string) {
  return db.query.orders.findFirst({
    where: and(eq(orders.userId, userId), eq(orders.status, "pending")),
  });
}

export type StartPayment = (id: string, lines: QuoteLine[]) => Promise<PaymentEvidence & { url: string | null }>;

export async function reserveOrder(userId: string, reviewed: string, start: StartPayment) {
  return db.transaction(async tx => {
    await lockBag(tx, userId);
    const existing = await tx.query.orders.findFirst({
      where: and(eq(orders.userId, userId), eq(orders.status, "pending")),
    });
    if (existing) return { kind: "pending", id: existing.id } as const;

    const lines = await tx.select({
      id: cartItems.id, productId: products.id, name: products.name,
      unitPriceCents: products.priceCents, quantity: cartItems.quantity, stock: products.stock,
    }).from(carts).innerJoin(cartItems, eq(cartItems.cartId, carts.id))
      .innerJoin(products, eq(products.id, cartItems.productId))
      .where(and(eq(carts.userId, userId), eq(carts.status, "active")))
      .orderBy(asc(products.id)).for("update", { of: products });

    if (!lines.length || quoteKey(lines) !== reviewed || lines.some(l => l.stock < l.quantity)) {
      return { kind: "changed" } as const;
    }
    const totalCents = lines.reduce((sum, l) => sum + l.quantity * l.unitPriceCents, 0);
    if (lines.length > 100 || totalCents > 99_999_999 || totalCents < 50) {
      return { kind: "unsupported" } as const;
    }

    const id = randomUUID();
    // Bound the external call in the Stripe client. A failure rolls back the
    // reservation. The URL is only returned after the transaction commits.
    for (const line of lines) {
      await tx.update(products).set({ stock: sql`${products.stock} - ${line.quantity}` })
        .where(eq(products.id, line.productId));
    }
    const session = await start(id, lines);
    if (session.livemode || session.status !== "open" || !session.url ||
        session.client_reference_id !== id || session.amount_total !== totalCents ||
        session.currency !== currency.toLowerCase()) {
      throw new Error("Checkout session did not match the order");
    }
    await tx.insert(orders).values({
      id, userId, stripeSessionId: session.id, currency, totalCents,
    });
    await tx.insert(orderItems).values(lines.map(line => ({
      orderId: id, productId: line.productId, name: line.name, cartItemId: line.id,
      unitPriceCents: line.unitPriceCents, quantity: line.quantity,
    })));
    return { kind: "created", id, url: session.url } as const;
  });
}

// Call only with a verified webhook object or an authenticated Stripe response.
export async function settleOrder(session: PaymentEvidence) {
  const paid = session.status === "complete" && session.payment_status === "paid";
  const expired = session.status === "expired" && session.payment_status === "unpaid";
  if (session.livemode || (!paid && !expired)) return false;
  return db.transaction(async tx => {
    const order = await tx.query.orders.findFirst({
      where: eq(orders.stripeSessionId, session.id),
    });
    if (!order) return false;
    if (order.id !== session.client_reference_id || session.amount_total !== order.totalCents ||
        session.currency !== order.currency.toLowerCase()) {
      throw new Error("Inconsistent payment evidence");
    }
    await lockBag(tx, order.userId);
    const [changed] = await tx.update(orders).set({
      status: paid ? "paid" : "expired", settledAt: new Date(),
    }).where(and(eq(orders.id, order.id), eq(orders.status, "pending"))).returning({ id: orders.id });
    if (!changed) return false;
    const lines = await tx.select().from(orderItems).where(eq(orderItems.orderId, order.id))
      .orderBy(asc(orderItems.productId));
    for (const line of lines) {
      if (expired) {
        await tx.update(products).set({ stock: sql`${products.stock} + ${line.quantity}` })
          .where(eq(products.id, line.productId));
      } else {
        // Leave newly added or edited lines alone while the user is at Stripe.
        await tx.delete(cartItems).where(and(eq(cartItems.id, line.cartItemId),
          eq(cartItems.productId, line.productId), eq(cartItems.quantity, line.quantity)));
      }
    }
    return true;
  });
}
