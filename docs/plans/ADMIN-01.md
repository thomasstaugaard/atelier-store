# ADMIN-01 — Store administration

Thomas approved MVP scope. Fullstack on feature/admin from 9fc85e2.
Reuse Better Auth sign-in. Check a server-only ADMIN_USER_ID against the authenticated ID for each protected read and mutation. Deny by default. No schema changes or self-assignment.
Build /admin with product creation, editing, confirmed deletion and read-only orders with payment status. Preserve existing metadata and history. Validate money and stock, reject stale stock edits, handle duplicate slugs and blocked deletes, invalidate catalog cache. Reuse existing styles. No uploads or payment changes.
Check access and product validation, lint and typecheck. Roll back by removing admin access. See ORD-01 handoff.

## Handoff

- Implemented on `feature/admin` from 9fc85e2, uncommitted. No schema change, no migration,
  no database operation run from this session.
- Access: `src/lib/admin.ts` holds the whole rule — `isAdminUser` compares the authenticated
  id against the server-only `ADMIN_USER_ID` and denies when it is unset, blank or absent.
  The guard is `requireAdminSession()` in `src/lib/dal.ts`, which keeps every session read
  in the DAL; it redirects a signed-out visitor to `/login` and answers `notFound()` to any
  signed-in non-administrator, so `/admin` looks like a route that does not exist. Every
  page and every action calls it: the layout holds no data and no session read, because a
  layout is not a boundary for a Server Action.
- Routes: `/admin` (catalogue list), `/admin/products/new`, `/admin/products/[id]` (edit plus
  confirmed delete), `/admin/orders` (read-only, with payment status, customer email and
  settlement time). All `instant = false` and `robots: noindex`, following `/account`.
  Nothing links to `/admin` from the storefront — reach it by URL.
- Reads are `src/db/queries/admin.ts`, uncached and `cache()`-wrapped for per-request dedupe
  only, like the bag: an administrator reads their own writes, and the stock shown on the
  edit form is the value the next save is checked against. `src/db/queries/catalog.ts` is
  untouched.
- Writes are `src/db/mutations/admin.ts`. An update sets only the form's columns, so
  `createdAt`, `product_images` and existing order lines survive an edit. Stock is
  optimistic: the form carries `expectedStock`, the row is locked by primary key, and a
  moved figure is refused with the current number shown rather than overwritten — one lock,
  taken by id, so it cannot deadlock with checkout's stable-order product locks. Duplicate
  slugs (`23505`), a vanished category and blocked deletes (`23503` from
  `order_items.product_id`'s restrict) come back as reasons, not exceptions; an unrecognised
  Postgres error is rethrown rather than mislabelled.
- Actions (`src/app/admin/actions.ts`) re-check authorisation, parse with
  `src/lib/validation/admin.ts`, then `updateTag(PRODUCTS_TAG)` plus `product:{slug}` for the
  old and new slug, and redirect with a notice. `updateTag`, not `revalidateTag`: this is
  read-your-writes. Money is parsed from dollars to integer cents by string arithmetic, never
  a float, and bounds mirror the table's checks. Deletion requires the slug to be retyped and
  compared against the stored value, so a crafted POST must name the piece it deletes.
- No order write exists anywhere in the feature; payment status stays owned by the ORD-01
  lifecycle. No uploads, no roles, no self-assignment, no `NEXT_PUBLIC_` exposure.
  `ADMIN_USER_ID` documented in `.env.example`.
- Checks: `pnpm lint` and `pnpm typecheck` clean; `pnpm test` 43 passed, 30 skipped (the
  database suites, no URLs set) — including new `src/lib/admin.test.ts` and
  `src/lib/validation/admin.test.ts`.
- A newly created product has no row in the prerendered `generateStaticParams` list for
  `/products/[slug]`; confirm its page resolves at runtime before relying on it.

## Review fixes

Four findings from the fullstack review, all confirmed in Chrome or the dev log. Build
succeeded before and after.

- **Constraint violations crashed instead of reporting.** Drizzle rethrows a driver error as
  its own `DrizzleQueryError` ("Failed query: …") and hangs the `pg` error carrying `code`
  off `cause`, so `pgCode` found nothing and every violation fell through to the rethrow — a
  blocked delete threw in the browser. `pgCode` now walks `cause` to a bounded depth and
  accepts only five-character SQLSTATE codes, so `ECONNRESET` is not read as a constraint.
  This is what makes both the blocked delete and the duplicate slug (`23505`) arrive as
  messages. An isolated retest against PostgreSQL 18 then showed the blocked delete arriving
  as `23001` (`restrict_violation`) for `order_items_product_id_products_id_fk`, not the
  `23503` a `no action` reference would raise, so `failureFrom` matches both codes; `23503`
  still covers a category reference on insert or update.
- **Prices with cents were rounded on the storefront.** `formatPrice` used
  `maximumFractionDigits: 0`, showing `$13` for a piece charged at `$12.99` — latent while
  every product was a whole dollar, live as soon as an administrator could type a price. It
  now shows two decimals only when there are cents, so whole-dollar styling (`$180`, not
  `$180.00`) is unchanged. The pinned rounding test in `src/lib/product.test.ts` is replaced
  by the previously pending cents test.
- **The stock hint described the wrong number.** `products.stock` is already net of
  reservations — `reserveOrder` subtracts on reserving and an expiry adds back — so "units on
  hand, reservations included" invited deducting a pending order twice. The form hint and the
  admin list now say "available".
- **Unstable `new Date` during the prerender pass.** Better Auth reads the clock while
  resolving a session, and `/admin/orders` and `/admin/products/new` take no `params` or
  `searchParams`, so the first parallel navigation in a fresh dev server began in the
  prerender pass and flagged it. Pages now call `requireAdminPage()` in `src/lib/dal.ts`,
  which awaits `connection()` from `next/server` — the documented way to defer a render past
  the shell — before the session read. The Server Actions still call `requireAdminSession()`
  directly: an action is not a render and has nothing to defer.
- Still unverified: no automated coverage of the write paths, the stale-stock refusal or the
  cache invalidation; the delete and duplicate-slug paths were exercised by hand in Chrome.

## Independent verification

[Review and browser retest](../reviews/ADMIN-01.md) supersede earlier unverified items. Thomas confirmed access to the local admin panel.
