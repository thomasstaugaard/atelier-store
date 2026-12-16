# STORE-02 — Mobile, favorites, reset and deployment readiness

Thomas approved Codex implementation on feature/admin atop local SEARCH-01, without commits or pushes.
1. Improve narrow layouts and mobile navigation, verify across storefront and administration.
2. Store favorite IDs in browser storage, resolve current catalog records on demand and support removal.
3. Reuse Better Auth verification, throttled handler and account forms. Use a short-lived reset link, generic response, revoke sessions and test only with disposable mail and database.
4. Build against disposable PostgreSQL in CI. Document runtime configuration, media storage and rollback. No deployment, external messages or shared migrations.
Verify Chrome journeys, typecheck, lint, focused tests and production build. Rollback by reverting this feature only. No schema changes.

## Handoff

Implemented locally without commit. Mobile styles and drawer live in globals.css and site-header.tsx. Browser storage feeds /favorites via a bounded product lookup. Password reset uses src/lib/reset-mail.ts, Better Auth and the account routes. No schema changes. The CI build uses disposable PostgreSQL.
See [verification](../reviews/STORE-02.md) and [deployment](../DEPLOYMENT.md). Configure sender and confirm staging infrastructure before publishing.
