# IMG-01 independent review

[Plan](../plans/IMG-01.md) · feature/admin · 9fc85e2 plus local ADMIN-01

Checked admin session enforcement on both actions, file validation, product locks and cover ordering. In isolated Chrome and PostgreSQL, a malformed PNG and a file over 5 MiB were refused. Uploaded two PNGs including 2.7 MB, verified WebP delivery, promoted the second image and saw both images in order. The production build served the selected cover on /new.

Fixed a 1 MB transport limit, a test fixture type error and overly broad Turbopack tracing. Final isolated pnpm build passed without those warnings. Lint, typecheck and 16 focused tests passed. JPEG and WebP input were not exercised in Chrome. Local storage requires persistence before deployment. Files above the 6 MB request ceiling may receive framework errors.
