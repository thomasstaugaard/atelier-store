# Orders, checkout and test payments

Thomas approved member checkout with guest bag preservation, stock reservation, price snapshots and Stripe test mode. Starting point is 96214ad. Codex implements this sprint.

1. Fix the Node seed command and verify the isolated local database.
2. Require a live account session before creating an order. Display a server-priced review with exact cents. Recheck the reviewed lines under the same advisory lock as cart edits and take product locks in a stable order.
3. Allow one pending order per member. Reserve stock once, record the line names, quantities and unit prices. Keep cart lines until payment. Expiry releases the reservation.
4. Use Stripe-hosted test Checkout with cards. Require verified payment evidence and match session, order, amount and currency. Handle duplicate notifications and preserve edits made while payment was pending.
5. Verify migrations, concurrent requests, isolation, expiry, payment and browser behavior against disposable or local data. No live payments, deployments, commits or shared migrations.

## Local operation

For the optional private macOS development cluster created during this sprint, use
`pg_ctl -D "$HOME/.local/share/atalier-store/pgdata" status`. After a restart, start it with
`pg_ctl -D "$HOME/.local/share/atalier-store/pgdata" -l "$HOME/.local/share/atalier-store/postgres.log" start`.
The private socket directory is the parent of pgdata. Both database URLs in the local
override target the same database. Other worktrees need their own configuration.

Use fresh databases named `atalier_order_test` and `atalier_cart_test` for integration tests.
Apply the migrations to each using explicit matching DATABASE_URL and DATABASE_URL_UNPOOLED
overrides, then set ORDER_TEST_DATABASE_URL and CART_TEST_DATABASE_URL for `pnpm test`.
Never point these tests at the development or shared database.

## Handoff

- Feature branch `feature/test-checkout`. Migration 0004 adds orders and order items.
  Products and accounts with order history have restricted deletion. An order holds a USD
  snapshot. A pending session reserves stock and can be resumed from the account.
- `src/db/orders.ts` locks product rows in stable order. Stripe session creation runs
  inside the transaction, with a five-second timeout and no SDK retries. This keeps
  failures from committing stock reservations but increases lock duration. Review
  this design before production. A provider session created just before a failed
  commit receives no redirect and expires on the provider.
- The Stripe test webhook or an explicit status check settles the order. The first
  terminal transition wins. A payment removes only matching original bag lines.
  Expiration releases stock once. Without webhook delivery, the customer must check
  the order to reconcile an expired session. No background cleanup is scheduled.
- Local verification passed lint, typecheck, production build and 64 active tests.
  One existing test about catalog rounding remains pending. Browser checks at 375
  and 1440 pixels covered guest bag, login redirect, registration, merge and review.
- Signed synthetic webhooks covered tampering and concurrent duplicate delivery.
  Stripe-hosted checkout passed a local sandbox purchase on 14 December 2026.
  Stripe and the database both reported paid, stock fell from six to five,
  the bag emptied and the browser returned to the order page.
  No live checkout, shipping, tax calculation or fulfillment is enabled.
