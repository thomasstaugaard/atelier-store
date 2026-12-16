// @vitest-environment node
import { randomBytes, randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, expect, test, describe, vi } from "vitest";

import type { StartPayment } from "./orders";
import { quoteKey } from "@/lib/order";
import * as schema from "./schema";

vi.mock("next/cache", () => ({ revalidateTag: vi.fn() }));

const url = process.env.ORDER_TEST_DATABASE_URL;
const start: StartPayment = async (id, lines) => ({
  id: "cs_test_" + id, url: "https://checkout.stripe.com/test",
  status: "open", payment_status: "unpaid", livemode: false,
  client_reference_id: id, currency: "usd",
  amount_total: lines.reduce((total, l) => total + l.unitPriceCents * l.quantity, 0),
});

describe.skipIf(!url)("order transactions", () => {
  let api: typeof import("./orders");
  let db: typeof import("@/db").db;
  const categoryId = randomUUID();
  const ids: string[] = [];

  beforeAll(async () => {
    if (!url || new URL(url).pathname !== "/atalier_order_test") throw new Error("Dedicated test DB required");
    process.env.DATABASE_URL = url;
    db = (await import("@/db")).db;
    api = await import("./orders");
    await db.insert(schema.categories).values({ id: categoryId, slug: categoryId, name: "Test" });
  });

  afterAll(async () => {
    if (!db) return;
    if (ids.length) {
      await db.delete(schema.orders).where(inArray(schema.orders.userId, ids));
      await db.delete(schema.user).where(inArray(schema.user.id, ids));
    }
    await db.delete(schema.products).where(eq(schema.products.categoryId, categoryId));
    await db.delete(schema.categories).where(eq(schema.categories.id, categoryId));
    await (db as unknown as { $client: { end(): Promise<void> } }).$client.end();
  });

  async function bag(existing?: string) {
    const productId = existing ?? randomUUID();
    const userId = randomUUID();
    ids.push(userId);
    await db.insert(schema.user).values({ id: userId, name: "Shopper", email: userId + "@example.invalid" });
    if (!existing) await db.insert(schema.products).values({
      id: productId, slug: productId, categoryId, name: "Scarf",
      description: "Test", priceCents: 12950, stock: 1,
    });
    const [cart] = await db.insert(schema.carts).values({
      userId, token: randomUUID(), expiresAt: new Date(Date.now() + 3600000),
    }).returning();
    const [line] = await db.insert(schema.cartItems).values({
      cartId: cart.id, productId, quantity: 1, addedUnitPriceCents: 12950,
    }).returning();
    const key = quoteKey([{ ...line, name: "Scarf", unitPriceCents: 12950 }]);
    return {
      productId, userId, line, key,
      stock: async () => (await db.query.products.findFirst({ where: eq(schema.products.id, productId) }))!.stock,
      reserve: (gateway = start) => api.reserveOrder(userId, key, gateway),
    };
  }

  test("a retry shares one reservation and an expired session restores stock once", async () => {
    const b = await bag();
    const gateway = vi.fn(start);
    const results = await Promise.all([b.reserve(gateway), b.reserve(gateway)]);
    expect(results.map(r => r.kind).sort()).toEqual(["created", "pending"]);
    expect(gateway).toHaveBeenCalledTimes(1);
    expect(await b.stock()).toBe(0);
    const order = (await api.pendingOrder(b.userId))!;
    const event = { ...await start(order.id, [{ ...b.line, unitPriceCents: 12950, name: "Scarf" }]), status: "expired" };
    expect(await api.settleOrder(event)).toBe(true);
    expect(await api.settleOrder(event)).toBe(false);
    expect(await b.stock()).toBe(1);
    expect((await api.memberOrder(b.userId, order.id))?.status).toBe("expired");
  });

  test("two customers cannot reserve the last piece", async () => {
    const a = await bag();
    const b = await bag(a.productId);
    const results = await Promise.all([a.reserve(), b.reserve()]);
    expect(results.map(r => r.kind).sort()).toEqual(["changed", "created"]);
    expect(await a.stock()).toBe(0);
  });

  test("stale quote or provider failure leaves inventory intact", async () => {
    const b = await bag();
    await expect(b.reserve(async () => { throw new Error("offline"); })).rejects.toThrow("offline");
    expect(await b.stock()).toBe(1);
    await db.update(schema.products).set({ priceCents: 13900 }).where(eq(schema.products.id, b.productId));
    expect((await b.reserve()).kind).toBe("changed");
    expect(await api.pendingOrder(b.userId)).toBeUndefined();
  });

  test("order snapshots, access control, exact payment evidence and duplicate events", async () => {
    const b = await bag();
    await b.reserve();
    const order = (await api.pendingOrder(b.userId))!;
    expect(await api.memberOrder(randomUUID(), order.id)).toBeNull();
    await db.update(schema.products).set({ priceCents: 18900 }).where(eq(schema.products.id, b.productId));
    const paid = { ...await start(order.id, [{ ...b.line, name: "Scarf", unitPriceCents: 12950 }]),
      status: "complete", payment_status: "paid" };
    await expect(api.settleOrder({ ...paid, amount_total: 1 })).rejects.toThrow();
    expect(await api.settleOrder({ ...paid, livemode: true })).toBe(false);
    expect(await api.settleOrder(paid)).toBe(true);
    expect(await api.settleOrder(paid)).toBe(false);
    expect(await b.stock()).toBe(0);
    const saved = await api.memberOrder(b.userId, order.id);
    expect(saved?.status).toBe("paid");
    expect(saved?.lines[0].unitPriceCents).toBe(12950);
    expect(await db.query.cartItems.findFirst({ where: eq(schema.cartItems.id, b.line.id) })).toBeUndefined();
  });

  test("webhook rejects invalid signatures and settles a signed order only once", async () => {
    const { POST } = await import("@/app/api/stripe/webhook/route");
    const { stripeClient } = await import("@/lib/stripe");
    const b = await bag();
    await b.reserve();
    const order = (await api.pendingOrder(b.userId))!;
    const secret = "whsec_" + randomBytes(24).toString("hex");
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_dummy");
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", secret);
    try {
      const session = {
        id: order.stripeSessionId, client_reference_id: order.id,
        status: "complete", payment_status: "paid", amount_total: order.totalCents,
        currency: "usd", livemode: false,
      };
      const payload = JSON.stringify({
        object: "event", type: "checkout.session.completed", livemode: false, data: { object: session },
      });
      const signature = stripeClient().webhooks.generateTestHeaderString({ payload, secret });
      const deliver = (body: string) => POST(new Request("http://localhost/api/stripe/webhook", {
        method: "POST", headers: { "stripe-signature": signature }, body,
      }));
      expect((await deliver(payload + " ")).status).toBe(400);
      expect((await api.pendingOrder(b.userId))?.id).toBe(order.id);
      // A shopper may have edited the original line in another tab.
      await db.update(schema.cartItems).set({ quantity: 2 }).where(eq(schema.cartItems.id, b.line.id));
      for (const response of await Promise.all([deliver(payload), deliver(payload)])) {
        expect(response.status).toBe(200);
      }
      expect((await api.memberOrder(b.userId, order.id))?.status).toBe("paid");
      expect((await db.query.cartItems.findFirst({ where: eq(schema.cartItems.id, b.line.id) }))?.quantity).toBe(2);
      expect(await b.stock()).toBe(0);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
