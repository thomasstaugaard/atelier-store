import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import {
  CartContents,
  CartContentsFallback,
} from "@/components/cart-contents";

export const metadata: Metadata = {
  title: "Shopping bag",
  description: "The pieces you have set aside.",
  // A bag is per visitor and worth nothing to an index.
  robots: { index: false, follow: true },
};

/**
 * The bag.
 *
 * The shell — breadcrumb, heading, chrome — is static and prerenders; only the
 * contents read the request, behind a `<Suspense>` boundary. That is what
 * `cacheComponents` requires of anything touching `cookies()` or the session,
 * and it keeps the navigation to this page instant even though the bag itself
 * cannot be cached.
 *
 * Unlike `/account`, this page is not `instant = false`: there is no redirect to
 * commit a status for. A guest with an empty bag is a legitimate visitor and
 * gets a 200 with an empty bag in it.
 */
export default function CartPage() {
  return (
    <div className="container-full">
      <nav aria-label="Breadcrumb" className="py-5">
        <ol className="text-body-sm text-ink-muted flex flex-wrap items-center gap-2">
          <li>
            <Link href="/" className="link-quiet">
              Home
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li aria-current="page" className="text-ink">
            Shopping bag
          </li>
        </ol>
      </nav>

      <header className="pb-8">
        <p className="eyebrow">Your selection</p>
        <h1 className="text-display-md mt-3">Shopping bag</h1>
      </header>

      <div className="pb-section-sm">
        <Suspense fallback={<CartContentsFallback />}>
          <CartContents />
        </Suspense>
      </div>
    </div>
  );
}
