import { connection } from "next/server";

import { isStoredImageName, readStoredImage } from "@/lib/media";

/**
 * Serves an uploaded frame from local storage.
 *
 * Public and unauthenticated by design: these are product photographs, the
 * same ones the storefront renders, and the stored name is a UUID rather than
 * anything guessable from a product.
 *
 * The filename comes from the URL, so it is checked against
 * `isStoredImageName` before it is joined to a path — an allowlist of what
 * `randomUUID()` produces, which no traversal sequence satisfies. Anything
 * else is a 404, as is a name with no file behind it.
 *
 * Why a route and not `public/`: the directory is git-ignored and written to at
 * runtime, and files added to `public/` after a build are not served reliably.
 * `next/image` optimises a local path like this one without an allowlist entry,
 * which is why `remotePatterns` is untouched.
 */
export async function GET(
  _request: Request,
  context: RouteContext<"/media/[file]">,
) {
  // Never run at build time; the bytes only exist on the running server.
  await connection();

  const { file } = await context.params;

  if (!isStoredImageName(file)) return new Response(null, { status: 404 });

  const bytes = await readStoredImage(file);

  if (!bytes) return new Response(null, { status: 404 });

  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "image/webp",
      // The name is generated per upload and the bytes behind it are never
      // rewritten, so this is safe to cache for as long as it is asked for.
      "Cache-Control": "public, max-age=31536000, immutable",
      "Content-Length": String(bytes.byteLength),
      "X-Content-Type-Options": "nosniff",
    },
  });
}
