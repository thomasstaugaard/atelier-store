# Staging deployment

Use a Node 24 host with pnpm 12.29.0, PostgreSQL and a persistent writable volume. Keep the service in Stripe test mode. This repository does not provision infrastructure.

## Before the first deployment

- Confirm rotation of any credentials previously exposed in Git history. Use a separate database, signing secret, sender and Stripe sandbox for staging.
- Set DATABASE_URL and DATABASE_URL_UNPOOLED for the same database. Restrict the direct URL to migration jobs where possible. Catalog reads during the build require a reachable database.
- Generate BETTER_AUTH_SECRET with `openssl rand -hex 32` and keep it consistent across instances. Set BETTER_AUTH_URL and NEXT_PUBLIC_APP_URL to the same public HTTPS origin before building. Let only the trusted proxy supply forwarded headers, including the real client IP used for rate limiting.
- Set ADMIN_USER_ID to a verified operator's ID in the staging database. Leave it empty to disable admin access.
- Mount a persistent directory as MEDIA_DIR outside the release. Preserve UUID filenames when copying uploaded WebP files. Back up the volume and database together.
- Set RESEND_API_KEY and RESET_FROM_EMAIL for a verified sender. Disable click tracking for reset emails. Keep RESET_MAIL_DIR unset outside development. Check mail delivery errors and verify the link on a controlled account before opening access.
- Configure STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET for the sandbox endpoint at /api/stripe/webhook. Subscribe to checkout.session.completed and checkout.session.expired. Keep live payments disabled.

## Release and rollback

1. Install with `pnpm install --frozen-lockfile`. Run `pnpm lint`, `pnpm typecheck` and `pnpm test`. CI builds against fresh sample data. Build the actual staging artifact with its own catalog.
2. Review pending SQL and back up the target before an approved `pnpm db:migrate`. Only seed disposable databases. Seeding resets stock.
3. Run `pnpm build`, then `pnpm start` behind the proxy. Use /api/health for readiness. Check search, product images, favorites, admin denial and a sandbox order.
4. If checks fail, route traffic to the previous compatible build. Keep the media volume attached. Rehearse database and media restore on a separate target before any destructive recovery.

## Railway demo (OPS-01)

The storefront service tracks GitHub main. Confirm the deployment commit in Railway
and check /api/health and /search after a push. A successful CI run alone does
not verify the deployed revision.

The Dockerfile uses Next.js experimental split builds. The builder compiles the
app and the container generates pages against the existing private database at
startup so rendered product IDs match the demo. GitHub CI runs type checking.
Recheck both phases when upgrading Next.js. The container does not seed or
migrate the shared database. Coordinate schema changes separately before release.

To verify automatic deployment, compare `git rev-parse origin/main` after a fetch
with the commit in `railway deployment list --service storefront --json` from
the linked demo directory. Check for a new deployment before manually redeploying.
