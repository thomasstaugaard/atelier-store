import Image from "next/image";
import Link from "next/link";

import { ProductCard } from "@/components/product-card";
import { collections, editorial, hero, services } from "@/data/catalog";
import { getCategories, getNewArrivals } from "@/db/queries/catalog";

export default async function Home() {
  const [categories, newArrivals] = await Promise.all([
    getCategories(),
    getNewArrivals(),
  ]);

  return (
    <>
      {/* ---------------------------------------------------------------- *
       * Hero — one editorial image, laid out two ways.
       *
       * From `lg` up the copy sits on the photograph, bottom left, with a
       * scrim carrying the contrast so the image itself stays untinted.
       *
       * Below `lg` it stacks instead: image, then copy on the page. On a phone
       * the copy spans the full column, so an overlay has nowhere to go but
       * across the model's face — there is no horizontal room to dodge her.
       *
       * The two layouts sit on different surfaces, so every colour here is a
       * pair: page ink below `lg`, white over the photograph above it. The
       * second button uses `btn-current`, which takes the surrounding text
       * colour, because `.btn-*` are component classes and cannot be given a
       * `lg:` variant.
       * ---------------------------------------------------------------- */}
      <section className="relative isolate lg:min-h-[86svh]">
        <div className="relative aspect-[4/5] w-full sm:aspect-[3/2] lg:absolute lg:inset-0 lg:aspect-auto">
          <Image
            src={hero.image.src}
            alt={hero.image.alt}
            fill
            // Above the fold: preload and let it jump the request queue.
            preload
            fetchPriority="high"
            sizes="100vw"
            className="object-cover object-center"
          />
          <div
            aria-hidden
            className="absolute inset-0 hidden bg-gradient-to-t from-black/60 via-black/15 to-black/10 lg:block"
          />
        </div>

        <div className="lg:absolute lg:inset-x-0 lg:bottom-0">
          <div className="container-full py-10 lg:pt-0 lg:pb-20">
            <div className="text-ink max-w-xl lg:text-white">
              <p className="eyebrow text-ink-subtle lg:text-white/80">
                {hero.eyebrow}
              </p>
              <h1 className="text-display-xl mt-4">{hero.title}</h1>
              <p className="text-body-lg text-ink-muted mt-5 max-w-measure lg:text-white/90">
                {hero.body}
              </p>
              <div className="mt-9 flex flex-wrap gap-3">
                <Link href="/ready-to-wear" className="btn btn-primary">
                  Shop women
                </Link>
                <Link href="/collections/atelier" className="btn btn-current">
                  View the collection
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------------- *
       * Category rail — a scroll-snap row, and the mobile counterpart to the
       * header's category nav, which is `hidden md:block`. The two never show
       * at once: above `md` this would repeat the header link for link, in the
       * accessibility tree as well as on screen.
       * ---------------------------------------------------------------- */}
      <nav aria-label="Shop by category" className="border-line border-b md:hidden">
        <div className="container-full">
          <ul className="rail no-scrollbar bleed-gutter px-gutter justify-start py-5">
            {categories.map((category) => (
              <li key={category.id} className="rail-item">
                <Link href={`/${category.slug}`} className="link-nav">
                  {category.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </nav>

      {/* ---------------------------------------------------------------- *
       * Featured collections — three portrait frames, captions beneath.
       * ---------------------------------------------------------------- */}
      <section className="container-full section" aria-labelledby="collections-heading">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Featured</p>
            <h2 id="collections-heading" className="text-display-md mt-3">
              Collections
            </h2>
          </div>
          <Link href="/collections" className="link text-caps">
            All collections
          </Link>
        </header>

        <ul className="gap-grid mt-10 grid grid-cols-1 sm:grid-cols-3">
          {collections.map((collection) => (
            <li key={collection.id}>
              <Link
                href={`/collections/${collection.slug}`}
                className="group block no-underline"
              >
                <div className="aspect-product hover-zoom relative">
                  <Image
                    src={collection.image.src}
                    alt={collection.image.alt}
                    fill
                    sizes="(min-width: 40rem) 33vw, 100vw"
                    className="object-cover"
                  />
                </div>
                <div className="mt-4">
                  <h3 className="text-display-sm">{collection.title}</h3>
                  <p className="text-body-sm text-ink-muted mt-1">
                    {collection.caption}
                  </p>
                  <span className="text-caps mt-3 inline-block border-b border-current pb-0.5 transition-opacity group-hover:opacity-60">
                    Discover
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </section>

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

      {/* ---------------------------------------------------------------- *
       * Services — the reassurance strip every luxury storefront runs.
       * ---------------------------------------------------------------- */}
      <section className="container-full section-sm" aria-label="Our services">
        <ul className="border-line grid grid-cols-1 border-t sm:grid-cols-2 lg:grid-cols-4">
          {services.map((service) => (
            <li
              key={service.title}
              className="border-line border-b py-7 pr-6 lg:border-r lg:last:border-r-0"
            >
              <h3 className="text-caps">{service.title}</h3>
              <p className="text-body-sm text-ink-muted mt-2 max-w-measure">
                {service.body}
              </p>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
