# CART-01 — Guest and member bags

| | |
| --- | --- |
| Task | [CART-01](../BACKLOG.md#cart-01--guest-and-member-bags) — guest and member shopping bags |
| Owner | [Fullstack](../agents/fullstack.md) (Claude) |
| Branch | `feature/cart` |
| Baseline | `d48a509` (merge of `fix/auth` and `chore/testing-ci`) |
| Approval | Thomas approved the scope and the settled decisions before implementation |
| Reviews | Codex reviewed the auth integration this builds on ([AUTH-01](AUTH-01.md)) |

## Goal

A shopping bag that holds pieces for a guest and for a signed-in customer, survives a
browser restart, follows a customer across devices, and merges the two when a guest signs
in — with prices and stock settled by the server on every read and every write.

## Exclusions

Checkout, orders, payments, stock reservation, variants, a mini-cart drawer, and any
change to the catalogue caches. The bag is a holding area, not a contract: nothing in it
reserves or decrements stock.

## Settled decisions

- **Live pricing.** Every total comes from the current `products.priceCents`.
  `cart_items.addedUnitPriceCents` is a record only, and drives a price-change notice.
- **The merge sums quantities**, then clamps the sum to current stock.
- **Stock is validated against fresh database reads**, never against the cached catalogue.
- **No mini-cart drawer.** The bag icon links to `/cart`.
- **Zod for every action input**, reusing the existing dependency.

## Acceptance criteria

1. Add, change quantity, remove and empty, for a guest and for a member.
2. Invalid quantities and cross-owner mutations are refused and write nothing.
3. Stock and price changes are surfaced and never over-charge.
4. Repeated sign-in merges do not duplicate quantities.
5. The header count is correct without visiting `/cart`.
6. `/cart` is accessible and responsive; the static shell still prerenders.

## What was built

### Data

`carts` and `cart_items` in `src/db/schema/store.ts`, migration `drizzle/0002_brief_triton.sql`
(additive only: two `CREATE TABLE`s, their constraints and indexes — nothing existing is
altered or dropped).

- `carts`: `token` (the guest cookie's secret), nullable `userId` → `user.id`, `status`
  (`active` | `merged`), `mergedIntoId`, `expiresAt`. Unique on `token`; **partial** unique
  on `userId where user_id is not null and status = 'active'` — one active bag per customer,
  enforced by the database; index on `expiresAt` for a future sweep.
- `cart_items`: unique on `(cart_id, product_id)` — one line per product, which is what makes
  every write an idempotent upsert; `quantity` checked `> 0 and <= 10`, mirroring
  `MAX_LINE_QUANTITY`.
- No stored totals. Subtotal, count and savings are derived on every read.

### Modules

| file | role |
| --- | --- |
| `src/lib/cart.ts` | Constants, the TypeScript lock-key hash, and the pure total/issue maths. Client-safe. |
| `src/lib/cart-session.ts` | `server-only`. The only module that knows the `atalier_cart` cookie exists. |
| `src/lib/cart-merge.ts` | `server-only`, **not** an action module. `mergeGuestCartFor(userId)` and `mergeGuestCartForSession()`. |
| `src/lib/validation/cart.ts` | Zod schemas for the three action inputs. |
| `src/db/queries/cart.ts` | Read path. Uncached by design, React `cache()` for per-request dedupe. |
| `src/db/mutations/cart.ts` | Write path: resolve, add, set quantity, remove, clear, clamp, merge. No `next/headers`. |
| `src/app/cart/actions.ts` | The four Server Actions. Parse → resolve owner → write → `refresh()`. |
| `src/app/cart/page.tsx` | Static shell plus `<Suspense>` around the contents. |
| `src/components/` | `cart-badge`, `cart-contents`, `cart-line-item`, `cart-summary`, `quantity-stepper`, `add-to-bag`. |

Modified: `src/db/schema/store.ts`, `src/lib/auth-request.ts` (returns the established
`userId`), `src/app/(auth)/actions.ts` (two merge calls), `src/components/site-header.tsx`
(a `bag` slot, replacing the hardcoded `0`), `src/app/layout.tsx` (renders the badge into
it), `src/app/products/[slug]/page.tsx` (the placeholder button becomes `<AddToBag>`),
`CLAUDE.md`. `src/app/globals.css` is untouched — existing classes only. `src/lib/dal.ts`
needed no change: the auth work had already added `getSessionUserId`.

### Security posture

- Ownership is re-derived on every write from the live session plus the httpOnly cookie. No
  cart id, price, total or user id is ever accepted from a caller; every `cart_items` write
  is scoped `(itemId, resolvedCartId)`, so a stolen item id addresses nothing.
- The cookie is `httpOnly`, `sameSite: "lax"`, `secure` in production, 30 days, 256 bits of
  entropy. It is not a session and grants no account access.
- Every write takes a transaction-scoped advisory lock (user key before token key, so
  deadlock is structurally impossible) and computes quantities in SQL. The unique indexes are
  the backstops.
- The guest cookie is deleted at merge, so a signed-in customer holds no bag cookie and
  signing out leaves a genuinely empty guest bag.

## Deviations from the approved plan, and why

1. **The merge helper is a plain server module, not an exported Server Action.** The plan put
   `mergeGuestCart` in `src/app/cart/actions.ts`. Every export of a `"use server"` file is a
   callable endpoint, so an exported merge taking a user id would let anyone POST a guest
   token into someone else's account. It lives in `src/lib/cart-merge.ts` instead.
2. **`callAuthEndpoint` now returns the established `userId`.** The plan assumed the merge
   could read the session in `login`/`register`. It cannot: `headers()` in a Server Action
   holds the *incoming* request's headers, so the session that call just minted is not
   visible there — a session read would still describe the signed-out visitor and merge
   nothing. The id is taken from Better Auth's own verified response instead. Everything else
   in the auth flow is unchanged, throttling and cookie forwarding included.
3. **The bag's stepper uses `useFormStatus`, not `useOptimistic`.** `useOptimistic` has to be
   written from inside the action, which means passing an inline function to `action` — and an
   inline client function is not a server reference, so React cannot render the hidden action
   fields that make the form work without JavaScript. Measured: with the inline wrapper, a
   no-script quantity submit changed nothing. `useFormStatus().data` gives the same in-flight
   number and keeps the form working.
4. **The migration is `0002`, not `0001`.** The auth work landed `0001_majestic_prima`.

## Checks run

All from this worktree, against a disposable Postgres cluster created with `initdb` on a
unix socket in the session scratchpad — synthetic rows only, no `.env` file written, no
existing database touched.

| check | result |
| --- | --- |
| `pnpm lint` | clean |
| `pnpm typecheck` | clean |
| `pnpm test` (no database) | 30 passed, 21 skipped — CI stays credential-free |
| `pnpm test` with `CART_TEST_DATABASE_URL` | 51 passed (21 database-backed) |
| `pnpm build` | succeeds; `/cart` is `◐` (shell prerendered, contents streamed), product pages still prerender |
| `curl /api/health` | `"database": "connected"` |

Flows driven over HTTP against the production build, as a JavaScript-disabled browser
(real Server Action POSTs, real cookies):

- **Guest:** add issues the cookie; header count correct on a page never visited; quantity
  up via the stepper; remove; empty; count returns to zero.
- **Validation probes** (quantity `0`, `999`, `-3`, `1.5`, empty; unknown UUID; non-UUID;
  an injection-shaped string): every one refused, nothing written, page still usable.
- **Stock and price:** over-asking clamps to stock with a message; a sold-out product is
  refused; a price edited behind the shopper shows "was … now …"; stock dropped under a line
  quantity shows the notice and charges only what is in stock; a sold-out line charges
  nothing and leaves the header count at zero.
- **Register with a guest bag:** merged, cookie cleared, guest row `merged` with
  `mergedIntoId` set and no items left, badge follows the account.
- **Sign in with a guest bag:** quantities summed (2 + 3 = 5), not replaced; one active bag
  for the account; a repeat sign-in does not double it; a merge against reduced stock clamps
  to it (4 + 2 → 6 where stock is 6).
- **Failed sign-in:** credentials refused, guest cookie kept, nothing merged.
- **Throttling:** still fires on repeated bad passwords.

Markup audit of a populated `/cart`: only existing design-system classes, `aria-live` on the
stepper value, labelled stepper buttons, labelled regions, `aria-describedby` on messages and
on the inert checkout button, and the documented responsive ladder (stacked at base, 6rem
frame from `sm`, the product page's two-column split with a sticky summary from `lg`).

## Final review

See the [review and final verification](../reviews/CART-01.md). Migration 0003 follows
0002 and cascades merged guest records when deleting their target. Test on a disposable
database named `atalier_cart_test`. Guest expiry is enforced server-side. The 50-product
limit applies to new additions and preserves existing items when combining two carts.

## Pre-existing issue found, not fixed

`pnpm db:seed` fails at this baseline with
`ERR_MODULE_NOT_FOUND … src/db/schema/auth`: `src/db/schema/index.ts` re-exports
`"./auth"` without a file extension, which Node's `--experimental-strip-types` loader
cannot resolve. Confirmed against the baseline files at `d48a509`, so it predates this
work. The synthetic catalogue for these checks was inserted with SQL instead. Worth a
QA/DevOps fix (extensionless specifiers, or a loader flag).

## Feature handoff

- **Outcome:** Implemented on `feature/cart`, with review fixes completed by Codex.
- **Key interfaces the next task depends on:**
  `getCartView()` / `getCartCount()` (`src/db/queries/cart.ts`) for reads;
  `addItemToCart` / `setCartItemQuantity` / `removeCartItem` / `clearCart` /
  `reconcileGuestCart` / `clampToStock` (`src/db/mutations/cart.ts`) for writes, all taking a
  `CartOwner` the caller resolves; `CartView` / `CartLine` / `CartIssue` (`src/lib/cart.ts`).
  `clampToStock` is reusable as a general reconcile-against-stock step.
- **For ORD-01:** `cart_items.addedUnitPriceCents` is a display record, not an order price.
  An order must copy prices from `products` inside its own transaction, and is the place to
  take the stock reservation this task deliberately omits. The bag does not empty itself; an
  order should decide when `clearCart` runs.
- **For a second sign-in path:** move the two `mergeGuestCartFor` calls in
  `src/app/(auth)/actions.ts` into `databaseHooks.session.create.after` in `src/lib/auth.ts`,
  then delete them. Until then, every bag action calls the merge first as a backstop.
- **Open issue:** The pre-existing seed script failure above.
- **Rollout:** Apply pending migrations to the intended environment before enabling the bag. No shared database has been migrated.
