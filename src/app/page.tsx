import Image from "next/image";
import Link from "next/link";

import { ProductCard } from "@/components/product-card";
import { editorial, hero, services } from "@/data/catalog";
import { getCategoryIndex, getNewArrivals } from "@/db/queries/catalog";

const serviceIcons = {
  delivery: "M3 22V8h16v14H9m-6 0h1m15-10h5l5 6v4h-1m-5 0h-4m1-5h8 M9 23a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0 M28 23a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0",
  gift: "M4 11h24v5H4z M6 16v11h20V16 M16 11v16 M16 11C13 0 5 4 9 9c1 1 4 2 7 2Z M16 11c3-11 11-7 7-2-1 1-4 2-7 2Z",
  returns: "M8 12H3V7 M3 12a13 13 0 1 1 1 11 M10 14h12v10H10z M16 14v4",
};

export default async function Home() {
  const [index, newArrivals] = await Promise.all([
    getCategoryIndex(),
    getNewArrivals(),
  ]);

  const featured = index.filter(entry => entry.productCount && entry.cover).slice(0, 3);

  return (
    <>
      <section className="store-hero relative isolate flex items-end text-white">
        <Image
          src={hero.image.src}
          alt={hero.image.alt}
          fill
          preload
          fetchPriority="high"
          sizes="100vw"
          className="-z-20 object-cover"
        />
        <div className="container-full py-9 md:py-16">
          <div className="max-w-xl">
            <p className="eyebrow text-white">{hero.eyebrow}</p>
            <h1 className="text-display-xl mt-3 text-white">{hero.title}</h1>
            <p className="text-body-lg mt-4 hidden max-w-measure md:block">{hero.body}</p>
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Link href="/new" className="btn border-white bg-white px-4 text-black sm:px-8 hover:bg-transparent hover:text-white">
                Shop new arrivals
              </Link>
              <Link href="/search" className="text-caps border-b border-current py-1 no-underline">
                Shop all
              </Link>
            </div>
          </div>
        </div>
      </section>

      {featured.length > 0 && (
        <section className="container-full section-sm" aria-labelledby="collections-heading">
          <header className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 id="collections-heading" className="text-display-md">Shop by category</h2>
            <Link href="/categories" className="link text-caps">All categories</Link>
          </header>
          <ul className="gap-grid mt-6 flex snap-x snap-mandatory overflow-x-auto sm:grid sm:grid-cols-3">
            {featured.map(({ category, cover, productCount }) => (
              <li key={category.id} className="w-[72%] shrink-0 snap-start sm:w-auto">
                <Link href={`/${category.slug}`} className="group block no-underline">
                  <div className="aspect-product hover-zoom relative">
                    {cover && (
                      <Image src={cover.url} alt={cover.alt} fill
                        sizes="(min-width: 40rem) 33vw, 72vw" className="object-cover" />
                    )}
                  </div>
                  <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-display-sm">{category.name}</h3>
                    <span className="text-body-sm text-ink-muted">
                      {productCount} {productCount === 1 ? "piece" : "pieces"}
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ---------------------------------------------------------------- *
       * New arrivals — the product grid primitive, 2 / 3 / 4 up.
       * ---------------------------------------------------------------- */}
      <section
        className="container-full section-sm"
        aria-labelledby="arrivals-heading"
      >
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Just in</p>
            <h2 id="arrivals-heading" className="text-display-md mt-3">
              New arrivals
            </h2>
          </div>
          <Link href="/new" className="link text-caps">
            View all
          </Link>
        </header>

        <div className="grid-products mt-10">
          {newArrivals.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>

      {/* ---------------------------------------------------------------- *
       * Editorial — inverted band, image and copy side by side.
       * ---------------------------------------------------------------- */}
      <section
        className="bg-paper-contrast text-ink-contrast"
        aria-labelledby="editorial-heading"
      >
        <div className="container-full section">
          <div className="grid-editorial items-center">
            <div className="relative aspect-[4/3] md:aspect-[5/4]">
              <Image
                src={editorial.image.src}
                alt={editorial.image.alt}
                fill
                sizes="(min-width: 48rem) 50vw, 100vw"
                className="object-cover"
              />
            </div>

            <div className="max-w-measure">
              <p className="eyebrow text-ink-contrast/70">{editorial.eyebrow}</p>
              <h2
                id="editorial-heading"
                className="text-display-lg text-ink-contrast mt-4"
              >
                {editorial.title}
              </h2>
              <p className="text-body-lg text-ink-contrast/80 mt-6">
                {editorial.body}
              </p>
              <Link href={editorial.cta.href} className="btn btn-contrast mt-9">
                {editorial.cta.label}
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="container-full py-5 md:py-8" aria-label="Our services">
        <ul className="border-line grid grid-cols-2 border-y text-center md:grid-cols-3">
          {services.map(({ icon, title, body }) => (
            <li
              key={icon}
              className="border-line flex flex-col items-center px-2 py-5 first:border-r last:col-span-2 last:border-t sm:px-5 md:py-7 md:not-last:border-r md:last:col-span-1 md:last:border-t-0"
            >
              <svg
                aria-hidden="true"
                width="32"
                height="32"
                viewBox="0 0 32 32"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.25"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d={serviceIcons[icon]} />
              </svg>
              <h2 className="text-caps mt-3 text-balance max-md:min-h-[2.5em] max-md:content-center max-md:text-[0.6875rem] max-md:leading-tight">
                {title}
              </h2>
              <p className="text-body-sm text-ink-muted mt-2 max-w-[32ch] text-balance">
                {body}
              </p>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
