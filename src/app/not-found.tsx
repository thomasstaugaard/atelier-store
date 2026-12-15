import type { Metadata } from "next";
import Link from "next/link";

/**
 * 404, for two cases at once: a `notFound()` thrown by a route segment — which
 * is how `/products/[slug]` and `/[category]` answer an unknown slug — and any
 * URL that matches no route at all.
 *
 * Deliberately a Server Component with nothing interactive in it. Next ships
 * the root `not-found` with *every* page of the app and loads the Client
 * Components it imports along with them, so a `useState` here would be a
 * client bundle on the homepage to serve a page almost nobody reaches.
 *
 * Renders inside the root layout, so the header, the category nav and the
 * footer are already around it — which is the point. The default 404 has none
 * of them, and a visitor who mistypes a category should land somewhere that
 * still looks like the shop and offers a way back into it.
 *
 * Every link here is a route that exists. Search is among them now that
 * `/search` is built: a mistyped product name is exactly what it answers.
 */

export const metadata: Metadata = {
  // The same string `/[category]` returns from `generateMetadata` for a slug
  // it cannot find, so the tab title does not depend on which route noticed.
  title: "Page not found",
  description: "The page you are looking for is no longer here.",
};

export default function NotFound() {
  return (
    <div className="container-prose section-lg">
      <p className="eyebrow">Error 404</p>
      <h1 className="text-display-lg mt-3">This page is no longer here</h1>
      <p className="text-body-lg text-ink-muted mt-6">
        The address may have changed, or the piece you were looking for may have
        left the collection. Nothing is wrong with your connection.
      </p>

      <div className="mt-9 flex flex-wrap gap-3">
        <Link href="/" className="btn btn-primary">
          Return home
        </Link>
        <Link href="/new" className="btn btn-outline">
          New arrivals
        </Link>
        <Link href="/search" className="btn btn-outline">
          Search
        </Link>
      </div>

      <p className="text-body-sm text-ink-subtle mt-10">
        Or browse{" "}
        <Link href="/categories" className="link">
          every category
        </Link>
        .
      </p>
    </div>
  );
}
