# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Scope

A storefront being built deliberately, one piece at a time. In place: the design system
(`src/app/globals.css`), the homepage, the product detail page at `/products/[slug]`, and
products/categories/stock in Postgres via Drizzle. Not in place, and not to be invented:
carts, orders, payments, reviews, wishlists, product variants, and any listing page other
than the homepage grid. Read `README.md` for the setup walkthrough. Keep new work inside
what was asked for.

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

There is no test runner and no test files. `pnpm typecheck` and `pnpm lint` are the
only checks; run `typecheck` rather than bare `tsc`, since `next typegen` produces the
global route types (`LayoutProps<"/">`, `PageProps<...>`) that `src/app/*` relies on.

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

**Environment variables live in `.env`.** It holds all five keys that
`.env.example` documents — `DATABASE_URL`, `DATABASE_URL_UNPOOLED`,
`BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `NEXT_PUBLIC_APP_URL` — and is gitignored:
`.gitignore` ignores `.env*` and re-includes only `.env.example`, which is the committed
template. `.env.local` is no longer used; Next loads it ahead of `.env` if one is
restored, and `db:seed` reads both, so a leftover copy silently wins. (The error text in
`src/lib/env.ts` still says "Copy .env.example to .env.local" and is out of date.)

Development runs against a local database, `atalier_store`, on the Postgres already
installed on this machine.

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
