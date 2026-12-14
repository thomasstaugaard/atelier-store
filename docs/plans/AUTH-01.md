# AUTH-01 — Independent functional validation of the account flows

Branch `fix/auth`, worktree `/Users/Thomas/atalier-worktrees/auth`, baseline `67e8da0`
plus the uncommitted AUTH-01 changes (`src/app/(auth)/actions.ts`, `src/lib/dal.ts`,
`src/lib/auth-request.ts`). Validated 14 December 2026. Nothing was committed, pushed or
changed in the application code; this file is the only addition.

This is a functional run of the real forms, not a code review. Every result below came
from submitting the actual Next forms against a throwaway PostgreSQL cluster created for
this run.

## Test rig

| Piece | Value |
| --- | --- |
| Cluster | `initdb` PostgreSQL 18.6 (Homebrew), fresh data directory under the session scratchpad |
| Listener | Unix socket only — started with `listen_addresses=''`, socket in a private `0700` directory, no TCP port |
| Database | `atalier_auth01`, owner `atalier_test`, local `trust`, host auth `reject` |
| Schema | `drizzle/0000_bright_hellfire_club.sql` applied verbatim with `psql -v ON_ERROR_STOP=1` (sha256 `90eb64c5…27e379`); all 7 tables created |
| App | `pnpm dev` (Next 16.5.1, Turbopack) bound to `127.0.0.1:3987` |
| Env | `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `NEXT_PUBLIC_APP_URL` exported into the dev server's environment; the secret was generated with `openssl rand -hex 32` for this run only and is not recorded anywhere |
| Library | `better-auth@1.7.30` |

No `.env` file was read or copied by this work, and no existing database was touched. The
five keys above were set as real environment variables, which Next prefers over any `.env`
entry, so the committed `.env` could not supply a value. Smoke test before testing:
`GET /api/health` → `{"status":"ok","database":"connected"}`.

Forms were driven the way a browser with JavaScript disabled drives them: fetch the page,
read the `$ACTION_*` hidden fields React renders into the `<form>`, post them back as
`multipart/form-data` to the same URL with the typed fields and an `Origin` header. The
Server Action, its validation and `callAuthEndpoint` therefore all ran for real. The
driver script lived in the scratchpad and is not part of the repository.

Synthetic data only: `auth01.a@example.invalid`, `auth01.c@example.invalid`, and passwords
invented for this run (`Synthetic-Pass-…`). No previously exposed password was used.

## Results

### Registration

| ID | Case | Observed |
| --- | --- | --- |
| S1a | Empty name, `not-an-email`, 5-char password, mismatched confirmation | 200, all four field messages rendered, typed email echoed back, no endpoint call, `user` still empty |
| S1b | Valid registration | 303 → `/account`, `better-auth.session_token` set; one `user` row (`email_verified = f`), one `account` row (`provider_id = credential`, 161-char `salt:hash`, scrypt), one `session` row expiring in 7 days |
| S1c | Same email again, fresh cookie jar | 200, "An account already exists for this email address." under the email field; no second row |
| S1d | `AUTH01.A@Example.Invalid` | Same message — the schema's `toLowerCase()` prevents a case-variant duplicate account. `user` count stayed 1 |

Duplicate registration names the clash, as the code comments intend. The privacy
trade-off: `/register` confirms whether an address is registered, while `/login` does not
(S4b/S4c). An attacker reads membership from the sign-up form, not the sign-in form.

Minor cosmetic note: the rejected form echoes the email in the casing the visitor typed
(`AUTH01.A@Example.Invalid`), not the lowercased value sent to the database. Harmless.

### Account page (signed-out visitors receive no account data)

| ID | Case | Observed |
| --- | --- | --- |
| S2a | `GET /account`, no cookie | **307** with `location: /login` as a real HTTP status, `Cache-Control: no-store`. The `instant = false` claim in the page's own comment holds: the redirect is not buried in an RSC payload |
| S2b | `GET /account`, valid session | 200, "Your details" / "Member since" / "Sign out"; no new `Set-Cookie` (consistent with `cookieCache: { enabled: false }`) |
| S2d | Signed-out body inspected for leakage | 0 occurrences of the account's name or email in the 307 response body |

### Sign-out and session revocation

| ID | Case | Observed |
| --- | --- | --- |
| S3a | A copy of session B's cookie in a second jar, before sign-out | 200 — the cookie alone grants access, as expected |
| S3b | Sign out via the real `/account` form | 303 → `/`, `better-auth.session_token` cleared; `session` rows 2 → 1 |
| S3c | The copied cookie replayed after sign-out | 307 → `/login`. The row is gone, so every copy of that cookie is dead — revocation is server-side, not cookie-only |
| S3d | Session A (same user, different session) after B signed out | 200 — sign-out revokes one session, not the account |
| S3e | Sign-out action replayed with no session | 303 → `/`, no error, as the action's comment intends |

### Sign-in

| ID | Case | Observed |
| --- | --- | --- |
| S4a | Both fields empty | 200, "Enter your email address." / "Enter your password."; endpoint never called |
| S4b | Existing account, wrong password | 200, "That email address and password do not match." |
| S4c | Unknown address, same password | 200, **identical** message — no account enumeration through sign-in |
| — | `session` count after S4a–S4c | unchanged (no session minted on a failed attempt) |
| S4d | Correct credentials | 303 → `/account`, cookie set, second `session` row for the same user |

### Throttling — form surface

| ID | Case | Observed |
| --- | --- | --- |
| S5a | Five consecutive wrong-password submits | attempts 1–3 → credential message; attempts 4–5 → "Too many attempts. Wait a few seconds and try again." Limit is **3 per 10 s**, Better Auth's default rule for `/sign-in*`, `/sign-up*`, `/change-password*`, `/change-email*` |
| S5b | While throttled: a second cookie jar, correct credentials, no forwarded IP | also "Too many attempts" — in local development both callers resolve to the same `127.0.0.1` bucket |
| S5c | While sign-in was throttled: registering an unrelated new account | 303 → `/account`, succeeded. `/sign-up/email` has its own per-path bucket, so a sign-in flood does not block registration |
| S5d | After waiting out the 10 s window, correct credentials | 303 → `/account` — recovery confirmed, no lockout beyond the window |
| S5e | Four wrong-password submits forwarding `X-Forwarded-For: 198.51.100.7` | 4th → "Too many attempts" |
| S5f | Immediately after, `X-Forwarded-For: 198.51.100.8` | allowed (credential message) — buckets are keyed per forwarded IP and path |
| S5g | Immediately after, no forwarded IP | allowed — the development fallback (`127.0.0.1`) is a separate bucket |

`getIP` reads only `x-forwarded-for` by default and no `trustedProxies` is configured, so
the value is taken at face value: **a client that sets its own `x-forwarded-for` picks its
own throttle bucket** (S5e/S5f). That is a deployment question rather than a bug in this
branch — behind a proxy that overwrites the header it is correct — but it needs an answer
before this throttle is counted as a defence. Separately, in production with no such
header `getIP` returns null and the library falls back to one shared bucket per path and
logs a warning; the development fallback to `127.0.0.1` is why no warning appeared here.

### Throttling — HTTP API surface

| ID | Case | Observed |
| --- | --- | --- |
| S6a | Five direct `POST /api/auth/sign-in/email` with one forwarded IP | `401 INVALID_EMAIL_OR_PASSWORD` ×3, then `429` ×2 with body `{"message":"Too many requests. Please try again later."}` |
| S6b | 429 response headers | `x-retry-after: 10`, and **no `code` field in the body** — which is why `actions.ts` branches on `result.status === 429` rather than on a code. Verified as correct |
| S6c | The form, same forwarded IP, immediately after the API bucket was exhausted | **303 → `/account`, not throttled** — see the open question below |

The API surface enforces the same 3-per-10-s rule as the form, and the storage is
in-memory, so it resets on restart and does not span instances (as `auth.ts` already
states).

## S6c resolved — the form and the HTTP API do not share a limiter bucket

Diagnosed 14 December 2026, after the run above, in an isolated temporary copy of the
framework setup. **S6c was not a window rollover.** The two Next entry points hold
*separate copies* of Better Auth's in-memory limiter, inside one process, and the split
survives a production build.

### Why there was anything to measure

`better-auth@1.7.30` keeps the memory backend in a module-scope map — `const memory = new
Map()` at `dist/api/rate-limiter/index.mjs:6`, read and written by the
`storage === "memory"` branch (`:213-230`). That map belongs to the *module instance*, not
to the `auth` object. The bucket key is `` `${ip}|${path}` ``
(`@better-auth/core/dist/utils/ip.mjs:242`) over the path normalised against `basePath`, so
both entry points compute an identical key for the same forwarded IP and endpoint. The only
thing left that can differ is which `memory` map that key lands in — which is a question
about module identity, not about auth.

### Rig

Nothing in this diagnosis touched the repository, a database, a credential, an `.env` file
or the network. The repository tree is byte-identical to how this session found it (the
same two modified and two untracked files).

| Piece | Value |
| --- | --- |
| App | A throwaway Next 16.5.1 app in the session scratchpad, not the storefront. `next.config.ts` mirrors `cacheComponents: true`, `partialPrefetching: true` and the pinned `turbopack.root`; `node_modules` is a hardlink copy of the project's, so the resolved `better-auth` and `next` are the same bytes |
| Auth | A real `betterAuth()` instance with **no credential surface**: `memoryAdapter` (no database), email/password left disabled, a dummy secret string, and `rateLimit: { enabled: true, window: 10, max: 100, customRules: { "/ok": { window: 10, max: 2 } } }` |
| Traffic | Every request targets `/api/auth/ok`, the library's own no-op health endpoint, which the limiter guards because it runs in the router's `onRequest` hook (`dist/api/index.mjs:175`) ahead of any endpoint. No sign-in or sign-up request was made, and no password or e-mail address was sent |
| Entry point A | `src/app/api/auth/[...all]/route.ts`, the shape of the project's route handler, calling `auth.handler` with the same header list `callAuthEndpoint` forwards |
| Entry point B | A `"use server"` action in `src/app/(probe)/actions.ts` reached through a real form post (`$ACTION_*` hidden fields, `multipart/form-data`, `Origin` header) — the shape of `src/app/(auth)/actions.ts` → `callAuthEndpoint` |
| Entry point C | A plain Server Component render — the layer `src/lib/dal.ts` runs in |
| Instrumentation | A `randomUUID()` stamped at module scope, a module-scope `Map`, and a registry on `globalThis` recording `===` identity of `betterAuth`, `parseSetCookieHeader`, the `auth` object and `auth.handler`. Equal reference indexes mean one shared package module instance, and therefore one shared `memory` map |

### Evidence — process and module identity

`pnpm dev`-equivalent (Turbopack, port 3991). One process; two module graphs.

| Entry point | pid | probe module id | `betterAuth` ref | `auth` ref | module-scope map ref |
| --- | --- | --- | --- | --- | --- |
| A — route handler | 99724 | `bb612902` | 1 | 3 | 0 |
| B — Server Action | 99724 | `879db294` | 6 | 8 | 5 |
| C — Server Component | 99724 | `879db294` | 6 | 8 | 5 |

Same `pid`, two different module ids, and the `globalThis` registry listing both ids
confirms the second evaluation happened *in that same process* rather than in a second
worker. The references to the package's own `betterAuth` export differ, so the duplication
is the whole `better-auth` graph and not just the project's wrapper: there are two
`memory` maps and two `auth` instances. The route handler is alone on one side; the Server
Action and the Server Component share the other, so `src/lib/dal.ts` and
`src/app/(auth)/actions.ts` do at least agree with each other.

### Evidence — behaviour inside one measured window

Rule under test: 2 per 10 s on `/ok`, one forwarded IP (`198.51.100.21`), the whole sequence
inside 63 ms end to end, so no window can have rolled over. `ok=` is the status `auth.handler`
returned to the caller.

| t | Entry point | `ok` | `x-retry-after` |
| --- | --- | --- | --- |
| 0 ms | A — route | 200 | — |
| +16 ms | A — route | 200 | — |
| +25 ms | A — route | **429** | 10 |
| +38 ms | **B — action** | **200** | — |
| +63 ms | A — route | **429** | 10 |

The action is served at +38 ms while the route handler's bucket is exhausted, and the route
handler is *still* 429 at +63 ms — the bucket had not reset, the action simply read a
different one. Reversed, the result is symmetric: three action posts inside 155 ms gave
200 / 200 / **429**, and a route-handler call 28 ms later gave **200**.

A production build of the same fixture (`next build` && `next start`, port 3992) reproduces
both the identity split and the behaviour (route 429 at +9 ms, action 200 at +58 ms, route still 429 at +87 ms), so this is not a dev-only
artefact of per-route compilation.

### What it means

Next bundles Route Handlers in a different layer from the RSC / Server-Action graph, so a
module imported by both is evaluated twice in one process. Any module-scope state in that
import — here, Better Auth's `memory` map — is duplicated with it.

Consequences for this branch, with today's configuration:

1. The effective ceiling per IP per 10 s on sign-in is **3 through the forms plus another 3
   through `POST /api/auth/sign-in/email`**, not 3 in total. Same for sign-up. Each surface
   enforces the documented rule against its own bucket.
2. The comment in `src/lib/auth-request.ts` — that going through `auth.handler` "reuses
   that limiter" — is right about *a* limiter and wrong about *the* limiter. The Server
   Action does get throttling, which a direct `auth.api.signInEmail` call would not; it does
   not get the route handler's counter.
3. `rateLimit.storage: "memory"` already carried the caveats "does not survive a restart"
   and "does not span instances" in `src/lib/auth.ts`. Add a third: **it does not span Next
   entry points within one instance.**

### Smallest safe recommendation

In order, cheapest first.

1. **Correct the two comments; change no behaviour.** One sentence in
   `src/lib/auth-request.ts` saying the handler path has its own bucket, separate from the
   `/api/auth/*` route, and one more caveat on the `rateLimit` block in `src/lib/auth.ts`.
   This is the smallest change that stops the code claiming a guarantee it does not have,
   and it is safe to make before the throttling decision below is taken. Nothing else in
   this branch needs to change for the flows to behave as tested.
2. **Implemented — see "Implementation" below.** If one bucket per client is actually
   required, the only setting that delivers it is `rateLimit.storage: "database"` — which is already decision 3 in the handoff below.
   Storage outside the module instance is what unifies the surfaces, and it fixes the
   restart and multi-instance caveats in the same move. Cost: a `rateLimit` model, a schema
   regeneration and a migration, plus a database round trip per auth request.
3. **Not recommended as a first move:** `disabledPaths: ["/sign-in/email", "/sign-up/email"]`
   would collapse the two surfaces to one, and nothing currently imports
   `src/lib/auth-client.ts`, so no browser code calls those endpoints today. But it removes
   a public API surface instead of fixing the limiter, and it has to be revisited the moment
   a client component calls `authClient.signIn`. Mentioned only so the option is on record.

Note that item 1 does not depend on the `x-forwarded-for` trust question: a client that
picks its own bucket (S5e/S5f) picks two of them.

## Limitations

- **S6c is resolved** — see the section above. The two surfaces do not share a bucket, and
  the header does propagate; the single-window repeat was run in an isolated fixture rather
  than against the storefront, so the measurement carries the caveats listed in that rig
  table (synthetic `/ok` endpoint, in-memory adapter, no credential path) rather than being
  a rerun of S6a–S6c themselves. What has still not been measured on the real endpoints is
  the *combined* count — three form sign-ins plus three API sign-ins against one address
  inside one window — because that needs real credentials.
- **The service-failure branch was not exercised.** `actions.ts` distinguishes
  `INVALID_EMAIL_OR_PASSWORD` from a `FAILED_TO_CREATE_SESSION` that Better Auth reports as
  `UNAUTHORIZED`; only the credential branch was reached. The planned check — a
  `BEFORE INSERT` trigger on `session` that raises, then a correct-password sign-in, which
  should produce "Something went wrong signing you in" rather than the credential message —
  was not run. It is safe on a disposable cluster and worth doing.
- Only the no-JavaScript form path was exercised. The `useActionState` client path, which
  posts the same action over `fetch`, was not driven in a real browser; pending state,
  focus and the `role="alert"` announcement are unverified.
- No browser, so no check of cookie attributes as a browser applies them, and no check of
  the Server Action origin rejection.
- Development server only (`pnpm dev`). `pnpm build` and a production run were not
  attempted; production also changes `getIP` behaviour (see above) and the rate limiter's
  default enablement.
- Schema was applied with `psql` from the committed migration rather than via
  `pnpm db:migrate`, because `drizzle.config.ts` loads `.env.local` and `.env` through
  dotenv and this run was not to read env files. The `__drizzle_migrations` journal was
  therefore not written; the SQL applied is byte-identical to the committed migration.
- Throttle windows were waited out with fixed 11-second sleeps rather than measured per
  request, so the exact window boundaries are not in the evidence.
- **Credential rotation has not been confirmed by the owner.** Nothing in this run touched
  or verified live credentials, and no previously exposed password was used anywhere.

## Handoff

For Codex: the account flows behave as the implementation's comments claim on every point
tested except the shared-bucket claim, now disproved above — real HTTP status for the protected page, no enumeration through sign-in,
server-side session revocation that leaves sibling sessions alive, correct 429 handling
without relying on an error code, and case-folded email uniqueness. Two items are
open: the untested service-failure branch, and the `x-forwarded-for` trust question, which
belongs in the throttling decision the backlog is waiting on. The third, S6c, is now
diagnosed: separate limiter state per Next entry point, which doubles the real ceiling and
makes the comment correction in step 1 above the smallest honest change.

Decisions still needed from Thomas, as the backlog's "next decision" column asks:

1. Whether `/register` may keep naming an existing account, given `/login` does not.
2. Whether the 3-per-10-s default is the agreed limit, and what identifies a client when
   this is deployed (`trustedProxies`, or an `ipAddressHeaders` value the proxy sets).
3. ~~Whether in-memory rate-limit storage is acceptable for the first deployment, or
   whether it moves to `"database"`~~ — **decided: `"database"`.** Approved by Thomas and
   implemented on this branch; see "Implementation" below.

Teardown after the run: the dev server was stopped by PID and the PostgreSQL cluster was
stopped with `pg_ctl stop -m immediate`; the data directory, socket and all scratch files
remain only in the session scratchpad.

---

# AUTH-01 implementation — PostgreSQL rate-limit storage

Approved by Thomas on 14 December 2026, implemented on `fix/auth` in
`/Users/Thomas/atalier-worktrees/auth`, on top of the uncommitted AUTH-01 changes described
at the head of this file. Those three files are byte-identical to how this work found them;
nothing was committed or pushed.

This is decision 3 above, and it subsumes recommendation 1: the comment in
`src/lib/auth-request.ts` saying the handler path "reuses that limiter" is now *true* rather
than needing correction, which is why it is left as written.

## The change

| File | Change |
| --- | --- |
| `src/lib/auth.ts` | `rateLimit.storage: "database"`. `window: 10` and `max: 100` are untouched, so Better Auth's default 3-per-10-s rule on `/sign-in*`, `/sign-up*`, `/change-password*` and `/change-email*` still governs the account forms. The comment records what the old in-memory storage actually guaranteed |
| `src/db/schema/auth.ts` | The `rateLimit` declaration and the `bigint` / `integer` imports it needs. Every pre-existing table, index, relation and column is unchanged — the diff removes exactly one line, the single-line `pg-core` import, replaced by the same names plus two |
| `drizzle/0001_majestic_prima.sql` | `CREATE TABLE "rate_limit"` and nothing else. Generated by `drizzle-kit generate`, not hand-written |
| `drizzle/meta/0001_snapshot.json`, `drizzle/meta/_journal.json` | Written by the same command |

Nothing in `src/app`, `src/lib/dal.ts`, `src/lib/auth-request.ts` or the account UX was
touched. No message a visitor can see changed.

### Where the table declaration lives, and why

`src/db/schema/auth.ts` is the file `pnpm auth:generate` overwrites whole, and CLAUDE.md
says never to hand-edit it. With `storage: "database"` configured, that generator *does*
emit a `rateLimit` table into that file
(`@better-auth/core/dist/db/get-tables.mjs:33` — `shouldAddRateLimitTable = options.rateLimit?.storage === "database"`),
so the declaration belongs there and a regeneration will reproduce it rather than drop it.

A first attempt put it in a sibling `src/db/schema/rate-limit.ts` to keep the generated file
untouched. Codex rejected that in review: with database storage configured, the next
`pnpm auth:generate` emits `rateLimit` into `auth.ts` as well, so the sibling guarantees a
duplicate export from the barrel. The sibling file and the barrel edit were reverted; only
the declaration and its imports were moved into the generated file, in the position the
generator writes them (after `verification`, before the relations block).

The declaration itself is not hand-written. It is the Better Auth schema generator's own
output for this configuration, obtained by calling `generateDrizzleSchema` from the copy of
`@better-auth/drizzle-adapter` **already installed in this project** — the same function the
`auth generate` CLI reaches through `adapter.createSchema` — and diffing its output with
`storage: "memory"` against its output with `storage: "database"`. That diff is exactly:

```
-import { pgTable, text, timestamp, boolean, index } from "drizzle-orm/pg-core";
+import { pgTable, text, bigint, timestamp, boolean, integer, index } from "drizzle-orm/pg-core";
+export const rateLimit = pgTable("rate_limit", {
+  id: text('id').primaryKey(),
+  key: text('key').notNull().unique(),
+  count: integer('count').notNull(),
+  lastRequest: bigint('last_request', { mode: 'number' }).notNull()
+});
```

Only that block and the two added imports were taken; the generator's formatting and its
relations style were not, because the installed generator is the relations-v2 variant
(`defineRelationsPart`) while this project uses the v1 adapter and the committed file is
v1-style (`relations()`). Reproducing the committed file's exact formatting needs the `auth`
CLI, which is not installed and was not fetched. Reformatting is cosmetic; the names are not,
and they were read out of the installed library rather than assumed:

| Name | Source |
| --- | --- |
| model key `rateLimit`, and therefore the export name the adapter looks up | `@better-auth/core/dist/db/get-tables.mjs:34-35` |
| fields `key` (unique, required), `count` (required), `lastRequest` (required, `bigint: true`) | same file, `:36-55` |
| table name `rate_limit` | the generator's `convertToSnakeCase(modelName)` |
| the model the limiter asks the adapter for | `better-auth/dist/api/rate-limiter/index.mjs:80` — `const model = "rateLimit"` |
| bucket key `` `${ip}|${path}` `` | `@better-auth/core/dist/utils/ip.mjs:242` |

**Before the next `pnpm auth:generate`:** it will rewrite `auth.ts` including this table, in
the generator's own formatting. Review that diff rather than reverting it.

## Test rig

Nothing in this work read an `.env` file, touched an existing database, called an external
service, or sent a credential anywhere. Every command was given its five variables
explicitly in its own environment, which Next and node-postgres prefer over any file.

| Piece | Value |
| --- | --- |
| Cluster | A new `initdb` PostgreSQL 18.6 (Homebrew) cluster in the session scratchpad, created for this run |
| Listener | Unix socket only — `listen_addresses=''`, socket in a `0700` directory, `unix_socket_permissions=0700`, and a `pg_hba.conf` rewritten to `local trust` plus `host ... reject` for both address families. No TCP port at all |
| Database | `atalier_auth01`, owner `atalier_test` |
| Secret | `openssl rand -hex 32`, generated for this run, kept in the scratchpad, never written to the repository |
| Library | `better-auth@1.7.30`, `drizzle-orm@0.45.4`, `drizzle-kit@0.31.11`, Next 16.5.1 |
| drizzle-kit config | A scratch config that takes the URL from the environment and deliberately omits the `dotenv` calls the committed `drizzle.config.ts` makes, so no `.env` file is read. Identical in every other field |

## Evidence

### The migration, applied from the previous schema

| Step | Result |
| --- | --- |
| `drizzle-kit migrate` on the empty cluster, before the schema change | 7 tables, journal row 1 = `0000_bright_hellfire_club`, hash `90eb64c5…27e379` — the branch's previous schema, applied by the real tool rather than by hand |
| `drizzle-kit generate` after the schema change | `drizzle/0001_majestic_prima.sql`: one `CREATE TABLE "rate_limit"`. No `ALTER`, no `DROP`, no index or constraint touched on any existing table |
| `drizzle-kit migrate` again, against that already-migrated database | `migrations applied successfully`. 8 tables; journal row 2 = `0001_majestic_prima`, applied hash `9c9fbbd2…f0a58d`, which equals the sha256 of the file on disk |
| `rate_limit` as Postgres reports it | `id text not null`, `key text not null`, `count integer not null`, `last_request bigint not null`; `rate_limit_pkey` on `id`, `rate_limit_key_unique` unique on `key` |
| `drizzle-kit check`, and `drizzle-kit generate` a second time | `Everything's fine`, then `No schema changes, nothing to migrate` — no drift between schema, snapshot and database |
| `pnpm lint`, `pnpm typecheck` | Both clean |
| `pnpm build` | Succeeds. Both prerendered route groups still prerender |

### Shared limiter state — the synthetic `/ok` fixture

The earlier isolated S6c fixture was reused, with one substitution: the in-memory adapter was
replaced by **this project's real Drizzle adapter over this project's generated schema**
(`src/db/schema/auth.ts`, copied in byte-identical, sha256 recorded) against the migrated
scratch database. Still no credential surface — email/password left disabled, a dummy secret,
and every request aimed at `/api/auth/ok`, the library's own no-op health endpoint, which the
limiter guards because it runs in the router's `onRequest` hook ahead of any endpoint. No
sign-in or sign-up request was made and no password or address was sent. `S6C_STORAGE`
selects the storage, so both branches were measured in one fixture under one custom rule:
2 per 10 s on `/ok`, one forwarded IP, each sequence inside one window.

Entry point A is a Route Handler, B a Server Action driven by a real form post with the
`$ACTION_*` fields React rendered — the shape of `src/app/(auth)/actions.ts` →
`callAuthEndpoint`. `ok=` is the status `auth.handler` returned to the caller.

`storage: "memory"` — the branch as it was, reproducing S6c:

| t | Entry point | `ok` | module graph |
| --- | --- | --- | --- |
| 29 ms | A — route | 200 | `750e96a3` |
| 40 ms | A — route | 200 | `750e96a3` |
| 46 ms | A — route | **429** | `750e96a3` |
| 94 ms | **B — action** | **200** | `ddadbdb0` |
| 119 ms | A — route | **429** | `750e96a3` |

`storage: "database"` — the same sequence, same fixture, same process:

| t | Entry point | `ok` | module graph |
| --- | --- | --- | --- |
| 1217 ms | A — route | 200 | `3325b6e0` |
| 1236 ms | A — route | 200 | `3325b6e0` |
| 1244 ms | A — route | **429** | `3325b6e0` |
| 1303 ms | **B — action** | **429** | `b9068d0e` |
| 1335 ms | A — route | **429** | `3325b6e0` |

The module split that caused S6c is **still there** — one pid, two module graphs, and the
`===` probes on the package's own exports still differ across them (`betterAuth` ref 1 vs 6,
the `auth` instance 3 vs 8, the module-scope Map 0 vs 5). What changed is that the counter no
longer lives in those modules: one row, `198.51.100.51|/ok`, `count = 2`. The Server Action is
refused at +1303 ms because the Route Handler had already spent the bucket.

Reversed, it is symmetric: three action posts gave 200 / 200 / **429**, and a route-handler
call 55 ms later was **429** as well.

| Check | Result |
| --- | --- |
| A second forwarded IP, immediately | 200 — buckets are still per `ip|path`, one row each |
| Restart survival | Bucket exhausted, the dev server killed and replaced, and the first request to the new process (different pid) 1,696 ms later → **429, `x-retry-after: 9`**. In-memory storage would have served it |
| Recovery | After the 10 s window, 200, and the row's count back to 1. No lockout beyond the window |
| Row growth | Better Auth prunes as it goes: after a later rollover, three stale buckets were deleted and only the live row remained. The cutoff is the longest *configured* window, which is 60 s here because of the library's password-reset rule, so a stale row can outlive its own 10 s window by up to a minute |

### The storefront itself

The real application, against the same migrated database, with no credential sent anywhere:

| Check | Result |
| --- | --- |
| `GET /api/health` | `{"status":"ok","database":"connected"}` |
| Three `GET /api/auth/ok` with one forwarded IP | 200 ×3, and one row `203.0.113.9|/ok`, `count = 3` — the real app writing counters through the real generated schema. The global rule is 100 per 10 s, so no refusal is expected here |
| Four `GET /api/auth/sign-in/__probe_no_credentials` (no body, nothing resembling a credential) | 404, 404, 404, then **429 with `x-retry-after: 10`**, and the row stopped at `count = 3`. The 3-per-10-s rule, enforced from Postgres, on a `/sign-in*` path |
| The same four requests against `next start` after `pnpm build` | Identical: 404, 404, 404, **429**. Not a development-only behaviour |

## Rollout

1. **Apply the migration before or with the deploy.** `pnpm db:migrate` applies
   `0001_majestic_prima`. It only creates a table, so it is safe to run against a live
   database ahead of the code: the running instance ignores a table it does not use.
2. **The order is one-way in practice.** Code with `storage: "database"` against a database
   without `rate_limit` fails on the first request that reaches the Better Auth router — the
   adapter raises on the missing model. Migrate first.
3. **Rolling back** is the reverse: deploy the previous code, then drop the table if wanted.
   Counters are disposable; losing them costs at most one window of throttle history.
4. **Cost.** Every request that reaches `/api/auth/*`, and every form submission that goes
   through `callAuthEndpoint`, now makes at least one extra round trip (a `SELECT`, plus an
   `UPDATE` or `INSERT`). `src/db/index.ts` pools connections, so this is a local round trip
   on a warm pool, not a new connection. On a per-request serverless runtime the pooling
   caveat already in CLAUDE.md applies here too, and more sharply.
5. **The identification question is still open** (decision 2 above, unchanged by this work).
   `getIP` reads `x-forwarded-for` at face value with no `trustedProxies` configured, so a
   client can still pick its own bucket. Database storage makes each bucket shared and
   durable; it does not make the client honest. Behind a proxy that overwrites the header
   this is correct, and that configuration needs to be stated before the throttle is counted
   as a defence.

## Limitations

- **The combined count on the real sign-in endpoint is still unmeasured.** Three form
  sign-ins plus three API sign-ins against one address inside one window needs real
  credentials, which this work did not use. The shared-bucket result rests on the `/ok`
  fixture with the real adapter and schema, plus the real app's `/sign-in*` 429 above.
- **The service-failure branch was still not exercised** — the `session`-insert trigger test
  from the previous run was not performed here either.
- **Contention was not tested.** The database storage path has a concurrent-insert fallback
  (unique violation on `key`, then re-read) and a compare-and-set `UPDATE` with `incrementOne`.
  Both were exercised only sequentially; two simultaneous first requests for one new bucket
  were not raced.
- **The fixture's `/ok` rule is 2 per 10 s, not 3**, chosen so a sequence fits in one window.
  The project's own rules were left at their defaults and verified separately on the real app.
- No browser was used, so the `useActionState` client path, cookie attributes and the Server
  Action origin rejection remain unverified, as before.
- The production build needed one synthetic catalogue row in the scratch database, because
  Cache Components requires `generateStaticParams` to return at least one result. That is the
  pre-existing trade documented in CLAUDE.md, not an effect of this change.
- **A documentation follow-up is outstanding, and was left for Codex and Thomas:** CLAUDE.md
  still says authentication "stops at the four Better Auth tables". There are five now. No
  CLAUDE.md edit was made, to stay inside the approved change.

Teardown: both fixture dev servers, the storefront's dev and production servers, and the
PostgreSQL cluster were stopped by pid (`pg_ctl stop -m immediate`). The data directory,
socket, scratch secret, fixture and evidence logs remain only in the session scratchpad.
