# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Scope

A storefront being built deliberately, one piece at a time. In place: the design system
(`src/app/globals.css`), the homepage, the product detail page at `/products/[slug]`,
products/categories/stock in Postgres via Drizzle, email-and-password authentication
(`/login`, `/register`, the protected `/account`), and the shopping bag (`/cart`, guest and
member, merged at sign-in), member-only checkout, test orders and Stripe test payments.
The cart itself reserves no stock. A pending order reserves stock until payment or expiry.
See `docs/plans/ORD-01.md` before editing the payment lifecycle. `/admin` adds product
creation, editing and confirmed deletion plus read-only orders, gated on a server-only
`ADMIN_USER_ID`; see `docs/plans/ADMIN-01.md`. The edit screen uploads product
photography to git-ignored local storage, served from `/media/{uuid}.webp`; see
`docs/plans/IMG-01.md`. `/search` filters the catalogue by term, category, price and
availability from a GET form, uncached and unpaginated; see `docs/plans/SEARCH-01.md`.
Authentication uses five Better Auth tables including rate_limit — no OAuth
providers, no email verification, no roles, and nothing hung off
`user` beyond what signing in needs. Read `README.md` for the setup walkthrough. Keep new
work inside what was asked for.
Favorites stay in browser storage. Password reset uses Better Auth and the mail
transport in src/lib/reset-mail.ts. See docs/DEPLOYMENT.md.

## Read the Next.js docs first

See `AGENTS.md`: this is Next.js 16, with breaking changes against most training data.
Before writing App Router code, read the relevant guide in `node_modules/next/dist/docs/`
(`app/`, `architecture/`, `index.md`, `llms.txt`). The `AGENTS.md` block is rewritten by
`next dev`, so commit it with your work rather than reverting it.

## Package management

- Always use pnpm as the package manager.
- Do not use npm or yarn.
- Maintain pnpm-lock.yaml as the only lockfile.

## Commands

```bash
pnpm dev            # dev server (Turbopack)
pnpm build          # production build
pnpm lint           # ESLint (flat config, eslint-config-next)
pnpm typecheck      # next typegen && tsc --noEmit
pnpm db:push        # push schema straight to Neon (dev only)
pnpm db:generate    # write a SQL migration into drizzle/
pnpm db:migrate     # apply pending migrations
pnpm db:studio      # Drizzle Studio
pnpm db:seed        # load the sample catalogue (idempotent upserts)
pnpm auth:generate  # regenerate Better Auth tables INTO src/db/schema/auth.ts
```

`pnpm typecheck`, `pnpm lint` and `pnpm test` are the checks; run `typecheck` rather than
bare `tsc`, since `next typegen` produces the global route types (`LayoutProps<"/">`,
`PageProps<...>`) that `src/app/*` relies on.

`pnpm test` touches no database by construction, which is what lets CI run it without a
credential. The cart database suite,
`src/db/mutations/cart.integration.test.ts`, skips itself unless `CART_TEST_DATABASE_URL`
points to a disposable database named `atalier_cart_test`. Tests clean up their own synthetic fixtures.

Smoke test: `curl localhost:3000/api/health` should report `"database": "connected"`.

## Architecture

**Lazy everything, so tooling runs without secrets.** `src/lib/env.ts` exposes env vars as
getters and `src/db/index.ts` wraps the Drizzle client in a `Proxy` that connects on first
property access. Importing either module never throws; a missing variable surfaces at the
first real query, naming itself. Preserve this when adding env vars or db setup.

`pnpm lint` and `pnpm typecheck` still run without a populated `.env`, but **`pnpm
build` no longer does**: the storefront pages read products from Postgres, and
`generateStaticParams` needs the database to know which product pages to prerender. A
build without `DATABASE_URL` fails naming the variable. This was a deliberate trade for
prerendered product pages; the alternative was serving them dynamically.

**`src/db/schema/` is split so the generator cannot eat your tables.** `auth.ts` is
*overwritten whole* by `pnpm auth:generate` — never hand-edit it, never put anything
else in it. `store.ts` holds the domain tables. `index.ts` re-exports both, and is what
`src/db/index.ts` and `drizzle.config.ts` read. Add new domain tables to `store.ts` or a
sibling, never to `auth.ts`.

**`src/lib/dal.ts` is the only place that reads a session.** Nothing else calls
`auth.api.getSession`. It offers three entry points because `cacheComponents` splits the
problem: `getOptionalUser` / `getCurrentUser` are wrapped in `use cache: private` for
rendering and must be called inside a `<Suspense>` boundary, while `requireSession` and
`getSessionUserId` are uncached and are what a Server Action uses — an action is not a
render, so it cannot read a private cache, and it should authorise itself against the live
session rather than trust what the page was rendered with. `requireSession` redirects a
signed-out caller; `getSessionUserId` returns null, which is what an action serving guests
as well as members needs (the bag). `requireAdminSession` adds the one authorisation rule
in `src/lib/admin.ts` — the authenticated id must equal the server-only `ADMIN_USER_ID`,
unset meaning nobody — and answers `notFound()` to everyone else, so `/admin` is
indistinguishable from a route that does not exist. An `/admin` page calls
`requireAdminPage`, which awaits `connection()` first: Better Auth reads the clock while
resolving a session, which the prerender pass flags as unstable input on a page that takes
no `params` or `searchParams`. Add a protected page by calling the DAL, not by reading
cookies.

**The shopping bag is server state, keyed two ways.** `carts.userId` for a signed-in
customer, `carts.token` — an opaque 32-byte secret in the httpOnly `atalier_cart` cookie —
for a guest. Only `src/lib/cart-session.ts` knows that cookie exists, and a *read* never
creates a bag or a cookie, because cookies may only be written from a Server Action or a
Route Handler. Nothing client-side holds bag state: no store, no context, no
`localStorage`.

- Guest bags expire after 30 days. Adding, changing or removing a line renews the token lifetime. A merge preserves existing lines even above the 50-product limit for new additions.
- **Prices are live.** Every total comes from the current `products.priceCents`;
  `cart_items.addedUnitPriceCents` is a record only, and drives the "was X, now Y" notice.
- **Stock is read fresh.** No cart code reads stock or price through
  `src/db/queries/catalog.ts`, whose entries are `use cache` with an hours-long life. The
  read path and every mutation query `products` directly, inside the same transaction that
  uses the value. The "Add to bag" button on a prerendered product page is therefore a
  *hint*; `src/app/cart/actions.ts` is the authority and may clamp or refuse what the button
  allowed. Nothing reserves or decrements stock — that is checkout's job.
- **`src/db/queries/cart.ts` is deliberately uncached**, wrapped in React `cache()` for
  per-request dedupe only. A bag must be read-your-writes, and a shared or private cache
  entry would hand back a stale count straight after an add.
- **Every write takes a transaction-scoped advisory lock first**, keyed by user id or token
  (hashed in TypeScript, `src/lib/cart.ts`), and computes quantities in SQL rather than
  reading them into JavaScript and writing them back. When both keys are needed the user key
  is locked first; the merge is the only operation taking two, which is what makes deadlock
  structurally impossible. The partial unique index `carts_user_active_key` and the unique
  index on `(cart_id, product_id)` are the database-level backstops.
- **The merge runs guest → member only, and is idempotent.** `reconcileGuestCart` bails out
  unless the guest bag is still `active` with `userId is null`, so a repeat finds a `merged`
  tombstone instead of doubling a quantity. It sums quantities, then clamps to fresh stock.
  A bag that already has an owner is never adopted.
- **Two trigger points, both server-side:** `login` and `register` in
  `src/app/(auth)/actions.ts` call `mergeGuestCartFor(result.userId)` after the Better Auth
  call succeeds, and every bag action calls `mergeGuestCartForSession()` first so a sign-in
  path added later cannot skip it. The id comes from the handler's own response, never from a
  session read at that point: `headers()` in a Server Action holds the *incoming* request's
  headers, so the session the call just minted is not visible there yet. When a second
  sign-in path arrives (OAuth, magic links), the durable home for this is
  `databaseHooks.session.create.after` in `src/lib/auth.ts`, and the action-level calls come
  out.
- **The merge helper is not a Server Action.** `src/lib/cart-merge.ts` is a plain server
  module because every export of a `"use server"` file is a callable endpoint — an exported
  merge taking a user id would let anyone POST a guest token into someone else's account.

**Password rules live in two files that must agree.** `src/lib/validation/auth.ts` exports
`PASSWORD_MIN_LENGTH` / `PASSWORD_MAX_LENGTH`, and `src/lib/auth.ts` passes those same
constants to `emailAndPassword`. If they drift, the form either rejects input Better Auth
would accept or hands it input it rejects, which surfaces as a thrown `APIError` instead of
a message under the input.

**Relative imports in `src/lib/auth.ts` and `src/db/index.ts` are deliberate.** The Better
Auth CLI loads these files outside Next and cannot resolve the `@/*` alias. Same reason
`src/db/index.ts` has no `server-only` import. Use `@/*` everywhere else.

**`casing: "snake_case"` is set twice** — in the Drizzle client (`src/db/index.ts`) and in
`drizzle.config.ts`. Both must agree or generated migrations will not match runtime queries.

**node-postgres driver** (`drizzle-orm/node-postgres`), not Neon's. It speaks the
standard Postgres wire protocol, so the same code reaches a local Postgres in
development and Neon in production, and transactions work. The cost is a TCP pool,
which suits a long-lived server and not a per-request serverless runtime — if this is
deployed to one, either point `DATABASE_URL` at Neon's pooled endpoint or move back to
`drizzle-orm/neon-http` (one fetch per query, Neon only, no transactions).

**Local configuration.** Keep secrets out of Git. Local overrides live in
`.env.local` and take priority over `.env` for Next, migrations and seed. Never
overwrite an existing local file from the template. Confirm both URLs target the
intended environment before running any mutation. Test payments require server-only
Stripe test credentials. Live payments are out of scope.

**Two connection strings.** `DATABASE_URL` is pooled and used at runtime;
`DATABASE_URL_UNPOOLED` is direct and used by drizzle-kit for migrations.

## Next.js 16 specifics in use

- `cacheComponents: true` in `next.config.ts`. `export const dynamic = "force-dynamic"` is
  gone — opt a route out of prerendering with `await connection()` from `next/server`, as
  `src/app/api/health/route.ts` does.
- `partialPrefetching: true` is enabled.
- `turbopack.root` is pinned to `import.meta.dirname`; without it Turbopack can walk up and
  infer the home directory from a stray lockfile.
- Tailwind v4 is wired as a Turbopack CSS loader rule, not PostCSS. There is no
  `tailwind.config.*` and no `postcss.config.*` — `src/app/globals.css` is just
  `@import "tailwindcss"`, and configuration belongs in that CSS file.


## AI Development Workflow

For an assigned task, find its ID in [the backlog](docs/BACKLOG.md) and read the linked role brief. Confirm the current worktree and branch before editing. See [the roadmap](docs/ROADMAP.md) for handoffs and approvals. Planned features require an approved scope before implementation.

### Codex — Planning, implementation and review
- Implements local tasks and tests by default.
- Owns technical planning and architecture proposals.
- Defines requirements and acceptance criteria.
- Reviews implementation plans.
- Reviews changes and identifies whether review was independent.
- Runs and evaluates tests.

### Claude Code — Only when Thomas requests delegation
- Implements approved plans provided by Codex.
- Follows existing architecture, project conventions and skills.
- Avoids unnecessary replanning and duplicate analysis.
- Does not expand the scope without approval.
- Reports architectural conflicts before proceeding.
- Runs essential implementation checks.
- Fixes confirmed issues identified by Codex.

### Shared Rules
- Use pnpm as the package manager.
- Preserve the existing architecture and design system.
- Store implementation plans in docs/plans/.
- At feature completion, append a [short handoff](docs/plans/README.md#feature-handoff) to the task plan.
- Store review findings in docs/reviews/.
- Avoid simultaneous edits to the same files.
- Do not commit or push without user approval.
- Minimize unnecessary token usage and duplicate work.

### Human Approval
- The user approves architectural decisions.
- The user approves implementation plans.
- The user approves final changes and commits.
