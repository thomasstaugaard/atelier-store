# Atalier Store

Next.js 16 (App Router) · TypeScript · Tailwind CSS v4 · Better Auth · Drizzle ORM · Neon Postgres

This is a scaffold: dependencies, configuration and the minimum wiring to connect
each piece. No store features, auth flows, schema, UI or payments yet.

## Setup

1. **Install**

   ```bash
   npm install
   ```

2. **Create a Neon database** at [console.neon.tech](https://console.neon.tech),
   then copy the connection strings from *Connection Details*.

3. **Configure the environment**

   ```bash
   cp .env.example .env.local
   ```

   Fill in `DATABASE_URL` (pooled), `DATABASE_URL_UNPOOLED` (direct, used by
   drizzle-kit) and generate a secret:

   ```bash
   openssl rand -base64 32   # -> BETTER_AUTH_SECRET
   ```

4. **Generate the auth tables.** The schema starts empty, so this step is
   required before any `/api/auth/*` route will work. It overwrites
   `src/db/schema.ts`:

   ```bash
   npm run auth:generate
   npm run db:push        # or: npm run db:generate && npm run db:migrate
   ```

5. **Run it**

   ```bash
   npm run dev
   ```

   Then check <http://localhost:3000/api/health> — it should report
   `"database": "connected"`.

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Dev server |
| `npm run build` / `start` | Production build and serve |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run db:generate` | Write a SQL migration from the schema into `drizzle/` |
| `npm run db:migrate` | Apply pending migrations |
| `npm run db:push` | Push the schema straight to the database (dev only) |
| `npm run db:studio` | Drizzle Studio |
| `npm run auth:generate` | Regenerate Better Auth tables into `src/db/schema.ts` |

## Layout

```
src/
  app/
    api/auth/[...all]/route.ts   Better Auth request handler
    api/health/route.ts          Database connectivity probe
    layout.tsx, page.tsx         Minimal shell
  db/
    index.ts                     Drizzle client over the Neon HTTP driver
    schema.ts                    Empty — see step 4
  lib/
    auth.ts                      Better Auth server instance
    auth-client.ts               Browser client (signIn, signUp, useSession, ...)
    env.ts                       Validated server-side env access
drizzle/                         Generated migrations
drizzle.config.ts                drizzle-kit configuration
```

## Notes

- **Env reads are lazy.** `src/lib/env.ts` uses getters and `src/db/index.ts`
  connects on first query, so `next build` and `npm run lint` work without
  production secrets. A missing variable throws at first use, naming it.
- **Relative imports in `src/lib/auth.ts` and `src/db/index.ts`** are deliberate.
  The Better Auth CLI loads these files outside Next and cannot resolve the
  `@/*` alias. Use `@/*` freely everywhere else.
- **Neon HTTP driver** gives one fetch per query and no pool to manage. For
  transactions, switch to `drizzle-orm/neon-serverless` or `node-postgres`.
