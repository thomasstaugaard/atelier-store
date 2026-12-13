import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { getCategoryIndex } from "@/db/queries/catalog";

/**
 * Category index — one frame per category, and the way into `/[category]`
 * from somewhere other than the header nav.
 *
 * The tile is the homepage's featured-collection frame: portrait crop, slow
 * zoom on hover, caption beneath. It is rebuilt here rather than shared,
 * because the homepage's version carries a marketing caption and this one
 * carries a count — extracting a component for two tiles that agree on
 * nothing but their proportions would be the wrong abstraction.
 *
 * A static route, so it wins over the `/[category]` dynamic segment and no
 * category may be slugged "categories" without colliding. None is.
 */

export const metadata: Metadata = {
  title: "Shop by category",
  description:
    "Every category in the atelier — ready-to-wear, outerwear, knitwear, bags, watches and accessories.",
};

export default async function CategoriesPage() {
  const entries = await getCategoryIndex();

  return (
    <>
      <div className="container-full">
        {/* The breadcrumb /new and /[category] use, at the same depth. */}
        <nav aria-label="Breadcrumb" className="py-5">
          <ol className="text-body-sm text-ink-muted flex flex-wrap items-center gap-2">
            <li>
              <Link href="/" className="link-quiet">
                Home
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li aria-current="page" className="text-ink">
              Shop by category
            </li>
          </ol>
        </nav>
      </div>

      <section
        className="container-full pb-section-sm"
        aria-labelledby="categories-heading"
      >
        <header className="border-line border-b pb-8">
          <p className="eyebrow">Shop</p>
          <h1 id="categories-heading" className="text-display-lg mt-3">
            Shop by category
          </h1>
          <p className="text-body-sm text-ink-muted mt-4 max-w-measure">
            {entries.length} categories, in the order the house shows them.
          </p>
        </header>

        {/* Two up on phones, three from `sm` — six tiles land as two even
            rows at every width above that. */}
        <ul className="gap-grid mt-8 grid grid-cols-2 sm:grid-cols-3">
          {entries.map(({ category, cover, productCount }) => (
            <li key={category.id}>
              <Link
                href={`/${category.slug}`}
                className="group block no-underline"
              >
                <div className="aspect-product hover-zoom relative">
                  {cover ? (
                    <Image
                      src={cover.url}
                      // Decorative: the alt text on file describes a garment,
                      // and the category name sits inside this same link as
                      // the accessible label. Announcing both would name the
                      // destination twice, with the wrong one first.
                      alt=""
                      fill
                      sizes="(min-width: 40rem) 33vw, 50vw"
                      className="object-cover"
                    />
                  ) : null}
                  {/* An empty category keeps the frame: `aspect-product`
                      already fills it with the inset surface, which reads as
                      a quiet placeholder rather than a broken image. */}
                </div>

                <div className="mt-4">
                  <h2 className="text-display-sm">{category.name}</h2>
                  <p className="text-body-sm text-ink-muted mt-1">
                    {productCount === 0
                      ? "Coming soon"
                      : `${productCount} ${productCount === 1 ? "piece" : "pieces"}`}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
