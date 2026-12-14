// @vitest-environment node
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "vitest";

/**
 * Database-backed regression tests for the shopping bag.
 *
 * These are the behaviours that cannot be checked without Postgres: ownership
 * scoping, SQL-side quantity arithmetic, the unique indexes, the advisory
 * locks, and the merge's idempotency. The pure arithmetic is covered without a
 * database in `src/lib/cart.test.ts`.
 *
 * **Skipped unless `CART_TEST_DATABASE_URL` is set.** `pnpm test` must stay
 * runnable without a database — CI has none, by design (see `.github/
 * workflows/ci.yml`) — so this file opts in rather than out. Point it at a
 * disposable database named atalier_cart_test. Each test deletes only its
 * own uniquely identified fixtures.
 *
 * `DATABASE_URL` is assigned from it before `@/db` is imported, because the
 * Drizzle client reads the variable on its first query and the modules under
 * test import the shared client rather than taking one as an argument.
 */

const TEST_DATABASE_URL = process.env.CART_TEST_DATABASE_URL;
const describeWithDatabase = TEST_DATABASE_URL ? describe : describe.skip;

describeWithDatabase("cart mutations", () => {
  let mutations: typeof import("./cart");
  let database: typeof import("@/db");
  let schema: typeof import("@/db/schema");
  let cartLib: typeof import("@/lib/cart");

  /** A product the tests can price and stock however they need. */
  async function seedProduct(options: {
    name: string;
    priceCents?: number;
    stock?: number;
  }): Promise<string> {
    const [row] = await database.db
      .insert(schema.products)
      .values({
        slug: `test-${randomUUID()}`,
        name: options.name,
        categoryId,
        description: "Synthetic fixture.",
        priceCents: options.priceCents ?? 20_000,
        stock: options.stock ?? 5,
      })
      .returning({ id: schema.products.id });

    return row.id;
  }

  async function seedUser(): Promise<string> {
    const id = `user_${randomUUID()}`;

    await database.db.insert(schema.user).values({
      id,
      name: "Test Shopper",
      email: `${id}@example.test`,
    });

    users.push(id);
    return id;
  }

  /** A guest owner holding a token that no bag uses yet. */
  function guest(token?: string): import("./cart").CartOwner {
    const newToken = `tok_${randomUUID()}`;
    tokens.push(newToken);
    return {
      userId: null,
      token: token ?? null,
      newToken,
    };
  }

  function member(userId: string, token?: string): import("./cart").CartOwner {
    return { userId, token: token ?? null, newToken: `tok_${randomUUID()}` };
  }

  async function lineFor(cartId: string, productId: string) {
    return database.db.query.cartItems.findFirst({
      where: (items, { and, eq }) =>
        and(eq(items.cartId, cartId), eq(items.productId, productId)),
    });
  }

  async function itemsIn(cartId: string) {
    return database.db.query.cartItems.findMany({
      where: (items, { eq }) => eq(items.cartId, cartId),
    });
  }

  let categoryId: string;
  const users: string[] = [];
  const tokens: string[] = [];

  beforeAll(async () => {
    if (!TEST_DATABASE_URL || new URL(TEST_DATABASE_URL).pathname !== "/atalier_cart_test") {
      throw new Error("Use a dedicated atalier_cart_test database");
    }
    process.env.DATABASE_URL = TEST_DATABASE_URL;

    mutations = await import("./cart");
    database = await import("@/db");
    schema = await import("@/db/schema");
    cartLib = await import("@/lib/cart");
  });

  beforeEach(async () => {
    const [category] = await database.db
      .insert(schema.categories)
      .values({ slug: `cat-${randomUUID()}`, name: "Knitwear" })
      .returning({ id: schema.categories.id });

    categoryId = category.id;
  });

  afterEach(async () => {
    if (!database || !categoryId) return;
    const { carts, products, categories, user } = schema;
    await database.db.transaction(async (tx) => {
      if (tokens.length) await tx.delete(carts).where(inArray(carts.token, tokens));
      if (users.length) await tx.delete(user).where(inArray(user.id, users));
      await tx.delete(products).where(eq(products.categoryId, categoryId));
      await tx.delete(categories).where(eq(categories.id, categoryId));
    });
    tokens.length = users.length = 0;
  });

  afterAll(async () => {
    if (!database) return;
    // Closes the pool so the worker exits on its own. `src/db/index.ts` types
    // the client as `NodePgDatabase<typeof schema>`, which does not carry the
    // `$client` handle the driver factory adds, so it is reached through a cast
    // rather than by widening the application's type for a test's benefit.
    const { $client } = database.db as unknown as {
      $client: { end: () => Promise<void> };
    };

    await $client.end();
  });

  /* ---------------------------------------------------------------- *
   * Adding
   * ---------------------------------------------------------------- */

  test("a guest add creates one bag, issues a token and records the live price", async () => {
    const productId = await seedProduct({ name: "Poncho", priceCents: 18_000 });
    const owner = guest();

    const result = await mutations.addItemToCart({
      owner,
      productId,
      quantity: 2,
    });

    expect(result).toMatchObject({ ok: true, quantity: 2 });
    if (!result.ok) throw new Error("unreachable");
    expect(result.issuedToken).toBe(owner.newToken);

    const line = await lineFor(result.cartId, productId);

    expect(line).toMatchObject({ quantity: 2, addedUnitPriceCents: 18_000 });

    const cart = await database.db.query.carts.findFirst({
      where: (carts, { eq }) => eq(carts.id, result.cartId),
    });

    expect(cart).toMatchObject({ userId: null, status: "active" });
    expect(cart?.token).toBe(owner.newToken);
  });

  test("adding the same product again sums into one line", async () => {
    const productId = await seedProduct({ name: "Poncho", stock: 9 });
    const first = await mutations.addItemToCart({
      owner: guest(),
      productId,
      quantity: 2,
    });
    if (!first.ok) throw new Error("unreachable");

    const second = await mutations.addItemToCart({
      owner: guest(first.issuedToken),
      productId,
      quantity: 3,
    });

    expect(second).toMatchObject({ ok: true, cartId: first.cartId, quantity: 5 });
    expect(await itemsIn(first.cartId)).toHaveLength(1);
  });

  test("an add beyond stock is clamped to stock and says why", async () => {
    const productId = await seedProduct({ name: "Last one", stock: 2 });

    const result = await mutations.addItemToCart({
      owner: guest(),
      productId,
      quantity: 7,
    });

    expect(result).toMatchObject({ ok: true, quantity: 2, clamped: "stock" });
  });

  test("an add beyond the per-line cap is clamped to it", async () => {
    const productId = await seedProduct({ name: "Plentiful", stock: 500 });

    const result = await mutations.addItemToCart({
      owner: guest(),
      productId,
      quantity: cartLib.MAX_LINE_QUANTITY + 5,
    });

    expect(result).toMatchObject({
      ok: true,
      quantity: cartLib.MAX_LINE_QUANTITY,
      clamped: "max",
    });
  });

  test("a sold-out product is refused, not clamped to zero", async () => {
    const productId = await seedProduct({ name: "Gone", stock: 0 });

    const result = await mutations.addItemToCart({
      owner: guest(),
      productId,
      quantity: 1,
    });

    expect(result).toMatchObject({ ok: false, reason: "sold-out" });
  });

  test("a product that does not exist is refused without creating a bag", async () => {
    const before = await database.db.query.carts.findMany();

    const result = await mutations.addItemToCart({
      owner: guest(),
      productId: randomUUID(),
      quantity: 1,
    });

    expect(result).toMatchObject({ ok: false, reason: "not-found" });
    expect(await database.db.query.carts.findMany()).toHaveLength(before.length);
  });

  test("a token naming a merged bag starts a new bag rather than writing into the tombstone", async () => {
    const productId = await seedProduct({ name: "Poncho", stock: 9 });
    const userId = await seedUser();

    const guestAdd = await mutations.addItemToCart({
      owner: guest(),
      productId,
      quantity: 1,
    });
    if (!guestAdd.ok) throw new Error("unreachable");
    const staleToken = guestAdd.issuedToken!;

    await mutations.reconcileGuestCart({ userId, token: staleToken });

    const afterMerge = await mutations.addItemToCart({
      owner: guest(staleToken),
      productId,
      quantity: 1,
    });

    expect(afterMerge).toMatchObject({ ok: true });
    if (!afterMerge.ok) throw new Error("unreachable");
    expect(afterMerge.cartId).not.toBe(guestAdd.cartId);
    expect(afterMerge.issuedToken).toBeDefined();
  });

  /* ---------------------------------------------------------------- *
   * Concurrency
   * ---------------------------------------------------------------- */

  test("concurrent adds of one product produce one line with every increment", async () => {
    const productId = await seedProduct({ name: "Popular", stock: 50 });
    const userId = await seedUser();

    const results = await Promise.all(
      Array.from({ length: 6 }, () =>
        mutations.addItemToCart({
          owner: member(userId),
          productId,
          quantity: 1,
        }),
      ),
    );

    for (const result of results) expect(result.ok).toBe(true);

    const userCarts = await database.db.query.carts.findMany({
      where: (carts, { eq }) => eq(carts.userId, userId),
    });

    // The partial unique index is the backstop; the advisory lock is what makes
    // this the common path rather than a retry storm.
    expect(userCarts).toHaveLength(1);

    const lines = await itemsIn(userCarts[0].id);

    expect(lines).toHaveLength(1);
    expect(lines[0].quantity).toBe(6);
  });

  /* ---------------------------------------------------------------- *
   * Ownership
   * ---------------------------------------------------------------- */

  test("another visitor's line cannot be changed or removed", async () => {
    const productId = await seedProduct({ name: "Poncho", stock: 9 });

    const victim = await mutations.addItemToCart({
      owner: guest(),
      productId,
      quantity: 2,
    });
    if (!victim.ok) throw new Error("unreachable");

    const victimLine = await lineFor(victim.cartId, productId);
    const attacker = await mutations.addItemToCart({
      owner: guest(),
      productId,
      quantity: 1,
    });
    if (!attacker.ok) throw new Error("unreachable");

    const changed = await mutations.setCartItemQuantity({
      owner: guest(attacker.issuedToken),
      itemId: victimLine!.id,
      quantity: 9,
    });
    const removed = await mutations.removeCartItem({
      owner: guest(attacker.issuedToken),
      itemId: victimLine!.id,
    });

    expect(changed).toMatchObject({ ok: false, reason: "not-found" });
    expect(removed).toMatchObject({ ok: false, reason: "not-found" });
    expect(await lineFor(victim.cartId, productId)).toMatchObject({
      quantity: 2,
    });
  });

  test("a member cannot reach a guest bag's line, and the reverse", async () => {
    const productId = await seedProduct({ name: "Poncho", stock: 9 });
    const userId = await seedUser();

    const guestAdd = await mutations.addItemToCart({
      owner: guest(),
      productId,
      quantity: 1,
    });
    const memberAdd = await mutations.addItemToCart({
      owner: member(userId),
      productId,
      quantity: 1,
    });
    if (!guestAdd.ok || !memberAdd.ok) throw new Error("unreachable");

    const guestLine = await lineFor(guestAdd.cartId, productId);
    const memberLine = await lineFor(memberAdd.cartId, productId);

    // A signed-in caller resolves to their own bag even while still holding the
    // guest cookie, so the guest line is out of reach.
    expect(
      await mutations.removeCartItem({
        owner: member(userId, guestAdd.issuedToken),
        itemId: guestLine!.id,
      }),
    ).toMatchObject({ ok: false, reason: "not-found" });

    expect(
      await mutations.removeCartItem({
        owner: guest(guestAdd.issuedToken),
        itemId: memberLine!.id,
      }),
    ).toMatchObject({ ok: false, reason: "not-found" });
  });

  test("a visitor with no bag cannot change or empty one", async () => {
    expect(
      await mutations.setCartItemQuantity({
        owner: guest(),
        itemId: randomUUID(),
        quantity: 2,
      }),
    ).toMatchObject({ ok: false, reason: "not-found" });

    expect(await mutations.clearCart({ owner: guest() })).toMatchObject({
      ok: false,
      reason: "empty",
    });
  });

  /* ---------------------------------------------------------------- *
   * Quantity and fresh stock
   * ---------------------------------------------------------------- */

  test("setting a quantity clamps to stock read at write time", async () => {
    const productId = await seedProduct({ name: "Poncho", stock: 9 });
    const added = await mutations.addItemToCart({
      owner: guest(),
      productId,
      quantity: 4,
    });
    if (!added.ok) throw new Error("unreachable");

    const line = await lineFor(added.cartId, productId);

    // Stock drops after the page was rendered — the cached catalogue still
    // reports nine.
    await database.db
      .update(schema.products)
      .set({ stock: 2 })
      .where(eq(schema.products.id, productId));

    const result = await mutations.setCartItemQuantity({
      owner: guest(added.issuedToken),
      itemId: line!.id,
      quantity: 8,
    });

    expect(result).toMatchObject({ ok: true, quantity: 2, clamped: "stock" });
    expect(await lineFor(added.cartId, productId)).toMatchObject({ quantity: 2 });
  });

  test("a line whose product sold out after it was added cannot be increased", async () => {
    const productId = await seedProduct({ name: "Poncho", stock: 3 });
    const added = await mutations.addItemToCart({
      owner: guest(),
      productId,
      quantity: 2,
    });
    if (!added.ok) throw new Error("unreachable");

    const line = await lineFor(added.cartId, productId);

    await database.db
      .update(schema.products)
      .set({ stock: 0 })
      .where(eq(schema.products.id, productId));

    expect(
      await mutations.setCartItemQuantity({
        owner: guest(added.issuedToken),
        itemId: line!.id,
        quantity: 3,
      }),
    ).toMatchObject({ ok: false, reason: "sold-out" });

    // Left in place rather than deleted: the bag page shows it so it can be
    // removed deliberately, and the totals already treat it as unsellable.
    expect(await lineFor(added.cartId, productId)).toMatchObject({ quantity: 2 });
  });

  test("a price change does not rewrite what the line was added at", async () => {
    const productId = await seedProduct({ name: "Poncho", priceCents: 18_000 });
    const added = await mutations.addItemToCart({
      owner: guest(),
      productId,
      quantity: 1,
    });
    if (!added.ok) throw new Error("unreachable");

    await database.db
      .update(schema.products)
      .set({ priceCents: 15_000 })
      .where(eq(schema.products.id, productId));

    const line = await lineFor(added.cartId, productId);

    expect(line?.addedUnitPriceCents).toBe(18_000);

    // A later add re-stamps nothing either: the record stays as first written.
    await mutations.addItemToCart({
      owner: guest(added.issuedToken),
      productId,
      quantity: 1,
    });

    expect(await lineFor(added.cartId, productId)).toMatchObject({
      quantity: 2,
      addedUnitPriceCents: 18_000,
    });
  });

  test("removing and emptying touch only the caller's bag", async () => {
    const first = await seedProduct({ name: "One" });
    const second = await seedProduct({ name: "Two" });

    const mine = await mutations.addItemToCart({
      owner: guest(),
      productId: first,
      quantity: 1,
    });
    if (!mine.ok) throw new Error("unreachable");

    await mutations.addItemToCart({
      owner: guest(mine.issuedToken),
      productId: second,
      quantity: 1,
    });

    const theirs = await mutations.addItemToCart({
      owner: guest(),
      productId: first,
      quantity: 1,
    });
    if (!theirs.ok) throw new Error("unreachable");

    const line = await lineFor(mine.cartId, first);

    expect(
      await mutations.removeCartItem({
        owner: guest(mine.issuedToken),
        itemId: line!.id,
      }),
    ).toMatchObject({ ok: true });
    expect(await itemsIn(mine.cartId)).toHaveLength(1);

    expect(
      await mutations.clearCart({ owner: guest(mine.issuedToken) }),
    ).toMatchObject({ ok: true });
    expect(await itemsIn(mine.cartId)).toHaveLength(0);
    expect(await itemsIn(theirs.cartId)).toHaveLength(1);
  });

  /* ---------------------------------------------------------------- *
   * The merge
   * ---------------------------------------------------------------- */

  test("signing in sums the guest bag into the member bag and tombstones the guest row", async () => {
    const shared = await seedProduct({ name: "Shared", stock: 9 });
    const guestOnly = await seedProduct({ name: "Guest only", stock: 9 });
    const userId = await seedUser();

    const memberAdd = await mutations.addItemToCart({
      owner: member(userId),
      productId: shared,
      quantity: 2,
    });
    const guestAdd = await mutations.addItemToCart({
      owner: guest(),
      productId: shared,
      quantity: 3,
    });
    if (!memberAdd.ok || !guestAdd.ok) throw new Error("unreachable");

    await mutations.addItemToCart({
      owner: guest(guestAdd.issuedToken),
      productId: guestOnly,
      quantity: 1,
    });

    const merge = await mutations.reconcileGuestCart({
      userId,
      token: guestAdd.issuedToken!,
    });

    expect(merge).toMatchObject({ merged: true, cartId: memberAdd.cartId });

    const lines = await itemsIn(memberAdd.cartId);

    expect(lines).toHaveLength(2);
    expect(
      await lineFor(memberAdd.cartId, shared),
    ).toMatchObject({ quantity: 5 });
    expect(
      await lineFor(memberAdd.cartId, guestOnly),
    ).toMatchObject({ quantity: 1 });

    const guestCart = await database.db.query.carts.findFirst({
      where: (carts, { eq }) => eq(carts.id, guestAdd.cartId),
    });

    expect(guestCart).toMatchObject({
      status: "merged",
      mergedIntoId: memberAdd.cartId,
      userId: null,
    });
    expect(await itemsIn(guestAdd.cartId)).toHaveLength(0);
  });

  test("a repeated merge is a no-op rather than a doubling", async () => {
    const productId = await seedProduct({ name: "Poncho", stock: 9 });
    const userId = await seedUser();

    const memberAdd = await mutations.addItemToCart({
      owner: member(userId),
      productId,
      quantity: 2,
    });
    const guestAdd = await mutations.addItemToCart({
      owner: guest(),
      productId,
      quantity: 3,
    });
    if (!memberAdd.ok || !guestAdd.ok) throw new Error("unreachable");

    const token = guestAdd.issuedToken!;

    const first = await mutations.reconcileGuestCart({ userId, token });
    const second = await mutations.reconcileGuestCart({ userId, token });
    const third = await mutations.reconcileGuestCart({ userId, token });

    expect(first.merged).toBe(true);
    expect(second).toMatchObject({ merged: false, cartId: null });
    expect(third).toMatchObject({ merged: false, cartId: null });
    expect(await lineFor(memberAdd.cartId, productId)).toMatchObject({
      quantity: 5,
    });
  });

  test("concurrent merges of one guest bag do not double a quantity", async () => {
    const productId = await seedProduct({ name: "Poncho", stock: 9 });
    const userId = await seedUser();

    const memberAdd = await mutations.addItemToCart({
      owner: member(userId),
      productId,
      quantity: 1,
    });
    const guestAdd = await mutations.addItemToCart({
      owner: guest(),
      productId,
      quantity: 2,
    });
    if (!memberAdd.ok || !guestAdd.ok) throw new Error("unreachable");

    const token = guestAdd.issuedToken!;

    const results = await Promise.all([
      mutations.reconcileGuestCart({ userId, token }),
      mutations.reconcileGuestCart({ userId, token }),
      mutations.reconcileGuestCart({ userId, token }),
    ]);

    expect(results.filter((result) => result.merged)).toHaveLength(1);
    expect(await lineFor(memberAdd.cartId, productId)).toMatchObject({
      quantity: 3,
    });
  });

  test("the merge clamps the summed quantity to current stock and reports it", async () => {
    const reduced = await seedProduct({ name: "Reduced", stock: 9 });
    const gone = await seedProduct({ name: "Gone", stock: 9 });
    const userId = await seedUser();

    const memberAdd = await mutations.addItemToCart({
      owner: member(userId),
      productId: reduced,
      quantity: 4,
    });
    const guestAdd = await mutations.addItemToCart({
      owner: guest(),
      productId: reduced,
      quantity: 4,
    });
    if (!memberAdd.ok || !guestAdd.ok) throw new Error("unreachable");

    await mutations.addItemToCart({
      owner: guest(guestAdd.issuedToken),
      productId: gone,
      quantity: 2,
    });

    await database.db
      .update(schema.products)
      .set({ stock: 3 })
      .where(eq(schema.products.id, reduced));
    await database.db
      .update(schema.products)
      .set({ stock: 0 })
      .where(eq(schema.products.id, gone));

    const merge = await mutations.reconcileGuestCart({
      userId,
      token: guestAdd.issuedToken!,
    });

    expect(merge.merged).toBe(true);
    expect(merge.adjustments).toEqual(
      expect.arrayContaining([
        { productName: "Gone", quantity: null },
        { productName: "Reduced", quantity: 3 },
      ]),
    );

    const lines = await itemsIn(memberAdd.cartId);

    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ productId: reduced, quantity: 3 });

    // Nothing was left behind in the guest bag either.
    expect(await itemsIn(guestAdd.cartId)).toHaveLength(0);
  });

  test("a merge with nothing to merge creates no member bag", async () => {
    const userId = await seedUser();

    const merge = await mutations.reconcileGuestCart({
      userId,
      token: `tok_${randomUUID()}`,
    });

    expect(merge).toMatchObject({ merged: false, cartId: null });
    expect(
      await database.db.query.carts.findMany({
        where: (carts, { eq }) => eq(carts.userId, userId),
      }),
    ).toHaveLength(0);
  });

  test("a bag already owned by someone is never adopted by another account", async () => {
    const productId = await seedProduct({ name: "Poncho", stock: 9 });
    const owner = await seedUser();
    const other = await seedUser();

    const ownerAdd = await mutations.addItemToCart({
      owner: member(owner),
      productId,
      quantity: 2,
    });
    if (!ownerAdd.ok) throw new Error("unreachable");

    const ownerCart = await database.db.query.carts.findFirst({
      where: (carts, { eq }) => eq(carts.id, ownerAdd.cartId),
    });

    // The member bag's token is internal and never leaves the server, but even
    // handed one, the merge refuses: it only ever absorbs an unclaimed bag.
    const merge = await mutations.reconcileGuestCart({
      userId: other,
      token: ownerCart!.token,
    });

    expect(merge).toMatchObject({ merged: false, cartId: null });
    expect(await lineFor(ownerAdd.cartId, productId)).toMatchObject({
      quantity: 2,
    });
    expect(
      await database.db.query.carts.findMany({
        where: (carts, { eq }) => eq(carts.userId, other),
      }),
    ).toHaveLength(0);
  });

  test("expired guest bags are invisible, immutable and excluded from merges", async () => {
    const { activeGuestCart } = await import("../guest-cart");
    const productId = await seedProduct({ name: "Scarf" });
    const first = await mutations.addItemToCart({ owner: guest(), productId, quantity: 1 });
    if (!first.ok || !first.issuedToken) throw new Error("Missing guest bag");
    const token = first.issuedToken;
    const owner = guest(token);
    const [item] = await itemsIn(first.cartId);
    await database.db.update(schema.carts).set({ expiresAt: new Date(0) })
      .where(eq(schema.carts.id, first.cartId));
    expect(await database.db.query.carts.findFirst({ where: activeGuestCart(token) })).toBeUndefined();
    expect((await mutations.setCartItemQuantity({ owner, itemId: item.id, quantity: 2 })).ok).toBe(false);
    expect((await mutations.removeCartItem({ owner, itemId: item.id })).ok).toBe(false);
    expect((await mutations.clearCart({ owner })).ok).toBe(false);
    expect((await mutations.reconcileGuestCart({ userId: await seedUser(), token })).merged).toBe(false);
    const next = await mutations.addItemToCart({ owner, productId, quantity: 1 });
    expect(next.issuedToken).toBe(owner.newToken);
    expect(next.issuedToken).not.toBe(token);
    expect((await itemsIn(first.cartId))[0].quantity).toBe(1);
  });

  test("a successful edit renews the guest token and database expiry together", async () => {
    const productId = await seedProduct({ name: "Shirt" });
    const first = await mutations.addItemToCart({ owner: guest(), productId, quantity: 1 });
    if (!first.ok || !first.issuedToken) throw new Error("Missing guest bag");
    const [item] = await itemsIn(first.cartId);
    const soon = new Date(Date.now() + 60_000);
    await database.db.update(schema.carts).set({ expiresAt: soon }).where(eq(schema.carts.id, first.cartId));
    const edit = await mutations.setCartItemQuantity({
      owner: guest(first.issuedToken), itemId: item.id, quantity: 2,
    });
    expect(edit).toMatchObject({ ok: true, issuedToken: first.issuedToken });
    const row = await database.db.query.carts.findFirst({ where: eq(schema.carts.id, first.cartId) });
    expect(row!.expiresAt.getTime()).toBeGreaterThan(soon.getTime());
  });

  test("deleting a member cascades to merged bags only", async () => {
    const userId = await seedUser();
    const productId = await seedProduct({ name: "Boots" });
    const first = await mutations.addItemToCart({ owner: guest(), productId, quantity: 1 });
    const other = await mutations.addItemToCart({ owner: guest(), productId, quantity: 1 });
    if (!first.ok || !first.issuedToken || !other.ok) throw new Error("Missing guest bag");
    const merged = await mutations.reconcileGuestCart({ userId, token: first.issuedToken });
    expect(merged.merged).toBe(true);
    await database.db.delete(schema.user).where(eq(schema.user.id, userId));
    expect(await database.db.query.carts.findMany({
      where: inArray(schema.carts.id, [first.cartId, merged.cartId!]),
    })).toHaveLength(0);
    expect(await itemsIn(other.cartId)).toHaveLength(1);
  });

  test("a full bag keeps guest lines on merge but refuses new distinct additions", async () => {
    const userId = await seedUser();
    const owner = member(userId);
    const ids = await database.db.insert(schema.products).values(
      Array.from({ length: cartLib.MAX_CART_LINES + 2 }, () => ({
        slug: randomUUID(), name: "Jacket", categoryId, description: "Fixture", priceCents: 500, stock: 5,
      })),
    ).returning({ id: schema.products.id });
    const first = await mutations.addItemToCart({ owner, productId: ids[0].id, quantity: 1 });
    if (!first.ok) throw new Error("Missing member bag");
    await database.db.insert(schema.cartItems).values(ids.slice(1, -2).map(({ id }) => ({
      cartId: first.cartId, productId: id, quantity: 1, addedUnitPriceCents: 500,
    })));
    const extra = await mutations.addItemToCart({ owner: guest(), productId: ids.at(-2)!.id, quantity: 1 });
    await mutations.reconcileGuestCart({ userId, token: extra.issuedToken! });
    expect(await itemsIn(first.cartId)).toHaveLength(cartLib.MAX_CART_LINES + 1);
    expect(await mutations.addItemToCart({ owner, productId: ids.at(-1)!.id, quantity: 1 }))
      .toMatchObject({ ok: false, reason: "cart-full" });
  });
});

test("only retry transient PostgreSQL errors, including wrapped errors", async () => {
  const { isTransientWriteError } = await import("./cart");
  expect(isTransientWriteError({ cause: { code: "40001" } })).toBe(true);
  expect(isTransientWriteError({ code: "40P01" })).toBe(true);
  expect(isTransientWriteError({ cause: { code: "23503" } })).toBe(false);
});
