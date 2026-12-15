# SEARCH-01 independent review

[Plan](../plans/SEARCH-01.md) · feature/admin · 9fc85e2 plus local admin and image features

- src/components/site-header.tsx:167–169. Opening Search from the mobile menu leaves the drawer over the results and body scrolling locked. Reproduced at 375px.
- src/components/search-filters.tsx:104–107. Reset restores the full grid but leaves category and stock selected. Reproduced after filtering by all five fields.
- src/lib/validation/search.test.ts:65–70. The money conversion test uses a minimum higher than its maximum and triggers the inverted range guard.

Chrome confirmed combined filters, exact price, stock exclusion, mixed-case and description queries, literal percent, empty results and invalid price feedback at 375px or 1440px. Lint and typecheck passed. Initial targeted tests passed 18 of 19.

## Retest

Thomas approved Codex fixes. All three findings resolved. Mobile Search closes the drawer and restores scrolling. Reset deliberately loads a fresh document to clear uncontrolled fields, including unsent changes on /search. The conversion fixture now uses an ordered interval.
All 19 search tests, lint, typecheck and isolated production build passed. Chrome verified mobile navigation at 375px, desktop navigation at 1440px, combined filters and reset. The local /search route returned 200. Results remain limited to 48.
