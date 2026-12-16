import type { Metadata } from "next";
import { Suspense } from "react";

import {
  AccountLink,
  AccountLinkFallback,
} from "@/components/account-link";
import { CartBadge, CartBadgeFallback } from "@/components/cart-badge";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { getCategories } from "@/db/queries/catalog";

import { fontClassNames } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Atalier Store",
    template: "%s · Atalier Store",
  },
  description:
    "Ready-to-wear, outerwear, knitwear and accessories from the Atalier atelier.",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Read here, not in the header: the header is a client component. The query
  // is cached, so this does not stop the layout prerendering.
  const categories = await getCategories();

  return (
    // The font classes only declare --font-*-src; globals.css binds those to
    // --font-sans / --font-display, and base styles apply them from there.
    // Add data-theme="light" or "dark" here to pin a scheme; omitted, it follows
    // the operating system.
    <html lang="en" className={fontClassNames}>
      <body className="flex min-h-dvh flex-col">
        <a
          href="#main"
          className="btn btn-primary sr-only focus-visible:not-sr-only focus-visible:absolute focus-visible:top-2 focus-visible:left-2 focus-visible:z-100"
        >
          Skip to content
        </a>
        {/* The session is read inside these boundaries, not above them: an
            await on it out here would hold the whole layout — {children}
            included — behind the request, and the storefront would stop
            prerendering. Each fallback reserves the control's width so the
            header does not reflow when the session lands. */}
        <SiteHeader
          categories={categories}
          account={
            <Suspense fallback={<AccountLinkFallback />}>
              <AccountLink />
            </Suspense>
          }
          accountMenu={
            <Suspense fallback={<AccountLinkFallback variant="drawer" />}>
              <AccountLink variant="drawer" />
            </Suspense>
          }
          bag={
            <Suspense fallback={<CartBadgeFallback />}>
              <CartBadge />
            </Suspense>
          }
        />
        <main id="main" className="flex-1">
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
