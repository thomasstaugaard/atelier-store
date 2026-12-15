# IMG-01 — Product image upload

Thomas approved image upload. Fullstack on feature/admin from 9fc85e2 plus uncommitted ADMIN-01 as requested. See ADMIN-01 handoff.
Use the existing edit page and product_images table. Admin can upload JPEG, PNG or WebP, provide alt text, see thumbnails and choose the cover (position 0). Preserve existing gallery images. Update new product guidance.
Use authenticated server actions, enforce a 5 MiB file limit, decode with sharp under a pixel limit, normalize to WebP and serve generated UUID paths from ignored local storage. Serialize position updates per product and invalidate catalog caches. Handle validation and write failures. No schema changes, cloud setup or destructive controls.
Check admin authorization, valid and invalid files, cover selection and public rendering. Local storage requires a persistent volume or object storage before deployment. Rollback must preserve uploaded files and references.

## Handoff

- Implemented on `feature/admin`, uncommitted, on top of the uncommitted ADMIN-01 work.
  No schema change, no migration, no database operation run from this session.
- **Journey.** `/admin/products/[id]` now ends in a Photography section: thumbnails in
  display order, the first marked `Cover`, a `Make cover` button under every other frame,
  and one upload form (file plus required alt text). Both actions redirect back to the same
  page with a notice (`image-added`, `cover`). `/admin/products/new` now says to create the
  piece first and upload from its edit screen. Nothing was added to the product form itself,
  so a save still leaves `product_images` untouched.
- **Storage.** `src/lib/media.ts` owns the directory, the limits and the normalisation.
  An upload is refused on size (5 MiB), then on declared type, then — the check that
  matters — on the format sharp actually finds; what is written is sharp's own WebP output
  under `randomUUID()`, so EXIF, colour profiles and anything appended to a `.jpg` do not
  survive. `limitInputPixels` is 24 MP, because a small file can still be a decompression
  bomb. Files land in `MEDIA_DIR`, default `.uploads/` in the project root, now git-ignored
  and documented in `.env.example`. No `server-only` import, for the reason
  `src/lib/admin.ts` gives; the two UI-facing limits sit in `src/lib/validation/media.ts`
  so the Client Component can state them without pulling sharp into the browser bundle.
- **Serving.** `src/app/media/[file]/route.ts`, public and unauthenticated — these are
  product photographs, the same bytes the storefront shows. The filename comes from the
  URL, so it is matched against `isStoredImageName` (an allowlist of exactly what
  `randomUUID()` emits, not a traversal blocklist) before it is joined to a path; anything
  else is a 404. A route rather than `public/`, because `next start` serves only what was in
  `public/` when it started. `next/image` optimises `/media/{uuid}.webp` as a local path, so
  `remotePatterns` is unchanged.
- **`experimental.serverActions.bodySizeLimit: "6mb"`** is load-bearing, not tuning: a
  Server Action body is capped at 1 MB by default, so a 5 MiB frame would have been refused
  by the framework before any check here ran. The 5 MiB rule stays the application's.
- **Writes** are `src/db/mutations/product-images.ts`. An upload appends at
  `max(position) + 1`; there is no delete anywhere in the feature. Choosing a cover
  renumbers in two passes — every row parked at `-1 - position`, then `0..n-1` — because
  `product_images_product_id_position_key` is checked row by row, not at commit. Both
  operations lock the `products` row by primary key first, which serialises position
  updates per product; one lock, taken by id, so it cannot deadlock with checkout.
- **Ordering across the two stores:** file first, row second, and the file is unlinked if
  the row fails. A row pointing at a missing file renders as a broken image; a file with no
  row is an orphan nobody serves.
- Actions re-check authorisation with `requireAdminSession()` and invalidate the catalogue
  through the existing `invalidateCatalog`, so a new cover reaches the prerendered grids and
  the product page. Reads are `adminProductImages` in `src/db/queries/admin.ts`, uncached
  like the rest of that file.
- **Checks:** `pnpm lint`, `pnpm typecheck` and `pnpm test` were not run from this session —
  Thomas runs them. New coverage: `src/lib/media.test.ts` (PNG → WebP under a generated
  name, two uploads never collide, a shell script labelled `image/png` and a truncated image
  both refused, size/type/empty refusals, the filename allowlist against traversal, cover
  ordering) and `src/lib/validation/media.test.ts` (alt text required and bounded, ids
  checked). `src/components/product-gallery.test.tsx` gains a case for a stored
  `/media/...` path reaching the DOM. `pnpm build` was not run; it needs `DATABASE_URL`.
- **Unverified:** the browser path — upload, thumbnail, cover selection, the served route
  and the refusal messages — and the two-pass renumbering against a real Postgres, since no
  database was touched. `storeUpload` is covered; the actions and the mutations are not.
- **Deployment and rollback.** Local storage survives neither a serverless instance nor a
  rebuild: a persistent volume or object storage is required before this ships, and
  `src/lib/media.ts` is the single place that would change. Rolling the feature back means
  removing the upload UI and actions only — `.uploads/` and the `product_images` rows
  pointing into it must be left in place, or the storefront loses its photography.


## Verification

[Independent review and browser results](../reviews/IMG-01.md) supersede earlier pending checks. Uncommitted as requested.
