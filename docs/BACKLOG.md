# Atalier backlog

[Roadmap and workflow](ROADMAP.md) · Initial assignments at `cbf138f`

The assignments below cover the current work only. A role can take a different feature next. Codex updates this list on the integration branch after verifying progress.

| ID | Owner | Current branch | State | Next decision |
| --- | --- | --- | --- | --- |
| AUTH-01 | [Backend and security](agents/backend-security.md) | `fix/auth` | Integrated locally | Confirm proxy trust before deployment. |
| QA-01 | [DevOps and QA](agents/devops-qa.md) | `chore/testing-ci` | Integrated locally | Verify hosted CI after an approved push. |
| CART-01 | [Fullstack](agents/fullstack.md) | `feature/cart` | [Verified locally](reviews/CART-01.md) | Apply pending migrations before rollout. |
| [ADMIN-01](plans/ADMIN-01.md) | [Fullstack](agents/fullstack.md) | `feature/admin` | [Verified locally](reviews/ADMIN-01.md) | Local access confirmed. |
| [IMG-01](plans/IMG-01.md) | [Fullstack](agents/fullstack.md) | `feature/admin` | [Verified locally](reviews/IMG-01.md) | Plan persistent storage before deployment. |
| [SEARCH-01](plans/SEARCH-01.md) | [Fullstack](agents/fullstack.md) | `feature/admin` | [Verified locally](reviews/SEARCH-01.md) | Add pagination when the catalog grows. |
| [STORE-02](plans/STORE-02.md) | Codex | `feature/admin` | [Verified locally](reviews/STORE-02.md) | Configure staging and mail delivery. |
| [UX-01](plans/UX-01.md) | Codex | `feature/admin` | [Verified locally](reviews/UX-01.md) | Check on physical phones. |

## AUTH-01 — Account flows

- Verify throttling for form submissions and the HTTP API separately. Test the agreed limit, recovery and an unrelated account.
- Distinguish invalid credentials from temporary service failures. Document the privacy trade-off for duplicate registrations.
- Verify that signed-out visitors receive no account data and signing out invalidates the session.
- Record whether credential rotation has been confirmed by the owner. Never test a previously exposed password.

## QA-01 — Repeatable checks

- Start independently of AUTH-01 with unit tests for price formatting, inventory boundaries and missing product images. Ask before changing product behavior.
- Run lint, typecheck and the approved tests from a clean checkout. Verify a failing test fails CI.
- Plan a separate build job with disposable PostgreSQL and fixtures if prerendering needs catalog data. Keep production credentials out of CI.

## CART-01 — Guest and member bags

- Before implementation, agree with AUTH-01 on session access and ownership of login and registration edits. Review the integrated auth changes before editing shared files.
- Verify add, change quantity and remove for guests and members. Reject invalid quantities and cross-owner mutations.
- Test stock and price changes and repeated login merges. A retry must not duplicate quantities.
- Keep orders and payments in separate tasks.

## Next candidates

| ID | Proposed lead | Dependency | Outcome |
| --- | --- | --- | --- |
| QA-02 | DevOps and QA | QA-01, AUTH-01 | Repeatable sign-in, session and logout integration tests |
| ORD-01 | Backend and security | CART-01 | Transactional orders with immutable line prices |
| CHECKOUT-01 | Fullstack | ORD-01 | Checkout and order confirmation with test data |
| PAY-01 | Backend and security | ORD-01, CHECKOUT-01 | Payment state handling in test mode |
| OPS-01 | DevOps and QA | QA-01 | Staging deployment and recovery rehearsal |
