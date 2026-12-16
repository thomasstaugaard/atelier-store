# CART-01 review

Reviewed the uncommitted changes on `feature/cart` based on `d48a509`. The task plan is in `docs/plans/CART-01.md` on that branch. Line references below describe the first review before fixes.

## Initial findings

1. Guest expiry. `src/db/queries/cart.ts:65-67` and `src/db/mutations/cart.ts:190,509,574` check ownership and status but omit expiry. Test an expired synthetic cart across read, update and merge. Adding another item must issue a new token. Keep the cookie lifetime consistent with the database.
2. Deletion after merge. `drizzle/0002_brief_triton.sql:23,29` requires a merge target and simultaneously sets that target to null on deletion. Verify the final migration chain by deleting a synthetic member with a merged guest cart. Ensure unrelated carts survive.
3. Test isolation. `src/db/mutations/cart.integration.test.ts:98-114` truncates shared table names. Require an isolated test schema or disposable database before running these tests.
4. Retry handling. `src/db/mutations/cart.ts:550-554` only reads the outer error code. Verify transient PostgreSQL errors wrapped by Drizzle are recognized and retries remain bounded.
5. Cart capacity. `src/db/mutations/cart.ts:325,589-603` limits new distinct items but can preserve more lines after a merge. Document the exception and verify the customer loses no items.
6. Accessible name. `src/components/cart-line-item.tsx:57-69` renders an empty product link if the image is missing. Provide an accessible product name.

## Browser checks

Isolated headless Chrome, temporary PostgreSQL, synthetic catalog and test profile. Added an item from a product page, opened the cart, increased quantity from one to two, observed the subtotal double, removed it and checked the empty state. Inspected populated screenshots at 375, 768 and 1440 CSS pixels and mobile empty state. Document width matched each viewport. The fixture used placeholder artwork.

The initial lint and typecheck passed. The initial local Vitest run had 30 passing tests, 21 database tests skipped and one pricing decision pending. The final results follow.

## Final verification

Thomas authorized Codex to complete the fixes after Claude hit its usage limit. This review covers the original implementation and subsequent fixes by the reviewer.

- Guest reads, mutations and merges use the same expiry predicate. Successful line edits renew both the cookie and the database timestamp.
- Migration 0003 changes the merge target foreign key to cascade. A regression test deletes the parent account and verifies that unrelated carts survive.
- The database suite requires a separate database named `atalier_cart_test` and deletes only its own fixtures. All four pre-existing synthetic products remained after the suite.
- A wrapped transient error is retried once. The full-bag test preserves lines on merge while blocking new distinct additions. Image links now always have a product name.
- Applied all migrations on an isolated PostgreSQL cluster. Lint, typecheck, production build and 56 tests passed, including 25 database tests. One pre-existing pricing test is pending.
- Repeated the guest browser flow on the production build at the three widths above. Confirmed the empty state after removal. No real data or shared database was used.
