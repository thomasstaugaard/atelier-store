"use client";

import { useEffect } from "react";

import { fontClassNames } from "./fonts";
import "./globals.css";

/**
 * Last resort: the boundary for a throw in the root layout itself, which
 * `error.tsx` cannot catch.
 *
 * This is not a hypothetical on this storefront. The root layout awaits
 * `getCategories()` to build the header nav, so an unreachable database on a
 * cache miss throws *above* every other boundary. Without this file that is a
 * blank unstyled Next error page for the whole site.
 *
 * `global-error` replaces the root layout when it renders, so it has to bring
 * its own document: `<html>`, `<body>`, the fonts and the stylesheet are
 * imported here because nothing above it is left to provide them. That also
 * means no header and no footer — the layout that renders them is the thing
 * that failed — and no `metadata` export, since error boundaries are Client
 * Components; React's own `<title>` stands in for it.
 *
 * Styling stays inside the design system rather than falling back to inline
 * CSS: the stylesheet is a static import, so it is already in the build and
 * cannot itself be the thing that is down.
 */
export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error("[global-error]", error);
  }, [error]);

  return (
    // `data-theme` is deliberately absent, as in the root layout: with no
    // header to match, following the operating system is the honest default.
    <html lang="en" className={fontClassNames}>
      <body className="flex min-h-dvh flex-col">
        <title>Something went wrong · Atalier Store</title>

        <main className="container-prose section-lg flex-1">
          <p className="eyebrow">Atalier</p>
          <h1 className="text-display-lg mt-3">The shop is briefly down</h1>
          <p className="text-body-lg text-ink-muted mt-6">
            We could not load the site. This is almost always temporary — please
            try again in a moment.
          </p>

          <div className="mt-9">
            <button
              type="button"
              onClick={() => retry()}
              className="btn btn-primary"
            >
              Try again
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
