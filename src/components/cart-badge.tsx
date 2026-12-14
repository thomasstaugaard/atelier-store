import Link from "next/link";

import { getCartCount } from "@/db/queries/cart";

/**
 * The header's bag control, with the live count.
 *
 * A Server Component for the same reason as `account-link.tsx`: the bag is
 * resolved from the session and an httpOnly cookie, neither of which should
 * have to reach the browser to decide what to draw. Both are request reads, so
 * under `cacheComponents` this cannot be part of the prerendered shell — the
 * root layout renders it inside `<Suspense>` and the storefront's static HTML
 * is unaffected.
 *
 * The count is read, never written: a bag row appears on a deliberate add, so
 * rendering this for a crawler creates nothing.
 */
export async function CartBadge() {
  const count = await getCartCount();

  return (
    <Link href="/cart" className="btn btn-ghost btn-sm -mr-3">
      <BagIcon />
      <span className="sr-only">
        Shopping bag, {count === 1 ? "1 item" : `${count} items`}
      </span>
      <span aria-hidden>{count}</span>
    </Link>
  );
}

/**
 * Width-matched placeholder for the streaming boundary, so the header does not
 * reflow when the count lands. The icon is drawn immediately and only the
 * number waits — the control still looks like a bag while it resolves.
 */
export function CartBadgeFallback() {
  return (
    <span aria-hidden className="btn btn-ghost btn-sm -mr-3">
      <BagIcon />
      <span className="opacity-0">0</span>
    </span>
  );
}

/** Matches the 16px stroke-only icons in `site-header.tsx`. */
function BagIcon() {
  return (
    <svg
      width={16}
      height={16}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1}
      aria-hidden
    >
      <path d="M3 4.5h10l-.9 10H3.9L3 4.5z" />
      <path d="M5.75 6.5v-2a2.25 2.25 0 014.5 0v2" />
    </svg>
  );
}
