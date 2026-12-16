# SEARCH-01 — Product discovery

Fullstack on feature/admin from 9fc85e2 plus local ADMIN-01 and IMG-01. Thomas approved search and filters, same branch without commit.
Connect existing header /search to the full catalog. Shareable GET form with literal case-insensitive name and description search, category, min/max USD price and in-stock filter. Reuse ProductCard and styles. Include reset, count and empty state. No schema change or dependencies. Keep queries parameterized and validate bad input.
Check combined filters, price boundaries and mobile layout. Rollback limited to search changes.

## Handoff

- Implemented on `feature/admin`, uncommitted, on top of the uncommitted ADMIN-01 and
  IMG-01 work. No schema change, no migration, no dependency added, no database operation
  run from this session.
- **Journey.** The header's Search link now reaches `/search` instead of falling through
  `/[category]` to a 404. The page is a GET form — term, category, min price, max price,
  in-stock — above the same `grid-products` and `ProductCard` the homepage, `/new` and a
  category page use. Submitting navigates to a shareable URL
  (`/search?q=…&category=…&minPrice=…&maxPrice=…&inStock=1`); Reset is a link to bare
  `/search`, not `type="reset"`, so clearing a filter also clears the URL. A result count
  sits above the grid, saying "showing the first 48" when the cap is hit, and the empty
  state differs by whether anything was filtered at all.
- **New files.** `src/app/search/page.tsx` (static route, so it wins over `/[category]`),
  `src/components/search-filters.tsx` (plain Server Component, no `"use client"` — the form
  works with JavaScript off), `src/db/queries/search.ts`, `src/lib/search.ts`,
  `src/lib/validation/search.ts`. Only comments changed in `src/app/[category]/page.tsx`
  and `src/app/not-found.tsx`, which both documented `/search` as unbuilt; the 404 now
  offers it as a third link.
- **Prerendering.** The shell — breadcrumb, heading — prerenders; the form and the results
  stream inside one `<Suspense>` boundary, because `searchParams` is a request-time API.
  This is the shape the installed docs prescribe
  (`app/getting-started/caching.md`, "Prefetching"). The form is inside the boundary rather
  than hydrated from the client, so it renders with the current query and needs no client
  bundle. No `instant = false`: nothing here commits a status.
- **Reads are uncached**, unlike `src/db/queries/catalog.ts`. The in-stock filter is a
  stock read, and an hours-old stock number would promise what is gone; a shared cache
  keyed on an arbitrary search term is also something a visitor can fill at will.
  `getCategories()` — the select's options and the slug-to-id map — stays the cached entry
  the header already reads on every page, so the select costs no extra query.
- **Matching** is `ilike` against `name` and `description`, both as parameters, with `%`,
  `_` and `\` escaped in `src/lib/search.ts` so `50% wool` is three literal characters
  rather than a wildcard. The term is collapsed, trimmed and capped at 80 characters. A
  name match outranks a description match (`desc(nameMatch)`), then the `createdAt`/`slug`
  order every other grid uses.
- **Validation** is `parseSearch` in `src/lib/validation/search.ts`, hand-rolled rather
  than zod because it has three outputs: the filters, the values the form re-renders with
  (what was typed), and a message per field. Nothing throws — a shared URL gets narrowed,
  not an error page. An unknown category slug is dropped rather than matched; prices go
  through `moneyToCents` from `validation/admin.ts` (one money parser, not two) and are
  bounded by the same `MAX_PRICE_CENTS`; an inverted range reports under the maximum and
  drops both bounds instead of rendering an empty grid that reads as "sold out". `?q=a&q=b`
  takes the first value. An empty box is no bound, `0` is a bound.
- **Checks:** `pnpm lint`, `pnpm typecheck` and `pnpm test` were not run from this session —
  Thomas runs them. New coverage: `src/lib/validation/search.test.ts` (combined filters,
  price boundaries including zero, equal bounds and an inverted range, refused amounts,
  repeated and unknown parameters, the active flag), `src/lib/search.test.ts` (wildcard
  escaping, including a trailing backslash) and `src/components/search-filters.test.tsx`
  (GET to `/search`, the URL round-tripping into the controls, category options, a refused
  price keeping its text with `aria-invalid` and `aria-describedby`, Reset as a link).
- **Unverified:** the browser path — submitting, a shared URL, the streamed fallback and
  the narrow-screen layout — since the page and the query are an async Server Component and
  a database read, neither reachable from Vitest. The SQL itself has not been run against
  Postgres.
- **Known limits.** No pagination: the grid is capped at `SEARCH_RESULT_LIMIT` (48) and the
  count says so. No index backs the `ilike`, so matching is a sequential scan — fine at the
  catalogue's size, and the place to change is this one query if it stops being. Results are
  `noindex, follow`, since a result page is one of unbounded query permutations.
- **Next action:** review against the plan, then browser verification of the five filters
  together and on a narrow screen. Rollback is removing the five new files and reverting
  the two comment edits and the 404's extra link; nothing else depends on them.

## Final verification

[Review and retest](../reviews/SEARCH-01.md) completed. Changes remain local on feature/admin without commit.
