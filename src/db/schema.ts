/**
 * Drizzle schema.
 *
 * Intentionally empty. Two things will land here:
 *
 *  1. Better Auth tables (user, session, account, verification). Generate them
 *     rather than writing them by hand — this overwrites the file:
 *       npm run auth:generate
 *
 *  2. Store tables (products, carts, orders, ...), added as the domain is built.
 *
 * Until step 1 runs, every /api/auth/* request fails with "Drizzle schema
 * mismatch", because the adapter has no tables to map onto.
 *
 * Everything exported here is passed to the Drizzle adapter in `src/lib/auth.ts`
 * and read by drizzle-kit via `drizzle.config.ts`.
 */

export {};
