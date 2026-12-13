import type { Metadata } from "next";
import Link from "next/link";

import { ProductCard } from "@/components/product-card";
import { getNewArrivals } from "@/db/queries/catalog";

/**
 * New arrivals — the destination the homepage's "View all" already points at.
 *
 * Deliberately the same grid primitive the homepage uses, with the same card,
 * so a product reads identically in all three places it can appear. The only
 * difference is that this page leads with an `h1` and is not capped at the
 * eight the homepage shows.
 */

/**
 * A soft cap, not a page size: there is no pagination yet, and a storefront
 * with a real catalogue needs one before this list can be trusted to be
 * complete. Until then this is comfortably more than the catalogue holds.
 */
const NEW_ARRIVALS_LIMIT = 24;

export const metadata: Metadata = {
  title: "New arrivals",
  description:
    "The latest pieces to reach the atelier — ready-to-wear, outerwear, knitwear, bags and accessories.",
};

export default async function NewArrivalsPage() {
  const products = await getNewArrivals(NEW_ARRIVALS_LIMIT);

  return (
    <>
      <div className="container-full">
        {/* Matches the product page's breadcrumb, one level shallower. */}
        <nav aria-label="Breadcrumb" className="py-5">
          <ol className="text-body-sm text-ink-muted flex flex-wrap items-center gap-2">
            <li>
              <Link href="/" className="link-quiet">
                Home
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li aria-current="page" className="text-ink">
              New arrivals
            </li>
          </ol>
        </nav>
      </div>

      <section
        className="container-full pb-section-sm"
        aria-labelledby="new-arrivals-heading"
      >
        <header className="border-line border-b pb-8">
          <p className="eyebrow">Just in</p>
          <h1 id="new-arrivals-heading" className="text-display-lg mt-3">
            New arrivals
          </h1>
          <p className="text-body-sm text-ink-muted mt-4 max-w-measure">
            The latest pieces to reach the atelier, newest first.
          </p>
        </header>

        {products.length > 0 ? (
          <>
            {/* Below the rule rather than beside the heading, where it would
                compete with it. It counts what is on the page, which is the
                whole catalogue only while that fits under NEW_ARRIVALS_LIMIT;
                it becomes "showing n of m" when pagination lands. */}
            <p className="text-body-sm text-ink-subtle mt-6">
              {products.length} {products.length === 1 ? "piece" : "pieces"}
            </p>

            <div className="grid-products mt-8">
              {products.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          </>
        ) : (
          <p className="text-body-lg text-ink-muted mt-10 max-w-measure">
            Nothing has arrived yet. The next delivery is on its way —{" "}
            <Link href="/" className="link">
              return to the homepage
            </Link>{" "}
            in the meantime.
          </p>
        )}
      </section>
    </>
  );
}
